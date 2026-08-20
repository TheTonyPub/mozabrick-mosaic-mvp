import assert from "node:assert/strict";
import test from "node:test";
import { performance } from "node:perf_hooks";

import {
  COLOR_NAMES,
  INVENTORY_PER_COLOR,
  MAXIMUM_TOTAL_CELLS,
  MINIMUM_PER_COLOR,
  MINIMUM_TOTAL_CELLS,
  allocateConstrained,
  calculateNaturalDemand,
  preflightGrid,
  recommendGrid,
  smoothLuminance,
  toProcessingError,
  validateCandidate,
} from "../src/mosaic-core.js";

function luminancePattern(total, mode = "gradient") {
  return Float32Array.from({ length: total }, (_, index) => {
    if (mode === "high-key") return 220 + index % 20;
    if (mode === "low-key") return 12 + index % 24;
    if (mode === "low-contrast") return 120 + index % 12;
    if (mode === "flat") return 128;
    return index % 256;
  });
}

function candidateFromCounts(width, height, counts) {
  const assignments = new Uint8Array(width * height);
  assignments.fill(0, 0, counts.black);
  assignments.fill(1, counts.black, counts.black + counts.gray);
  assignments.fill(2, counts.black + counts.gray);
  return { width, height, assignments, counts, seed: 1 };
}

test("inventory constants encode 10,000 stock and 80% minimum", () => {
  assert.equal(INVENTORY_PER_COLOR, 10_000);
  assert.equal(MINIMUM_PER_COLOR, 8_000);
  assert.equal(MINIMUM_TOTAL_CELLS, 24_000);
  assert.equal(MAXIMUM_TOTAL_CELLS, 30_000);
});

test("candidate validation accepts exact lower and upper inventory boundaries", () => {
  const lower = validateCandidate(candidateFromCounts(160, 150, { black: 8_000, gray: 8_000, white: 8_000 }));
  const upper = validateCandidate(candidateFromCounts(200, 150, { black: 10_000, gray: 10_000, white: 10_000 }));
  assert.deepEqual(lower.utilization, { black: 80, gray: 80, white: 80 });
  assert.deepEqual(upper.utilization, { black: 100, gray: 100, white: 100 });
});

test("candidate validation rejects counts outside either inventory boundary", () => {
  assert.throws(() => validateCandidate(candidateFromCounts(160, 150, { black: 7_999, gray: 8_001, white: 8_000 })), /black count/);
  assert.throws(() => validateCandidate(candidateFromCounts(200, 150, { black: 10_001, gray: 9_999, white: 10_000 })), /black count/);
});

test("grid recommendation is deterministic, feasible, and aspect-ratio aware", () => {
  for (const [width, height] of [[4_000, 3_000], [3_000, 4_000], [2_000, 2_000], [3_840, 2_160]]) {
    const first = recommendGrid(width, height);
    const second = recommendGrid(width, height);
    assert.deepEqual(first, second);
    assert.ok(Number.isInteger(first.width) && Number.isInteger(first.height));
    assert.ok(first.total >= MINIMUM_TOTAL_CELLS && first.total <= MAXIMUM_TOTAL_CELLS);
    assert.ok(Math.abs(Math.log((first.width / first.height) / (width / height))) < 0.01);
  }
});

test("grid recommendation uses larger total as a deterministic exact-ratio tie-breaker", () => {
  assert.deepEqual(recommendGrid(4, 3), { width: 200, height: 150, total: 30_000, ratioError: 0 });
});

test("preflight reports too-small grids and returns the recovery recommendation", () => {
  const recommendation = recommendGrid(4, 3);
  const result = preflightGrid({ width: 100, height: 100, recommendation });
  assert.equal(result.type, "inventory-minimum");
  assert.equal(result.deficit, 14_000);
  assert.deepEqual(result.recommendation, recommendation);
});

test("preflight reports exact per-color shortages for an oversized grid", () => {
  const recommendation = recommendGrid(4, 3);
  const result = preflightGrid({
    width: 200,
    height: 200,
    recommendation,
    demandCounts: { black: 15_000, gray: 13_000, white: 12_000 },
  });
  assert.equal(result.type, "inventory-shortage");
  assert.deepEqual(result.shortages, [
    { color: "black", required: 15_000, available: 10_000, missing: 5_000 },
    { color: "gray", required: 13_000, available: 10_000, missing: 3_000 },
    { color: "white", required: 12_000, available: 10_000, missing: 2_000 },
  ]);
});

test("preflight rejects unsafe dimensions without fabricated shortages", () => {
  const recommendation = recommendGrid(1, 1);
  for (const dimensions of [[1.5, 20_000], [-1, 30_000], [Number.MAX_SAFE_INTEGER, 2]]) {
    const result = preflightGrid({ width: dimensions[0], height: dimensions[1], recommendation });
    assert.equal(result.type, "input");
    assert.deepEqual(result.shortages, []);
  }
});

test("non-inventory processing errors never expose shortage data", () => {
  assert.deepEqual(toProcessingError(new Error("decode failed")), {
    ok: false,
    type: "processing",
    message: "decode failed",
    shortages: [],
  });
});

test("natural demand scales samples to the exact requested grid total", () => {
  const demand = calculateNaturalDemand(Float32Array.of(10, 90, 100, 200), 40_001);
  assert.equal(COLOR_NAMES.reduce((sum, color) => sum + demand[color], 0), 40_001);
});

test("allocation properties hold across representative image profiles", () => {
  const shapes = [
    [160, 150, "gradient"],
    [150, 160, "high-key"],
    [155, 155, "low-key"],
    [200, 150, "low-contrast"],
  ];

  for (const [width, height, mode] of shapes) {
    const raw = luminancePattern(width * height, mode);
    const smoothed = smoothLuminance(raw, width, height);
    const allocation = allocateConstrained(smoothed, 7);
    const candidate = validateCandidate({ width, height, ...allocation });
    assert.equal(COLOR_NAMES.reduce((sum, color) => sum + candidate.counts[color], 0), width * height);
    for (const color of COLOR_NAMES) {
      assert.ok(candidate.counts[color] >= MINIMUM_PER_COLOR);
      assert.ok(candidate.counts[color] <= INVENTORY_PER_COLOR);
    }
  }
});

test("allocation is reproducible for one seed and changes flat-image placement for another", () => {
  const luminance = luminancePattern(MINIMUM_TOTAL_CELLS, "flat");
  const first = allocateConstrained(luminance, 41);
  const repeated = allocateConstrained(luminance, 41);
  const recalculated = allocateConstrained(luminance, 42);
  assert.deepEqual(first.assignments, repeated.assignments);
  assert.notDeepEqual(first.assignments, recalculated.assignments);
  assert.deepEqual(first.counts, repeated.counts);
});

test("benchmark: 30,000-cell smoothing and allocation complete within 3 seconds", () => {
  const raw = luminancePattern(MAXIMUM_TOTAL_CELLS);
  const started = performance.now();
  const smoothed = smoothLuminance(raw, 200, 150);
  const allocation = allocateConstrained(smoothed, 2026);
  validateCandidate({ width: 200, height: 150, ...allocation });
  const elapsedMs = performance.now() - started;
  console.log(`30,000-cell core benchmark: ${elapsedMs.toFixed(1)} ms; counts=${JSON.stringify(allocation.counts)}`);
  assert.ok(elapsedMs < 3_000, `Expected <3000 ms, got ${elapsedMs.toFixed(1)} ms`);
});
