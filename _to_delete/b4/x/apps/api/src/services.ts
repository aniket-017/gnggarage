import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import {
  normalizePhone,
  normalizePlate,
  type AiItem,
  type AiStockItem,
  type DaySummary,
  type Expense,
  type JobDetail,
  type Period,
  type PeriodSummary,
  type PhotoTag,
  type ReminderRow,
  type JobStatus,
  type JobSummary,
  type PaymentMode,
  type VehicleType,
} from '@gng/shared';
import { db, type DB, schema as s } from './db/index.js';
import { fileLink, pdfLink } from './files.js';

type Tx = Parameters<Parameters<DB['transaction']>[0]>[0];
export type Q = DB | Tx;

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/* ---------- Time (garages run on India time) ---------- */

const IST_OFFSET_MS = 330 * 60 * 1000;

export function startOfTodayIST(now = new Date()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET_MS);
}

/** Start of today, this week (Monday) or this month, India time. */
export function periodStartIST(period: Period, now = new Date()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  if (period === 'week') ist.setUTCDate(ist.getUTCDate() - ((ist.getUTCDay() + 6) % 7));
  if (period === 'month') ist.setUTCDate(1);
  return new Date(ist.getTime() - IST_OFFSET_MS);
}

/** YYYY-MM-DD of a moment, India time. */
export function istDate(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/* ---------- Customers and vehicles ---------- */

export async function findOrCreateCustomer(
  q: Q,
  garageId: string,
  input: { name?: string | null; phone?: string | null },
) {
  const phone = input.phone ? normalizePhone(input.phone) : null;
  if (phone && phone.length === 10) {
    const [existing] = await q
      .select()
      .from(s.customers)
      .where(and(eq(s.customers.garageId, garageId), eq(s.customers.phone, phone)))
      .limit(1);
    if (existing) {
      if (input.name && existing.name === 'Customer') {
        await q.update(s.customers).set({ name: input.name, updatedAt: new Date() }).where(eq(s.customers.id, existing.id));
      }
      return existing;
    }
  }
  if (!input.name && !phone) return null;
  const [created] = await q
    .insert(s.customers)
    .values({ garageId, name: input.name?.trim() || 'Customer', phone: phone && phone.length === 10 ? phone : null })
    .returning();
  return created;
}

export async function findVehicleByPlate(q: Q, garageId: string, plate: string) {
  const p = normalizePlate(plate);
  const [v] = await q
    .select()
    .from(s.vehicles)
    .where(and(eq(s.vehicles.garageId, garageId), eq(s.vehicles.plate, p)))
    .limit(1);
  return v ?? null;
}

export async function findOrCreateVehicle(
  q: Q,
  garageId: string,
  input: {
    plate: string;
    type?: VehicleType | null;
    make?: string | null;
    model?: string | null;
    km?: number | null;
    customerId?: string | null;
  },
) {
  const plate = normalizePlate(input.plate);
  if (plate.length < 4) throw new HttpError(400, 'Vehicle number is missing or too short');
  const existing = await findVehicleByPlate(q, garageId, plate);
  if (existing) {
    const patch: Partial<typeof s.vehicles.$inferInsert> = { updatedAt: new Date() };
    if (input.make && !existing.make) patch.make = input.make;
    if (input.model && !existing.model) patch.model = input.model;
    if (input.km) patch.lastKm = input.km;
    if (input.customerId && !existing.customerId) patch.customerId = input.customerId;
    const [updated] = await q.update(s.vehicles).set(patch).where(eq(s.vehicles.id, existing.id)).returning();
    return updated;
  }
  const [created] = await q
    .insert(s.vehicles)
    .values({
      garageId,
      plate,
      type: input.type ?? '2W',
      make: input.make ?? null,
      model: input.model ?? null,
      lastKm: input.km ?? null,
      customerId: input.customerId ?? null,
    })
    .returning();
  return created;
}

/* ---------- Inventory matching ---------- */

/** Match a spoken part name to a stock item by name or alias (case-insensitive). */
export async function matchInventory(q: Q, garageId: string, name: string) {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  const items = await q.select().from(s.inventoryItems).where(eq(s.inventoryItems.garageId, garageId));
  const exact = items.find(
    (i) => i.name.toLowerCase() === n || i.aliases.some((a) => a.toLowerCase() === n),
  );
  if (exact) return exact;
  return (
    items.find((i) => i.name.toLowerCase().includes(n) || n.includes(i.name.toLowerCase())) ?? null
  );
}

/* ---------- Job cards ---------- */

async function nextCounter(q: Q, garageId: string, field: 'jobCounter' | 'invoiceCounter') {
  const col = field === 'jobCounter' ? s.garages.jobCounter : s.garages.invoiceCounter;
  const [g] = await q
    .update(s.garages)
    .set({ [field]: sql`${col} + 1` })
    .where(eq(s.garages.id, garageId))
    .returning();
  return { garage: g, value: g[field] };
}

export async function createJob(
  q: Q,
  garageId: string,
  input: { vehicleId: string; customerId: string | null; kmIn?: number | null; complaints?: string[] },
) {
  const { value: number } = await nextCounter(q, garageId, 'jobCounter');
  const [job] = await q
    .insert(s.jobCards)
    .values({
      garageId,
      vehicleId: input.vehicleId,
      customerId: input.customerId,
      number,
      kmIn: input.kmIn ?? null,
      complaints: input.complaints ?? [],
    })
    .returning();
  return job;
}

export async function getJobOrThrow(q: Q, garageId: string, jobId: string) {
  const [job] = await q
    .select()
    .from(s.jobCards)
    .where(and(eq(s.jobCards.id, jobId), eq(s.jobCards.garageId, garageId)))
    .limit(1);
  if (!job) throw new HttpError(404, 'Job card not found');
  return job;
}

export async function addItemsToJob(q: Q, garageId: string, jobId: string, items: AiItem[]) {
  const job = await getJobOrThrow(q, garageId, jobId);
  if (job.status === 'billed' || job.status === 'closed') {
    throw new HttpError(409, 'Bill is already made; items cannot be added');
  }
  const [garage] = await q
    .select({ gstin: s.garages.gstin, labourGstRate: s.garages.labourGstRate })
    .from(s.garages)
    .where(eq(s.garages.id, garageId));
  // GST only applies when the garage is registered (has a GSTIN).
  const registered = !!garage?.gstin?.trim();
  const added = [];
  for (const it of items) {
    const inv = it.kind === 'part' ? await matchInventory(q, garageId, it.name) : null;
    const rate = it.rate ?? inv?.sellPrice ?? 0;
    const [row] = await q
      .insert(s.jobItems)
      .values({
        garageId,
        jobCardId: jobId,
        inventoryItemId: inv?.id ?? null,
        kind: it.kind,
        name: inv?.name ?? it.name,
        qty: it.qty > 0 ? it.qty : 1,
        rate: Math.round(rate),
        gstRate: !registered ? 0 : it.kind === 'labour' ? garage.labourGstRate : (inv?.gstRate ?? 0),
      })
      .returning();
    added.push(row);
  }
  await touchJob(q, jobId);
  return added;
}

export async function touchJob(q: Q, jobId: string, patch: Partial<typeof s.jobCards.$inferInsert> = {}) {
  await q
    .update(s.jobCards)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(s.jobCards.id, jobId));
}

