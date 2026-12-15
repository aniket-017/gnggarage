import type { FastifyInstance } from 'fastify';
import { and, asc, count, desc, eq, gt } from 'drizzle-orm';
import { z } from 'zod';
import { AiItem, JobStatus, PaymentMode, Period, PhotoTag, VehicleType, rupees } from '@gng/shared';
import { db, schema as s } from '../db/index.js';
import {
  HttpError,
  addItemsToJob,
  addStock,
  createJob,
  daySummary,
  findOrCreateCustomer,
  findOrCreateVehicle,
  getJobDetail,
  getJobOrThrow,
  listExpenses,
  listJobs,
  listReminders,
  makeBill,
  periodSummary,
  recordUdhaarPayment,
  searchVehicles,
  setJobStatus,
  setReminder,
  touchJob,
} from '../services.js';
import { fileLink, imageExt, removeFile, saveFile } from '../files.js';
import { publicBase } from './media.js';

const Id = z.object({ id: z.string().uuid() });

export async function garageRoutes(app: FastifyInstance) {
  app.addHook('onRequest', app.authenticate);

  /* ----- Today ----- */

  app.get('/summary/today', async (req) => daySummary(db, req.user.garageId));

  /* ----- Hisaab: today / week / month ----- */

  app.get('/summary', async (req) => {
    const { period } = z.object({ period: Period.default('today') }).parse(req.query);
    return periodSummary(db, req.user.garageId, period);
  });

  app.get('/expenses', async (req) => {
    const { period } = z.object({ period: Period.default('month') }).parse(req.query);
    return listExpenses(db, req.user.garageId, period);
  });

  app.post('/expenses', async (req) => {
    const b = z.object({ amount: z.number().int().positive(), note: z.string().trim().max(200).nullable().default(null) }).parse(req.body);
    const [e] = await db
      .insert(s.expenses)
      .values({ garageId: req.user.garageId, amount: b.amount, note: b.note || null })
      .returning();
    return { id: e.id, amount: e.amount, note: e.note, createdAt: e.createdAt.toISOString() };
  });

  app.delete('/expenses/:id', async (req) => {
    const { id } = Id.parse(req.params);
    await db.delete(s.expenses).where(and(eq(s.expenses.id, id), eq(s.expenses.garageId, req.user.garageId)));
    return { ok: true };
  });

  /* ----- Service reminders ----- */

  app.get('/reminders', async (req) => listReminders(db, req.user.garageId));

  /** Ready-to-send WhatsApp text for one reminder. */
  app.get('/reminders/:id/share', async (req) => {
    const { id } = Id.parse(req.params);
    const g = req.user.garageId;
    const row = (await listReminders(db, g)).find((r) => r.id === id);
    if (!row) throw new HttpError(404, 'Reminder not found');
    const [garage] = await db.select().from(s.garages).where(eq(s.garages.id, g));
    const cn = row.customer?.name?.trim();
    const name = cn && cn !== 'Customer' ? ` ${/\bji$/i.test(cn) ? cn : `${cn} ji`}` : '';
    const text = [
      `Namaste${name} 🙏`,
      `*${garage.name}* se yaad dila rahe hain: aapki ${row.vehicleLabel} (${row.plate}) ki service ka samay ${row.state === 'upcoming' ? 'aa raha' : 'ho gaya'} hai.`,
      row.dueKm ? `Agli service: ${row.dueKm.toLocaleString('en-IN')} km par.` : '',
      'Kab aa sakte hain? Reply karke time bata dijiye.',
      garage.address ? `📍 ${garage.address}` : '',
      `📞 ${garage.phone}`,
    ]
      .filter(Boolean)
      .join('\n');
    return { text, phone: row.customer?.phone ?? null };
  });

  app.post('/reminders/:id/sent', async (req) => {
    const { id } = Id.parse(req.params);
    await db
      .update(s.reminders)
      .set({ sentAt: new Date(), updatedAt: new Date() })
      .where(and(eq(s.reminders.id, id), eq(s.reminders.garageId, req.user.garageId)));
    return { ok: true };
  });

  app.post('/reminders/:id/done', async (req) => {
    const { id } = Id.parse(req.params);
    await db
      .update(s.reminders)
      .set({ doneAt: new Date(), updatedAt: new Date() })
      .where(and(eq(s.reminders.id, id), eq(s.reminders.garageId, req.user.garageId)));
    return { ok: true };
  });

  /** Set (or replace) the next-service reminder for a vehicle. */
  app.post('/vehicles/:id/reminder', async (req) => {
    const { id } = Id.parse(req.params);
    const b = z
      .object({
        months: z.number().int().min(0).max(36).nullable().default(null),
        km: z.number().int().min(0).nullable().default(null),
        /** true: km is a gap from the last reading ("after 3000 km"). */
        kmIsGap: z.boolean().default(true),
      })
      .parse(req.body);
    if (!b.months && !b.km) throw new HttpError(400, 'Give months or km');
    await setReminder(db, req.user.garageId, id, { months: b.months, km: b.km, kmIsAbsolute: !b.kmIsGap });
    return { ok: true };
  });

  /* ----- Jobs ----- */

  app.get('/jobs', async (req) => {
    const { open } = z.object({ open: z.string().optional() }).parse(req.query);
    return listJobs(db, req.user.garageId, { open: open === '1' });
  });

  const NewJob = z.object({
    plate: z.string().min(4),
    vehicleType: VehicleType.optional(),
    make: z.string().optional(),
    model: z.string().optional(),
    km: z.number().int().nonnegative().optional(),
    customerName: z.string().optional(),
    customerPhone: z.string().optional(),
    complaints: z.array(z.string()).default([]),
  });

  app.post('/jobs', async (req) => {
    const b = NewJob.parse(req.body);
    const g = req.user.garageId;
    const jobId = await db.transaction(async (tx) => {
      const customer = await findOrCreateCustomer(tx, g, { name: b.customerName, phone: b.customerPhone });
      const vehicle = await findOrCreateVehicle(tx, g, {
        plate: b.plate,
        type: b.vehicleType,
        make: b.make,
        model: b.model,
        km: b.km,
        customerId: customer?.id,
      });
      const job = await createJob(tx, g, {
        vehicleId: vehicle.id,
        customerId: customer?.id ?? vehicle.customerId,
        kmIn: b.km,
        complaints: b.complaints,
      });
      return job.id;
    });
    return getJobDetail(db, g, jobId);
  });

  app.get('/jobs/:id', async (req) => {
    const { id } = Id.parse(req.params);
    return getJobDetail(db, req.user.garageId, id);
  });

  app.patch('/jobs/:id', async (req) => {
    const { id } = Id.parse(req.params);
    const b = z
      .object({ status: JobStatus.optional(), complaints: z.array(z.string()).optional(), kmIn: z.number().int().nullable().optional() })
      .parse(req.body);
    const g = req.user.garageId;
    await getJobOrThrow(db, g, id);
    if (b.status) await setJobStatus(db, g, id, b.status);
    if (b.complaints || b.kmIn !== undefined) {
      await touchJob(db, id, {
        ...(b.complaints ? { complaints: b.complaints } : {}),
        ...(b.kmIn !== undefined ? { kmIn: b.kmIn } : {}),
      });
    }
    return getJobDetail(db, g, id);
  });

  app.post('/jobs/:id/items', async (req) => {
    const { id } = Id.parse(req.params);
    const { items } = z.object({ items: z.array(AiItem).min(1) }).parse(req.body);
    const g = req.user.garageId;
    await getJobOrThrow(db, g, id);
    await db.transaction((tx) => addItemsToJob(tx, g, id, items));
    return getJobDetail(db, g, id);
  });

  app.patch('/jobs/:id/items/:itemId', async (req) => {
    const { id, itemId } = z.object({ id: z.string().uuid(), itemId: z.string().uuid() }).parse(req.params);
    const b = z.object({ qty: z.number().positive().optional(), rate: z.number().int().nonnegative().optional(), name: z.string().min(1).optional() }).parse(req.body);
    const g = req.user.garageId;
    await assertEditable(g, id);
    await db
      .update(s.jobItems)
      .set({ ...b, updatedAt: new Date() })
      .where(and(eq(s.jobItems.id, itemId), eq(s.jobItems.jobCardId, id), eq(s.jobItems.garageId, g)));
    await touchJob(db, id);
    return getJobDetail(db, g, id);
  });

  app.delete('/jobs/:id/items/:itemId', async (req) => {
    const { id, itemId } = z.object({ id: z.string().uuid(), itemId: z.string().uuid() }).parse(req.params);
    const g = req.user.garageId;
    await assertEditable(g, id);
    await db
      .delete(s.jobItems)
      .where(and(eq(s.jobItems.id, itemId), eq(s.jobItems.jobCardId, id), eq(s.jobItems.garageId, g)));
    await touchJob(db, id);
    return getJobDetail(db, g, id);
  });

  /* ----- Job photos (before / damage / after) ----- */

  app.post('/jobs/:id/photos', async (req) => {
    const { id } = Id.parse(req.params);
    const { tag } = z.object({ tag: PhotoTag.default('before') }).parse(req.query);
    const g = req.user.garageId;
    await getJobOrThrow(db, g, id);
    const [{ n }] = await db.select({ n: count() }).from(s.jobPhotos).where(eq(s.jobPhotos.jobCardId, id));
    if (n >= 30) throw new HttpError(400, 'A job can have up to 30 photos');
    const file = await req.file();
    if (!file) throw new HttpError(400, 'No photo received');
    const ext = imageExt(file.mimetype, file.filename);
    const data = await file.toBuffer();
    const key = await saveFile(g, 'photos', data, ext);
    const [p] = await db.insert(s.jobPhotos).values({ garageId: g, jobCardId: id, url: key, tag }).returning();
    return { id: p.id, tag: p.tag, url: fileLink(p.url), createdAt: p.createdAt.toISOString() };
  });

  app.delete('/jobs/:id/photos/:photoId', async (req) => {
    const { id, photoId } = z.object({ id: z.string().uuid(), photoId: z.string().uuid() }).parse(req.params);
    const g = req.user.garageId;
    const [p] = await db
      .delete(s.jobPhotos)
      .where(and(eq(s.jobPhotos.id, photoId), eq(s.jobPhotos.jobCardId, id), eq(s.jobPhotos.garageId, g)))
      .returning();
    if (p) await removeFile(p.url);
    return getJobDetail(db, g, id);
  });

  app.post('/jobs/:id/bill', async (req) => {
    const { id } = Id.parse(req.params);
    const b = z
      .object({ amount: z.number().int().nonnegative().nullable().default(null), mode: PaymentMode.nullable().default(null) })
      .parse(req.body ?? {});
    const g = req.user.garageId;
    await db.transaction((tx) => makeBill(tx, g, id, b));
    return getJobDetail(db, g, id);
  });

  /** Ready-to-send WhatsApp text for the estimate or the bill. */
  app.get('/jobs/:id/share', async (req) => {
    const { id } = Id.parse(req.params);
    const { kind } = z.object({ kind: z.enum(['estimate', 'bill']) }).parse(req.query);
    const g = req.user.garageId;
    const job = await getJobDetail(db, g, id);
    const [garage] = await db.select().from(s.garages).where(eq(s.garages.id, g));
    const lines = job.items.map(
      (i) => `• ${i.name}${i.qty !== 1 ? ` ×${i.qty}` : ''} — ${rupees(i.qty * i.rate)}`,
    );
    const vehicle = [job.vehicle.make, job.vehicle.model].filter(Boolean).join(' ');
    const head = [`*${garage.name}*`, `${job.vehicle.plate}${vehicle ? ` (${vehicle})` : ''} · Job #${job.number}`];
    let text: string;
    if (kind === 'estimate') {
      text = [
        ...head,
        '',
        '*Estimate*',
        ...(job.complaints.length ? ['Problem: ' + job.complaints.join(', '), ''] : []),
        ...lines,
        job.totals.gst ? `GST: ${rupees(job.totals.gst)}` : '',
        `*Total: ${rupees(job.totals.total)}*`,
        '',
        `📄 Estimate PDF: ${publicBase(req)}${job.pdf.estimate}`,
        '',
        'Kaam shuru karne ke liye *YES* reply karein.',
      ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
    } else {
      if (!job.invoice) throw new HttpError(400, 'Make the bill first');
      const due = job.invoice.total - job.invoice.paid;
      text = [
        ...head,
        '',
        `*Bill ${job.invoice.number}*`,
        ...lines,
        job.totals.gst ? `GST: ${rupees(job.totals.gst)}` : '',
        `*Total: ${rupees(job.invoice.total)}*`,
        `Paid: ${rupees(job.invoice.paid)}`,
        due > 0 ? `*Baaki: ${rupees(due)}*` : '',
        '',
        `📄 Bill PDF: ${publicBase(req)}${job.pdf.bill}`,
        '',
        'Dhanyavaad! 🙏',
      ].filter((l) => l !== '').join('\n');
    }
    return { text, phone: job.customer?.phone ?? null };
  });

  /* ----- Vehicles and customers ----- */

  app.get('/vehicles', async (req) => {
    const { q } = z.object({ q: z.string().default('') }).parse(req.query);
    const rows = await searchVehicles(db, req.user.garageId, q);
    return rows.map((r) => ({
      id: r.vehicle.id,
      plate: r.vehicle.plate,
      type: r.vehicle.type,
      make: r.vehicle.make,
      model: r.vehicle.model,
      lastKm: r.vehicle.lastKm,
      customer: r.customer ? { id: r.customer.id, name: r.customer.name, phone: r.customer.phone, udhaarBalance: r.customer.udhaarBalance } : null,
    }));
  });

  app.get('/vehicles/:id', async (req) => {
    const { id } = Id.parse(req.params);
    const g = req.user.garageId;
    const [v] = await db.select().from(s.vehicles).where(and(eq(s.vehicles.id, id), eq(s.vehicles.garageId, g)));
    if (!v) throw new HttpError(404, 'Vehicle not found');
    const [c] = v.customerId ? await db.select().from(s.customers).where(eq(s.customers.id, v.customerId)) : [];
    const jobs = await listJobs(db, g, { vehicleId: id });
    const reminder = (await listReminders(db, g)).find((r) => r.vehicleId === id) ?? null;
    return {
      reminder,
      vehicle: v,
      customer: c ? { id: c.id, name: c.name, phone: c.phone, udhaarBalance: c.udhaarBalance } : null,
      jobs,
    };
  });

  app.post('/vehicles/:id/jobs', async (req) => {
    const { id } = Id.parse(req.params);
    const g = req.user.garageId;
    const [v] = await db.select().from(s.vehicles).where(and(eq(s.vehicles.id, id), eq(s.vehicles.garageId, g)));
    if (!v) throw new HttpError(404, 'Vehicle not found');
    const job = await db.transaction((tx) => createJob(tx, g, { vehicleId: v.id, customerId: v.customerId }));
    return getJobDetail(db, g, job.id);
  });

  app.get('/customers/udhaar', async (req) => {
    return db
      .select({ id: s.customers.id, name: s.customers.name, phone: s.customers.phone, udhaarBalance: s.customers.udhaarBalance })
      .from(s.customers)
      .where(and(eq(s.customers.garageId, req.user.garageId), gt(s.customers.udhaarBalance, 0)))
      .orderBy(desc(s.customers.udhaarBalance));
  });

  app.post('/customers/:id/payments', async (req) => {
    const { id } = Id.parse(req.params);
    const b = z.object({ amount: z.number().int().positive(), mode: PaymentMode.default('cash') }).parse(req.body);
    const c = await db.transaction((tx) => recordUdhaarPayment(tx, req.user.garageId, id, b.amount, b.mode));
    return { id: c.id, name: c.name, phone: c.phone, udhaarBalance: c.udhaarBalance };
  });

  /* ----- Stock ----- */

  app.get('/stock', async (req) => {
    const rows = await db
      .select()
      .from(s.inventoryItems)
      .where(eq(s.inventoryItems.garageId, req.user.garageId))
      .orderBy(asc(s.inventoryItems.name));
    // Low stock first
    return rows
      .map((r) => ({
        id: r.id,
        name: r.name,
        aliases: r.aliases,
        qty: r.qty,
        buyPrice: r.buyPrice,
        sellPrice: r.sellPrice,
        gstRate: r.gstRate,
        hsn: r.hsn,
        // Only parts the garage actually stocks can be "low"; unused starter parts are not.
        low: r.qty <= r.lowStockAt && (r.buyPrice > 0 || r.sellPrice > 0),
        used: r.buyPrice > 0 || r.sellPrice > 0 || r.qty > 0,
      }))
      .sort((a, b) => Number(b.low) - Number(a.low) || Number(b.used) - Number(a.used))
      .map(({ used: _used, ...r }) => r);
  });

  app.post('/stock', async (req) => {
    const b = z
      .object({
        name: z.string().trim().min(1),
        qty: z.number().nonnegative().default(0),
        buyPrice: z.number().nonnegative().nullable().default(null),
        sellPrice: z.number().nonnegative().nullable().default(null),
        aliases: z.array(z.string()).default([]),
      })
      .parse(req.body);
    const g = req.user.garageId;
    const [item] = await db.transaction((tx) => addStock(tx, g, [{ name: b.name, qty: b.qty, buyPrice: b.buyPrice, sellPrice: b.sellPrice }]));
    if (b.aliases.length) {
      await db.update(s.inventoryItems).set({ aliases: b.aliases }).where(eq(s.inventoryItems.id, item.id));
    }
    return { id: item.id };
  });

  app.patch('/stock/:id', async (req) => {
    const { id } = Id.parse(req.params);
    const b = z
      .object({
        name: z.string().trim().min(1).optional(),
        qty: z.number().nonnegative().optional(),
        sellPrice: z.number().int().nonnegative().optional(),
        buyPrice: z.number().int().nonnegative().optional(),
        aliases: z.array(z.string()).optional(),
        lowStockAt: z.number().nonnegative().optional(),
        gstRate: z.number().int().min(0).max(40).optional(),
        hsn: z.string().trim().max(10).nullable().optional(),
      })
      .parse(req.body);
    await db
      .update(s.inventoryItems)
      .set({ ...b, updatedAt: new Date() })
      .where(and(eq(s.inventoryItems.id, id), eq(s.inventoryItems.garageId, req.user.garageId)));
    return { ok: true };
  });
}

async function assertEditable(garageId: string, jobId: string) {
  const job = await getJobOrThrow(db, garageId, jobId);
  if (job.status === 'billed' || job.status === 'closed') {
    throw new HttpError(409, 'Bill is already made; items cannot be changed');
  }
}
