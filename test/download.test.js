import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  PALETTE,
  addPngTextChunk,
  createDownloadMetadata,
  createRgbaPixels,
  validateCandidate,
} from "../src/mosaic-core.js";

function lowerBoundaryCandidate() {
  const width = 160;
  const height = 150;
  const assignments = new Uint8Array(width * height);
  assignments.fill(1, 8_000, 16_000);
  assignments.fill(2, 16_000);
  return validateCandidate({
    width,
    height,
    assignments,
    counts: { black: 8_000, gray: 8_000, white: 8_000 },
    seed: 17,
  });
}

test("download metadata matches the validated preview candidate", () => {
  const candidate = lowerBoundaryCandidate();
  const metadata = createDownloadMetadata(candidate);
  assert.deepEqual(metadata.grid, { width: 160, height: 150, total: 24_000 });
  assert.deepEqual(metadata.colors, {
    black: { count: 8_000, utilizationPercent: 80 },
    gray: { count: 8_000, utilizationPercent: 80 },
    white: { count: 8_000, utilizationPercent: 80 },
  });
  assert.equal(metadata.seed, 17);
});

test("download mosaic pixel buffer uses exactly the supported three colors", () => {
  const candidate = lowerBoundaryCandidate();
  const pixels = createRgbaPixels(candidate.assignments);
  const observed = new Set();
  for (let index = 0; index < pixels.length; index += 4) {
    observed.add(`${pixels[index]},${pixels[index + 1]},${pixels[index + 2]},${pixels[index + 3]}`);
  }
  const expected = new Set(PALETTE.map(({ rgb }) => `${rgb[0]},${rgb[1]},${rgb[2]},255`));
  assert.deepEqual(observed, expected);
});

test("PNG download embeds the inventory metadata before IEND", () => {
  const minimalPng = Uint8Array.from([
    137, 80, 78, 71, 13, 10, 26, 10,
    0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]);
  const text = JSON.stringify(createDownloadMetadata(lowerBoundaryCandidate()));
  const output = addPngTextChunk(minimalPng, "MosaicInventory", text);
  const decoded = new TextDecoder().decode(output);
  assert.match(decoded, /tEXtMosaicInventory\0/);
  assert.match(decoded, /"black":\{"count":8000/);
  assert.ok(decoded.indexOf("tEXt") < decoded.indexOf("IEND"));
});

test("initial document disables generation, recalculation, and download", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="generateButton"[^>]*disabled/);
  assert.match(html, /id="recalculateButton"[^>]*disabled/);
  assert.match(html, /id="downloadButton"[^>]*disabled/);
  assert.match(html, /accept="image\/png,image\/jpeg,image\/webp"/);
});
