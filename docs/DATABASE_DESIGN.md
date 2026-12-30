# Proposed Database Design

## 1. Core Identity and RBAC

- `users(id, email, name, status, timestamps)`
- `local_credentials(user_id, password_hash, password_updated_at)`
- `external_identities(id, user_id, provider, provider_subject, email, status, timestamps)`
- `invites(id, email, invited_role, status, expires_at)`
- `roles(id, code, name, description)`
- `permissions(id, code, description)`
- `role_permissions(role_id, permission_id)`
- `user_roles(user_id, role_id, department_id nullable)`

Department-scoped role assignments may be represented through `user_roles.department_id`; global assignments use null.

## 2. Organization

- `departments(id, code, name, parent_id nullable, status)`
- `organizational_positions(id, department_id, position_type/code, active, start_at nullable, end_at nullable)`
- `position_assignments(id, position_id, user_id, active, start_at, end_at nullable)`
- `locations(id, department_id nullable, code, name, parent_id nullable)`

## 3. Catalog

- `categories(id, code, name, status)`
- `subcategories(id, category_id, code, name, status)`
- `units(id, code, name)`
- `conditions(id, code, name)` (Excellent, Good, Needs Repair, Damaged, plus system-specific canonical values)

## 4. Inventory

An item/product/catalog identity should be separate from stock instances:

- `inventory_items(id, name, category_id, subcategory_id, tracking_type, quantity_mode, department_id, default_location_id, unit_id nullable, pieces_per_package nullable, original_quantity_description nullable, description, status, timestamps)`
- `individual_assets(id, inventory_item_id, asset_code, legacy_code, serial_number nullable, location_id nullable, custodian_user_id nullable, condition_id, status)`
- `bulk_stocks(id, inventory_item_id, quantity, reserved_quantity, unit_id, location_id nullable, condition_id nullable, status)`
- `inventory_item_source_refs(id, inventory_item_id, source_workbook, source_sheet, source_row, legacy_code)`

This prevents a bulk quantity from being represented as an individual asset.

## 4A. Quantity and Units

- `quantity_units(id, code, name_en, name_am nullable, unit_kind, pieces_per_unit nullable)`
- `inventory_item_quantities(id, inventory_item_id, quantity, quantity_unit_id, pieces_per_package nullable, original_description)`

Package quantities remain package counts unless confirmed pieces-per-package conversion exists. Individual-piece quantities use a piece unit.

## 4B. Inventory Codes

- `inventory_items.current_inventory_code` (unique active code)
- `inventory_code_history(id, inventory_item_id, old_code, new_code nullable, changed_at, changed_by, reason, source/audit_id)`

The unique active-code constraint applies to current codes, not historical codes. Old codes are searchable by source-reference/code-history and map to the immutable inventory record.

## 4C. Localized Labels

- `translations(entity_type, entity_id, field, locale, text)`

English and Amharic labels are stored as locale-keyed text; core codes remain language-neutral.

## 5. Acquisition

- `acquisitions(id, acquisition_type, giver, acquired_at, calendar_system, date_uncertain, description, source_document)`
- `acquisition_items(id, acquisition_id, inventory_item_id, individual_asset_id nullable, bulk_stock_id nullable, quantity nullable, original_value nullable, currency, estimated_value nullable, estimated_value_at nullable)`

Original acquisition value and current estimated value are separate. Default currency is ETB. Depreciation fields/calculations are outside scope.

## 6. Movements and Custody

- `stock_movements(id, type, department_id, from_location_id nullable, to_location_id nullable, from_user_id nullable, to_user_id nullable, status, reason, requested_at, completed_at, created_by)`
- `stock_movement_items(id, movement_id, inventory_item_id, individual_asset_id nullable, bulk_stock_id nullable, quantity nullable)`

Movement types include issue, return, transfer, adjustment, disposal and reversal.

## 7. Borrowing and Approvals

- `inventory_requests(id, request_type, requester_id, department_id, status, notes, due_at, approver_id nullable, approved_at nullable)`
- `request_items(id, request_id, inventory_item_id, individual_asset_id nullable, quantity nullable)`
- `approval_steps(id, request_id, sequence, approver_role_id nullable, approver_user_id nullable, status, decision_at, comment)`
- `request_movements(request_id, movement_id)`

The current approval routing is resolved from active organizational assignments: active Inventory Manager, otherwise active Department Head. Church Administrator is not mandatory. Approved issue and return movements reference request and actors.

## 8. Maintenance and Valuation

- `maintenance_records(id, individual_asset_id nullable, inventory_item_id, status, reported_at, issue, provider, cost nullable, currency nullable, resolved_at, outcome)`
- `value_history(id, inventory_item_id, individual_asset_id nullable, bulk_stock_id nullable, value, currency, effective_at, source)`
- `condition_history(id, inventory_item_id, individual_asset_id nullable, condition_id, changed_at, changed_by, source_record_id nullable, notes)`
- `minimum_stock_levels(id, inventory_item_id, department_id nullable, location_id nullable, minimum_quantity, unit_id)`
- `low_stock_events(id, inventory_item_id, observed_quantity, threshold, observed_at, status, acknowledged_by nullable)`
- `disposal_requests(id, inventory_item_id, individual_asset_id nullable, requested_by, reason, status, management_approver nullable, approved_at nullable, disposal_at nullable, responsible_user nullable)`
- Disposed items remain represented by inventory/asset records and are archived; a disposal request links to them and permanent deletion is prohibited.

## 9. Audit and Migration

- `audit_logs(id, actor_user_id nullable, action, entity_type, entity_id nullable, before_data, after_data, source, ip_address nullable, created_at)`
- `migration_batches(id, source_file, status, started_at, completed_at, created_by)`
- `migration_rows(id, batch_id, source_sheet, source_row, raw_data, normalized_data nullable, status, errors, warnings, target_entity_type nullable, target_entity_id nullable)`

## 9A. Dates and Time

Canonical PostgreSQL date/timestamp values are stored for application records. Display calendar and source calendar/uncertainty metadata may be stored when historical conversion is ambiguous. Application timezone is Africa/Addis_Ababa.

## 10. Important Constraints

- Quantities and reserved quantities are nonnegative.
- Bulk movement quantity is required for bulk targets.
- Individual asset movement target is required for individual targets and quantity should be null or 1 under enforced invariants.
- Legacy codes are source identifiers and not globally unique unless policy says so.
- Unique canonical asset codes/serial policy must be approved.
- Every stock mutation must have a transaction and audit boundary.
- External identities are unique by provider + subject and link to one internal user.
- Local credentials and external identities must not independently grant authorization.
- Package quantity conversions require explicit confirmed pieces-per-package.
- Disposal, code changes, approval decisions and archive actions are audited.

## 11. Department and Department Inventory Implementation

- `departments` has active/archive metadata, description and timestamps.
- `inventory_items.department_id` associates inventory with a department.
- `inventory_transactions` records department inventory actions and supports related-record checks.
- Department archive does not permanently delete department or inventory records.
- Departments with active inventory or transactions cannot be archived without explicit reassignment or an approved archive process.
- Inventory active-code uniqueness is enforced where an active code is present.
- Department-scoped inventory includes description, barcode, serial number, acquisition metadata, cost/value, condition, location, responsible person and maintenance status.