export async function setJobStatus(q: Q, garageId: string, jobId: string, status: JobStatus) {
  await getJobOrThrow(q, garageId, jobId);
  const patch: Partial<typeof s.jobCards.$inferInsert> = { status };
  if (status === 'approved') patch.approvedAt = new Date();
  if (status === 'closed') patch.deliveredAt = new Date();
  await touchJob(q, jobId, patch);
}

export function computeTotals(items: { kind: string; qty: number; rate: number; gstRate: number }[]) {
  let parts = 0;
  let labour = 0;
  let gst = 0;
  for (const i of items) {
    const line = Math.round(i.qty * i.rate);
    if (i.kind === 'labour') labour += line;
    else parts += line;
    // CGST and SGST are each half the rate, rounded per line, so the two always match.
    gst += 2 * Math.round((line * i.gstRate) / 200);
  }
  return { parts, labour, gst, total: parts + labour + gst };
}

export async function getJobDetail(q: Q, garageId: string, jobId: string): Promise<JobDetail> {
  const job = await getJobOrThrow(q, garageId, jobId);
  const [vehicle] = await q.select().from(s.vehicles).where(eq(s.vehicles.id, job.vehicleId));
  const customerId = job.customerId ?? vehicle.customerId;
  const [customer] = customerId
    ? await q.select().from(s.customers).where(eq(s.customers.id, customerId))
    : [];
  const items = await q
    .select()
    .from(s.jobItems)
    .where(eq(s.jobItems.jobCardId, jobId))
    .orderBy(s.jobItems.createdAt);
  const [invoice] = await q
    .select()
    .from(s.invoices)
    .where(eq(s.invoices.jobCardId, jobId))
    .orderBy(desc(s.invoices.createdAt))
    .limit(1);
  const photos = await q
    .select()
    .from(s.jobPhotos)
    .where(eq(s.jobPhotos.jobCardId, jobId))
    .orderBy(asc(s.jobPhotos.createdAt));
  let paid = 0;
  if (invoice) {
    const [{ sum }] = await q
      .select({ sum: sql<number>`coalesce(sum(${s.payments.amount}), 0)::int` })
      .from(s.payments)
      .where(and(eq(s.payments.invoiceId, invoice.id), ne(s.payments.mode, 'udhaar')));
    paid = sum;
  }
  return {
    id: job.id,
    number: job.number,
    status: job.status as JobStatus,
    kmIn: job.kmIn,
    complaints: job.complaints,
    createdAt: job.createdAt.toISOString(),
    vehicle: {
      id: vehicle.id,
      customerId: vehicle.customerId,
      plate: vehicle.plate,
      type: vehicle.type as VehicleType,
      make: vehicle.make,
      model: vehicle.model,
      lastKm: vehicle.lastKm,
    },
    customer: customer
      ? { id: customer.id, name: customer.name, phone: customer.phone, udhaarBalance: customer.udhaarBalance }
      : null,
    items: items.map((i) => ({
      id: i.id,
      kind: i.kind as 'part' | 'labour',
      name: i.name,
      qty: i.qty,
      rate: i.rate,
      gstRate: i.gstRate,
      inventoryItemId: i.inventoryItemId,
    })),
    invoice: invoice ? { id: invoice.id, number: invoice.number, total: invoice.total, paid } : null,
    totals: computeTotals(items),
    photos: photos.map((p) => ({ id: p.id, tag: p.tag as PhotoTag, url: fileLink(p.url), createdAt: p.createdAt.toISOString() })),
    pdf: { estimate: pdfLink('estimate', job.id), bill: invoice ? pdfLink('bill', job.id) : null },
  };
}

