import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
const require = createRequire(import.meta.url);
const XLSX = require('xlsx') as typeof import('xlsx');
import { googleAuthSchema, inventorySchema, loginSchema, registerSchema } from '@geuc/shared';
import { pool } from './db.js';

interface AuthenticatedRequest extends Request {
  user?: JwtPayload & { sub: string; roles: string[] };
  token?: string;
}

interface DbError {
  code?: string;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  status: string;
}

interface RoleRow {
  code: string;
}

const jwtSecret = process.env.JWT_SECRET || '';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());
app.use(morgan('dev'));

app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/health') {
    next();
    return;
  }
  if (!process.env.DATABASE_URL) {
    res.status(503).json({ error: 'Server database is not configured (DATABASE_URL missing).' });
    return;
  }
  if (!jwtSecret) {
    res.status(503).json({ error: 'Server authentication is not configured (JWT_SECRET missing).' });
    return;
  }
  next();
});

async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authorization = req.headers.authorization;
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined;
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret as string);
    if (
      typeof payload === 'string' ||
      typeof payload.sub !== 'string' ||
      !Array.isArray(payload.roles) ||
      payload.roles.some((role) => typeof role !== 'string')
    ) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const revoked = await pool.query('SELECT 1 FROM revoked_tokens WHERE token_hash = $1', [tokenHash]);
    if (revoked.rowCount) {
      res.status(401).json({ error: 'Session has been revoked' });
      return;
    }
    (req as AuthenticatedRequest).user = payload as unknown as JwtPayload & { sub: string; roles: string[] };
    (req as AuthenticatedRequest).token = token;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function authenticatedUser(req: Request): string {
  const user = (req as AuthenticatedRequest).user;
  if (!user) {
    throw new Error('Authenticated user missing');
  }
  return user.sub;
}

function requireRoles(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;
    if (!user || !roles.some((role) => user.roles.includes(role))) {
      res.status(403).json({ error: 'You do not have permission to perform this action' });
      return;
    }
    next();
  };
}

function requirePermission(permission: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const user = (req as AuthenticatedRequest).user;
    if (user?.roles.includes('SUPER_ADMIN')) {
      next();
      return;
    }
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const override = await pool.query<{ granted: boolean }>(
      `SELECT up.granted FROM user_permissions up
       JOIN permissions p ON p.id = up.permission_id
       WHERE up.user_id = $1 AND p.code = $2 LIMIT 1`,
      [user.sub, permission],
    );
    if (override.rowCount) {
      if (override.rows[0]?.granted) {
        next();
        return;
      }
      res.status(403).json({ error: 'You do not have permission to perform this action' });
      return;
    }
    const { rowCount } = await pool.query(
      `SELECT 1 FROM user_roles ur
       JOIN role_permissions rp ON rp.role_id = ur.role_id
       JOIN permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = $1 AND p.code = $2 LIMIT 1`,
      [user.sub, permission],
    );
    if (!rowCount) {
      res.status(403).json({ error: 'You do not have permission to perform this action' });
      return;
    }
    next();
  };
}

function isDbError(error: unknown): error is DbError {
  return typeof error === 'object' && error !== null && ('code' in error);
}

app.get('/api/health', async (_req: Request, res: Response) => {
  if (!process.env.DATABASE_URL) {
    res.status(503).json({ status: 'error', error: 'DATABASE_URL is not configured' });
    return;
  }
  await pool.query('SELECT 1');
  res.json({ status: 'ok', database: 'connected' });
});

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
const googleOAuthClient = googleClientId ? new OAuth2Client(googleClientId) : null;

async function ensureDefaultUserRole(userId: string): Promise<void> {
  await pool.query(
    `INSERT INTO roles (code, name) VALUES ('USER', 'User') ON CONFLICT (code) DO NOTHING`,
  );
  await pool.query(
    `INSERT INTO user_roles (user_id, role_id)
     SELECT $1, r.id FROM roles r WHERE r.code = 'USER'
     ON CONFLICT (user_id, role_id) DO NOTHING`,
    [userId],
  );
}

async function issueAuthResponse(user: Pick<UserRow, 'id' | 'email' | 'name'>) {
  const roleResult = await pool.query<RoleRow>(
    `SELECT r.code
     FROM user_roles ur JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1`,
    [user.id],
  );
  const roles = roleResult.rows.map((role) => role.code);

  const token = jwt.sign(
    { sub: user.id, email: user.email, name: user.name, roles },
    jwtSecret as string,
    { expiresIn: '8h' },
  );
  return { token, user: { id: user.id, email: user.email, name: user.name, roles } };
}

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const { rows } = await pool.query<UserRow>(
    'SELECT id, email, name, password_hash, status FROM users WHERE LOWER(email) = LOWER($1)',
    [email],
  );
  const user = rows[0];
  if (
    !user ||
    user.status !== 'ACTIVE' ||
    !user.password_hash ||
    !(await bcrypt.compare(parsed.data.password, user.password_hash))
  ) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  res.json(await issueAuthResponse(user));
});

