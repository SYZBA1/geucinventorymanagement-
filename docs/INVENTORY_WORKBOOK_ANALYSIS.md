# Inventory Workbook Analysis

## Source

`files/GEUC_INVENTORY_SOUND_AND_MUSIC_DEPT_AUTOMATED (2).xlsx`

## Workbook Structure

The workbook has seven worksheets:

- `List`
- `Catagories`
- `Subcatagories`
- `Type`
- `Acquisition Type`
- `Condition`
- `Inventory`

## Reference Data

- 6 categories.
- 28 subcategory rows.
- Category codes:
  - 1 Mixer
  - 2 Speakers
  - 3 Microphone
  - 4 Musical Instrument
  - 5 Electronics
  - 6 Miscellaneous

## Inventory Data

- 34 non-empty inventory rows.
- 34 item names and 34 legacy item codes.
- Category totals: Mixer 4; Speakers 12; Microphone 6; Musical Instrument 9; Electronics 2; Miscellaneous 1.
- Type values: Individual 19; Bulk 8; `1` 7.
- Acquisition type values: Gift 4; 30 blank.
- 29 quantity values populated.
- 2 giver values, 5 descriptions, 4 acquisition dates, 2 years-of-service values, 4 conditions and 0 current values populated.
- One location value populated.

## Data Quality Findings

- `Inventory` maximum row is 381 due formatting/blank rows; 34 rows contain source data.
- Repeated legacy codes occur:
  - `GEUC/001/02/001/18` — 2 rows
  - `GEUC/002/01/001/18` — 3 rows
  - `GEUC/002/01/002/18` — 3 rows
  - `GEUC/003/01/001-002/18` — 2 rows
- Type `1` likely represents a malformed or alternate mapping and cannot be assumed to mean a canonical type.
- Quantities include expressions (`1 pair(2)`, `2 pair(4)`, `1 set 2 pair`) requiring policy/owner interpretation.
- Sheet and column spellings contain legacy errors (`Catagories`, `Subcatagories`, `Analg Mixer`, `Condonswer`, `Micraphone`, `Saxphone`, `Stablizer`) and should be preserved initially and corrected only through reviewed canonical mappings.
- Date formats and calendars are mixed/unclear.
- Current value is entirely blank.
- Acquisition, giver, location, description and condition are sparse.
- `Acquisition Type` reference has Purchase, Gift, Donation; workbook has only Gift populated.

## Migration Principle

Preserve source rows and source values. Normalize into a staging model, report ambiguities and duplicates, require review and approval, then import production records with source references.
