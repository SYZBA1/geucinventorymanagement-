# GEUC Inventory Management System — Living PRD & Architecture Blueprint

> **Purpose:** This document is the source of truth for the GEUC Inventory Management System. It records approved requirements, open decisions, architecture, data expectations, and build status.
>
> **Last Updated:** 2026-12-18
>
> **Status:** Revised draft incorporating management decisions; implementation foundation and next-phase modules are under active development.

---

## 1. Project Overview & Scope

### 1.0 Central Inventory implementation

- The central inventory register shows active records across departments and supports search, simple department/category/condition filters, sorting and pagination.
- Central add/view/edit/archive actions use right-side drawers; archive retains the item and linked operational records for auditability.
- Departments are loaded dynamically; records retain their department association and may not be silently reassigned.
- The supplied Excel workbook is a reference source for the Sound & Music sample department only. It is preview-only and is not automatically imported or presented as a global inventory source.

- **Organization:** Gerji Emmanuel United Church (GEUC).
- **Initial department:** Sound and Music Department.
- **Goal:** Replace spreadsheet-based inventory management with a secure, auditable, multi-department digital platform.
- **Starting source:** `files/GEUC_INVENTORY_SOUND_AND_MUSIC_DEPT_AUTOMATED (2).xlsx`.
- **Target users:** Inventory administrators, department custodians, approvers, issuers/receivers, auditors, and reporting users.
- **Initial scope:** Inventory register and classification; individual assets and bulk stock; acquisition and donation records; issuance/return; borrowing approvals; movements; condition and maintenance; valuation; reports; RBAC; audit trails.
- **Out of scope for the initial approved implementation:** accounting integration, bank/payment integration, and generic warehouse operations not supported by church workflows.
- **Future scope:** other departments and locations, subject to the same modular architecture.

### 1.1 Problem Statement

The legacy workbook mixes individual and bulk items, has inconsistent quantity/type values, duplicate legacy codes/ranges, sparse acquisition and condition fields, and no durable transaction or approval history. A structured system must preserve legacy records while making subsequent movements auditable.

### 1.2 Objectives

1. Establish a reliable inventory register for the Sound and Music Department.
2. Preserve legacy item names, codes, categories, subcategories, and source records.
3. Distinguish uniquely tracked individual assets from quantity-based bulk stock.
4. Record custody, movements, issues, returns, borrowing, maintenance, and condition changes.
5. Enforce least-privilege access and retain immutable audit history.
6. Support future departments and locations without rebuilding.

---

## 2. Tech Stack & Repository Structure

- **Architecture:** Separate frontend and backend applications.
- **Frontend:** React, Vite, Tailwind CSS, React Router, reusable components, API service layer.
- **Backend:** Node.js, Express.js, TypeScript where supported by the chosen implementation conventions.
- **Database:** PostgreSQL.
- **ORM:** Prisma.
- **Authentication:** Church-created username/password accounts and Google and/or Microsoft sign-in, subject to technical feasibility and approval. External identities must resolve to or create one governed church user account; public self-registration is not required.
- **Repository:** Monorepo may be used, but `frontend/` and `backend/` must remain separate top-level applications.

```text
frontend/
backend/
docs/
shared/
scripts/
docker-compose.yml
.env.example
README.md
```

---

## 3. Decided Architecture & Core Rules

### 3.1 Data Integrity and Legacy Preservation

- No legacy inventory row may be silently discarded.
- Import is staged and reviewable; migration reports duplicates, missing fields, and ambiguous values.
- Legacy item codes and workbook identifiers are preserved as source identifiers and mapped to stable system IDs.
- Duplicate legacy codes are not assumed to represent the same asset.
- Bulk quantity expressions such as `1 pair(2)`, `2 pair(4)`, and `1 set 2 pair` require human confirmation or a documented migration rule.

### 3.2 Inventory Models

- **Individual asset:** one independently identifiable, trackable record (serial/asset tag/custody/condition).
- **Bulk/package stock:** quantity-based record that may use packages or individual pieces.
- **Excel compatibility:** workbook `Type 1` is migrated as the provisional legacy meaning “bulk” and `Type 2` as “individual”. The permanent UI/data model should use explicit tracking methods (`INDIVIDUAL_ASSET` or `QUANTITY_STOCK`) rather than numeric 1/2 values.
- **Quantity:** items may be recorded in package-based quantities (pair, set, box, pack or another unit) or individual-piece quantities. Package quantity, unit/package description, optional pieces-per-package and original Excel quantity text are retained separately.