app.post('/api/auth/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid registration details';
    res.status(400).json({ error: firstIssue });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const name = parsed.data.name.trim();
  const existing = await pool.query<{ id: string }>(
    'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
    [email],
  );
  if (existing.rowCount) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const created = await pool.query<UserRow>(
    `INSERT INTO users (email, name, password_hash, status)
     VALUES ($1, $2, $3, 'ACTIVE')
     RETURNING id, email, name, password_hash, status`,
    [email, name, passwordHash],
  );
  const user = created.rows[0];
  if (!user) {
    res.status(500).json({ error: 'Unable to create account' });
    return;
  }
  await ensureDefaultUserRole(user.id);
  res.status(201).json(await issueAuthResponse(user));
});

app.post('/api/auth/google', async (req: Request, res: Response) => {
  if (!googleOAuthClient || !googleClientId) {
    res.status(503).json({ error: 'Google Sign-In is not configured on the server' });
    return;
  }

  const parsed = googleAuthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Google ID token is required' });
    return;
  }

  try {
    const ticket = await googleOAuthClient.verifyIdToken({
      idToken: parsed.data.idToken,
      audience: googleClientId,
    });
    const payload = ticket.getPayload();
    if (!payload?.email || !payload.email_verified) {
      res.status(401).json({ error: 'Google account email is not verified' });
      return;
    }

    const email = payload.email.trim().toLowerCase();
    const displayName = (payload.name?.trim() || email.split('@')[0] || 'GEUC User');
    const existing = await pool.query<UserRow>(
      'SELECT id, email, name, password_hash, status FROM users WHERE LOWER(email) = LOWER($1)',
      [email],
    );

    let user = existing.rows[0];
    if (user) {
      if (user.status !== 'ACTIVE') {
        res.status(403).json({ error: 'Account is inactive' });
        return;
      }
    } else {
      const created = await pool.query<UserRow>(
        `INSERT INTO users (email, name, password_hash, status)
         VALUES ($1, $2, NULL, 'ACTIVE')
         RETURNING id, email, name, password_hash, status`,
        [email, displayName],
      );
      user = created.rows[0];
      if (!user) {
        res.status(500).json({ error: 'Unable to create account' });
        return;
      }
      await ensureDefaultUserRole(user.id);
    }

    res.json(await issueAuthResponse(user));
  } catch {
    res.status(401).json({ error: 'Invalid or expired Google credential' });
  }
});

app.get('/api/auth/me', authenticate, (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user;
  res.json({ id: user?.sub, roles: user?.roles ?? [] });
});

app.post('/api/auth/logout', authenticate, async (req: Request, res: Response) => {
  const token = (req as AuthenticatedRequest).token;
  const payload = jwt.verify(token ?? '', jwtSecret);
  if (typeof payload === 'string' || typeof payload.exp !== 'number') {
    res.status(400).json({ error: 'Invalid session' });
    return;
  }
  const tokenHash = crypto.createHash('sha256').update(token ?? '').digest('hex');
  await pool.query(
    'INSERT INTO revoked_tokens (token_hash, expires_at) VALUES ($1, to_timestamp($2)) ON CONFLICT (token_hash) DO NOTHING',
    [tokenHash, payload.exp],
  );
  res.status(204).send();
});

app.get('/api/admin/dashboard', authenticate, requireRoles('SUPER_ADMIN'), async (_req: Request, res: Response) => {
  const [users, roles, departments, inventory] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS count FROM users'),
    pool.query('SELECT COUNT(*)::int AS count FROM roles'),
    pool.query('SELECT COUNT(*)::int AS count FROM departments'),
    pool.query('SELECT COUNT(*)::int AS count FROM inventory_items'),
  ]);
  res.json({
    users: users.rows[0]?.count ?? 0,
    roles: roles.rows[0]?.count ?? 0,
    departments: departments.rows[0]?.count ?? 0,
    inventoryItems: inventory.rows[0]?.count ?? 0,
  });
});

