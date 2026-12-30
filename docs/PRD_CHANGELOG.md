# PRD Change Log

| Version | Date | Change | Reason |
|---|---|---|---|
| 1.0-draft | 2026-12-18 | Initial GEUC Inventory PRD | Adapt the reference PRD methodology to the inventory project and workbook findings. |
| 1.1-draft | 2026-12-18 | Incorporate approved management decisions | Authentication, conditional borrowing, quantity methods, code history, financial policy, stock/maintenance/disposal, localization and hosting requirements were approved and documented. |
| 1.2-development | 2026-12-19 | Record active implementation phase | Added TypeScript monorepo status, authentication, Super Admin shell, user/role/department modules and Excel preview; live PostgreSQL verification remains blocked by Docker Engine availability. |

## Initial Assumptions

- React/Vite/Tailwind and Express/PostgreSQL/Prisma are preferred pending review.
- English is the initial UI language.
- The workbook is a legacy source, not a policy authority.
- Individual and bulk inventory require distinct data models.
- Material changes require audit history.

## Remaining Open Decisions

See `REMAINING_QUESTIONS.md`. The affected approved business requirements are implemented in documentation even where provider/vendor/policy details remain to be confirmed.
