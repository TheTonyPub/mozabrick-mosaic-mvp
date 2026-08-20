import {
  COLOR_NAMES,
  INVENTORY_PER_COLOR,
  MAXIMUM_ANALYSIS_CELLS,
  MAXIMUM_TOTAL_CELLS,
  PALETTE,
  addPngTextChunk,
  allocateConstrained,
  calculateNaturalDemand,
  createDownloadMetadata,
  createRgbaPixels,
  preflightGrid,
  recommendGrid,
  smoothLuminance,
  toProcessingError,
  validateCandidate,
} from "./mosaic-core.js";

const elements = {
  photoInput: document.querySelector("#photoInput"),
  photoStatus: document.querySelector("#photoStatus"),
  gridFieldset: document.querySelector("#gridFieldset"),
  gridWidth: document.querySelector("#gridWidth"),
  gridHeight: document.querySelector("#gridHeight"),
  gridRecommendation: document.querySelector("#gridRecommendation"),
  errorPanel: document.querySelector("#errorPanel"),
  generateButton: document.querySelector("#generateButton"),
  recalculateButton: document.querySelector("#recalculateButton"),
  downloadButton: document.querySelector("#downloadButton"),
  previewEmpty: document.querySelector("#previewEmpty"),
  previewFrame: document.querySelector("#previewFrame"),
  canvas: document.querySelector("#mosaicCanvas"),
  inventoryStats: document.querySelector("#inventoryStats"),
  gridStat: document.querySelector("#gridStat"),
  totalStat: document.querySelector("#totalStat"),
  seedBadge: document.querySelector("#seedBadge"),
};

const state = {
  photoState: "empty",
  image: null,
  imageName: "mosaic",
  recommendation: null,
  candidate: null,
  seed: 1,
};

function formatNumber(value) {
  return Number(value).toLocaleString("ru-RU");
}

function setPhotoState(photoState, message) {
  state.photoState = photoState;
  elements.photoStatus.textContent = message;
  const ready = photoState === "ready";
  elements.generateButton.disabled = !ready;
  elements.gridFieldset.disabled = !ready;
}

function clearResult() {
  state.candidate = null;
  elements.recalculateButton.disabled = true;
  elements.downloadButton.disabled = true;
  elements.previewEmpty.hidden = false;
  elements.previewFrame.hidden = true;
  elements.inventoryStats.hidden = true;
  elements.seedBadge.hidden = true;
}

function clearError() {
  elements.errorPanel.replaceChildren();
  elements.errorPanel.hidden = true;
}

function showSimpleError(message) {
  clearError();
  const strong = document.createElement("strong");
  strong.textContent = "Не удалось выполнить действие";
  const detail = document.createElement("div");
  detail.textContent = message;
  elements.errorPanel.append(strong, detail);
  elements.errorPanel.hidden = false;
}

function applyRecommendation() {
  if (!state.recommendation) return;
  elements.gridWidth.value = state.recommendation.width;
  elements.gridHeight.value = state.recommendation.height;
  clearError();
  elements.generateButton.focus();
}

function showGridError(result) {
  clearError();
  const title = document.createElement("strong");
  title.textContent = result.type === "inventory-shortage"
    ? "Не хватает фишек для выбранной сетки"
    : "Сетка не подходит";
  const message = document.createElement("div");
  message.textContent = result.message;
  elements.errorPanel.append(title, message);

  if (result.shortages?.length) {
    const list = document.createElement("ul");
    for (const shortage of result.shortages) {
      const item = document.createElement("li");
      const label = { black: "чёрных", gray: "серых", white: "белых" }[shortage.color];
      item.textContent = `${label}: требуется ${formatNumber(shortage.required)}, доступно ${formatNumber(shortage.available)}, не хватает ${formatNumber(shortage.missing)}`;
      list.append(item);
    }
    elements.errorPanel.append(list);
  }

  if (result.recommendation) {
    const hint = document.createElement("div");
    hint.textContent = `Рекомендуемая сетка: ${result.recommendation.width} × ${result.recommendation.height} (${formatNumber(result.recommendation.total)} фишек).`;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Применить рекомендуемую сетку";
    button.addEventListener("click", applyRecommendation);
    elements.errorPanel.append(hint, button);
  }

  elements.errorPanel.hidden = false;
}

async function decodePhoto(file) {
  if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
    throw new Error("Поддерживаются только PNG, JPEG и WebP.");
  }

  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      return createImageBitmap(file);
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function imageDimensions(image) {
  return {
    width: image.naturalWidth || image.width,
    height: image.naturalHeight || image.height,
  };
}

