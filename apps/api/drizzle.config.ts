import { config } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'drizzle-kit';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');

// Neon writes .env.local; app secrets live in apps/api/.env
config({ path: path.join(repoRoot, '.env.local'), quiet: true });
config({ path: path.join(repoRoot, '.env'), quiet: true });
config({ path: path.join(here, '.env'), quiet: true });

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  throw new Error('Missing DATABASE_URL_UNPOOLED (or DATABASE_URL). Run neon deploy / neon env pull.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  // Migrations need the direct (non-pooler) connection.
  dbCredentials: { url },
});
