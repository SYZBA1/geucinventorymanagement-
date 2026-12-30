# Authentication Setup

## Initial Administrator

- Email: `admin@geuc.et`
- Role: `SUPER_ADMIN`

A password is never stored in source code or frontend code. Only a bcrypt hash is stored in `users.password_hash`.

## Set a Password

Set variables in `apps/api/.env`:

```text
JWT_SECRET=<long-random-secret>
SEED_ADMIN_PASSWORD=<administrator-password-of-at-least-12-characters>
```

Generate a suitable JWT secret securely (do not use the example text):

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
```

Then run:

```powershell
pnpm --filter @geuc/api migrate
pnpm --filter @geuc/api seed
```

If `SEED_ADMIN_PASSWORD` is set, rerunning the seed resets the existing administrator password from that environment value. Use a password manager to store and communicate the password.

## Generate a One-Time Initial Password

If `SEED_ADMIN_PASSWORD` is absent and the administrator does not yet exist, the seed script generates a secure random password and prints it once:

```powershell
pnpm --filter @geuc/api seed
```

Capture the printed password immediately in a password manager. It cannot be retrieved from the bcrypt hash. If lost, set `SEED_ADMIN_PASSWORD` to a new securely chosen password and rerun the seed.

If the administrator already exists and `SEED_ADMIN_PASSWORD` is absent, the seed script does not change the password.

## Session and Logout

Login issues an eight-hour signed JWT containing the internal user ID and roles. Logout revokes the presented token server-side. Frontend logout also removes the local session.

JWT secrets, database credentials and seed passwords must remain outside source control and should be managed as deployment secrets.
