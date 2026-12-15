import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { and, desc, eq, gte, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema as s } from '../db/index.js';
import { env } from '../env.js';
import { HttpError, istDate } from '../services.js';
import { forgetGarageStatus } from '../garageStatus.js';

/**
 * Super admin: one password (ADMIN_PASSWORD) for the internal dashboard at /admin/.
 * Admin tokens are separate from garage logins and last 12 hours.
 */

const TOKEN_HOURS = 12;
const DAY_MS = 86_400_000;

function sign(exp: number) {
  return createHmac('sha256', `${env.jwtSecret}:admin`).update(String(exp)).digest('base64url');
}

function issueToken() {
  const exp = Date.now() + TOKEN_HOURS * 3_600_000;
  return { token: `adm.${exp}.${sign(exp)}`, expiresAt: new Date(exp).toISOString() };
}

function validToken(token: string | undefined) {
  const m = /^adm\.(\d+)\.([\w-]+)$/.exec(token ?? '');
  if (!m) return false;
  const exp = Number(m[1]);
  if (exp < Date.now()) return false;
  const a = Buffer.from(sign(exp));
  const b = Buffer.from(m[2]);
  return a.length === b.length && timingSafeEqual(a, b);
}

function samePassword(given: string) {
  // Compare hashes so the comparison takes the same time whatever the length.
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(env.adminPassword).digest();
  return timingSafeEqual(a, b);
}

/** Wrong-password counter per IP: 8 tries per 15 minutes. */
const attempts = new Map<string, { n: number; until: number }>();
function tooMany(ip: string) {
  const a = attempts.get(ip);
  return !!a && a.until > Date.now() && a.n >= 8;
}
function failed(ip: string) {
  const a = attempts.get(ip);
  if (!a || a.until < Date.now()) attempts.set(ip, { n: 1, until: Date.now() + 15 * 60_000 });
  else a.n += 1;
}

async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!env.adminPassword) return reply.code(503).send({ error: 'Admin is switched off. Set ADMIN_PASSWORD on the server.' });
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!validToken(token)) return reply.code(401).send({ error: 'Please log in again' });
}

const int = sql<number>;

/** Values per day for the last `days` days (India time), with zeros for empty days. */
function fillDays(rows: { day: string; [k: string]: string | number }[], days: number, key: string): number[] {
  const out: number[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = istDate(new Date(Date.now() - i * DAY_MS));
    out.push(Number(rows.find((r) => r.day === day)?.[key] ?? 0));
  }
  return out;
}

function lastDays(days: number) {
  return Array.from({ length: days }, (_, i) => istDate(new Date(Date.now() - (days - 1 - i) * DAY_MS)));
}