async function ensureUserPermissionsTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_permissions (
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      granted BOOLEAN NOT NULL DEFAULT TRUE,
      PRIMARY KEY (user_id, permission_id)
    )
  `);
}

app.get('/api/admin/users', authenticate, requireRoles('SUPER_ADMIN'), async (_req: Request, res: Response) => {
  await ensureUserPermissionsTable();
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.name, u.status,
       COALESCE(json_agg(DISTINCT r.code) FILTER (WHERE r.code IS NOT NULL), '[]') AS roles,
       COALESCE(
         (
           SELECT json_agg(DISTINCT p_all.code)
           FROM permissions p_all
           WHERE (
             EXISTS (
               SELECT 1 FROM user_roles ur2
               JOIN role_permissions rp2 ON rp2.role_id = ur2.role_id
               WHERE ur2.user_id = u.id AND rp2.permission_id = p_all.id
             )
             AND NOT EXISTS (
               SELECT 1 FROM user_permissions up_deny
               WHERE up_deny.user_id = u.id AND up_deny.permission_id = p_all.id AND up_deny.granted = FALSE
             )
           )
           OR EXISTS (
             SELECT 1 FROM user_permissions up_allow
             WHERE up_allow.user_id = u.id AND up_allow.permission_id = p_all.id AND up_allow.granted = TRUE
           )
         ),
         '[]'
       ) AS permissions
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     GROUP BY u.id ORDER BY u.created_at DESC`,
  );
  res.json(rows);
});

