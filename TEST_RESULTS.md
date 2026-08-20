# MVP verification results

Verification date: 2026-08-20

## Automated tests

- Command: `npm test`
- Result: 17 passed, 0 failed.
- Latest 30,000-cell core benchmark: 23.6 ms on the local Node.js runtime.
- Benchmark allocation: 10,000 black, 10,000 gray, 10,000 white.
- Coverage includes inventory boundaries, representative image profiles, grid recommendations, shortage arithmetic, safe-integer checks, deterministic seeds, three-color pixel output, initial disabled controls, download metadata, and PNG metadata embedding.

## Browser acceptance flow

- Initial state: Generate, Recalculate, and Download were disabled.
- Local fixture: `/private/tmp/mosaic-fixture.png` (6 × 4 source pixels); no personal or external image was used.
- Automatic recommendation: 210 × 140, 29,400 cells.
- Manual 240 × 160 attempt reported:
  - black: required 11,126; available 10,000; missing 1,126;
  - gray: required 15,370; available 10,000; missing 5,370;
  - white: required 11,904; available 10,000; missing 1,904.
- Recovery action restored the 210 × 140 recommendation.
- Initial valid candidate: 9,800 black, 10,000 gray, 9,600 white.
- Recalculated variant 2: 9,817 black, 10,000 gray, 9,583 white.
- Observed browser flow time for recommendation recovery, processing, validation, and preview was 2,881 ms, including a fixed 1,200 ms observation wait.
- Download action completed with the UI status “Скачан PNG со встроенной ведомостью фишек”; binary tests independently verify the `MosaicInventory` PNG metadata chunk.
- Browser console: no warnings or errors during the verified flow.

## Docker smoke test

- Image: `mozabrick-mosaic-mvp`
- Image digest after final rebuild: `sha256:43c0751e03118be69d8891ca3947fa753fc6ad7be6908f36005cdcf4f9633364`
- Container: `mozabrick-mosaic-mvp-test`
- Published URL: `http://localhost:9281`
- `/healthz`: HTTP 200 with body `ok`.
- Docker health status: `healthy`.

## Local-image privacy check

nginx access logs for the full upload, invalid-grid, recovery, generation, recalculation, and download flow contain only GET requests for `/`, `/styles.css`, `/src/app.js`, and `/src/mosaic-core.js`, plus container health checks. No POST, PUT, PATCH, request containing the fixture filename, or image-content upload was observed.
