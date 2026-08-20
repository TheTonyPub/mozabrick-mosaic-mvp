## Purpose

Defines the physical three-color chip inventory and the observable rules that make every generated mosaic verifiably buildable from the available stock.

## ADDED Requirements

### Requirement: Per-color inventory is fixed
The system SHALL treat the available inventory as exactly 10,000 black chips, 10,000 white chips, and 10,000 gray chips.

#### Scenario: Inventory is shown before or after generation
- **WHEN** the interface displays the available inventory
- **THEN** it shows 10,000 chips for each of black, white, and gray

### Requirement: Generation requires a loaded photograph
The system SHALL keep the generation action disabled until a photograph has been selected and decoded successfully.

#### Scenario: No photograph has been selected
- **WHEN** the page is opened and no photograph has been selected
- **THEN** the generation action is disabled

#### Scenario: Photograph cannot be loaded
- **WHEN** the selected file is unsupported or cannot be decoded as a photograph
- **THEN** the generation action remains disabled
- **AND** the system reports an actionable upload error

#### Scenario: Photograph is ready
- **WHEN** the selected photograph has been decoded successfully
- **THEN** the system calculates and selects a recommended grid
- **AND** the generation action becomes enabled

### Requirement: Generated allocation respects both inventory bounds
The system MUST produce a valid mosaic only when each supported color is assigned at least 8,000 cells and no more than 10,000 cells. Visual-quality optimization SHALL NOT override these hard bounds.

#### Scenario: Allocation satisfies the 80% floor
- **WHEN** mosaic generation completes successfully
- **THEN** each of black, white, and gray is assigned at least 8,000 cells

#### Scenario: Allocation does not exceed stock
- **WHEN** mosaic generation completes successfully
- **THEN** no supported color is assigned more than 10,000 cells

#### Scenario: Visual optimization cannot produce a valid allocation
- **WHEN** a candidate produced by smoothing, quantization, or dithering violates a per-color bound
- **THEN** the system SHALL NOT present that candidate as a valid result
- **AND** the system either finds a valid constrained allocation or reports the inventory failure as defined below

### Requirement: System recommends an inventory-feasible grid
After a photograph is loaded, the system SHALL recommend integer grid dimensions whose total cell count is between 24,000 and 30,000 inclusive and whose aspect ratio is as close to the photograph as integer dimensions permit. The recommended grid SHALL be selected by default and SHALL be feasible for constrained allocation of 8,000–10,000 chips of every color.

#### Scenario: Recommendation after photograph upload
- **WHEN** a photograph is decoded successfully
- **THEN** the system displays and selects a recommended `width × height` grid
- **AND** the recommended grid contains between 24,000 and 30,000 cells inclusive
- **AND** generation with that grid can satisfy the inventory bounds without further user configuration

#### Scenario: User accepts the recommendation
- **WHEN** the user generates without changing the recommended grid
- **THEN** the system uses the displayed recommended dimensions

#### Scenario: User overrides the recommendation
- **WHEN** the user enters different positive integer grid dimensions
- **THEN** the system uses those dimensions for the generation attempt
- **AND** the recommended grid remains available for recovery if the attempt is not inventory-feasible

#### Scenario: Allocation totals match grid size
- **WHEN** generation completes successfully
- **THEN** the sum of black, white, and gray cell counts exactly equals the number of cells in the selected grid

### Requirement: Inventory failures report shortages and a feasible recovery grid
When generation cannot satisfy inventory limits for the selected grid, the system SHALL report the failure without presenting an invalid mosaic. For every color whose calculated demand exceeds stock, it SHALL show required chips, 10,000 available chips, and missing chips calculated as `required − 10,000`. It SHALL also present a concrete recommended `width × height` grid that fits the inventory and can be applied for retry.

#### Scenario: Selected grid requires more chips than available
- **WHEN** generation calculates demand greater than 10,000 for one or more colors
- **THEN** the error identifies every affected color
- **AND** for each affected color it shows the required, available, and missing chip counts
- **AND** it offers the current photograph's feasible recommended grid

#### Scenario: Selected grid is too small for minimum utilization
- **WHEN** the selected grid cannot allocate at least 8,000 cells to every color
- **THEN** the error explains that the grid is too small for the 80% minimum-utilization rule
- **AND** it offers the current photograph's feasible recommended grid

#### Scenario: User applies the recovery grid
- **WHEN** the user accepts the recommended grid from an inventory error
- **THEN** the system replaces the selected dimensions with that grid
- **AND** allows generation to be retried without further grid configuration

#### Scenario: Failure is unrelated to inventory
- **WHEN** generation fails for a reason that does not establish per-color chip demand
- **THEN** the system reports the actual processing error
- **AND** it SHALL NOT fabricate missing-chip counts

### Requirement: Preview reports verifiable utilization
The preview SHALL display the exact used-chip count and utilization percentage for black, white, and gray, calculated against 10,000 available chips per color.

#### Scenario: Preview statistics are calculated
- **WHEN** a valid mosaic preview is displayed
- **THEN** each color shows its exact assigned cell count
- **AND** each utilization percentage equals `assigned cells / 10,000 × 100`

#### Scenario: Preview is unavailable after an upload error
- **WHEN** an uploaded file is unsupported, unreadable, or fails before generation
- **THEN** the system SHALL NOT display fabricated chip counts or a stale result as the new preview
- **AND** the system reports an actionable error

### Requirement: Recalculation preserves inventory validity
Every recalculated candidate SHALL satisfy the same grid, lower-bound, upper-bound, and reporting requirements as the initial candidate.

#### Scenario: User requests recalculation
- **WHEN** the user activates recalculation for a successfully uploaded image
- **THEN** the resulting candidate uses 8,000–10,000 cells of every color
- **AND** its three counts sum to its displayed grid cell count
- **AND** its preview statistics are refreshed for that candidate

### Requirement: Download carries inventory information
The downloaded mosaic result SHALL include the selected grid dimensions plus exact black, white, and gray chip counts and utilization percentages. The file format and whether this information is embedded or supplied in a companion artifact are deferred to the mosaic-download capability, but the information itself MUST be present and correspond to the downloaded candidate.

#### Scenario: User downloads the current result
- **WHEN** the user downloads a valid mosaic candidate
- **THEN** the downloaded result identifies its grid dimensions
- **AND** it includes the same per-color counts and percentages shown for that candidate in the preview

#### Scenario: No valid result exists
- **WHEN** generation has not completed successfully or the current result is invalid
- **THEN** the download action is unavailable