### 3.3 Classification Recommendation

Keep categories/subcategories and add two explicit tracking methods:

- `INDIVIDUAL_ASSET` for items that should be distinguished one-by-one.
- `QUANTITY_STOCK` for quantity-counted items, with a selected unit (piece, pair, set, box, pack or approved unit).

The optional `pieces_per_package` field may be entered only when church-confirmed. Pairs, sets and packages must not be silently converted to pieces. Excel 1/2 type values are source compatibility metadata and require review before final mapping.

### 3.4 Authorization

- Backend authorization is mandatory; UI-only restrictions are insufficient.
- Department and location scope must be enforced for departmental roles.
- Sensitive valuation, acquisition, approval, and audit operations require explicit permissions.

### 3.5 Workflow and Audit Rules

- Material quantity, custody, condition, location, and status changes create stock or audit records.
- Issue, return, borrowing, maintenance, and approval actions are stateful workflows, not ad hoc edits.
- Audit records capture actor, timestamp, action, before/after values or transaction details, and source/reference.
- Finalized or approved records must not be silently altered; use reversal/correction transactions.

---

## 4. Core Modules

1. **Authentication and user management:** invite-only login/SSO; activation/deactivation.
2. **Departments and locations:** multi-department-ready hierarchy and storage locations.
3. **Inventory classification:** categories, subcategories, units, types, status and condition.
4. **Inventory register:** individual assets and bulk items; search, filtering, detail and history.
5. **Acquisition:** purchase, gift, donation and giver/acquisition metadata.
6. **Stock movements:** issue, receive/return, transfer, adjustment, disposal and reversal.
7. **Borrowing:** request, approval, issue, due/return, overdue handling.
8. **Maintenance:** repair and service records, work status and condition outcomes.
9. **Valuation:** current value and value history where data is available.
10. **Reports and analytics:** inventory by department/category/status, low stock (when rules exist), movements, borrowing, maintenance, value and audit exports.
11. **RBAC and audit:** granular permissions and accountable change history.
12. **Disposal:** management-approved, archived disposed records.
13. **Localization:** English/Amharic and Gregorian/Ethiopian date display and entry.

---

## 5. High-Level Data Model

- **Identity:** users, roles, permissions, role_permissions, user_roles.
- **Organization:** departments, locations.
- **Classification:** categories, subcategories, units, conditions.
- **Inventory:** inventory_items, individual_assets, bulk_stocks.
- **Acquisition:** acquisitions and acquisition_items.
- **Transactions:** stock_movements, movement_items.
- **Workflows:** requests, approvals, approval_steps.
- **Maintenance:** maintenance_records.
- **Audit:** audit_logs.
- **Identity providers:** local credentials and external-provider identities linked to internal users.
- **Financial:** acquisition/original value separate from estimated/current value, ETB default.
- **Quantity:** quantity mode, units/packages and source quantity description.
- **Codes:** active inventory code and code history.
- **Policies:** minimum stock levels and disposal approvals.

Canonical item codes are distinct from legacy source codes. Asset identity and bulk stock identity must not be conflated.

---

## 6. Functional and Data Requirements

### 6.1 Inventory Registration

- FR-INV-01: Authorized users may register individual assets and bulk inventory.
- FR-INV-02: Category, subcategory, department, location and tracking type are validated.
- FR-INV-03: Individual assets require or support a stable asset identifier/serial and custody status.
- FR-INV-04: Bulk items maintain quantity and unit in a quantity model.
- FR-INV-05: Legacy source code, source workbook and source row are retained for migrated records.
- FR-INV-06: A record may use `INDIVIDUAL_ASSET` or `QUANTITY_STOCK` tracking.
- FR-INV-07: Quantity-stock records store quantity and unit/package; optional pieces-per-package is not assumed.
- FR-INV-08: Original workbook quantity text is retained alongside normalized values.

### 6.1A Financial and Stock Policies