export async function listJobs(
  q: Q,
  garageId: string,
  opts: { open?: boolean; vehicleId?: string; limit?: number } = {},
): Promise<JobSummary[]> {
  const conds = [eq(s.jobCards.garageId, garageId)];
  if (opts.open) conds.push(ne(s.jobCards.status, 'closed'));
  if (opts.vehicleId) conds.push(eq(s.jobCards.vehicleId, opts.vehicleId));
  const rows = await q
    .select({
      job: s.jobCards,
      plate: s.vehicles.plate,
      make: s.vehicles.make,
      model: s.vehicles.model,
      customerName: s.customers.name,
    })
    .from(s.jobCards)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.jobCards.vehicleId))
    .leftJoin(s.customers, eq(s.customers.id, s.jobCards.customerId))
    .where(and(...conds))
    .orderBy(desc(s.jobCards.updatedAt))
    .limit(opts.limit ?? 50);
  const ids = rows.map((r) => r.job.id);
  const items = ids.length
    ? await q.select().from(s.jobItems).where(inArray(s.jobItems.jobCardId, ids))
    : [];
  return rows.map((r) => ({
    id: r.job.id,
    number: r.job.number,
    status: r.job.status as JobStatus,
    plate: r.plate,
    vehicleLabel: [r.make, r.model].filter(Boolean).join(' ') || 'Vehicle',
    customerName: r.customerName,
    total: computeTotals(items.filter((i) => i.jobCardId === r.job.id)).total,
    complaintsCount: r.job.complaints.length,
    updatedAt: r.job.updatedAt.toISOString(),
  }));
}

/* ---------- Billing and payments ---------- */

/**
 * Make (or re-make) the bill for a job, deduct stock, and record payment.
 * Whatever is not paid goes to the customer's udhaar.
 */
