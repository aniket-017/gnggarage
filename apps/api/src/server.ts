import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import { ZodError } from 'zod';
import { env } from './env.js';
import { HttpError } from './services.js';
import { authRoutes } from './routes/auth.js';
import { garageRoutes } from './routes/garage.js';
import { aiRoutes } from './routes/ai.js';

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
  const app = Fastify({ logger: { level: 'info' }, bodyLimit: 2 * 1024 * 1024 });

  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: env.jwtSecret, sign: { expiresIn: '180d' } });
  await app.register(multipart, { limits: { fileSize: 12 * 1024 * 1024, files: 1 } });

  app.decorate('authenticate', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      reply.code(401).send({ error: 'Please log in again' });
    }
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

  app.get('/health', async () => ({ ok: true }));
  await app.register(authRoutes);
  await app.register(garageRoutes);
  await app.register(aiRoutes);
  return app;
}

const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('server.ts');
if (isMain) {
  const app = await buildServer();
  await app.listen({ port: env.port, host: '0.0.0.0' });
}
