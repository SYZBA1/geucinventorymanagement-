# Excel Migration and Verification Plan

## Source

`GEUC_INVENTORY_SOUND_AND_MUSIC_DEPT_AUTOMATED (2).xlsx`

## Principles

- Preserve all 34 non-empty source rows and source workbook metadata.
- Do not silently discard formatted/blank rows or source information.
- Duplicate legacy codes are reported, not assumed to be duplicates of identity.
- Missing fields remain missing/unknown.
- Ambiguous quantities and dates require review.

## Staging

1. Read worksheets and row values without destructive normalization.
2. Create migration batch and source-row records.
3. Map reference categories/subcategories and acquisition/condition values.
4. Preserve legacy code and source sheet/row.
5. Identify duplicate code values and repeated/ambiguous codes.
6. Parse only unambiguous quantities; preserve original text for all quantity expressions.
7. Flag dates requiring calendar/source verification.
8. Generate review report of warnings, errors and proposed mappings.

## Quantity Review

- `Individual`, `Bulk`, numeric 1/2 and package text remain source metadata.
- Numeric 1/2 legacy Type requires mapping only after source-owner review.
- Package expressions are staged as package quantity/unit text.
- Pieces-per-package is not inferred.

## Code Review

- Assign internal IDs independently of workbook codes.
- Preserve workbook codes as source/legacy codes.
- Report duplicates; do not impose global uniqueness on legacy code strings.
- Generate proposed active codes only after format approval.

## Import

- Require reviewed batch approval.
- Transactionally create inventory records and source references.
- Report successes and failures.
- Repeatable imports require batch/idempotency keys.
- Final import is logged and auditable.

## Verification

Reconcile source-row count, target-row count, unmapped values, duplicate codes, quantities and source references. Management verifies ambiguous quantities, dates and code mappings before finalization.