export async function makeBill(
  q: Q,
  garageId: string,
  jobId: string,
  payment: { amount: number | null; mode: PaymentMode | null },
) {
  const detail = await getJobDetail(q, garageId, jobId);
  if (detail.items.length === 0) throw new HttpError(400, 'Add parts or labour before making the bill');
  if (detail.invoice) throw new HttpError(409, `Bill ${detail.invoice.number} already made for this job`);

  const { value, garage } = await nextCounter(q, garageId, 'invoiceCounter');
  const number = `${garage.invoicePrefix}-${String(value).padStart(4, '0')}`;
  const t = detail.totals;
  const [invoice] = await q
    .insert(s.invoices)
    .values({
      garageId,
      jobCardId: jobId,
      customerId: detail.customer?.id ?? null,
      number,
      subtotal: t.parts + t.labour,
      gst: t.gst,
      total: t.total,
      isGst: t.gst > 0,
    })
    .returning();

  // Deduct stock for parts linked to inventory.
  for (const it of detail.items) {
    if (!it.inventoryItemId) continue;
    await q
      .update(s.inventoryItems)
      .set({ qty: sql`${s.inventoryItems.qty} - ${it.qty}`, updatedAt: new Date() })
      .where(eq(s.inventoryItems.id, it.inventoryItemId));
    await q.insert(s.stockMovements).values({
      garageId,
      itemId: it.inventoryItemId,
      qty: -it.qty,
      reason: 'bill',
      refId: invoice.id,
    });
  }

  // Payment: if no amount was said, assume full payment in the given mode (cash by default).
  const mode = payment.mode ?? 'cash';
  const paidNow = mode === 'udhaar' ? 0 : Math.min(payment.amount ?? t.total, t.total);
  if (paidNow > 0) {
    await q.insert(s.payments).values({
      garageId,
      invoiceId: invoice.id,
      customerId: detail.customer?.id ?? null,
      amount: paidNow,
      mode,
    });
  }
  const due = t.total - paidNow;
  if (due > 0) {
    if (!detail.customer) throw new HttpError(400, 'Add customer name or phone to keep udhaar');
    await q.insert(s.payments).values({
      garageId,
      invoiceId: invoice.id,
      customerId: detail.customer.id,
      amount: due,
      mode: 'udhaar',
    });
    await q
      .update(s.customers)
      .set({ udhaarBalance: sql`${s.customers.udhaarBalance} + ${due}`, updatedAt: new Date() })
      .where(eq(s.customers.id, detail.customer.id));
  }
  await touchJob(q, jobId, { status: 'billed' });
  await autoReminder(q, garageId, detail.vehicle.id, detail.vehicle.type, detail.kmIn);
  return { invoice, paidNow, due };
}

/** Customer pays off udhaar (fully or partly). */
export async function recordUdhaarPayment(
  q: Q,
  garageId: string,
  customerId: string,
  amount: number,
  mode: PaymentMode,
) {
  if (mode === 'udhaar') throw new HttpError(400, 'Payment mode cannot be udhaar');
  const [c] = await q
    .select()
    .from(s.customers)
    .where(and(eq(s.customers.id, customerId), eq(s.customers.garageId, garageId)));
  if (!c) throw new HttpError(404, 'Customer not found');
  await q.insert(s.payments).values({ garageId, customerId, amount, mode });
  const [updated] = await q
    .update(s.customers)
    .set({ udhaarBalance: sql`greatest(${s.customers.udhaarBalance} - ${amount}, 0)`, updatedAt: new Date() })
    .where(eq(s.customers.id, customerId))
    .returning();
  return updated;
}

/* ---------- Stock ---------- */

export async function addStock(q: Q, garageId: string, items: AiStockItem[]) {
  const out = [];
  for (const it of items) {
    const existing = await matchInventory(q, garageId, it.name);
    let itemId: string;
    if (existing) {
      const [u] = await q
        .update(s.inventoryItems)
        .set({
          qty: sql`${s.inventoryItems.qty} + ${it.qty}`,
          buyPrice: it.buyPrice != null ? Math.round(it.buyPrice) : existing.buyPrice,
          sellPrice: it.sellPrice != null ? Math.round(it.sellPrice) : existing.sellPrice,
          updatedAt: new Date(),
        })
        .where(eq(s.inventoryItems.id, existing.id))
        .returning();
      itemId = u.id;
      out.push(u);
    } else {
      const [c] = await q
        .insert(s.inventoryItems)
        .values({
          garageId,
          name: it.name,
          qty: it.qty,
          buyPrice: Math.round(it.buyPrice ?? 0),
          // Default margin of 20% when only buy price is known.
          sellPrice: Math.round(it.sellPrice ?? (it.buyPrice ? it.buyPrice * 1.2 : 0)),
        })
        .returning();
      itemId = c.id;
      out.push(c);
    }
    await q.insert(s.stockMovements).values({ garageId, itemId, qty: it.qty, reason: 'purchase' });
  }
  return out;
}

