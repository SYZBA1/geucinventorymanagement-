# Proposed User Roles and Permissions

## Roles

| Role | Proposed scope |
|---|---|
| System Administrator | Global system, users, authentication and role management |
| Inventory Manager | Department inventory operations and borrowing approval |
| Inventory Admin | Register/configure inventory; migration and master data |
| Department Custodian | Maintain/operate the assigned department inventory |
| Department Head | Conditional borrowing approver when active Inventory Manager is absent |
| Issuer/Receiver | Execute approved issue/return/transfer transactions |
| Auditor/Reporter | Read-only inventory, report and audit access |

## Permission Groups

Examples; exact codes should be finalized during implementation:

- `inventory.view`, `inventory.create`, `inventory.update`, `inventory.archive`, `inventory.approve_disposal`, `inventory.manage_min_stock`
- `assets.view`, `assets.create`, `assets.update`, `assets.assign`
- `stock.view`, `stock.issue`, `stock.receive`, `stock.transfer`, `stock.adjust`
- `requests.create`, `requests.view`, `requests.approve`, `requests.reject`, `requests.issue`, `requests.receive_return`
- `maintenance.view`, `maintenance.manage`
- `reports.view`, `reports.export`
- `acquisitions.view`, `acquisitions.manage`
- `users.manage`, `roles.manage`, `departments.manage`, `locations.manage`
- `audit.view`
- `migration.manage`, `migration.approve`
- `codes.manage`, `codes.audit`
- `external_identity.manage`

## Separation of Duties

- Issuers execute approved transactions; approvers should not automatically execute unless policy allows.
- Migration staging review and final import approval should be separable.
- Role/permission administration should be restricted.
- Department scoping must be enforced by backend policy, not only frontend filters.
- Local and external identities are resolved to the same internal user and permission model.
- The Church Administrator role is not automatically a borrowing approver.
