import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

export const pool = connectionString
  ? new Pool({
      connectionString,
      ...(process.env.VERCEL ? { ssl: { rejectUnauthorized: false } } : {}),
    })
  : (new Proxy(
      {},
      {
        get() {
          throw new Error('DATABASE_URL is not configured');
        },
      },
    ) as pg.Pool);
