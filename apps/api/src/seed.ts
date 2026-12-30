import 'dotenv/config';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';

const email = 'admin@geuc.et';
const configuredPassword = process.env.SEED_ADMIN_PASSWORD;

async function seed(): Promise<void> {
  const existing = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);

  if (existing.rowCount && !configuredPassword) {
    console.log(`Administrator ${email} already exists. Set SEED_ADMIN_PASSWORD to reset its password securely.`);
    return;
  }

  let password = configuredPassword;
  let generated = false;
  if (!password) {
    password = crypto.randomBytes(24).toString('base64url');
    generated = true;
  }
  if (password.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userResult = await pool.query<{ id: string }>(
    `INSERT INTO users (email, name, password_hash, status)
     VALUES ($1, 'GEUC Super Admin', $2, 'ACTIVE')
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, status = 'ACTIVE'
     RETURNING id`,
    [email, passwordHash],
  );
  const userId = userResult.rows[0]?.id;
  if (!userId) throw new Error('Failed to create administrator');

  await pool.query(
    `INSERT INTO roles (code, name) VALUES ('SUPER_ADMIN', 'Super Admin')
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name`,
  );
  await pool.query(
    `INSERT INTO user_roles (user_id, role_id)
     SELECT $1, r.id FROM roles r WHERE r.code = 'SUPER_ADMIN'
     ON CONFLICT (user_id, role_id) DO NOTHING`,
    [userId],
  );

  const permissions = [
    'users.manage', 'roles.manage', 'departments.manage', 'inventory.view',
    'inventory.create', 'inventory.update', 'audit.view',
  ];
  for (const code of permissions) {
    await pool.query(
      `INSERT INTO permissions (code) VALUES ($1) ON CONFLICT (code) DO NOTHING`,
      [code],
    );
  }
  await pool.query(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
     WHERE r.code = 'SUPER_ADMIN'
     ON CONFLICT (role_id, permission_id) DO NOTHING`,
  );

  if (generated) {
    console.log(`Generated initial password for ${email}: ${password}`);
    console.log('Store this password securely; it is not shown again by the seed script.');
  } else {
    console.log(`Administrator ${email} seeded from SEED_ADMIN_PASSWORD.`);
  }
}

try {
  await seed();
} finally {
  await pool.end();
}