- FR-FIN-01: Default currency is ETB.
- FR-FIN-02: Original acquisition value and current estimated value are separate fields.
- FR-FIN-03: Purchase, gift and donation acquisition types are supported.
- FR-FIN-04: Depreciation is not calculated unless a separate approved accounting policy is introduced.
- FR-STK-01: Authorized users may configure minimum stock levels for applicable items.
- FR-STK-02: Low-stock alerts are generated for items below their configured threshold.

### 6.1B Maintenance and Disposal

- FR-MAIN-01: Maintenance records include item/asset, maintenance date(s), description, cost where applicable and responsible person.
- FR-MAIN-02: Condition changes are recorded historically.
- FR-DIS-01: Disposal requires management approval.
- FR-DIS-02: Disposal records include reason, approver, approval date/details, disposal date and responsible person.
- FR-DIS-03: Disposal archives inventory; it does not permanently delete the record.

### 6.2 Search, Filtering and Reporting

- FR-RPT-01: Inventory can be searched and filtered by name, code, category, subcategory, department, location, type, condition and status.
- FR-RPT-02: Reports are scoped to the user's authorized departments.
- FR-RPT-03: Export includes filters and generation metadata.

### 6.3 Issuance, Return, Transfer and Borrowing

- FR-FLOW-01: Issue/return/transfer actions create transactions and enforce available quantity/status.
- FR-FLOW-02: Individual assets cannot be issued when unavailable or already in custody.
- FR-FLOW-03: Borrowing requests follow a configurable approval workflow.
- FR-FLOW-04: Return may update condition and location and must close custody/borrow state.
- FR-FLOW-05: The active Inventory Manager is the borrowing approver.
- FR-FLOW-06: If no active Inventory Manager position exists, the Department Head is the approver.
- FR-FLOW-07: Routing is resolved from active organizational assignments/configuration and must not require code changes.
- FR-FLOW-08: Request, approval, issue and return actors are recorded.

### 6.4 Maintenance and Condition

- FR-MAIN-01: Maintenance records contain item/asset, request date, issue, status, provider/cost as applicable, and outcome.
- FR-MAIN-02: Condition changes are retained in history.

### 6.5 Acquisition and Valuation

- FR-ACQ-01: Acquisition type, giver/donor, date and description are preserved where present.
- FR-ACQ-02: Missing value fields remain unknown; migration must not manufacture values.
- FR-VAL-01: Current and historical value are supported.

---

## 7. Non-Functional Requirements

- **Security:** authenticated endpoints, backend RBAC, secure secrets, input validation, protection against common web vulnerabilities.
- **Data integrity:** constraints and transactions for stock and workflow changes.
- **Reliability:** migrations and backups; controlled correction/reversal.
- **Auditability:** actor, timestamp and source for material changes.
- **Usability:** responsive interface using the mandatory GEUC design tokens.
- **Localization:** English is baseline; Ethiopia/G.C. date display and future Amharic support are open requirements.
- **Authentication:** Local username/password and Google/Microsoft sign-in are both supported; provider identity is linked to one internal user and cannot bypass RBAC.
- **Localization:** English and Amharic UI/content labels and Gregorian/Ethiopian date entry/display are supported. Africa/Addis_Ababa is the application timezone.
- **Calendar:** database timestamps/dates are stored consistently; display/entry conversions are tested. Ambiguous or uncertain historical workbook dates are preserved and flagged.
- **Hosting:** church-controlled cloud deployment uses HTTPS, protected database access, RBAC, automated daily database backups and documented restore procedures.
- **Performance:** target page sizes and indexes are to be established during architecture review.
- **Scalability:** department/location and feature modules must be modular.

---

## 8. User Roles and Permissions

Initial proposed roles:

| Role | Scope |
|---|---|
| System Administrator | Global system, users and role management |
| Inventory Manager | Approve borrowing; manage assigned department inventory and operations |
| Inventory Admin | Register/configure inventory and manage migrations |
| Department Custodian | Department register and custody operations |
| Department Head | Conditional borrowing approver when active Inventory Manager is absent |
| Issuer/Receiver | Execute approved issue/return transactions |
| Auditor/Reporter | Read-only reports and audit history |

Church Administrator is not a mandatory borrowing approval step. Google/Microsoft/local login identities resolve to the same internal account and role/permission set.

