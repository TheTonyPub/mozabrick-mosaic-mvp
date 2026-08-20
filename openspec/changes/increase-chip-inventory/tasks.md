## 1. Testable Inventory Core

- [x] 1.1 Add shared inventory constants for 10,000 available and 8,000 minimum chips per black, white, and gray color, with derived 24,000–30,000 total-cell bounds.
- [x] 1.2 Implement deterministic grid recommendation that returns integer dimensions within 24,000–30,000 cells, minimizes source aspect-ratio error, and is stored for default selection and recovery.
- [x] 1.3 Implement manual-grid preflight and structured diagnostics containing per-color required, available, and missing chip counts plus the stored recovery grid.
- [x] 1.4 Implement compact luminance resampling and smoothing over no more than the selected 30,000 cells for feasible final candidates.
- [x] 1.5 Implement seeded dithering plus ordered constrained allocation that assigns every feasible-grid cell once and keeps every color within 8,000–10,000 assignments.
- [x] 1.6 Implement candidate validation and utilization calculation from the shared inventory constants.

## 2. Core Algorithm Verification

- [x] 2.1 Add unit tests for boundary allocations at exactly 8,000 and 10,000 chips per color and rejection outside either bound.
- [x] 2.2 Add property tests confirming that counts sum to grid size and remain within bounds across portrait, landscape, square, high-key, low-key, and low-contrast inputs.
- [x] 2.3 Add recommendation tests for the 24,000–30,000 cell range, integer dimensions, deterministic tie-breaking, automatic selection, and representative aspect ratios.
- [x] 2.4 Add preflight tests for too-small grids, oversized grids, safe-integer validation, exact shortage arithmetic, affected-color reporting, and recovery-grid application.
- [x] 2.5 Add tests proving non-inventory failures never expose fabricated missing-chip counts.
- [x] 2.6 Add determinism tests proving identical source/settings/seed reproduce the same assignment and different recalculation seeds change placement when a valid alternative exists.
- [x] 2.7 Benchmark a 30,000-cell pipeline and record whether processing and preview rendering meet the 3-second desktop-browser target.

## 3. Upload, Grid, Preview, and Recalculation Integration

- [x] 3.1 Implement `empty`, `loading`, `ready`, and `error` photo states and keep the native generation button disabled until decode and recommendation complete successfully.
- [x] 3.2 Display editable width and height controls prefilled with the recommended grid while retaining that recommendation after manual overrides.
- [x] 3.3 Wire successful browser-local image decode and generation to grid preflight, constrained allocation, validation, and preview rendering without transmitting image data.
- [x] 3.4 Display selected grid dimensions plus exact counts and percentages against 10,000 for black, white, and gray.
- [x] 3.5 Render inventory errors with required, available, and missing counts for every affected color and an action that applies the recommended recovery grid.
- [x] 3.6 Wire recalculation to advance the candidate seed, render the new validated assignment, and refresh all displayed statistics.
- [x] 3.7 Handle unsupported, unreadable, invalid-grid, and non-inventory processing failures without exposing fabricated counts, a stale preview as the new result, or an invalid download action.

## 4. Download Integration

- [x] 4.1 Generate the browser-side downloadable result from the currently validated candidate only.
- [x] 4.2 Include or accompany the downloaded mosaic with its grid dimensions, exact per-color counts, and utilization percentages matching the preview.
- [x] 4.3 Add automated download tests for metadata/count equality, correct dimensions, exactly three mosaic colors, and disabled download when no valid candidate exists.

## 5. Docker and Acceptance Verification

- [x] 5.1 Package the static application in the nginx-based Docker image without adding a backend or runtime application dependency.
- [x] 5.2 Build the Docker image, run one container publishing host port 9281, and smoke-test the site at `http://localhost:9281`.
- [x] 5.3 Run an end-to-end browser test covering disabled generation before upload, automatic grid recommendation, manual invalid-grid shortage diagnostics, recovery-grid application, valid 8,000–10,000 counts per color, preview statistics, recalculation, and download.
- [x] 5.4 Verify through browser network inspection that uploaded image content is never transmitted and document the final test, benchmark, chip-count, and Docker smoke-test results.
