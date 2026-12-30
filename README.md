# GEUC Inventory Management System

## Monorepo

- `apps/web`: React, TypeScript and Vite frontend.
- `apps/api`: Express and TypeScript API using PostgreSQL `pg`.
- `packages/shared`: shared TypeScript contracts and Zod schemas.
- `docs`: requirements, architecture and migration documentation.

The repository is a pnpm workspace. The installed/local Corepack pnpm version is 9.15.0.

## Install

```powershell
corepack enable
pnpm install
```

## Development

```powershell
docker compose up -d db
pnpm --filter @geuc/api migrate
pnpm dev
```

Create `apps/api/.env` from `apps/api/.env.example`, and `apps/web/.env` from `apps/web/.env.example`.

Authentication setup:

- Initial administrator email: `admin@geuc.et`
- Set `JWT_SECRET` and optionally `SEED_ADMIN_PASSWORD`, then run `pnpm --filter @geuc/api migrate` and `pnpm --filter @geuc/api seed`.
- If no seed password is supplied for a first-time administrator, the seed prints one secure random password once. Store it immediately; bcrypt hashes cannot be reversed.
- See [Authentication setup](/C:/Users/SAMI/gim/geucinventorymanagement-/docs/AUTHENTICATION_SETUP.md).

- API: `http://localhost:4000`
- Web: Vite's printed development URL, normally `http://localhost:5173`

## Validation

```powershell
pnpm -r typecheck
pnpm -r build
pnpm lint
```

## Database

The current runtime uses direct PostgreSQL SQL through `pg`; Prisma is not the active ORM. Docker Compose initializes PostgreSQL from `apps/api/sql/001_initial.sql`. Do not reset or recreate a production database.