---

## 8A. Inventory Identification and Annual Audit

- Each inventory record has an immutable internal database ID.
- Each record has one active inventory code and may retain legacy/source codes.
- Active inventory codes are unique; old codes remain searchable and cannot be deleted.
- Code changes record old code, new code, effective date, actor and reason.
- Existing workbook codes are preserved during migration.
- New standardized codes should be simple and human-readable. A recommended format for approval is `GEUC-{DEPT}-{CATEGORY}-{SEQUENCE}-{YEAR}`, for example `GEUC-SM-MIX-000123-2026` (department SM, category MIX, sequence, audit/year suffix).
- The year/suffix must not be interpreted as changing identity; changing the code does not change the internal inventory record ID.
- Annual audit may replace active codes. The old code becomes historical and remains linked to the same record.
- Significant code-format changes require management approval before finalization.

---

## 9. Legacy Workbook Findings

Workbook structure:

- 7 worksheets: `List`, `Catagories`, `Subcatagories`, `Type`, `Acquisition Type`, `Condition`, `Inventory`.
- `Inventory` has 34 non-empty data rows (381 rows/cells include formatted/empty rows).
- 6 categories and 28 subcategory rows are represented in reference sheets.
- 34 names and 34 legacy item codes are present.
- 29 quantity values, 4 acquisition types, 2 giver values, 5 descriptions, 4 dates, 2 years-of-service values, 4 conditions and 0 current values are populated.
- Only 1 location is populated.
- Canonical category counts: Mixer 4; Speakers 12; Microphone 6; Musical Instrument 9; Electronics 2; Miscellaneous 1.
- Four legacy code values occur repeatedly: `GEUC/001/02/001/18`, `GEUC/002/01/001/18`, `GEUC/002/01/002/18`, and `GEUC/003/01/001-002/18`.
- Workbook type values include `Individual`, `Bulk`, `1`, and `2`; legacy `1` is provisionally bulk and `2` individually tracked, subject to migration review.
- Pair/set quantity expressions are not automatically converted to pieces.
- The workbook mixes 34 inventory records with 381 maximum sheet rows due formatting/blank rows.

These findings are migration evidence, not corrections.

---

## 10. Assumptions

- Sound and Music is the initial production department.
- The workbook is the source of current/legacy inventory, not necessarily the authoritative operating policy.
- Individual and bulk tracking are required.
- PostgreSQL is the target database.
- React/Vite frontend and Express backend are preferred.
- Material inventory changes require audit history.
- English and Amharic are approved target languages.

---

## 11. Open Questions and Approval Items

- Google and Microsoft providers to enable; if both feasible, whether both or one will launch initially.
- Final Inventory Manager/Department Head organizational assignment source and inactivity definition.
- Final inventory code-generation format and annual audit process.
- Whether package `pieces_per_package` is confirmed for migrated pair/set descriptions.
- Localized catalog/name coverage and initial Amharic translation scope.
- Ethiopian calendar conversion approach and whether uncertain historical dates require manual review.
- Cloud vendor, managed service choices, backup retention duration and operating budget.
- Low-stock alert recipients and delivery channel.
- Disposal management approver role/name and evidence requirements.
- Duplicate/range legacy codes: duplicate source rows versus assets or inventory ranges.

---

## 12. Risks and Constraints

- Spreadsheet ambiguity can cause incorrect migration if interpreted without review.
- Duplicated legacy codes can compromise asset identity.
- Sparse fields may conceal items' real state.
- Organizational assignment changes and inactive-position handling must be reliable.
- External identity availability and provider tenant configuration may affect launch.
- Ambiguous pair/set quantities and historical dates can cause incorrect conversion.
- Cloud vendor, retention and recovery objectives need approval.
- Reference PRD is for HR and must not be copied as an inventory requirement.
- PDF design extraction was provided in parsed text; final implementation should verify tokens against the PDF.

---

## 13. Dependencies

- Approved PRD and major architecture.
- Auth/identity provider configuration and internal account linking.
- Organizational structure/active-position data.
- PostgreSQL hosting and environment.
- GEUC design-token implementation.
- Migration review and source-owner confirmation.
- Approval policy and role mapping.

---

## 14. Acceptance Criteria