app.post('/api/admin/users', authenticate, requireRoles('SUPER_ADMIN'), async (req: Request, res: Response) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const roles = Array.isArray(req.body.roles)
    ? (req.body.roles as unknown[])
        .filter((role): role is string => typeof role === 'string')
        .map((role) => role.trim())
        .filter(Boolean)
    : [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 2 || password.length < 12) {
    res.status(400).json({ error: 'Name, valid email and a password of at least 12 characters are required' });
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO users (email, name, password_hash, status) VALUES ($1,$2,$3,'ACTIVE') RETURNING id`,
      [email, name, passwordHash],
    );
    const userId = rows[0]?.id;
    if (!userId) throw new Error('Failed to create user');
    const assignedCodes: string[] = [];
    for (const rawRole of roles) {
      const roleCode = rawRole.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
      if (!roleCode) continue;
      const roleLabel = rawRole.includes('_')
        ? rawRole.toLowerCase().split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
        : rawRole;
      await pool.query(
        `INSERT INTO roles (code, name) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING`,
        [roleCode, roleLabel],
      );
      await pool.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1, id FROM roles WHERE code = $2
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [userId, roleCode],
      );
      assignedCodes.push(roleCode);
    }
    res.status(201).json({ id: userId, email, name, status: 'ACTIVE', roles: assignedCodes });
  } catch (error: unknown) {
    if (isDbError(error) && error.code === '23505') {
      res.status(409).json({ error: 'A user with this email already exists' });
      return;
    }
    throw error;
  }
});

app.put('/api/admin/users/:id/permissions', authenticate, requireRoles('SUPER_ADMIN'), async (req: Request, res: Response) => {
  await ensureUserPermissionsTable();
  const userId = req.params.id;
  const permissions = Array.isArray(req.body.permissions)
    ? (req.body.permissions as unknown[]).filter((p): p is string => typeof p === 'string')
    : [];
  const allPerms = await pool.query<{ id: string; code: string }>('SELECT id, code FROM permissions');
  const selected = new Set(permissions);
  for (const perm of allPerms.rows) {
    await pool.query(
      `INSERT INTO user_permissions (user_id, permission_id, granted)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, permission_id) DO UPDATE SET granted = EXCLUDED.granted`,
      [userId, perm.id, selected.has(perm.code)],
    );
  }
  res.json({ id: userId, permissions: Array.from(selected) });
});

app.patch('/api/admin/users/:id/status', authenticate, requireRoles('SUPER_ADMIN'), async (req: Request, res: Response) => {
  const status = typeof req.body.status === 'string' ? req.body.status : '';
  if (!['ACTIVE', 'INACTIVE'].includes(status)) {
    res.status(400).json({ error: 'Status must be ACTIVE or INACTIVE' });
    return;
  }
  const { rowCount } = await pool.query('UPDATE users SET status = $1, updated_at = now() WHERE id = $2', [status, req.params.id]);
  if (!rowCount) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ id: req.params.id, status });
});

app.get('/api/admin/roles', authenticate, requireRoles('SUPER_ADMIN'), async (_req: Request, res: Response) => {
  const { rows } = await pool.query(
    `SELECT r.id, r.code, r.name, COALESCE(json_agg(DISTINCT p.code) FILTER (WHERE p.code IS NOT NULL), '[]') AS permissions
     FROM roles r LEFT JOIN role_permissions rp ON rp.role_id = r.id
     LEFT JOIN permissions p ON p.id = rp.permission_id GROUP BY r.id ORDER BY r.code`,
  );
  res.json(rows);
});

app.get('/api/admin/permissions', authenticate, requireRoles('SUPER_ADMIN'), async (_req: Request, res: Response) => {
  const { rows } = await pool.query('SELECT id, code FROM permissions ORDER BY code');
  res.json(rows);
});

app.get('/api/departments', authenticate, requirePermission('departments.manage'), async (_req: Request, res: Response) => {
  const { rows } = await pool.query('SELECT id, code, name, description, active, archived_at FROM departments WHERE active = TRUE ORDER BY name');
  res.json(rows);
});

app.post('/api/departments', authenticate, requirePermission('departments.manage'), async (req: Request, res: Response) => {
  const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : null;
  if (!code || name.length < 2) {
    res.status(400).json({ error: 'Department code and name are required' });
    return;
  }
  try {
    const { rows } = await pool.query(
      'INSERT INTO departments (code, name, description, active) VALUES ($1,$2,$3,TRUE) RETURNING id, code, name, description, active, archived_at',
      [code, name, description],
    );
    res.status(201).json(rows[0]);
  } catch (error: unknown) {
    if (isDbError(error) && error.code === '23505') {
      res.status(409).json({ error: 'Department code must be unique' });
      return;
    }
    throw error;
  }
});

app.patch('/api/departments/:id', authenticate, requirePermission('departments.manage'), async (req: Request, res: Response) => {
  const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : null;
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : null;
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : null;
  if (!code || !name) {
    res.status(400).json({ error: 'Department code and name are required' });
    return;
  }
  try {
    const { rows } = await pool.query(
      `UPDATE departments SET code=$1, name=$2, description=$3, updated_at=now()
       WHERE id=$4 AND active=TRUE
       RETURNING id, code, name, description, active, archived_at`,
      [code, name, description, req.params.id],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Active department not found' });
      return;
    }
    res.json(rows[0]);
  } catch (error: unknown) {
    if (isDbError(error) && error.code === '23505') {
      res.status(409).json({ error: 'Department code must be unique' });
      return;
    }
    throw error;
  }
});

app.delete('/api/departments/:id', authenticate, requirePermission('departments.manage'), async (req: Request, res: Response) => {
  const reassignmentId = typeof req.body.reassignment_department_id === 'string' ? req.body.reassignment_department_id : null;
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : null;
  const inventory = await pool.query('SELECT COUNT(*)::int AS count FROM inventory_items WHERE department_id=$1 AND archived_at IS NULL', [req.params.id]);
  const transactions = await pool.query('SELECT COUNT(*)::int AS count FROM inventory_transactions WHERE department_id=$1', [req.params.id]);
  const inventoryCount = inventory.rows[0]?.count ?? 0;
  const transactionCount = transactions.rows[0]?.count ?? 0;

  if (reassignmentId) {
    const target = await pool.query('SELECT id FROM departments WHERE id=$1 AND active=TRUE', [reassignmentId]);
    if (!target.rowCount) {
      res.status(400).json({ error: 'Reassignment department does not exist or is archived' });
      return;
    }
    await pool.query('BEGIN');
    try {
      await pool.query('UPDATE inventory_items SET department_id=$1, updated_at=now() WHERE department_id=$2', [reassignmentId, req.params.id]);
      await pool.query(`UPDATE departments SET active=FALSE, archived_at=now(), archive_reason=$1, updated_at=now() WHERE id=$2`, [reason || 'Archived with inventory reassignment', req.params.id]);
      await pool.query('COMMIT');
      res.json({ archived: true, reassignedInventory: inventoryCount, reassignedTransactions: transactionCount });
      return;
    } catch (error) {
      await pool.query('ROLLBACK');
      throw error;
    }
  }

  if (inventoryCount > 0 || transactionCount > 0) {
    res.status(409).json({
      error: 'Department contains records. Reassign inventory and/or archive the department instead.',
      inventoryCount,
      transactionCount,
    });
    return;
  }
  const { rows } = await pool.query(
    `UPDATE departments SET active=FALSE, archived_at=now(), archive_reason=$1, updated_at=now()
     WHERE id=$2 AND active=TRUE
     RETURNING id`,
    [reason || 'Archived', req.params.id],
  );
  if (!rows[0]) {
    res.status(404).json({ error: 'Active department not found' });
    return;
  }
  res.json({ archived: true });
});

app.get('/api/inventory/excel-preview', authenticate, requireRoles('SUPER_ADMIN'), async (_req: Request, res: Response) => {
  const workbookPath = path.resolve(process.cwd(), '../../files/GEUC_INVENTORY_SOUND_AND_MUSIC_DEPT_AUTOMATED (2).xlsx');
  const workbook = XLSX.readFile(workbookPath);
  const sheet = workbook.Sheets.Inventory;
  if (!sheet) {
    res.status(404).json({ error: 'Inventory worksheet not found in source workbook' });
    return;
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  const populated = rows.filter((row) => Object.values(row).some((value) => value !== null && value !== ''));
  res.json({
    sourceFile: 'GEUC_INVENTORY_SOUND_AND_MUSIC_DEPT_AUTOMATED (2).xlsx',
    sheet: 'Inventory',
    rowCount: populated.length,
    preview: populated.slice(0, 50),
  });
});

app.post('/api/inventory/excel-import-sound-music', authenticate, requireRoles('SUPER_ADMIN'), async (req: Request, res: Response) => {
  const department = await pool.query(
    `SELECT id, name FROM departments WHERE active=TRUE AND (name ILIKE '%sound%music%' OR name ILIKE '%music%sound%') ORDER BY name LIMIT 1`,
  );
  if (!department.rowCount) {
    res.status(404).json({ error: 'An active Sound & Music department is required for workbook import' });
    return;
  }
  const departmentId = department.rows[0]?.id as string;
  const workbookPath = path.resolve(process.cwd(), '../../files/GEUC_INVENTORY_SOUND_AND_MUSIC_DEPT_AUTOMATED (2).xlsx');
  const workbook = XLSX.readFile(workbookPath);
  const sheet = workbook.Sheets.Inventory;
  if (!sheet) {
    res.status(404).json({ error: 'Inventory worksheet not found' });
    return;
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  const populated = rows.filter((row) => Object.values(row).some((value) => value !== null && value !== ''));
  const client = await pool.connect();
  let imported = 0;
  let skipped = 0;
  try {
    await client.query('BEGIN');
    for (let index = 0; index < populated.length; index += 1) {
      const row = populated[index];
      if (!row) continue;
      const sourceRow = index + 2;
      const legacyCode = String(row['Item Code'] ?? '').trim() || null;
      const existing = await client.query(
        'SELECT 1 FROM inventory_source_refs WHERE source_file=$1 AND source_sheet=$2 AND source_row=$3',
        ['GEUC_INVENTORY_SOUND_AND_MUSIC_DEPT_AUTOMATED (2).xlsx', 'Inventory', sourceRow],
      );
      if (existing.rowCount) {
        skipped += 1;
        continue;
      }
      const name = String(row['Item Name'] ?? '').trim();
      if (!name) continue;
      const typeValue = String(row['Type'] ?? '').trim();
      const trackingType = typeValue === 'Bulk' || typeValue === '1' ? 'QUANTITY_STOCK' : 'INDIVIDUAL_ASSET';
      const quantityText = String(row['Quantity'] ?? '').trim();
      const numericQuantity = Number.parseFloat(quantityText.replace(/[^0-9.]/g, ''));
      const quantity = Number.isFinite(numericQuantity) ? numericQuantity : null;
      const activeCode = `GEUC-SM-${String(index + 1).padStart(4, '0')}`;
      const condition = row['Current\nCondition'] == null ? null : String(row['Current\nCondition']);
      const location = row.Location == null ? null : String(row.Location);
      const description = row.Description == null ? null : String(row.Description);
      const result = await client.query(
        `INSERT INTO inventory_items
         (name, category, subcategory, department_id, tracking_type, quantity, quantity_unit,
          original_quantity_description, legacy_code, current_inventory_code, description,
          acquisition_type, giver, acquisition_date, purchase_cost, current_value, condition,
          physical_location, years_in_service, currency)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'ETB')
         RETURNING id`,
        [
          name,
          row.Category == null ? 'Uncategorized' : String(row.Category),
          row.Subcatagory == null ? null : String(row.Subcatagory),
          departmentId,
          trackingType,
          quantity,
          quantityText || null,
          quantityText || null,
          legacyCode,
          activeCode,
          description,
          row['Acquisition Type'] == null ? null : String(row['Acquisition Type']),
          row.Giver == null ? null : String(row.Giver),
          null,
          null,
          row['Current\nValue'] == null ? null : Number(row['Current\nValue']) || null,
          condition,
          location,
          row['Years of\nService'] == null ? null : Number(row['Years of\nService']) || null,
        ],
      );
      const itemId = result.rows[0]?.id as string;
      await client.query(
        `INSERT INTO inventory_source_refs (inventory_item_id, source_file, source_sheet, source_row, source_code, raw_data)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
        [
          itemId,
          'GEUC_INVENTORY_SOUND_AND_MUSIC_DEPT_AUTOMATED (2).xlsx',
          'Inventory',
          sourceRow,
          legacyCode,
          JSON.stringify(row),
        ],
      );
      imported += 1;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  res.json({ imported, skipped, department: department.rows[0]?.name, sourceRows: populated.length });
});

