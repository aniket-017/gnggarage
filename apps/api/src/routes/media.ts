import type { FastifyInstance, FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema as s } from '../db/index.js';
import { env } from '../env.js';
import { checkFileLink, checkPdfLink, readStored } from '../files.js';
import { renderJobPdf } from '../pdf.js';

/** Public address of the server, for links that leave the app (WhatsApp). */
export function publicBase(req: FastifyRequest) {
  if (env.publicUrl) return env.publicUrl;
  return `${req.protocol}://${req.host}`;
}

const MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/**
 * Links that work without logging in, because they carry a signature:
 * photos and logos for the app, and bill / estimate PDFs for customers.
 */
export async function mediaRoutes(app: FastifyInstance) {
  app.get('/files/*', async (req, reply) => {
    const key = (req.params as { '*': string })['*'];
    const { e, s: sig } = z.object({ e: z.string().optional(), s: z.string().optional() }).parse(req.query);
    if (!checkFileLink(key, e, sig)) return reply.code(403).send({ error: 'Link expired' });
    let data: Buffer;
    try {
      data = await readStored(key);
    } catch {
      return reply.code(404).send({ error: 'Not found' });
    }
    return reply
      .type(MIME[key.split('.').pop() ?? ''] ?? 'application/octet-stream')
      .header('Cache-Control', 'private, max-age=604800, immutable')
      .send(data);
  });

  app.get('/pdf/:kind/:jobId', async (req, reply) => {
    const { kind, jobId } = z
      .object({ kind: z.enum(['bill', 'estimate']), jobId: z.string().uuid() })
      .parse(req.params);
    const { s: sig, dl } = z.object({ s: z.string().optional(), dl: z.string().optional() }).parse(req.query);
    if (!checkPdfLink(kind, jobId, sig)) return reply.code(403).send({ error: 'Invalid link' });
    const [job] = await db.select({ garageId: s.jobCards.garageId }).from(s.jobCards).where(eq(s.jobCards.id, jobId));
    if (!job) return reply.code(404).send({ error: 'Not found' });
    const { pdf, filename } = await renderJobPdf(job.garageId, jobId, kind);
    return reply
      .type('application/pdf')
      .header('Content-Disposition', `${dl ? 'attachment' : 'inline'}; filename="${filename}"`)
      .header('Cache-Control', 'private, no-cache')
      .send(pdf);
  });
}
