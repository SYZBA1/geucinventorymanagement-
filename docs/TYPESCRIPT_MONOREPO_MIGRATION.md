# TypeScript Monorepo Migration

## Final Workspace

```text
apps/
  web/
  api/
packages/
  shared/
docs/
pnpm-workspace.yaml
tsconfig.base.json
package.json
docker-compose.yml
README.md
```

## Converted Application Files

- `apps/web/src/main.jsx` → `apps/web/src/main.tsx`
- `apps/web/src/App.jsx` → `apps/web/src/App.tsx`
- `apps/web/vite.config.js` → `apps/web/vite.config.ts`
- `apps/api/src/server.js` → `apps/api/src/server.ts`
- `apps/api/src/db.js` → `apps/api/src/db.ts`
- `apps/api/src/migrate.js` → `apps/api/src/migrate.ts`

No remaining application JavaScript/JSX source files were found outside dependencies/build output at migration completion.

## Shared Package

`@geuc/shared` contains shared inventory/auth contracts and Zod login/inventory schemas.

## Database

The active implementation uses direct PostgreSQL SQL and `pg`. Prisma remains not adopted: no Prisma schema or runtime is present. The initial SQL is initialized by Docker Compose.

## Verification

The following passed in the migration environment:

- `pnpm -r typecheck`
- `pnpm -r build`
- `pnpm lint`
- `pnpm test` (2 shared-schema tests)
- Department 002 migration, department CRUD/archive and department-scoped inventory APIs/UI implemented.

Database runtime and Docker Desktop validation remain dependent on Docker Desktop/Linux Engine availability.