app.get('/api/departments/:id/inventory', authenticate, requirePermission('inventory.view'), async (req: Request, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const department = await pool.query('SELECT id, code, name, description, active FROM departments WHERE id=$1', [req.params.id]);
  if (!department.rowCount) {
    res.status(404).json({ error: 'Department not found' });
    return;
  }
  const params: unknown[] = [req.params.id];
  let searchClause = '';
  if (search) {
    params.push(`%${search}%`);
    searchClause = 'AND (i.name ILIKE $2 OR i.legacy_code ILIKE $2 OR i.current_inventory_code ILIKE $2)';
  }
  const { rows } = await pool.query(
    `SELECT i.* FROM inventory_items i
     WHERE i.department_id=$1 AND i.archived_at IS NULL ${searchClause}
     ORDER BY i.created_at DESC LIMIT 250`,
    params,
  );
  const summary = await pool.query(
    `SELECT COUNT(*)::int AS items,
            COALESCE(SUM(CASE WHEN tracking_type='QUANTITY_STOCK' THEN COALESCE(quantity,0) ELSE 0 END),0) AS quantity,
            COALESCE(SUM(COALESCE(current_value,purchase_cost,estimated_value,0)),0) AS estimated_value
     FROM inventory_items WHERE department_id=$1 AND archived_at IS NULL`,
    [req.params.id],
  );
  res.json({ department: department.rows[0], items: rows, summary: summary.rows[0] });
});