- [ ] PRD and open questions approved.
- [ ] Architecture and database designs approved.
- [ ] Legacy staging reports duplicates, missing fields and ambiguous quantities.
- [ ] No legacy source row is silently discarded.
- [ ] Individual assets and bulk stock are represented without conflation.
- [ ] Backend permissions are enforced.
- [ ] Material state changes are transactional and audited.
- [ ] Workbook migration is reviewable and reproducible.
- [ ] UI follows centralized GEUC design tokens.
- [ ] Local and external authentication resolve to the same authorization system and cannot bypass RBAC.
- [ ] Borrowing routing follows active Inventory Manager; inactive Inventory Manager falls back to Department Head.
- [ ] Package and piece quantity modes preserve original descriptions and do not silently convert.
- [ ] Active inventory codes are unique and code-history/old-code search works.
- [ ] ETB acquisition and estimated values are separate; no depreciation is calculated.
- [ ] Low-stock, maintenance and disposal policies are supported.
- [ ] English/Amharic and Gregorian/Ethiopian display are supported; uncertain dates are flagged.
- [ ] Church-controlled cloud, HTTPS, protected DB, daily backup and restore documentation are implemented.
- [ ] Targeted tests pass for auth, RBAC, inventory, movements, workflows and migration.

---

## 15. Roadmap and Current Status

- **Phase 0 — Workspace/reference analysis:** Initial analysis complete; awaiting review.
- **Phase 1 — PRD preparation:** Initial draft complete; pending approval.
- **Phase 2 — Architecture/database:** Revised proposed documents prepared; pending management review.
- **Phase 3 — Frontend foundation:** Not started.
- **Phase 4 — Backend/database:** Not started.
- **Phase 5 — Integration:** Not started.
- **Phase 6 — Legacy migration:** Not started.
- **Phase 7 — QA:** Not started.
- **Phase 8 — Deployment/handover:** Not started.

Full implementation must wait for PRD and major architecture approval.

---

## 16. Change Log

See `PRD_CHANGELOG.md`.

## 17. Current Implementation Status — 2026-12-19

- **TypeScript pnpm monorepo:** implemented at `apps/web`, `apps/api`, and `packages/shared`.
- **Authentication:** local login, JWT session validation, server-side logout revocation and Super Admin route authorization implemented.
- **Super Admin shell:** protected dashboard, users, roles, departments and inventory routes implemented.
- **User management:** initial list/create/status endpoints and UI implemented.
- **Role/permission management:** initial role/permission overview and seed Super Admin permissions implemented.
- **Department management:** initial list/create module implemented.
- **Inventory:** read/create/search and Excel source preview implemented; controlled Excel import remains to be completed.
- **Department management:** active department create/edit/archive APIs and UI, dynamic sidebar navigation, and safe reassignment/archive behavior implemented.
- **Department inventory:** department-scoped inventory list/summary/create/update APIs and department inventory UI implemented; individual/bulk fields and workbook preview are supported.
- **UI redesign:** two-panel GEUC login, navy/teal application shell, top navigation, responsive dashboard panels and unified expandable Departments navigation implemented from the reference images.
- **Central inventory:** one central paginated/searchable/filterable inventory list across departments, right-side add/edit/view drawers, archive confirmation and inventory summary cards are implemented.
- **Excel import:** the supplied workbook is treated as source data for Sound & Music only; preview and repeat-safe source-reference import are provided rather than global church inventory import.
- **Central inventory fields:** item code, department, category/subcategory, individual/bulk type, quantity, description, barcode/serial, acquisition, cost/value, condition, years in service, location and responsible person are supported.
- **Unified departments:** departments are grouped under one Departments menu and dynamically populate department-specific inventory routes; create/edit/archive actions refresh the sidebar.
- **Data safety:** department deletion is archival/reassignment-based; departments with inventory or transactions require reassignment or archive confirmation rather than permanent deletion.
- **Database runtime:** Docker Desktop was restarted and PostgreSQL Compose service is running. Migration and seed completed successfully; health, login, session, dashboard and logout-revocation checks pass.
- **Browser/API runtime:** frontend returns 200, API health returns 200, and login/session/dashboard/logout API checks pass. Final visual browser interaction should be confirmed in the browser.
