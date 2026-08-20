## Context

See `proposal.md` for motivation and `specs/mosaic-inventory/spec.md` for the observable inventory contract. Increasing the maximum mosaic from 3,000 to 30,000 cells makes naive full-resolution processing wasteful, while the independent 8,000–10,000 quota for each color means unconstrained nearest-color quantization can no longer be accepted and checked only after rendering.

The MVP remains a browser-only static application using HTML, CSS, JavaScript, and Canvas, served by nginx in Docker at `localhost:9281`. User images remain local to the browser.

## Goals / Non-Goals

**Goals:**

- Select an aspect-ratio-appropriate grid containing 24,000–30,000 cells.
- Preselect a feasible grid after image decode while allowing a manual override.
- Allocate exactly one of three colors to every cell while enforcing 8,000–10,000 assignments per color.
- Retain recognizable tone structure through smoothing and deterministic seeded dithering.
- Keep processing responsive and memory-bounded for ordinary phone and camera images.
- Make initial and recalculated results reproducible from the same source, settings, and seed.
- Report per-color inventory shortages and provide a one-action path back to a feasible grid.

**Non-Goals:**

- Selecting physical chip dimensions, exact palette RGB values, or print color management.
- Defining all accepted upload formats and file-size limits.
- Finalizing whether download metadata is embedded in one file or supplied as a companion artifact.
- Adding a backend, worker service, database, framework, or third-party image-processing dependency.

## Decisions

### Recommend and preselect an integer grid within the feasible inventory range

After image decode and orientation normalization, evaluate integer `(columns, rows)` candidates whose product is within 24,000–30,000. Choose the candidate minimizing relative aspect-ratio error, using larger cell count as the deterministic tie-breaker. Display and preselect this candidate as the recommendation so the default generation path is inventory-feasible without additional configuration.

The width and height fields remain editable. A manual override is treated as an explicit generation request, but the computed recommendation remains stored with the loaded photograph for error recovery. For a feasible selected grid, resample the source directly to that grid so later work is bounded by at most 30,000 cells.

This resolves runtime sizing without fixing one grid shape for every photo. A fixed 150×200 grid was rejected because it favors one aspect ratio and would distort landscape or square sources; silently replacing a manual value was rejected because it hides why generation failed; arbitrary cropping was rejected because crop behavior is outside this change.

### Gate generation on decoded-photo readiness

Model the upload flow with explicit `empty`, `loading`, `ready`, and `error` states. The generation button is disabled in every state except `ready`. Enter `ready` only after the browser has decoded the photograph and the application has calculated and selected its recommended grid. Selecting another file immediately leaves `ready`, preventing generation against stale image data while the replacement is decoded.

Disabling the button only through visual styling was rejected because keyboard and assistive-technology users could still activate it; use the native disabled state and expose the loading or error status textually.

### Process a compact luminance buffer

Convert resampled cells to luminance and apply a small separable smoothing pass before quantization. Keep only the compact buffers needed for luminance, working values, assignments, and rendered output. The expensive stages operate on at most 30,000 cells rather than on the original image pixels.

This keeps the browser architecture viable. Full-resolution convolution was rejected because it adds cost without increasing the physical mosaic resolution.

### Enforce quotas during ordered constrained allocation

Apply deterministic seeded, zero-mean dither to the smoothed luminance values, then sort cell indices by the perturbed values. Lower-ranked cells form the black band, middle cells the gray band, and higher-ranked cells the white band.

Choose the two band boundaries by minimizing total squared luminance error subject to all three band sizes being between 8,000 and 10,000 and summing exactly to the selected grid size. Prefix sums allow each candidate boundary score to be evaluated in constant time. The output therefore satisfies the physical inventory contract by construction instead of repairing an invalid raster afterward.

Unconstrained nearest-palette mapping was rejected because bright or dark photos can exhaust one color and underuse another. Post-hoc random recoloring was rejected because it damages important structure without optimizing a clear error function. General-purpose optimization libraries were rejected as unnecessary for an ordered three-tone problem.

### Preflight manual grids and build actionable inventory diagnostics

Validate manual width and height as positive safe integers before allocating image buffers. If their product is below 24,000, stop before rendering and explain that the grid cannot allocate the required minimum of 8,000 cells to all three colors. If the product is within 24,000–30,000, constrained allocation is mathematically feasible and proceeds normally.

