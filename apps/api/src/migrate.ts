import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { pool } from './db.js';

dotenv.config();
const here = path.dirname(fileURLToPath(import.meta.url));

try {
  for (const file of ['001_initial.sql', '002_department_inventory.sql', '003_inventory_module.sql']) {
    const sql = await fs.readFile(path.resolve(here, '../sql', file), 'utf8');
    await pool.query(sql);
  }
  console.log('Database migration completed.');
} finally {
  await pool.end();
}
