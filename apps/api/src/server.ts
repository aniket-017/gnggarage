import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { env } from './env.js';
import { HttpError } from './services.js';
import { authRoutes } from './routes/auth.js';
import { garageRoutes } from './routes/garage.js';
import { aiRoutes } from './routes/ai.js';
import { publicRoutes } from './routes/public.js';
import { mediaRoutes } from './routes/media.js';
import { adminRoutes } from './routes/admin.js';
import { DISABLED_MESSAGE, isGarageDisabled } from './garageStatus.js';

const here = path.dirname(fileURLToPath(import.meta.url));
/** The website lives in /frontend at the repo root; the API serves it as static files. */
const WEB_DIR = env.webDir ? path.resolve(env.webDir) : path.resolve(here, '../../../frontend');

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { userId: string; garageId: string };
    user: { userId: string; garageId: string };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export async function buildServer() {
  // trustProxy: nginx in front sets X-Forwarded-Proto/Host, used for links sent to customers.
  const app = Fastify({ logger: { level: 'info' }, bodyLimit: 2 * 1024 * 1024, trustProxy: true });

  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: env.jwtSecret, sign: { expiresIn: '180d' } });
  await app.register(multipart, { limits: { fileSize: 12 * 1024 * 1024, files: 1 } });

  app.decorate('authenticate', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.code(401).send({ error: 'Please log in again' });
    }
    if (await isGarageDisabled(req.user.garageId)) return reply.code(403).send({ error: DISABLED_MESSAGE });
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: err.issues[0]?.message ?? 'Invalid input' });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: (err as Error).message });
    app.log.error(err);
    return reply.code(500).send({ error: 'Something went wrong. Please try again.' });
  });

  // Everything the app and the website call lives under /api.
  await app.register(
    async (api) => {
      api.get('/health', async () => ({ ok: true }));
      await api.register(publicRoutes);
      await api.register(mediaRoutes);
      await api.register(authRoutes);
      await api.register(garageRoutes);
      await api.register(aiRoutes);
      await api.register(adminRoutes);
    },
    { prefix: '/api' },
  );

  // Website: /, /privacy/, /terms/, /delete-account/, /contact/ ...
  if (existsSync(WEB_DIR)) {
    await app.register(fastifyStatic, {
      root: WEB_DIR,
      index: ['index.html'],
      redirect: true,
      cacheControl: true,
      maxAge: '1h',
    });
  } else {
    app.log.warn(`Website folder not found at ${WEB_DIR}; only the API is served.`);
  }

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.method !== 'GET' || !existsSync(WEB_DIR)) {
      return reply.code(404).send({ error: 'Not found' });
    }
    return reply.code(404).type('text/html').sendFile('404.html');
  });
  return app;
}

// PM2 runs `node node_modules/tsx/dist/cli.mjs apps/api/src/server.ts`, so argv[1]
// is cli.mjs — check the whole argv (and import.meta) rather than only argv[1].
const thisFile = fileURLToPath(import.meta.url).replace(/\\/g, '/');
const isMain = process.argv.some((arg) => {
  const normalized = String(arg).replace(/\\/g, '/');
  return (
    normalized === thisFile ||
    normalized.endsWith('apps/api/src/server.ts') ||
    normalized.endsWith('apps/api/src/server.js') ||
    normalized === 'src/server.ts' ||
    normalized === 'src/server.js' ||
    normalized.endsWith('/src/server.ts') ||
    normalized.endsWith('/src/server.js')
  );
});

if (isMain) {
  try {
    const app = await buildServer();
    await app.listen({ port: env.port, host: '0.0.0.0' });
  } catch (err) {
    console.error('Failed to start gnggarage-api:', err);
    process.exit(1);
  }
}
