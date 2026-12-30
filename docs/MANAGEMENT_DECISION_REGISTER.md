# Management Decision Register

| ID | Management decision | Implementation |
|---|---|---|
| AUTH-1 | Local church accounts and Google/Microsoft authentication | Support local credentials plus approved external providers; both link to one internal user/RBAC record. |
| AUTH-2 | External login cannot bypass authorization | External identity supplies identity only; roles/permissions are internal. |
| BOR-1 | Active Inventory Manager approves borrowing | Resolve active department Inventory Manager assignment. |
| BOR-2 | Department Head approves if Inventory Manager inactive | Configuration/organizational routing fallback; no code change. |
| BOR-3 | Church Administrator not mandatory | No mandatory Church Administrator step. |
| BOR-4 | Record request/approval/issue/return actors | Store workflow actor and timestamp fields and movement references. |
| CLS-1 | Keep process simple; Excel 1=Bulk, 2=Individual | Preserve source mapping; recommend explicit individual-asset vs quantity-stock tracking for permanent model. |
| QTY-1 | Package and piece quantity methods | Store quantity mode, quantity, unit/package, optional pieces-per-package and original description. |
| COD-1 | Existing or generated codes; annual audit may replace | Preserve legacy codes, unique internal ID/current code, code history and old-code search. |
| FIN-1 | ETB default, original/current value separate | Acquisition/original value and estimated/current value separate; ETB default. |
| FIN-2 | Purchase/gift/donation; no depreciation | Support acquisition types; no depreciation without policy. |
| STK-1 | Configurable minimums and low-stock alerts | Per item/department/location minimum levels and alert review. |
| MNT-1 | Maintenance/repair records and condition history | Store dates, description, cost, responsible person and condition history. |
| DIS-1 | Management approval and archive | Disposal workflow with approval evidence, archive status and no permanent deletion. |
| LOC-1 | English/Amharic | Locale resources and locale-keyed labels/content. |
| LOC-2 | Gregorian/Ethiopian; Addis Ababa timezone | Canonical stored dates plus tested display/entry conversion; uncertain source dates flagged. |
| HOST-1 | Church-owned cloud | Church-controlled account and deployment, HTTPS, protected DB, RBAC and daily backups. |

Significant code format, provider launch scope, cloud vendor and localization coverage remain items for approval.