/* ---------- Summary ---------- */

export async function daySummary(q: Q, garageId: string): Promise<DaySummary> {
  const from = startOfTodayIST();
  const today = and(eq(s.payments.garageId, garageId), gte(s.payments.createdAt, from));
  const [{ collected }] = await q
    .select({ collected: sql<number>`coalesce(sum(${s.payments.amount}), 0)::int` })
    .from(s.payments)
    .where(and(today, ne(s.payments.mode, 'udhaar')));
  const [{ newUdhaar }] = await q
    .select({ newUdhaar: sql<number>`coalesce(sum(${s.payments.amount}), 0)::int` })
    .from(s.payments)
    .where(and(today, eq(s.payments.mode, 'udhaar')));
  const [{ billed, jobsBilledToday }] = await q
    .select({
      billed: sql<number>`coalesce(sum(${s.invoices.total}), 0)::int`,
      jobsBilledToday: sql<number>`count(*)::int`,
    })
    .from(s.invoices)
    .where(and(eq(s.invoices.garageId, garageId), gte(s.invoices.createdAt, from)));
  const [{ expenses }] = await q
    .select({ expenses: sql<number>`coalesce(sum(${s.expenses.amount}), 0)::int` })
    .from(s.expenses)
    .where(and(eq(s.expenses.garageId, garageId), gte(s.expenses.createdAt, from)));
  const [{ totalUdhaar }] = await q
    .select({ totalUdhaar: sql<number>`coalesce(sum(${s.customers.udhaarBalance}), 0)::int` })
    .from(s.customers)
    .where(eq(s.customers.garageId, garageId));
  const [{ jobsOpen }] = await q
    .select({ jobsOpen: sql<number>`count(*)::int` })
    .from(s.jobCards)
    .where(
      and(
        eq(s.jobCards.garageId, garageId),
        inArray(s.jobCards.status, ['received', 'estimate_sent', 'approved', 'in_progress', 'ready']),
      ),
    );
  return {
    date: from.toISOString(),
    collected,
    billed,
    expenses,
    newUdhaar,
    totalUdhaar,
    jobsOpen,
    jobsBilledToday,
  };
}

export async function searchVehicles(q: Q, garageId: string, text: string) {
  const t = text.trim();
  const plate = normalizePlate(t);
  const digits = t.replace(/\D/g, '');
  const phoneClause = digits.length >= 3 ? sql` or ${s.customers.phone} ilike ${'%' + digits + '%'}` : sql``;
  const rows = await q
    .select({ vehicle: s.vehicles, customer: s.customers })
    .from(s.vehicles)
    .leftJoin(s.customers, eq(s.customers.id, s.vehicles.customerId))
    .where(
      and(
        eq(s.vehicles.garageId, garageId),
        t
          ? sql`(${s.vehicles.plate} ilike ${'%' + plate + '%'} or ${s.customers.name} ilike ${'%' + t + '%'}${phoneClause})`
          : sql`true`,
      ),
    )
    .orderBy(desc(s.vehicles.updatedAt))
    .limit(50);
  return rows;
}

export { db };

/* ---------- Period hisaab ---------- */