app.post('/api/departments/:id/inventory', authenticate, requirePermission('inventory.create'), async (req: Request, res: Response) => {
  const department = await pool.query('SELECT id FROM departments WHERE id=$1 AND active=TRUE', [req.params.id]);
  if (!department.rowCount) {
    res.status(404).json({ error: 'Active department not found' });
    return;
  }
  const parsed = inventorySchema.safeParse({ ...req.body, department_id: req.params.id });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const data = parsed.data;
  try {
    const { rows } = await pool.query(
      `INSERT INTO inventory_items
       (name, category, subcategory, department_id, tracking_type, quantity_mode, quantity, quantity_unit,
        pieces_per_package, original_quantity_description, legacy_code, current_inventory_code,
        description, barcode, serial_number, acquisition_type, giver, acquisition_date,
        purchase_cost, current_value, condition, physical_location, responsible_person,
        maintenance_status, estimated_value, currency)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
       RETURNING *`,
      [
        data.name, data.category, data.subcategory, req.params.id, data.tracking_type, data.quantity_mode,
        data.quantity, data.quantity_unit, data.pieces_per_package, data.original_quantity_description,
        data.legacy_code, data.current_inventory_code, data.description, data.barcode, data.serial_number,
        data.acquisition_type, data.giver, data.acquisition_date, data.purchase_cost, data.current_value,
        data.condition, data.physical_location, data.responsible_person, data.maintenance_status,
        data.current_value ?? data.estimated_value, data.currency,
      ],
    );
    await pool.query(
      'INSERT INTO inventory_transactions (inventory_item_id, department_id, action, quantity, actor_id, notes) VALUES ($1,$2,$3,$4,$5,$6)',
      [rows[0]?.id, req.params.id, 'CREATED', data.quantity ?? 1, authenticatedUser(req), 'Department inventory created'],
    );
    res.status(201).json(rows[0]);
  } catch (error: unknown) {
    if (isDbError(error) && error.code === '23505') {
      res.status(409).json({ error: 'Inventory code must be unique' });
      return;
    }
    throw error;
  }
});

app.patch('/api/departments/:departmentId/inventory/:itemId', authenticate, requirePermission('inventory.update'), async (req: Request, res: Response) => {
  const parsed = inventorySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const data = parsed.data;
  const { rows } = await pool.query(
    `UPDATE inventory_items SET
       name=COALESCE($1,name), category=COALESCE($2,category), subcategory=COALESCE($3,subcategory),
       tracking_type=COALESCE($4,tracking_type), quantity_mode=COALESCE($5,quantity_mode),
       quantity=COALESCE($6,quantity), quantity_unit=COALESCE($7,quantity_unit),
       pieces_per_package=COALESCE($8,pieces_per_package), original_quantity_description=COALESCE($9,original_quantity_description),
       legacy_code=COALESCE($10,legacy_code), current_inventory_code=COALESCE($11,current_inventory_code),
       description=COALESCE($12,description), barcode=COALESCE($13,barcode), serial_number=COALESCE($14,serial_number),
       acquisition_type=COALESCE($15,acquisition_type), giver=COALESCE($16,giver), acquisition_date=COALESCE($17,acquisition_date),
       purchase_cost=COALESCE($18,purchase_cost), current_value=COALESCE($19,current_value),
       condition=COALESCE($20,condition), physical_location=COALESCE($21,physical_location),
       responsible_person=COALESCE($22,responsible_person), maintenance_status=COALESCE($23,maintenance_status),
       currency=COALESCE($24,currency), updated_at=now()
     WHERE id=$25 AND department_id=$26 AND archived_at IS NULL
     RETURNING *`,
    [
      data.name, data.category, data.subcategory, data.tracking_type, data.quantity_mode,
      data.quantity, data.quantity_unit, data.pieces_per_package, data.original_quantity_description,
      data.legacy_code, data.current_inventory_code, data.description, data.barcode, data.serial_number,
      data.acquisition_type, data.giver, data.acquisition_date, data.purchase_cost, data.current_value,
      data.condition, data.physical_location, data.responsible_person, data.maintenance_status,
      data.currency, req.params.itemId, req.params.departmentId,
    ],
  );
  if (!rows[0]) {
    res.status(404).json({ error: 'Department inventory item not found' });
    return;
  }
  res.json(rows[0]);
});

