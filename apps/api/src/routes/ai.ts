import type { FastifyInstance } from 'fastify';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { ApplyInput, Language } from '@gng/shared';
import { db, schema as s } from '../db/index.js';
import { HttpError, getJobDetail } from '../services.js';
import { understand, type AiContext } from '../ai/gemini.js';
import { applyCommand } from '../ai/apply.js';

const AUDIO = /^audio\//;
const IMAGE = /^image\//;

export async function aiRoutes(app: FastifyInstance) {
  app.addHook('onRequest', app.authenticate);

  /**
   * Step 1: phone uploads a voice clip or photo.
   * Returns what the AI understood. Nothing is saved to the garage's data yet.
   * Query: kind=voice|photo, jobId (optional), screen (optional)
   */
  app.post('/ai/understand', async (req) => {
    const q = z
      .object({
        kind: z.enum(['voice', 'photo']),
        jobId: z.string().uuid().optional(),
        screen: z.string().max(40).default('home'),
      })
      .parse(req.query);
    const file = await req.file();
    if (!file) throw new HttpError(400, 'No recording or photo received');
    let mimeType = file.mimetype;
    // Android records .m4a; some clients send octet-stream.
    if (q.kind === 'voice' && !AUDIO.test(mimeType)) mimeType = 'audio/mp4';
    if (q.kind === 'photo' && !IMAGE.test(mimeType)) mimeType = 'image/jpeg';
    const data = await file.toBuffer();
    if (data.length < 500) throw new HttpError(400, 'Recording is too short. Hold the button and speak.');

    const { garageId, userId } = req.user;
    const ctx = await buildContext(garageId, q.screen, q.jobId);
    const started = Date.now();
    const result = await understand({ data, mimeType }, q.kind, ctx);
    const [cmd] = await db
      .insert(s.aiCommands)
      .values({
        garageId,
        userId,
        kind: q.kind,
        mimeType,
        transcript: result.transcript,
        intent: result.intent,
        resultJson: result,
        latencyMs: Date.now() - started,
      })
      .returning({ id: s.aiCommands.id });
    return { commandId: cmd.id, result };
  });

  /** Step 2: mechanic tapped ✓ on the confirm card (possibly after editing). */
  app.post('/ai/apply', async (req) => {
    const body = ApplyInput.extend({ commandId: z.string().uuid().optional() }).parse(req.body);
    const { garageId } = req.user;
    const res = await applyCommand(garageId, body.result, body.jobId ?? null);
    if (body.commandId) {
      await db
        .update(s.aiCommands)
        .set({ confirmed: true, confirmedJson: body.result, updatedAt: new Date() })
        .where(and(eq(s.aiCommands.id, body.commandId), eq(s.aiCommands.garageId, garageId)));
    }
    return res;
  });
}

async function buildContext(garageId: string, screen: string, jobId?: string): Promise<AiContext> {
  const [garage] = await db.select().from(s.garages).where(eq(s.garages.id, garageId));
  const parts = await db
    .select({ name: s.inventoryItems.name, aliases: s.inventoryItems.aliases, sellPrice: s.inventoryItems.sellPrice })
    .from(s.inventoryItems)
    .where(eq(s.inventoryItems.garageId, garageId));
  const customers = await db
    .select({ name: s.customers.name })
    .from(s.customers)
    .where(eq(s.customers.garageId, garageId))
    .orderBy(desc(s.customers.updatedAt))
    .limit(40);
  let openJob: AiContext['openJob'] = null;
  if (jobId) {
    const j = await getJobDetail(db, garageId, jobId);
    openJob = {
      number: j.number,
      plate: j.vehicle.plate,
      vehicle: [j.vehicle.make, j.vehicle.model].filter(Boolean).join(' '),
      customer: j.customer?.name ?? null,
      status: j.status,
      items: j.items.map((i) => `${i.name} ${i.rate}`),
    };
  }
  return {
    language: Language.catch('hi').parse(garage.language),
    screen,
    openJob,
    parts,
    recentCustomers: customers.map((c) => c.name),
  };
}
