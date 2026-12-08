import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env } from '../env.js';
import * as schema from './schema.js';

/** Long-running Fastify/PM2 process: node-postgres pool + Neon pooled URL. */
export const pool = new pg.Pool({ connectionString: env.databaseUrl });
pool.on('error', (error) => {
  console.error('Postgres pool error:', error.message);
});

export const db = drizzle(pool, { schema });
export type DB = typeof db;
export { schema };