app.get('/api/inventory', authenticate, requirePermission('inventory.view'), async (req: Request, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const departmentId = typeof req.query.department === 'string' ? req.query.department : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const condition = typeof req.query.condition === 'string' ? req.query.condition.trim() : '';
  const itemType = typeof req.query.itemType === 'string' ? req.query.itemType.trim() : '';
  const page = Math.max(1, Number.parseInt(typeof req.query.page === 'string' ? req.query.page : '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(typeof req.query.pageSize === 'string' ? req.query.pageSize : '25', 10) || 25));
  const sortColumns: Record<string, string> = {
    name: 'i.name', department: 'd.name', category: 'i.category', condition: 'i.condition',
    location: 'i.physical_location', responsible: 'i.responsible_person', created_at: 'i.created_at',
  };
  const sort = typeof req.query.sort === 'string' && sortColumns[req.query.sort] ? req.query.sort : 'created_at';
  const direction = req.query.direction === 'asc' ? 'ASC' : 'DESC';
  const params: unknown[] = [];
  const clauses = ['i.archived_at IS NULL'];
  if (search) {
    params.push(`%${search}%`);
    clauses.push(`(i.name ILIKE $${params.length} OR i.category ILIKE $${params.length} OR i.subcategory ILIKE $${params.length} OR i.legacy_code ILIKE $${params.length} OR i.current_inventory_code ILIKE $${params.length})`);
  }
  if (departmentId) {
    params.push(departmentId);
    clauses.push(`i.department_id = $${params.length}`);
  }
  if (category) {
    params.push(category);
    clauses.push(`i.category = $${params.length}`);
  }
  if (condition) {
    params.push(condition);
    clauses.push(`i.condition = $${params.length}`);
  }
  if (itemType && ['INDIVIDUAL_ASSET', 'QUANTITY_STOCK'].includes(itemType)) {
    params.push(itemType);
    clauses.push(`i.tracking_type = $${params.length}`);
  }
  const where = clauses.join(' AND ');
  const pageOffset = (page - 1) * pageSize;
  params.push(pageSize, pageOffset);
  const limitIndex = params.length - 1;
  const offsetIndex = params.length;
  const { rows } = await pool.query(
    `SELECT i.*, d.name AS department_name, d.code AS department_code
     FROM inventory_items i LEFT JOIN departments d ON d.id=i.department_id
     WHERE ${where}
     ORDER BY ${sortColumns[sort]} ${direction}
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    params,
  );
  const countParams = params.slice(0, params.length - 2);
  const count = await pool.query(
    `SELECT COUNT(*)::int AS total FROM inventory_items i LEFT JOIN departments d ON d.id=i.department_id WHERE ${where}`,
    countParams,
  );
  const summary = await pool.query(
    `SELECT COUNT(*)::int AS items,
            COALESCE(SUM(CASE WHEN i.tracking_type='QUANTITY_STOCK' THEN COALESCE(i.quantity,0) ELSE 0 END),0) AS quantity,
            COALESCE(SUM(COALESCE(i.current_value,i.purchase_cost,i.estimated_value,0)),0) AS estimated_value,
            (SELECT COUNT(*)::int FROM departments WHERE active=TRUE) AS departments,
            COUNT(*) FILTER (WHERE LOWER(COALESCE(i.condition,''))='damaged')::int AS damaged,
            COUNT(*) FILTER (WHERE LOWER(COALESCE(i.maintenance_status,'')) NOT IN ('','none'))::int AS maintenance
     FROM inventory_items i WHERE i.archived_at IS NULL`,
  );
  const total = count.rows[0]?.total ?? 0;
  res.json({ items: rows, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)), summary: summary.rows[0] });
});

app.post('/api/inventory', authenticate, requirePermission('inventory.create'), async (req: Request, res: Response) => {
  const parsed = inventorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  try {
    const { rows } = await pool.query(
      `INSERT INTO inventory_items
       (name, category, subcategory, department_id, tracking_type, quantity_mode, quantity, quantity_unit, pieces_per_package, original_quantity_description, legacy_code, current_inventory_code, description, barcode, serial_number, condition, physical_location, responsible_person, current_value, purchase_cost, acquisition_type, giver, acquisition_date, years_in_service, estimated_value, currency)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26) RETURNING *`,
      [
        data.name,
        data.category,
        data.subcategory,
        data.department_id,
        data.tracking_type,
        data.quantity_mode,
        data.quantity,
        data.quantity_unit,
        data.pieces_per_package,
        data.original_quantity_description,
        data.legacy_code,
        data.current_inventory_code,
        data.description,
        data.barcode,
        data.serial_number,
        data.condition,
        data.physical_location,
        data.responsible_person,
        data.current_value,
        data.purchase_cost,
        data.acquisition_type,
        data.giver,
        data.acquisition_date,
        data.years_in_service,
        data.estimated_value,
        data.currency,
      ],
    );
    await pool.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details) VALUES ($1,'CREATE','inventory_item',$2,$3)`,
      [authenticatedUser(req), rows[0]?.id, JSON.stringify({ name: rows[0]?.name })],
    );
    res.status(201).json(rows[0]);
  } catch (error: unknown) {
    if (isDbError(error) && error.code === '23505') {
      res.status(409).json({ error: 'Inventory code must be unique' });
      return;
    }
    throw error;
  }
});