const istDay = (col: unknown) => sql<string>`to_char(${col} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;

export async function adminRoutes(app: FastifyInstance) {
  app.post('/admin/login', async (req, reply) => {
    if (!env.adminPassword) return reply.code(503).send({ error: 'Admin is switched off. Set ADMIN_PASSWORD on the server.' });
    if (tooMany(req.ip)) return reply.code(429).send({ error: 'Too many tries. Wait 15 minutes.' });
    const { password } = z.object({ password: z.string().min(1).max(200) }).parse(req.body);
    if (!samePassword(password)) {
      failed(req.ip);
      req.log.warn({ ip: req.ip }, 'admin login failed');
      return reply.code(401).send({ error: 'Wrong password' });
    }
    attempts.delete(req.ip);
    return issueToken();
  });

  await app.register(async (admin) => {
    admin.addHook('onRequest', requireAdmin);
    admin.addHook('onSend', async (_req, reply) => {
      reply.header('Cache-Control', 'no-store');
    });

    /* ----- Overview: totals and 30-day trends ----- */
    admin.get('/admin/overview', async () => {
      const now = Date.now();
      const d7 = new Date(now - 7 * DAY_MS);
      const d30 = new Date(now - 30 * DAY_MS);
      const monthStart = new Date(`${istDate(new Date()).slice(0, 8)}01T00:00:00+05:30`);
      const todayStart = new Date(`${istDate(new Date())}T00:00:00+05:30`);

      const [g] = await db
        .select({
          total: int`count(*)::int`,
          new7: int`count(*) filter (where ${s.garages.createdAt} >= ${d7})::int`,
          new30: int`count(*) filter (where ${s.garages.createdAt} >= ${d30})::int`,
          disabled: int`count(*) filter (where ${s.garages.disabledAt} is not null)::int`,
        })
        .from(s.garages);
      const [active] = await db
        .select({
          a7: int`count(distinct ${s.jobCards.garageId}) filter (where ${s.jobCards.updatedAt} >= ${d7})::int`,
          a30: int`count(distinct ${s.jobCards.garageId}) filter (where ${s.jobCards.updatedAt} >= ${d30})::int`,
        })
        .from(s.jobCards);
      const [jobs] = await db
        .select({
          total: int`count(*)::int`,
          today: int`count(*) filter (where ${s.jobCards.createdAt} >= ${todayStart})::int`,
          month: int`count(*) filter (where ${s.jobCards.createdAt} >= ${monthStart})::int`,
        })
        .from(s.jobCards);
      const [bills] = await db
        .select({
          month: int`count(*) filter (where ${s.invoices.createdAt} >= ${monthStart})::int`,
          monthValue: int`coalesce(sum(${s.invoices.total}) filter (where ${s.invoices.createdAt} >= ${monthStart}), 0)::int`,
          allValue: int`coalesce(sum(${s.invoices.total}), 0)::int`,
        })
        .from(s.invoices);
      const [ai] = await db
        .select({
          today: int`count(*) filter (where ${s.aiCommands.createdAt} >= ${todayStart})::int`,
          month: int`count(*) filter (where ${s.aiCommands.createdAt} >= ${monthStart})::int`,
          d30: int`count(*) filter (where ${s.aiCommands.createdAt} >= ${d30})::int`,
          confirmed30: int`count(*) filter (where ${s.aiCommands.createdAt} >= ${d30} and ${s.aiCommands.confirmed})::int`,
          unknown30: int`count(*) filter (where ${s.aiCommands.createdAt} >= ${d30} and ${s.aiCommands.intent} = 'unknown')::int`,
          avgMs: int`coalesce(avg(${s.aiCommands.latencyMs}) filter (where ${s.aiCommands.createdAt} >= ${d30}), 0)::int`,
        })
        .from(s.aiCommands);
      const [leads] = await db
        .select({ open: int`count(*) filter (where not ${s.leads.handled})::int`, total: int`count(*)::int` })
        .from(s.leads);

      const signupRows = await db
        .select({ day: istDay(s.garages.createdAt), signups: int`count(*)::int` })
        .from(s.garages)
        .where(gte(s.garages.createdAt, d30))
        .groupBy(istDay(s.garages.createdAt));
      const jobRows = await db
        .select({ day: istDay(s.jobCards.createdAt), jobs: int`count(*)::int` })
        .from(s.jobCards)
        .where(gte(s.jobCards.createdAt, d30))
        .groupBy(istDay(s.jobCards.createdAt));
      const aiRows = await db
        .select({
          day: istDay(s.aiCommands.createdAt),
          ai: int`count(*)::int`,
          aiConfirmed: int`count(*) filter (where ${s.aiCommands.confirmed})::int`,
        })
        .from(s.aiCommands)
        .where(gte(s.aiCommands.createdAt, d30))
        .groupBy(istDay(s.aiCommands.createdAt));
      const intents = await db
        .select({ intent: s.aiCommands.intent, n: int`count(*)::int` })
        .from(s.aiCommands)
        .where(gte(s.aiCommands.createdAt, d30))
        .groupBy(s.aiCommands.intent)
        .orderBy(desc(int`count(*)`));

      const signups = fillDays(signupRows, 30, 'signups');
      const jobsByDay = fillDays(jobRows, 30, 'jobs');
      const aiByDay = fillDays(aiRows, 30, 'ai');
      const aiOk = fillDays(aiRows, 30, 'aiConfirmed');
      return {
        garages: { ...g, active7: active.a7, active30: active.a30 },
        jobs,
        bills,
        ai: { ...ai, confirmRate: ai.d30 ? ai.confirmed30 / ai.d30 : null },
        leads,
        days: lastDays(30).map((day, i) => ({ day, signups: signups[i], jobs: jobsByDay[i], ai: aiByDay[i], aiConfirmed: aiOk[i] })),
        intents: intents.map((x) => ({ intent: x.intent ?? 'none', n: x.n })),
      };
    });

    /* ----- Garages ----- */
    admin.get('/admin/garages', async (req) => {
      const { q } = z.object({ q: z.string().trim().max(80).optional() }).parse(req.query);
      const d30 = new Date(Date.now() - 30 * DAY_MS);
      const where = q
        ? or(ilike(s.garages.name, `%${q}%`), ilike(s.garages.phone, `%${q.replace(/\D/g, '') || q}%`), ilike(s.garages.address, `%${q}%`))
        : undefined;
      const rows = await db
        .select({
          id: s.garages.id,
          name: s.garages.name,
          phone: s.garages.phone,
          address: s.garages.address,
          language: s.garages.language,
          gstin: s.garages.gstin,
          createdAt: s.garages.createdAt,
          disabledAt: s.garages.disabledAt,
          jobs: int`(select count(*) from job_cards j where j.garage_id = garages.id)::int`,
          jobs30: int`(select count(*) from job_cards j where j.garage_id = garages.id and j.created_at >= ${d30})::int`,
          billed: int`(select coalesce(sum(i.total), 0) from invoices i where i.garage_id = garages.id)::int`,
          ai30: int`(select count(*) from ai_commands a where a.garage_id = garages.id and a.created_at >= ${d30})::int`,
          lastActive: sql<string | null>`greatest(
            (select max(j.updated_at) from job_cards j where j.garage_id = garages.id),
            (select max(a.created_at) from ai_commands a where a.garage_id = garages.id)
          )`,
        })
        .from(s.garages)
        .where(where)
        .orderBy(desc(s.garages.createdAt))
        .limit(500);
      return rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        disabledAt: r.disabledAt?.toISOString() ?? null,
        lastActive: r.lastActive ? new Date(r.lastActive).toISOString() : null,
      }));
    });

    admin.get('/admin/garages/:id', async (req) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const [garage] = await db.select().from(s.garages).where(eq(s.garages.id, id));
      if (!garage) throw new HttpError(404, 'Garage not found');
      const users = await db
        .select({ id: s.users.id, name: s.users.name, phone: s.users.phone, role: s.users.role, createdAt: s.users.createdAt })
        .from(s.users)
        .where(eq(s.users.garageId, id));
      const [counts] = await db
        .select({
          customers: int`(select count(*) from customers c where c.garage_id = ${id})::int`,
          vehicles: int`(select count(*) from vehicles v where v.garage_id = ${id})::int`,
          jobs: int`(select count(*) from job_cards j where j.garage_id = ${id})::int`,
          bills: int`(select count(*) from invoices i where i.garage_id = ${id})::int`,
          billed: int`(select coalesce(sum(i.total), 0) from invoices i where i.garage_id = ${id})::int`,
          udhaar: int`(select coalesce(sum(c.udhaar_balance), 0) from customers c where c.garage_id = ${id})::int`,
          stockItems: int`(select count(*) from inventory_items x where x.garage_id = ${id})::int`,
          photos: int`(select count(*) from job_photos p where p.garage_id = ${id})::int`,
          ai: int`(select count(*) from ai_commands a where a.garage_id = ${id})::int`,
          aiConfirmed: int`(select count(*) from ai_commands a where a.garage_id = ${id} and a.confirmed)::int`,
        })
        .from(sql`(select 1) as one`);
      const jobs = await db
        .select({
          id: s.jobCards.id,
          number: s.jobCards.number,
          status: s.jobCards.status,
          createdAt: s.jobCards.createdAt,
          plate: s.vehicles.plate,
          total: s.invoices.total,
        })
        .from(s.jobCards)
        .innerJoin(s.vehicles, eq(s.vehicles.id, s.jobCards.vehicleId))
        .leftJoin(s.invoices, eq(s.invoices.jobCardId, s.jobCards.id))
        .where(eq(s.jobCards.garageId, id))
        .orderBy(desc(s.jobCards.createdAt))
        .limit(12);
      return {
        garage: {
          id: garage.id,
          name: garage.name,
          phone: garage.phone,
          address: garage.address,
          gstin: garage.gstin,
          language: garage.language,
          createdAt: garage.createdAt.toISOString(),
          disabledAt: garage.disabledAt?.toISOString() ?? null,
        },
        users: users.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() })),
        counts,
        jobs: jobs.map((j) => ({ ...j, createdAt: j.createdAt.toISOString() })),
      };
    });

    admin.post('/admin/garages/:id/disable', async (req) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      await db.update(s.garages).set({ disabledAt: new Date(), updatedAt: new Date() }).where(eq(s.garages.id, id));
      forgetGarageStatus(id);
      req.log.warn({ garageId: id }, 'admin disabled garage');
      return { ok: true };
    });

    admin.post('/admin/garages/:id/enable', async (req) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      await db.update(s.garages).set({ disabledAt: null, updatedAt: new Date() }).where(eq(s.garages.id, id));
      forgetGarageStatus(id);
      req.log.warn({ garageId: id }, 'admin enabled garage');
      return { ok: true };
    });

    /* ----- AI command log: what the AI understood and whether the mechanic saved it ----- */
    admin.get('/admin/ai', async (req) => {
      const f = z
        .object({
          garageId: z.string().uuid().optional(),
          intent: z.string().max(40).optional(),
          status: z.enum(['all', 'saved', 'not-saved', 'unknown']).default('all'),
          kind: z.enum(['all', 'voice', 'photo', 'text']).default('all'),
        })
        .parse(req.query);
      const conds = [
        f.garageId ? eq(s.aiCommands.garageId, f.garageId) : undefined,
        f.intent ? eq(s.aiCommands.intent, f.intent) : undefined,
        f.kind !== 'all' ? eq(s.aiCommands.kind, f.kind) : undefined,
        f.status === 'saved' ? eq(s.aiCommands.confirmed, true) : undefined,
        f.status === 'not-saved' ? and(eq(s.aiCommands.confirmed, false), sql`${s.aiCommands.intent} <> 'unknown'`) : undefined,
        f.status === 'unknown' ? eq(s.aiCommands.intent, 'unknown') : undefined,
      ].filter(Boolean);
      const rows = await db
        .select({
          id: s.aiCommands.id,
          createdAt: s.aiCommands.createdAt,
          kind: s.aiCommands.kind,
          intent: s.aiCommands.intent,
          transcript: s.aiCommands.transcript,
          confirmed: s.aiCommands.confirmed,
          latencyMs: s.aiCommands.latencyMs,
          garageId: s.aiCommands.garageId,
          garageName: s.garages.name,
          result: s.aiCommands.resultJson,
          final: s.aiCommands.confirmedJson,
        })
        .from(s.aiCommands)
        .innerJoin(s.garages, eq(s.garages.id, s.aiCommands.garageId))
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(s.aiCommands.createdAt))
        .limit(200);
      return rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        reply: r.result?.reply ?? null,
        // Fields the mechanic changed on the confirm card before saving.
        changed: r.final && r.result ? changedFields(r.result as Record<string, unknown>, r.final as Record<string, unknown>) : [],
        result: undefined,
        final: undefined,
      }));
    });

    /* ----- Website leads ----- */
    admin.get('/admin/leads', async (req) => {
      const { kind } = z.object({ kind: z.enum(['all', 'pilot', 'contact', 'deletion']).default('all') }).parse(req.query);
      const rows = await db
        .select()
        .from(s.leads)
        .where(kind === 'all' ? undefined : eq(s.leads.kind, kind))
        .orderBy(desc(s.leads.createdAt))
        .limit(300);
      return rows.map((l) => ({
        id: l.id,
        kind: l.kind,
        name: l.name,
        phone: l.phone,
        garageName: l.garageName,
        city: l.city,
        message: l.message,
        handled: l.handled,
        createdAt: l.createdAt.toISOString(),
      }));
    });

    admin.post('/admin/leads/:id', async (req) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { handled } = z.object({ handled: z.boolean() }).parse(req.body);
      await db.update(s.leads).set({ handled, updatedAt: new Date() }).where(eq(s.leads.id, id));
      return { ok: true };
    });
  });
}

const COMPARE = [
  'intent', 'plate', 'make', 'model', 'customerName', 'customerPhone', 'km', 'complaints', 'items', 'stock',
  'status', 'paymentAmount', 'paymentMode', 'expenseAmount', 'reminderMonths', 'reminderKm',
] as const;

function changedFields(a: Record<string, unknown>, b: Record<string, unknown>) {
  return COMPARE.filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null));
}