If the product exceeds 30,000, calculate the unconstrained three-tone demand for the requested grid using the same luminance thresholds used by the candidate pipeline. For each color, record `required`, `available = 10,000`, and `missing = max(0, required - available)`. Do not allocate or expose an invalid final mosaic. Return a structured inventory error containing affected colors and the already stored feasible recommendation. Applying that recommendation updates both dimension controls, clears the inventory error, and makes the next generation attempt use the recommended grid.

Dimensions that are not positive safe integers, would overflow cell-count arithmetic, or exceed a defensive processing limit fail as input errors before color demand is established. Those errors must not display fabricated missing-chip counts. A single generic “not enough chips” message was rejected because it does not help the user recover; automatically discarding manual dimensions was rejected because it makes the controls misleading.

### Make recalculation seed-driven and reproducible

Store a monotonically changing candidate seed in browser state. Recalculation uses the same decoded source and grid-selection rules but a new seed for the dither field, producing a meaningfully different spatial allocation when alternatives exist. The source identity, settings, and seed completely determine the result; rerunning them reproduces the same candidate and counts.

The allocator still searches only valid quota combinations, so every recalculation remains within inventory bounds. Unseeded randomness was rejected because failures and downloaded results would be difficult to reproduce.

### Validate before exposing preview or download

Before committing a candidate to UI state, verify grid dimensions, total cells, the three 8,000–10,000 bounds, assignment sum, and computed percentages. On an inventory failure, retain no new downloadable candidate and show the structured per-color shortage plus the feasible recovery grid. On a non-inventory failure, report the underlying processing problem without shortage values. Preview and download read their counts from the validated candidate model rather than recomputing independent statistics.

This prevents stale or internally inconsistent counts. The eventual download capability may choose one composite file or companion metadata, but it must serialize the validated candidate's grid and inventory report.

### Set an MVP performance and compatibility envelope

Target completion of grid resampling, smoothing, allocation, validation, and preview rendering within 3 seconds after image decode on a contemporary desktop browser for a 30,000-cell result. Long loops should yield when needed so controls and progress feedback remain responsive. The implementation targets evergreen browsers that support Canvas 2D, typed arrays, `createImageBitmap` or equivalent image decode, Blob URLs, and client-side download.

Web Workers remain an optional follow-up if measurement shows main-thread work exceeds the target. Adding one preemptively was rejected to keep the MVP small.

## Risks / Trade-offs

- **[Risk]** Forced minimum use of every tone can reduce fidelity for strongly high-key or low-key photos. → **Mitigation:** optimize band boundaries globally, smooth before allocation, and communicate that inventory validity is a hard constraint.
- **[Risk]** Seeded dithering can create visible texture or isolated chips. → **Mitigation:** use a low-amplitude, spatially distributed field and test representative portraits, landscapes, and low-contrast images.
- **[Risk]** Aspect-ratio matching within an integer cell range can still leave a small shape error. → **Mitigation:** expose grid dimensions and minimize relative error deterministically without cropping.
- **[Risk]** A user-entered oversized grid can be expensive to analyze only to discover a shortage. → **Mitigation:** preflight arithmetic first, impose a defensive processing ceiling, and never allocate final mosaic buffers for a grid already known to exceed total stock.
- **[Risk]** Natural per-color demand for an oversized grid may differ from the final constrained allocation that would have been used with unlimited stock. → **Mitigation:** label values as demand for the requested grid, use one documented threshold pipeline, and calculate shortage consistently as demand minus available stock.
- **[Risk]** Sorting and boundary search may block slower devices. → **Mitigation:** cap processing at 30,000 cells, use typed arrays and prefix sums, measure against the 3-second target, and add a worker only if profiling justifies it.
- **[Risk]** A browser or malformed image can fail during decode. → **Mitigation:** validate input before processing, catch decode/allocation failures, clear or preserve UI state explicitly, and never expose an invalid candidate for download.
- **[Trade-off]** Recalculation changes spatial dither but may retain the same color totals because the optimal quota triple is stable. → Counts need not differ; visual cell placement must differ when a valid alternative exists.

## Migration Plan

1. Replace all inventory constants and derived validation thresholds with 10,000 maximum and 8,000 minimum per color.
2. Add decoded-photo readiness state, automatic grid recommendation, preselection, and manual grid controls.
3. Update constrained allocation for 24,000–30,000 cells and add structured shortage diagnostics for infeasible overrides.
4. Update preview and download-facing inventory reports to use the validated candidate model.
5. Run unit, property, representative-image, browser, accessibility, and Docker smoke tests before release.
6. Roll back by restoring the previous artifact/build if the new allocator fails validation or the measured performance envelope; no persisted user data requires migration.
