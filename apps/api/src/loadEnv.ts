import { config } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');
const apiRoot = path.resolve(here, '..');

/**
 * Neon CLI writes DATABASE_URL (+ UNPOOLED) to the repo-root `.env.local`.
 * App secrets (JWT, Gemini, PORT, site) stay in `apps/api/.env`.
 * Later files override earlier ones.
 */
config({ path: path.join(repoRoot, '.env.local'), quiet: true });
config({ path: path.join(repoRoot, '.env'), quiet: true });
config({ path: path.join(apiRoot, '.env'), quiet: true });