app.patch('/api/inventory/:id', authenticate, requirePermission('inventory.update'), async (req: Request, res: Response) => {
  const parsed = inventorySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const data = parsed.data;
  const { rows } = await pool.query(
    `UPDATE inventory_items SET
       name=COALESCE($1,name), category=COALESCE($2,category), subcategory=COALESCE($3,subcategory),
       department_id=COALESCE($4,department_id), tracking_type=COALESCE($5,tracking_type),
       quantity=COALESCE($6,quantity), quantity_unit=COALESCE($7,quantity_unit),
       legacy_code=COALESCE($8,legacy_code), current_inventory_code=COALESCE($9,current_inventory_code),
       description=COALESCE($10,description), barcode=COALESCE($11,barcode), serial_number=COALESCE($12,serial_number),
       condition=COALESCE($13,condition), physical_location=COALESCE($14,physical_location),
       responsible_person=COALESCE($15,responsible_person), current_value=COALESCE($16,current_value),
       purchase_cost=COALESCE($17,purchase_cost), acquisition_type=COALESCE($18,acquisition_type),
       giver=COALESCE($19,giver), acquisition_date=COALESCE($20,acquisition_date),
       years_in_service=COALESCE($21,years_in_service), updated_at=now()
     WHERE id=$22 AND archived_at IS NULL RETURNING *`,
    [data.name, data.category, data.subcategory, data.department_id, data.tracking_type, data.quantity,
      data.quantity_unit, data.legacy_code, data.current_inventory_code, data.description, data.barcode,
      data.serial_number, data.condition, data.physical_location, data.responsible_person,
      data.current_value, data.purchase_cost, data.acquisition_type, data.giver, data.acquisition_date,
      data.years_in_service, req.params.id],
  );
  if (!rows[0]) {
    res.status(404).json({ error: 'Inventory item not found' });
    return;
  }
  res.json(rows[0]);
});

app.delete('/api/inventory/:id', authenticate, requirePermission('inventory.update'), async (req: Request, res: Response) => {
  const reason = typeof req.body.reason === 'string' ? req.body.reason : 'Archived from central inventory';
  const { rows } = await pool.query(
    `UPDATE inventory_items SET archived_at=now(), archive_reason=$1, status='ARCHIVED', updated_at=now()
     WHERE id=$2 AND archived_at IS NULL RETURNING id`,
    [reason, req.params.id],
  );
  if (!rows[0]) {
    res.status(404).json({ error: 'Inventory item not found' });
    return;
  }
  await pool.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
     VALUES ($1,'ARCHIVE','inventory_item',$2,$3)`,
    [authenticatedUser(req), req.params.id, JSON.stringify({ reason })],
  );
  res.json({ archived: true });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: 'Internal server error' });
});

const port = Number(process.env.PORT || 4000);
if (!process.env.VERCEL) {
  app.listen(port, () => console.log(`GEUC Inventory API listening on ${port}`));
}

export { app };
export default app;
