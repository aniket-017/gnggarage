import type { FastifyInstance, FastifyRequest } from 'fastify';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { ApplyInput, Language } from '@gng/shared';
import { db, schema as s } from '../db/index.js';
import { HttpError, getJobDetail } from '../services.js';
import { understand, type AiContext, type InputKind } from '../ai/gemini.js';
import type { AiResult } from '@gng/shared';
import { applyCommand } from '../ai/apply.js';

const AUDIO = /^audio\//;
const IMAGE = /^image\//;

export async function aiRoutes(app: FastifyInstance) {
  app.addHook('onRequest', app.authenticate);

  /**
   * Step 1: phone uploads a voice clip or photo.
   * Returns what the AI understood. Nothing is saved to the garage's data yet.
   * Query: kind=voice|photo, jobId (optional), screen (optional),
   *        hint (optional): what the phone's live speech recogniser heard, sent with the audio.
   */
  app.post('/ai/understand', async (req) => {
    const started = Date.now();
    const q = z
      .object({
        kind: z.enum(['voice', 'photo']),
        jobId: z.string().uuid().optional(),
        screen: z.string().max(40).default('home'),
        hint: z.string().max(1000).optional(),
      })
      .parse(req.query);
    req.log.info(
      { kind: q.kind, screen: q.screen, jobId: q.jobId ?? null, hasHint: Boolean(q.hint), garageId: req.user.garageId },
      '[ai] understand request received',
    );

    const file = await req.file();
    if (!file) {
      req.log.warn('[ai] no multipart file in request');
      throw new HttpError(400, 'No recording or photo received');
    }
    const rawMime = file.mimetype;
    let mimeType = rawMime;
    // Android records .m4a (expo-audio) or .wav (live speech recogniser); some clients send octet-stream.
    if (q.kind === 'voice' && !AUDIO.test(mimeType)) mimeType = /\.wav$/i.test(file.filename ?? '') ? 'audio/wav' : 'audio/mp4';
    if (q.kind === 'photo' && !IMAGE.test(mimeType)) mimeType = 'image/jpeg';
    const data = await file.toBuffer();
    req.log.info(
      {
        filename: file.filename,
        rawMime,
        mimeType,
        bytes: data.length,
        fieldname: file.fieldname,
      },
      '[ai] file buffered',
    );
    if (data.length < 500) {
      req.log.warn({ bytes: data.length }, '[ai] file too small');
      throw new HttpError(400, 'Recording is too short. Hold the button and speak.');
    }

    const { garageId } = req.user;
    const ctx = await buildContext(garageId, q.screen, q.jobId);
    req.log.info(
      {
        language: ctx.language,
        parts: ctx.parts.length,
        openJob: ctx.openJob?.number ?? null,
        hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      },
      '[ai] context ready, calling Gemini',
    );

    let result;
    try {
      result = await understand({ data, mimeType }, q.kind, ctx, { hint: q.hint });
    } catch (err) {
      req.log.error(
        { err, ms: Date.now() - started, kind: q.kind, bytes: data.length },
        '[ai] understand failed',
      );
      throw err;
    }

    return saveCommand(req, q.kind, mimeType, result, started);
  });

  /**
   * Same as /ai/understand, but the phone sends the words its live speech recogniser heard
   * instead of audio (older Android phones that can't save the audio while transcribing).
   */
  app.post('/ai/understand-text', async (req) => {
    const started = Date.now();
    const b = z
      .object({
        text: z.string().trim().min(2, 'Nothing was heard. Please speak again.').max(2000),
        jobId: z.string().uuid().nullable().optional(),
        screen: z.string().max(40).default('home'),
      })
      .parse(req.body);
    req.log.info({ screen: b.screen, jobId: b.jobId ?? null, textLen: b.text.length }, '[ai] understand-text request');
    const ctx = await buildContext(req.user.garageId, b.screen, b.jobId ?? undefined);
    const result = await understand(null, 'text', ctx, { text: b.text });
    return saveCommand(req, 'text', null, result, started);
  });

  /** Step 2: mechanic tapped ✓ on the confirm card (possibly after editing). */
  app.post('/ai/apply', async (req) => {
    const body = ApplyInput.extend({ commandId: z.string().uuid().optional() }).parse(req.body);
    const { garageId } = req.user;
    req.log.info(
      {
        commandId: body.commandId ?? null,
        intent: body.result.intent,
        jobId: body.jobId ?? null,
        garageId,
      },
      '[ai] apply request',
    );
    try {
      const res = await applyCommand(garageId, body.result, body.jobId ?? null);
      if (body.commandId) {
        await db
          .update(s.aiCommands)
          .set({ confirmed: true, confirmedJson: body.result, updatedAt: new Date() })
          .where(and(eq(s.aiCommands.id, body.commandId), eq(s.aiCommands.garageId, garageId)));
      }
      req.log.info({ intent: body.result.intent, jobId: res.jobId ?? null, message: res.message }, '[ai] apply ok');
      return res;
    } catch (err) {
      req.log.error({ err, intent: body.result.intent }, '[ai] apply failed');
      throw err;
    }
  });
}

/** Log the command (to measure accuracy later) and return it to the phone. */
async function saveCommand(req: FastifyRequest, kind: InputKind, mimeType: string | null, result: AiResult, started: number) {
  const { garageId, userId } = req.user;
  const latencyMs = Date.now() - started;
  const [cmd] = await db
    .insert(s.aiCommands)
    .values({
      garageId,
      userId,
      kind,
      mimeType,
      transcript: result.transcript,
      intent: result.intent,
      resultJson: result,
      latencyMs,
    })
    .returning({ id: s.aiCommands.id });
  req.log.info(
    {
      commandId: cmd.id,
      kind,
      intent: result.intent,
      transcript: result.transcript?.slice(0, 120) ?? null,
      reply: result.reply?.slice(0, 120) ?? null,
      plate: result.plate,
      items: result.items?.length ?? 0,
      complaints: result.complaints?.length ?? 0,
      latencyMs,
    },
    '[ai] understand ok',
  );
  return { commandId: cmd.id, result };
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
