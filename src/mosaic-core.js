export const COLOR_NAMES = Object.freeze(["black", "gray", "white"]);
export const PALETTE = Object.freeze([
  Object.freeze({ name: "black", value: 24, rgb: Object.freeze([24, 24, 24]) }),
  Object.freeze({ name: "gray", value: 142, rgb: Object.freeze([142, 142, 142]) }),
  Object.freeze({ name: "white", value: 242, rgb: Object.freeze([242, 242, 242]) }),
]);

export const INVENTORY_PER_COLOR = 10_000;
export const MINIMUM_PER_COLOR = 8_000;
export const MINIMUM_TOTAL_CELLS = MINIMUM_PER_COLOR * COLOR_NAMES.length;
export const MAXIMUM_TOTAL_CELLS = INVENTORY_PER_COLOR * COLOR_NAMES.length;
export const MAXIMUM_ANALYSIS_CELLS = 1_000_000;

const GRID_EPSILON = 1e-12;

function positiveFinite(value, label) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${label} must be a positive finite number`);
  }
}

export function recommendGrid(sourceWidth, sourceHeight) {
  positiveFinite(sourceWidth, "sourceWidth");
  positiveFinite(sourceHeight, "sourceHeight");

  const sourceRatio = sourceWidth / sourceHeight;
  let best = null;

  for (let height = 1; height <= MAXIMUM_TOTAL_CELLS; height += 1) {
    const minimumWidth = Math.ceil(MINIMUM_TOTAL_CELLS / height);
    const maximumWidth = Math.floor(MAXIMUM_TOTAL_CELLS / height);
    if (minimumWidth > maximumWidth) continue;

    const idealWidth = sourceRatio * height;
    const candidates = new Set([
      minimumWidth,
      maximumWidth,
      Math.max(minimumWidth, Math.min(maximumWidth, Math.floor(idealWidth))),
      Math.max(minimumWidth, Math.min(maximumWidth, Math.ceil(idealWidth))),
    ]);

    for (const width of candidates) {
      const total = width * height;
      const ratioError = Math.abs(Math.log(width / height / sourceRatio));
      const candidate = { width, height, total, ratioError };
      const hasBetterRatio = !best || ratioError < best.ratioError - GRID_EPSILON;
      const tiedRatio = best && Math.abs(ratioError - best.ratioError) <= GRID_EPSILON;
      const hasBetterTieBreak = tiedRatio && (
        total > best.total ||
        (total === best.total && width < best.width)
      );

      if (hasBetterRatio || hasBetterTieBreak) best = candidate;
    }
  }

  return Object.freeze(best);
}

function validateGridIntegers(width, height) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    return {
      ok: false,
      type: "input",
      message: "Ширина и высота сетки должны быть положительными целыми числами.",
      shortages: [],
    };
  }

  const total = width * height;
  if (!Number.isSafeInteger(total)) {
    return {
      ok: false,
      type: "input",
      message: "Размер сетки слишком велик для безопасного расчёта.",
      shortages: [],
    };
  }

  if (total > MAXIMUM_ANALYSIS_CELLS) {
    return {
      ok: false,
      type: "input",
      message: `Сетка превышает безопасный предел анализа ${MAXIMUM_ANALYSIS_CELLS.toLocaleString("ru-RU")} ячеек.`,
      shortages: [],
    };
  }

  return { ok: true, total };
}

function demandEntries(demandCounts, total) {
  if (!demandCounts || typeof demandCounts !== "object") {
    return null;
  }

  const entries = COLOR_NAMES.map((color) => ({
    color,
    required: demandCounts[color],
  }));

  if (entries.some(({ required }) => !Number.isSafeInteger(required) || required < 0)) {
    return null;
  }

  if (entries.reduce((sum, entry) => sum + entry.required, 0) !== total) {
    return null;
  }

  return entries;
}

export function preflightGrid({ width, height, recommendation, demandCounts = null }) {
  const input = validateGridIntegers(width, height);
  if (!input.ok) return { ...input, recommendation };

  if (input.total < MINIMUM_TOTAL_CELLS) {
    return {
      ok: false,
      type: "inventory-minimum",
      total: input.total,
      minimumTotal: MINIMUM_TOTAL_CELLS,
      deficit: MINIMUM_TOTAL_CELLS - input.total,
      shortages: [],
      recommendation,
      message: "Сетка слишком мала: невозможно использовать минимум 8 000 фишек каждого цвета.",
    };
  }

  if (input.total > MAXIMUM_TOTAL_CELLS) {
    const entries = demandEntries(demandCounts, input.total);
    if (!entries) {
      return {
        ok: false,
        type: "input",
        shortages: [],
        recommendation,
        message: "Не удалось определить потребность в фишках для выбранной сетки.",
      };
    }

    const shortages = entries
      .map((entry) => ({
        ...entry,
        available: INVENTORY_PER_COLOR,
        missing: Math.max(0, entry.required - INVENTORY_PER_COLOR),
      }))
      .filter((entry) => entry.missing > 0);

    return {
      ok: false,
      type: "inventory-shortage",
      total: input.total,
      shortages,
      recommendation,
      message: "Для выбранной сетки не хватает фишек.",
    };
  }

  return { ok: true, width, height, total: input.total, recommendation };
}

export function smoothLuminance(values, width, height) {
  if (values.length !== width * height) {
    throw new RangeError("Luminance buffer length must match grid dimensions");
  }

  const horizontal = new Float32Array(values.length);
  const output = new Float32Array(values.length);

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const left = row + Math.max(0, x - 1);
      const center = row + x;
      const right = row + Math.min(width - 1, x + 1);
      horizontal[center] = (values[left] + values[center] * 2 + values[right]) / 4;
    }
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const top = Math.max(0, y - 1) * width + x;
      const center = y * width + x;
      const bottom = Math.min(height - 1, y + 1) * width + x;
      output[center] = (horizontal[top] + horizontal[center] * 2 + horizontal[bottom]) / 4;
    }
  }

  return output;
}

function seededRandom(seed) {
  let state = (Number(seed) >>> 0) || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

function prefixSquaredError(sortedValues, target) {
  const prefix = new Float64Array(sortedValues.length + 1);
  for (let index = 0; index < sortedValues.length; index += 1) {
    const difference = sortedValues[index] - target;
    prefix[index + 1] = prefix[index] + difference * difference;
  }
  return prefix;
}

export function allocateConstrained(luminance, seed = 1, ditherAmplitude = 18) {
  const total = luminance.length;
  if (total < MINIMUM_TOTAL_CELLS || total > MAXIMUM_TOTAL_CELLS) {
    throw new RangeError(`Constrained allocation requires ${MINIMUM_TOTAL_CELLS}-${MAXIMUM_TOTAL_CELLS} cells`);
  }

  const random = seededRandom(seed);
  const working = new Float32Array(total);
  const indices = Array.from({ length: total }, (_, index) => index);

  for (let index = 0; index < total; index += 1) {
    const noise = (random() - 0.5) * ditherAmplitude;
    working[index] = Math.max(0, Math.min(255, luminance[index] + noise));
  }

  indices.sort((left, right) => working[left] - working[right] || left - right);
  const sortedValues = Float32Array.from(indices, (index) => working[index]);
  const blackError = prefixSquaredError(sortedValues, PALETTE[0].value);
  const grayError = prefixSquaredError(sortedValues, PALETTE[1].value);
  const whiteError = prefixSquaredError(sortedValues, PALETTE[2].value);

  let best = null;
  for (let black = MINIMUM_PER_COLOR; black <= INVENTORY_PER_COLOR; black += 1) {
    const minimumGray = Math.max(MINIMUM_PER_COLOR, total - black - INVENTORY_PER_COLOR);
    const maximumGray = Math.min(INVENTORY_PER_COLOR, total - black - MINIMUM_PER_COLOR);
    for (let gray = minimumGray; gray <= maximumGray; gray += 1) {
      const white = total - black - gray;
      const grayEnd = black + gray;
      const cost = blackError[black]
        + (grayError[grayEnd] - grayError[black])
        + (whiteError[total] - whiteError[grayEnd]);
      if (!best || cost < best.cost) best = { black, gray, white, cost };
    }
  }

  if (!best) throw new Error("No feasible constrained allocation found");

  const assignments = new Uint8Array(total);
  for (let rank = 0; rank < total; rank += 1) {
    assignments[indices[rank]] = rank < best.black ? 0 : rank < best.black + best.gray ? 1 : 2;
  }

  return {
    assignments,
    counts: { black: best.black, gray: best.gray, white: best.white },
    seed: Number(seed) >>> 0,
    error: best.cost,
  };
}

export function validateCandidate(candidate) {
  const { width, height, assignments, counts } = candidate;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    throw new TypeError("Candidate grid dimensions must be positive integers");
  }

  const total = width * height;
  if (total < MINIMUM_TOTAL_CELLS || total > MAXIMUM_TOTAL_CELLS) {
    throw new RangeError("Candidate grid is outside inventory-feasible total bounds");
  }
  if (!assignments || assignments.length !== total) {
    throw new RangeError("Candidate assignments do not match grid dimensions");
  }

  const observed = { black: 0, gray: 0, white: 0 };
  for (const assignment of assignments) {
    if (!Number.isInteger(assignment) || assignment < 0 || assignment >= COLOR_NAMES.length) {
      throw new RangeError("Candidate contains an unsupported color assignment");
    }
    observed[COLOR_NAMES[assignment]] += 1;
  }

  for (const color of COLOR_NAMES) {
    if (counts?.[color] !== observed[color]) {
      throw new RangeError(`Reported ${color} count does not match assignments`);
    }
    if (observed[color] < MINIMUM_PER_COLOR || observed[color] > INVENTORY_PER_COLOR) {
      throw new RangeError(`${color} count is outside inventory bounds`);
    }
  }

  return {
    ...candidate,
    total,
    counts: observed,
    utilization: Object.fromEntries(COLOR_NAMES.map((color) => [
      color,
      observed[color] / INVENTORY_PER_COLOR * 100,
    ])),
  };
}

export function calculateNaturalDemand(luminance, requestedTotal) {
  if (!luminance.length || !Number.isSafeInteger(requestedTotal) || requestedTotal <= 0) {
    throw new TypeError("Natural demand requires luminance samples and a positive total");
  }

  const sampleCounts = { black: 0, gray: 0, white: 0 };
  for (const value of luminance) {
    if (value < 85) sampleCounts.black += 1;
    else if (value < 180) sampleCounts.gray += 1;
    else sampleCounts.white += 1;
  }

  const scaled = COLOR_NAMES.map((color, index) => {
    const exact = sampleCounts[color] / luminance.length * requestedTotal;
    return { color, index, count: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  let remaining = requestedTotal - scaled.reduce((sum, entry) => sum + entry.count, 0);
  scaled.sort((left, right) => right.remainder - left.remainder || left.index - right.index);
  for (let index = 0; index < remaining; index += 1) scaled[index].count += 1;

  return Object.fromEntries(scaled.map(({ color, count }) => [color, count]));
}

export function createRgbaPixels(assignments) {
  const pixels = new Uint8ClampedArray(assignments.length * 4);
  for (let index = 0; index < assignments.length; index += 1) {
    const rgb = PALETTE[assignments[index]]?.rgb;
    if (!rgb) throw new RangeError("Unsupported mosaic assignment");
    const offset = index * 4;
    pixels[offset] = rgb[0];
    pixels[offset + 1] = rgb[1];
    pixels[offset + 2] = rgb[2];
    pixels[offset + 3] = 255;
  }
  return pixels;
}

export function createDownloadMetadata(candidate) {
  const validated = validateCandidate(candidate);
  return {
    format: "mozabrick-mosaic-v1",
    grid: { width: validated.width, height: validated.height, total: validated.total },
    inventoryPerColor: INVENTORY_PER_COLOR,
    colors: Object.fromEntries(COLOR_NAMES.map((color) => [color, {
      count: validated.counts[color],
      utilizationPercent: Number(validated.utilization[color].toFixed(2)),
    }])),
    seed: validated.seed,
  };
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function addPngTextChunk(pngBytes, keyword, text) {
  const source = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (source.length < 20 || signature.some((byte, index) => source[index] !== byte)) {
    throw new TypeError("Expected PNG bytes");
  }
  if (!/^[\x20-\x7e]{1,79}$/.test(keyword)) {
    throw new TypeError("PNG text keyword must contain 1-79 printable ASCII characters");
  }

  const encoder = new TextEncoder();
  const type = encoder.encode("tEXt");
  const data = encoder.encode(`${keyword}\0${text}`);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(type, 4);
  chunk.set(data, 8);
  const crcInput = new Uint8Array(type.length + data.length);
  crcInput.set(type);
  crcInput.set(data, type.length);
  view.setUint32(8 + data.length, crc32(crcInput));

  let offset = 8;
  let iendOffset = -1;
  while (offset + 12 <= source.length) {
    const sourceView = new DataView(source.buffer, source.byteOffset, source.byteLength);
    const length = sourceView.getUint32(offset);
    const typeText = String.fromCharCode(...source.subarray(offset + 4, offset + 8));
    if (typeText === "IEND") {
      iendOffset = offset;
      break;
    }
    offset += 12 + length;
  }
  if (iendOffset < 0) throw new TypeError("PNG is missing IEND chunk");

  const output = new Uint8Array(source.length + chunk.length);
  output.set(source.subarray(0, iendOffset));
  output.set(chunk, iendOffset);
  output.set(source.subarray(iendOffset), iendOffset + chunk.length);
  return output;
}

export function toProcessingError(error) {
  return {
    ok: false,
    type: "processing",
    message: error instanceof Error ? error.message : "Не удалось обработать изображение.",
    shortages: [],
  };
}
