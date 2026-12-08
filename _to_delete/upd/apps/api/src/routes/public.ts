import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isValidIndianMobile, normalizePhone } from '@gng/shared';
import { db, schema as s } from '../db/index.js';
import { env } from '../env.js';
import { HttpError } from '../services.js';

/** Small in-memory limit so the website forms can't be spammed. */
const hits = new Map<string, number[]>();
function limit(ip: string, max = 8, windowMs = 60 * 60 * 1000) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) throw new HttpError(429, 'Too many requests. Please try again in an hour.');
  list.push(now);
  hits.set(ip, list);
}

const phone = z.string().refine(isValidIndianMobile, 'Enter a valid 10-digit mobile number');
const text = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

const Lead = z.object({
  kind: z.enum(['pilot', 'contact']),
  name: text(80),
  phone,
  garageName: text(120),
  city: text(80),
  message: text(2000),
  website: z.string().optional(), // honeypot: real people leave it empty
});

const Deletion = z.object({
  phone,
  name: text(80),
  message: text(1000),
  website: z.string().optional(),
});

/** Routes the website uses. No login needed. */
export async function publicRoutes(app: FastifyInstance) {
  app.get('/public/site', async () => env.site);

  app.post('/public/leads', async (req) => {
    const b = Lead.parse(req.body);
    if (b.website) return { ok: true }; // bot
    limit(req.ip);
    await db.insert(s.leads).values({
      kind: b.kind,
      name: b.name,
      phone: normalizePhone(b.phone),
      garageName: b.garageName,
      city: b.city,
      message: b.message,
      ip: req.ip,
    });
    return { ok: true };
  });

  app.post('/public/deletion-requests', async (req) => {
    const b = Deletion.parse(req.body);
    if (b.website) return { ok: true };
    limit(req.ip);
    await db.insert(s.leads).values({
      kind: 'deletion',
      name: b.name,
      phone: normalizePhone(b.phone),
      message: b.message,
      ip: req.ip,
    });
    return { ok: true };
  });
}