export async function periodSummary(q: Q, garageId: string, period: Period): Promise<PeriodSummary> {
  const from = periodStartIST(period);
  const pay = and(eq(s.payments.garageId, garageId), gte(s.payments.createdAt, from));
  const modes = await q
    .select({ mode: s.payments.mode, sum: sql<number>`coalesce(sum(${s.payments.amount}), 0)::int` })
    .from(s.payments)
    .where(pay)
    .groupBy(s.payments.mode);
  const byModeAll = Object.fromEntries(modes.map((m) => [m.mode, m.sum])) as Record<string, number>;
  const byMode = { cash: byModeAll.cash ?? 0, upi: byModeAll.upi ?? 0, card: byModeAll.card ?? 0 };
  const collected = byMode.cash + byMode.upi + byMode.card;
  const [{ udhaarReceived }] = await q
    .select({ udhaarReceived: sql<number>`coalesce(sum(${s.payments.amount}), 0)::int` })
    .from(s.payments)
    .where(and(pay, isNull(s.payments.invoiceId), ne(s.payments.mode, 'udhaar')));
  const [{ billed, billsCount }] = await q
    .select({ billed: sql<number>`coalesce(sum(${s.invoices.total}), 0)::int`, billsCount: sql<number>`count(*)::int` })
    .from(s.invoices)
    .where(and(eq(s.invoices.garageId, garageId), gte(s.invoices.createdAt, from)));
  const [{ expenses }] = await q
    .select({ expenses: sql<number>`coalesce(sum(${s.expenses.amount}), 0)::int` })
    .from(s.expenses)
    .where(and(eq(s.expenses.garageId, garageId), gte(s.expenses.createdAt, from)));
  const [{ totalUdhaar }] = await q
    .select({ totalUdhaar: sql<number>`coalesce(sum(${s.customers.udhaarBalance}), 0)::int` })
    .from(s.customers)
    .where(eq(s.customers.garageId, garageId));

  let days: PeriodSummary['days'] = [];
  if (period !== 'today') {
    const payDay = sql<string>`to_char(${s.payments.createdAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;
    const expDay = sql<string>`to_char(${s.expenses.createdAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;
    const payRows = await q
      .select({ day: payDay, sum: sql<number>`coalesce(sum(${s.payments.amount}), 0)::int` })
      .from(s.payments)
      .where(and(pay, ne(s.payments.mode, 'udhaar')))
      .groupBy(payDay);
    const expRows = await q
      .select({ day: expDay, sum: sql<number>`coalesce(sum(${s.expenses.amount}), 0)::int` })
      .from(s.expenses)
      .where(and(eq(s.expenses.garageId, garageId), gte(s.expenses.createdAt, from)))
      .groupBy(expDay);
    const today = istDate(new Date());
    for (let d = new Date(from.getTime()); ; d = new Date(d.getTime() + 86_400_000)) {
      const key = istDate(d);
      if (key > today) break;
      days.push({
        date: key,
        collected: payRows.find((r) => r.day === key)?.sum ?? 0,
        expenses: expRows.find((r) => r.day === key)?.sum ?? 0,
      });
    }
  }
  return {
    period,
    from: from.toISOString(),
    collected,
    byMode,
    udhaarReceived,
    billed,
    billsCount,
    expenses,
    newUdhaar: byModeAll.udhaar ?? 0,
    net: collected - expenses,
    totalUdhaar,
    days,
  };
}

export async function listExpenses(q: Q, garageId: string, period: Period): Promise<Expense[]> {
  const rows = await q
    .select()
    .from(s.expenses)
    .where(and(eq(s.expenses.garageId, garageId), gte(s.expenses.createdAt, periodStartIST(period))))
    .orderBy(desc(s.expenses.createdAt))
    .limit(200);
  return rows.map((e) => ({ id: e.id, amount: e.amount, note: e.note, createdAt: e.createdAt.toISOString() }));
}

/* ---------- Service reminders ---------- */

const DAY_MS = 86_400_000;
/** Typical km per day when a vehicle has only one visit with a km reading. */
const DEFAULT_KM_PER_DAY: Record<string, number> = { '2W': 25, '3W': 60, '4W': 35 };
/** Default gap to the next service. */
const SERVICE_KM: Record<string, number> = { '2W': 3000, '3W': 5000, '4W': 10000 };

/**
 * Add a reminder for a vehicle, replacing any reminder still waiting for it.
 * Pass months from now and/or km (a gap added to the last reading, or an odometer reading).
 */
export async function setReminder(
  q: Q,
  garageId: string,
  vehicleId: string,
  opts: { months?: number | null; km?: number | null; kmIsAbsolute?: boolean },
) {
  const [v] = await q
    .select()
    .from(s.vehicles)
    .where(and(eq(s.vehicles.id, vehicleId), eq(s.vehicles.garageId, garageId)));
  if (!v) throw new HttpError(404, 'Vehicle not found');
  let dueDate: Date | null = null;
  if (opts.months && opts.months > 0) {
    dueDate = new Date();
    dueDate.setMonth(dueDate.getMonth() + Math.round(opts.months));
  }
  let dueKm: number | null = null;
  if (opts.km && opts.km > 0) {
    // "3000 km baad" is a gap; "15000 pe" is a reading. A number above the last reading is a reading.
    const absolute = opts.kmIsAbsolute ?? (!v.lastKm || opts.km > v.lastKm);
    // A gap needs a known reading to count from; without one, only the date is used.
    dueKm = absolute ? Math.round(opts.km) : v.lastKm ? Math.round(v.lastKm + opts.km) : null;
  }
  if (!dueDate && !dueKm) {
    dueDate = new Date();
    dueDate.setMonth(dueDate.getMonth() + 3);
  }
  await q
    .update(s.reminders)
    .set({ doneAt: new Date(), updatedAt: new Date() })
    .where(and(eq(s.reminders.vehicleId, vehicleId), isNull(s.reminders.doneAt)));
  const [r] = await q.insert(s.reminders).values({ garageId, vehicleId, dueDate, dueKm }).returning();
  return r;
}

/** After a bill: remind in 3 months or after the usual service km, unless a reminder is already set. */
async function autoReminder(q: Q, garageId: string, vehicleId: string, type: string, kmIn: number | null) {
  const [pending] = await q
    .select({ id: s.reminders.id })
    .from(s.reminders)
    .where(and(eq(s.reminders.vehicleId, vehicleId), isNull(s.reminders.doneAt), isNull(s.reminders.sentAt)))
    .limit(1);
  if (pending) return;
  const dueDate = new Date();
  dueDate.setMonth(dueDate.getMonth() + 3);
  const dueKm = kmIn ? kmIn + (SERVICE_KM[type] ?? 3000) : null;
  await q.insert(s.reminders).values({ garageId, vehicleId, dueDate, dueKm });
}

export async function listReminders(q: Q, garageId: string): Promise<ReminderRow[]> {
  const rows = await q
    .select({ r: s.reminders, v: s.vehicles, c: s.customers })
    .from(s.reminders)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.reminders.vehicleId))
    .leftJoin(s.customers, eq(s.customers.id, s.vehicles.customerId))
    .where(and(eq(s.reminders.garageId, garageId), isNull(s.reminders.doneAt)));
  if (!rows.length) return [];

  // Past km readings per vehicle, to guess how far each one is driven per day.
  const ids = [...new Set(rows.map((x) => x.v.id))];
  const readings = await q
    .select({ vehicleId: s.jobCards.vehicleId, km: s.jobCards.kmIn, at: s.jobCards.createdAt })
    .from(s.jobCards)
    .where(and(inArray(s.jobCards.vehicleId, ids), isNotNull(s.jobCards.kmIn)))
    .orderBy(asc(s.jobCards.createdAt));

  const now = Date.now();
  const todayStart = startOfTodayIST().getTime();
  const out: ReminderRow[] = rows.map(({ r, v, c }) => {
    const vr = readings.filter((x) => x.vehicleId === v.id && x.km != null) as { km: number; at: Date }[];
    let perDay = DEFAULT_KM_PER_DAY[v.type] ?? 25;
    if (vr.length >= 2) {
      const first = vr[0];
      const last = vr[vr.length - 1];
      const days = (last.at.getTime() - first.at.getTime()) / DAY_MS;
      if (days >= 7 && last.km > first.km) perDay = (last.km - first.km) / days;
    }
    const lastReading = vr[vr.length - 1];
    const baseKm = lastReading?.km ?? v.lastKm;
    const baseAt = lastReading?.at.getTime() ?? v.updatedAt.getTime();
    const estKm = baseKm != null ? Math.round(baseKm + (perDay * (now - baseAt)) / DAY_MS) : null;

    const candidates: number[] = [];
    if (r.dueDate) candidates.push(r.dueDate.getTime());
    if (r.dueKm != null && baseKm != null) candidates.push(baseAt + ((r.dueKm - baseKm) / perDay) * DAY_MS);
    const dueOn = candidates.length ? Math.min(...candidates) : r.createdAt.getTime();
    const state: ReminderRow['state'] = dueOn < todayStart ? 'overdue' : dueOn < todayStart + 8 * DAY_MS ? 'due' : 'upcoming';
    return {
      id: r.id,
      vehicleId: v.id,
      plate: v.plate,
      vehicleLabel: [v.make, v.model].filter(Boolean).join(' ') || v.type,
      customer: c ? { id: c.id, name: c.name, phone: c.phone } : null,
      dueDate: r.dueDate?.toISOString() ?? null,
      dueKm: r.dueKm,
      lastKm: baseKm,
      estKm,
      dueOn: new Date(dueOn).toISOString(),
      state,
      sentAt: r.sentAt?.toISOString() ?? null,
    };
  });
  return out.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}
