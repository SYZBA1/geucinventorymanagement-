# Proposed System Architecture

## 1. Application Boundary

The system is a separate React/Vite frontend and Express REST backend. PostgreSQL is the system of record and Prisma is the ORM.

```text
Browser
  -> frontend (React/Vite)
  -> REST API (Express)
  -> application services/modules
  -> Prisma/PostgreSQL
```

## 2. Frontend Modules

- Auth/session
- Dashboard
- Inventory register
- Individual assets
- Bulk stock
- Requests and approvals
- Movements
- Maintenance
- Reports
- Administration (users, departments, locations, categories, roles)

The frontend must use one centralized GEUC theme/token implementation and shared API, form, table, modal/drawer, and status components.

## 3. Backend Modules

- auth
- identity-provider-linking
- users/RBAC
- organizations/departments/locations
- catalog/categories/subcategories
- inventory
- assets
- bulk-stock
- acquisitions
- movements
- requests/approvals
- maintenance
- reports
- audit
- migration
- localization/calendar
- disposal

Each module should use routes/controllers or route handlers, validators, services/domain logic, repositories/Prisma access, and tests.

## 4. Key Invariants

- Authorization is enforced in the backend.
- Stock-changing operations run in database transactions.
- Individual assets cannot be issued if custody/status prevents availability.
- Bulk issue/return/adjustment cannot exceed available stock.
- Approved/finalized transactions use reversal/correction rather than silent mutation.
- Migration staging is separate from production import.

## 5. Authentication

The application supports church-created username/password accounts and Google and/or Microsoft sign-in. External-provider enablement is subject to feasibility and tenant/consent configuration.

- Local credentials and external identities are separate identity records linked to one internal `user`.
- External login must map to an approved internal user or controlled invite/provisioning process; it must not grant permissions independently.
- Authorization is evaluated only against the internal user, role and permission model.
- The administrator manages activation, deactivation and access assignment.
- Public self-registration is not assumed.

## 6. API Principles

- REST resources for inventory, assets, bulk stock, movements and workflows.
- Server-side validation and stable error responses.
- Cursor/pagination for large lists.
- Department/location scope derived and enforced from authorization policy.
- Audit metadata on mutation responses/logging.
- Idempotency or duplicate protection for migration and sensitive transactions should be specified.

## 7. Conditional Borrowing Workflow

Borrowing approval is configuration/organizational-structure driven:

1. Resolve the active Inventory Manager assignment for the requested department.
2. If active, route approval to that Inventory Manager.
3. If inactive/unassigned, route to the active Department Head.
4. Record request, approver, approval, issue and return actors and timestamps.

Church Administrator approval is not mandatory. Routing metadata is configuration, not hard-coded.

## 8. Hosting and Operations

Recommend a church-owned cloud account using a managed PostgreSQL service or managed VM-based PostgreSQL, separate application/database network boundaries, HTTPS, secrets management and controlled administrative access. A practical initial topology is one application VM/container service plus managed PostgreSQL or a small VM pair.

- Daily automated database backups.
- Retention and point-in-time recovery require cost and policy approval.
- Restore testing and runbooks.
- Least-privilege database credentials and encrypted transport/storage.
- Africa/Addis_Ababa application timezone.

Before deployment, provide vendor estimate, monthly operational cost, recovery objectives, backup retention and maintenance requirements.

### Indicative Cost and Operations Review

No final price can be stated until the church selects a vendor and region. A practical initial architecture is a small managed application service/container or 1 application VM, managed PostgreSQL, HTTPS/DNS, encrypted object or managed backup storage and monitoring. Indicative self-managed/managed-hybrid small deployment:

- Application VM/container: approximately USD 15-50/month.
- Managed PostgreSQL or application VM/database VM: approximately USD 25-150/month depending on backups, storage and availability.
- Backups, DNS/TLS/domain and monitoring: approximately USD 5-30/month.
- Indicative total: approximately USD 45-230/month, excluding implementation, VAT/tax, support and paid Microsoft/Google SSO/identity fees (if applicable).

A fully managed platform may cost more but reduce administration. Production should use a supported managed PostgreSQL option where budget permits, private database networking, encrypted backups, and monitoring. Final monthly and annual estimates, vendor, region and church-owned account details require quotes and management approval.

## 9. Localization and Dates

- Store canonical ISO dates/timestamps and timezone-aware timestamps as appropriate.
- Convert Gregorian/Ethiopian values for display/entry in application services.
- Ambiguous workbook dates remain original plus an uncertainty flag.
- Use tested calendar conversion libraries rather than approximate arithmetic.

## 10. Design Tokens

Centralize the PDF values: primary/secondary and semantic colors, light/dark surfaces/text/dividers, gradients, typography, 4px spacing unit, 12px base radius, 64px toolbar, 260px/82px navigation, and breakpoints (0/600/900/1200/1536). Do not add unrelated visual colors without documented reason.
