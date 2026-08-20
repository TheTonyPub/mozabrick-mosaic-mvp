## Why

The available physical inventory has increased from 1,000 to 10,000 chips for each of the three supported colors. The planning contract must use the new limits so generated mosaics are large enough to consume at least 80% of every color without exceeding the available stock.

## Goals

- Define 10,000 black, 10,000 white, and 10,000 gray chips as the available inventory.
- Require every valid mosaic to use 8,000–10,000 chips of each color.
- Keep chip usage visible and verifiable in preview and downloaded output.
- Recommend a feasible grid for the uploaded photo and let the user override it.
- Make inventory-related generation failures actionable by showing per-color shortages and a feasible replacement grid.
- Prevent generation until a photograph has been loaded successfully.

## Non-goals

- Changing the supported three-color palette.
- Choosing physical chip dimensions or introducing image cropping.
- Adding a backend, persistence, image uploads, analytics, or external processing.
- Changing the upload, recalculation, or download workflow beyond the inventory values they expose and enforce.

## Assumptions

- The existing 80% minimum-utilization rule remains unchanged and applies independently to every color.
- A valid mosaic therefore contains between 24,000 and 30,000 cells in total.
- Image processing remains local in the browser, and the Dockerized site remains available at `http://localhost:9281`.

## Open Questions

- Exact RGB or print values, recalculation controls, accepted upload limits, and downloadable guide format remain deferred to their respective MVP specifications.

## What Changes

- Replace the per-color inventory ceiling of 1,000 with 10,000 for black, white, and gray.
- Replace the per-color 80% floor of 800 with 8,000.
- Expand the valid total mosaic size from 2,400–3,000 cells to 24,000–30,000 cells.
- Require preview counts and utilization percentages to be calculated against the new 10,000-chip inventory.
- Require constrained allocation and validation to enforce the new lower and upper bounds.
- Recommend an aspect-ratio-appropriate grid that fits the available inventory after a photo is loaded, while allowing manual grid dimensions.
- Keep generation disabled until a photo is loaded successfully.
- When a requested grid cannot be generated with the available stock, report required, available, and missing chips per affected color and offer a feasible recommended grid for retry.

## Capabilities

### New Capabilities

- `mosaic-inventory`: Defines physical chip inventory, valid per-color allocation bounds, grid recommendation and override behavior, generation readiness, shortage diagnostics, and user-visible inventory reporting.

### Modified Capabilities

None. The project has no existing main capability specifications; this change introduces the inventory contract as a new capability.

## Impact

- Affects mosaic grid controls and recommendation, generation-button state, constrained three-color quantization, failure diagnostics, result validation, preview statistics, downloadable output metadata, and related automated tests.
- Increases browser-side processing and rendering volume by roughly an order of magnitude compared with the former maximum, so the design must avoid full-resolution work and unnecessary buffers.
- Does not change external APIs or add dependencies, a backend, or network transmission of user images.
- Preserves the static Docker/nginx deployment and `localhost:9281` workflow.