function resampleToLuminance(image, width, height) {
  if (width * height > MAXIMUM_ANALYSIS_CELLS) {
    throw new RangeError("Сетка превышает безопасный предел обработки.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D недоступен в этом браузере.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  const rgba = context.getImageData(0, 0, width, height).data;
  const luminance = new Float32Array(width * height);
  for (let index = 0; index < luminance.length; index += 1) {
    const offset = index * 4;
    const alpha = rgba[offset + 3] / 255;
    const red = rgba[offset] * alpha + 255 * (1 - alpha);
    const green = rgba[offset + 1] * alpha + 255 * (1 - alpha);
    const blue = rgba[offset + 2] * alpha + 255 * (1 - alpha);
    luminance[index] = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }
  return luminance;
}

function selectedDimensions() {
  return {
    width: Number(elements.gridWidth.value),
    height: Number(elements.gridHeight.value),
  };
}

function demandForOversizedGrid(total) {
  const sample = resampleToLuminance(
    state.image,
    state.recommendation.width,
    state.recommendation.height,
  );
  return calculateNaturalDemand(sample, total);
}

function runPreflight(width, height) {
  let demandCounts = null;
  const total = width * height;
  if (Number.isSafeInteger(total) && total > MAXIMUM_TOTAL_CELLS && total <= MAXIMUM_ANALYSIS_CELLS) {
    demandCounts = demandForOversizedGrid(total);
  }
  return preflightGrid({ width, height, recommendation: state.recommendation, demandCounts });
}

function renderCandidate(candidate) {
  elements.canvas.width = candidate.width;
  elements.canvas.height = candidate.height;
  const context = elements.canvas.getContext("2d");
  const imageData = new ImageData(createRgbaPixels(candidate.assignments), candidate.width, candidate.height);
  context.putImageData(imageData, 0, 0);

  for (const color of COLOR_NAMES) {
    document.querySelector(`[data-count="${color}"]`).textContent = formatNumber(candidate.counts[color]);
    document.querySelector(`[data-percent="${color}"]`).textContent = `${candidate.utilization[color].toFixed(1)}% из 10 000`;
  }
  elements.gridStat.textContent = `${candidate.width} × ${candidate.height}`;
  elements.totalStat.textContent = `${formatNumber(candidate.total)} фишек`;
  elements.seedBadge.textContent = `Вариант ${candidate.seed}`;
  elements.seedBadge.hidden = false;
  elements.previewEmpty.hidden = true;
  elements.previewFrame.hidden = false;
  elements.inventoryStats.hidden = false;
  elements.recalculateButton.disabled = false;
  elements.downloadButton.disabled = false;
}

async function generateMosaic({ advanceSeed = false } = {}) {
  if (state.photoState !== "ready" || !state.image) return;
  clearError();
  clearResult();
  if (advanceSeed) state.seed += 1;

  const { width, height } = selectedDimensions();
  elements.generateButton.disabled = true;
  elements.photoStatus.textContent = "Проверяем сетку и строим мозаику…";

  try {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const preflight = runPreflight(width, height);
    if (!preflight.ok) {
      showGridError(preflight);
      elements.photoStatus.textContent = "Выберите предложенную сетку или скорректируйте размеры";
      return;
    }

    const raw = resampleToLuminance(state.image, width, height);
    const smoothed = smoothLuminance(raw, width, height);
    const allocation = allocateConstrained(smoothed, state.seed);
    const candidate = validateCandidate({ width, height, ...allocation });
    state.candidate = candidate;
    renderCandidate(candidate);
    elements.photoStatus.textContent = `Готово: ${formatNumber(candidate.total)} фишек`;
  } catch (error) {
    const failure = toProcessingError(error);
    showSimpleError(failure.message);
    elements.photoStatus.textContent = "Ошибка обработки фотографии";
  } finally {
    elements.generateButton.disabled = state.photoState !== "ready";
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function canvasBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Не удалось создать PNG.")), "image/png");
  });
}

async function downloadResult() {
  if (!state.candidate) return;
  try {
    const metadata = createDownloadMetadata(state.candidate);
    const stem = `${state.imageName}-${state.candidate.width}x${state.candidate.height}-v${state.candidate.seed}`;
    const png = await canvasBlob(elements.canvas);
    const pngWithMetadata = addPngTextChunk(
      new Uint8Array(await png.arrayBuffer()),
      "MosaicInventory",
      JSON.stringify(metadata),
    );
    downloadBlob(new Blob([pngWithMetadata], { type: "image/png" }), `${stem}.png`);
    elements.photoStatus.textContent = "Скачан PNG со встроенной ведомостью фишек";
  } catch (error) {
    showSimpleError(toProcessingError(error).message);
  }
}

elements.photoInput.addEventListener("change", async () => {
  const file = elements.photoInput.files?.[0];
  clearError();
  clearResult();
  if (state.image?.close) state.image.close();
  state.image = null;
  state.recommendation = null;
  elements.gridWidth.value = "";
  elements.gridHeight.value = "";
  elements.gridRecommendation.textContent = "";

  if (!file) {
    setPhotoState("empty", "Фотография ещё не выбрана");
    return;
  }

  setPhotoState("loading", "Загружаем фотографию локально…");
  try {
    state.image = await decodePhoto(file);
    const dimensions = imageDimensions(state.image);
    state.recommendation = recommendGrid(dimensions.width, dimensions.height);
    state.imageName = (file.name.replace(/\.[^.]+$/, "") || "mosaic").replace(/[^a-zа-яё0-9_-]+/gi, "-");
    state.seed = 1;
    elements.gridWidth.value = state.recommendation.width;
    elements.gridHeight.value = state.recommendation.height;
    elements.gridRecommendation.textContent = `Рекомендуем ${state.recommendation.width} × ${state.recommendation.height} — ${formatNumber(state.recommendation.total)} фишек`;
    setPhotoState("ready", `${file.name}: ${dimensions.width} × ${dimensions.height}px`);
  } catch (error) {
    state.image = null;
    showSimpleError(error instanceof Error ? error.message : "Не удалось прочитать фотографию.");
    setPhotoState("error", "Фотография не загружена");
  }
});

elements.generateButton.addEventListener("click", () => generateMosaic());
elements.recalculateButton.addEventListener("click", () => generateMosaic({ advanceSeed: true }));
elements.downloadButton.addEventListener("click", downloadResult);

for (const input of [elements.gridWidth, elements.gridHeight]) {
  input.addEventListener("input", () => {
    clearError();
    clearResult();
  });
}

setPhotoState("empty", "Фотография ещё не выбрана");
