# TypeScript Monorepo Migration Assessment

## Status

- Migration phase: **Completed migration foundation**
- Git branch: `refactor/typescript-monorepo`
- Structural migration performed: **Yes**
- Application code deleted: **No application feature code was intentionally removed**
- Purpose: Migration assessment and final implementation status.

## Migration Result

The applications are now located at `apps/web` and `apps/api`. The repository has a pnpm workspace and a `@geuc/shared` package. Frontend and backend application source/configuration files have been converted to TypeScript/TSX, and workspace strict type-check and build validation pass in the current environment.

Prisma remains undeployed; the active backend runtime continues to use direct PostgreSQL SQL through `pg`.

## Repository Findings

The repository is not yet a monorepo and has no root package/workspace configuration. It contains two application folders:

- `frontend/`: React 19, Vite 8, Tailwind CSS 4, React Router.
- `backend/`: Express 5, PostgreSQL `pg`, JWT, bcrypt, Zod.
- `docs/`: project requirements and proposed architecture documents.
- `files/`: source workbook, PDF design tokens and reference PRD.
- `docker-compose.yml`: PostgreSQL 16 development database.
- `README.md`: local setup guidance.

The Git repository has no commits yet and the entire project is currently untracked. This increases the risk that a migration cannot be safely compared or rolled back until the current baseline is committed. The migration branch was created, but an initial baseline commit is still recommended before moving or deleting files.

## Current Architecture

### Frontend

- React/Vite application using JSX.
- Application code is concentrated in `frontend/src/App.jsx` and `frontend/src/main.jsx`.
- Styling exists in `frontend/src/App.css` and `frontend/src/index.css`.
- Tailwind is installed and integrated through `@tailwindcss/vite`.
- Vite configuration is JavaScript: `frontend/vite.config.js`.
- API URL is read from `VITE_API_URL`.
- Login and inventory list/search UI currently exist.
- The frontend package is managed independently with npm and `package-lock.json`.
- Existing test configuration/source was not found.

### Backend

- Express application is implemented in `backend/src/server.js`.
- `backend/src/db.js` creates a PostgreSQL pool.
- `backend/src/migrate.js` applies `backend/sql/001_initial.sql`.
- Initial SQL creates users, roles, permissions, user roles, departments, inventory items and audit logs.
- The backend package is npm-managed and has `package-lock.json`.
- Backend scripts use JavaScript and Node's watch mode.
- Express routes currently provide health, login and inventory list/create operations.
- Backend authorization is limited to JWT presence; there is no complete RBAC middleware or permission assignment implementation.
- Prisma is declared in dependencies, but no root/ backend `prisma/schema.prisma` or Prisma migration workflow is present. The implementation uses direct SQL through `pg`, not Prisma.

## JavaScript/JSX Files Requiring Conversion

Application code:

- `frontend/src/App.jsx`
- `frontend/src/main.jsx`

Configuration:

- `frontend/vite.config.js`

Backend:

- `backend/src/server.js`
- `backend/src/db.js`
- `backend/src/migrate.js`

Other project JavaScript must be assessed after migration tooling and generated/vendor directories are excluded. Existing frontend assets and public SVG/icon files do not require TypeScript conversion.

## Configuration and Generated Files

- `frontend/package-lock.json` and `backend/package-lock.json` are separate npm lockfiles.
- `node_modules/` and frontend `dist/` are present. They should not be migrated or committed as source.
- No root `package.json`, pnpm workspace file or lockfile currently exists.
- No frontend/backend TypeScript configs exist.
- No shared package exists.
- No tests or test scripts were found.
- No ESLint/Prettier root configuration was found.
- Frontend uses Oxlint via package configuration.
- Docker Compose initializes PostgreSQL from the SQL file.

## Dependency Changes

Likely:

- Replace or coexist with npm package management using pnpm workspaces.
- Add TypeScript, Node/Express/React Vite type packages and workspace tooling.
- Add shared workspace package build/export configuration.
- Add strict root and application TypeScript configs.
- Add ESLint and Prettier where the chosen root standard is adopted.
- Convert backend scripts to TypeScript execution/build tooling.
- Determine whether Prisma is to be adopted. Since the current implementation uses direct `pg` SQL and no Prisma schema exists, adding Prisma would be a database architecture change rather than a pure TypeScript migration.

Potentially unnecessary currently:

- `@prisma/client` should not remain unless Prisma is adopted and schema/client generation is configured.
- Duplicate dependencies across frontend/backend should be reconciled through pnpm where appropriate.

## Potential Breaking Changes

- Moving `frontend/` to `apps/web/` and `backend/` to `apps/api/` changes paths, scripts and deployment configuration.
- Node module resolution and pnpm workspace dependency resolution may differ from npm.
- Express, JWT and PostgreSQL request/database values require explicit runtime validation and typing.
- Frontend API result types need to match actual Express response shapes.
- Vite environment variables require `ImportMetaEnv` declarations.
- Converting the backend to TS and bundling/TS execution may change process scripts.
- Consolidating lockfiles requires reproducibility verification.
- Docker Compose and SQL initialization paths change if backend files move.
- Prisma adoption could require generated client and migration changes; it should not be done automatically if direct SQL is retained.

## Migration Risks

1. No Git baseline commit makes rollback and diff review unreliable.
2. `node_modules/` and build output in the working tree can obscure source migration.
3. Existing implementation is an MVP foundation, not a complete approved system.
4. External Google/Microsoft authentication and complete local-account provisioning are not implemented.
5. Borrowing/approval, maintenance, disposal, code history, Amharic/localization and complete RBAC are not implemented.
6. The initial SQL schema may not match the proposed documentation fully.
7. The backend SQL uses direct `NOT` in a corrected table definition, and schema correctness should be validated against PostgreSQL.
8. Docker Desktop/Linux Engine availability could not be assumed by this assessment; database runtime validation remains an environment dependency.
9. Strict typing may expose currently implicit `unknown`, JWT payload, Express request and `pg` row assumptions.
10. Package-lock migration must be controlled to avoid dependency drift.

## Proposed Monorepo Structure

Recommended:

```text
apps/
  web/
  api/
packages/
  shared/
  config/
prisma/          (only if Prisma is approved/adopted)
docs/
scripts/
pnpm-workspace.yaml
pnpm-lock.yaml
package.json
tsconfig.base.json
```

The existing `frontend/` and `backend/` directories may be moved to `apps/web/` and `apps/api/`, respectively, only after a baseline commit and path/dependency review.

## Database and Prisma Assessment

- Current database implementation: direct PostgreSQL SQL and `pg`.
- No destructive database migration was found.
- Docker Compose mounts `001_initial.sql` as initialization SQL.
- Prisma is not currently the actual runtime ORM.
- Preserve existing SQL/data unless a documented schema migration is approved.
- If Prisma is adopted, place `prisma/schema.prisma` and migrations centrally, configure generation and validate existing schema/data. Do not reset or recreate production data.
- If direct SQL remains, document that choice rather than leaving unused Prisma dependencies.

## Recommended Next Step

Do not move or rename application folders yet. First:

1. Commit or otherwise create a recoverable baseline of the current repository.
2. Confirm whether the project will retain direct SQL/`pg` or adopt Prisma.
3. Remove or exclude generated dependencies/build output from migration scope.
4. Establish root pnpm workspace configuration.
5. Introduce shared strict TypeScript configs and shared package.
6. Move or copy `frontend/` and `backend/` into the monorepo intentionally, preserving Git history.

## Initial TypeScript Conversion Inventory

| File | Current type | Target | Priority |
|---|---|---|---|
| `frontend/src/main.jsx` | JSX entry | `main.tsx` | Frontend foundation |
| `frontend/src/App.jsx` | JSX component | `App.tsx` | Frontend foundation |
| `frontend/vite.config.js` | JavaScript config | `vite.config.ts` if supported | Config foundation |
| `backend/src/server.js` | JavaScript Express | `server.ts` | Backend foundation |
| `backend/src/db.js` | JavaScript DB pool | `db.ts` | Backend foundation |
| `backend/src/migrate.js` | JavaScript migration runner | `migrate.ts` | Backend foundation |

No existing tests were identified, so test setup must be planned as part of migration or immediately afterward.

## Unresolved Decisions

- Commit baseline and repository ownership.
- pnpm workspace package manager/version and lockfile policy.
- Retain `pg`/SQL or adopt Prisma.
- Scope and sequencing of incomplete approved features versus pure migration.
- External provider launch scope.
- Localized and Amharic UI implementation scope.
- Whether the monorepo migration should pause until Docker/PostgreSQL runtime is available.
