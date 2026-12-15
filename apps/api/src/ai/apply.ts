import { and, desc, eq } from 'drizzle-orm';
import { rupees, type AiResult, type ApplyResponse } from '@gng/shared';
import { db, schema as s } from '../db/index.js';
import {
  HttpError,
  addItemsToJob,
  addStock,
  createJob,
  daySummary,
  findOrCreateCustomer,
  findOrCreateVehicle,
  findVehicleByPlate,
  getJobOrThrow,
  makeBill,
  recordUdhaarPayment,
  setJobStatus,
  touchJob,
  type Q,
  setReminder,
} from '../services.js';

/**
 * Carry out a command the mechanic has confirmed on the confirm card.
 * Runs in one transaction: either everything saves or nothing does.
 */
/** Lines read aloud when the amounts come from the database, per app language. Digits read fine in every voice. */
const SAY = {
  hi: {
    bill: (total: number, paid: number, due: number) =>
      due > 0 ? `बिल ${total} रुपये। ${paid} रुपये मिले, ${due} रुपये उधार।` : `बिल ${total} रुपये, पूरा पैसा मिल गया।`,
    payment: (amt: number, left: number) => `${amt} रुपये मिले। बाकी उधार ${left} रुपये।`,
    summary: (got: number, udhaar: number) => `आज ${got} रुपये मिले। कुल उधार ${udhaar} रुपये।`,
  },
  mr: {
    bill: (total: number, paid: number, due: number) =>
      due > 0 ? `बिल ${total} रुपये. ${paid} रुपये मिळाले, ${due} रुपये उधार.` : `बिल ${total} रुपये, पूर्ण पैसे मिळाले.`,
    payment: (amt: number, left: number) => `${amt} रुपये मिळाले. बाकी उधार ${left} रुपये.`,
    summary: (got: number, udhaar: number) => `आज ${got} रुपये मिळाले. एकूण उधार ${udhaar} रुपये.`,
  },
  en: {
    bill: (total: number, paid: number, due: number) =>
      due > 0 ? `Bill ${total} rupees. Got ${paid}, ${due} rupees on credit.` : `Bill ${total} rupees, fully paid.`,
    payment: (amt: number, left: number) => `Got ${amt} rupees. ${left} rupees still due.`,
    summary: (got: number, udhaar: number) => `Today you collected ${got} rupees. Total udhaar ${udhaar} rupees.`,
  },
};

export async function applyCommand(
  garageId: string,
  r: AiResult,
  jobId: string | null,
): Promise<ApplyResponse> {
  return db.transaction(async (tx) => {
    const [g] = await tx.select({ language: s.garages.language }).from(s.garages).where(eq(s.garages.id, garageId));
    const say = SAY[(g?.language as keyof typeof SAY) ?? 'hi'] ?? SAY.hi;
    const needJob = async () => {
      if (jobId) return getJobOrThrow(tx, garageId, jobId);
      // No open job on screen: try the plate that was spoken.
      if (r.plate) {
        const v = await findVehicleByPlate(tx, garageId, r.plate);
        if (v) {
          const [latest] = await tx
            .select()
            .from(s.jobCards)
            .where(and(eq(s.jobCards.vehicleId, v.id), eq(s.jobCards.garageId, garageId)))
            .orderBy(desc(s.jobCards.createdAt))
            .limit(1);
          if (latest && latest.status !== 'closed') return latest;
        }
      }
      throw new HttpError(400, 'Open a job card first, or say the vehicle number');
    };

    switch (r.intent) {
      case 'new_job': {
        if (!r.plate) throw new HttpError(400, 'Vehicle number is needed for a new job');
        const customer = await findOrCreateCustomer(tx, garageId, { name: r.customerName, phone: r.customerPhone });
        const vehicle = await findOrCreateVehicle(tx, garageId, {
          plate: r.plate,
          type: r.vehicleType,
          make: r.make,
          model: r.model,
          km: r.km,
          customerId: customer?.id ?? null,
        });
        const job = await createJob(tx, garageId, {
          vehicleId: vehicle.id,
          customerId: customer?.id ?? vehicle.customerId,
          kmIn: r.km,
          complaints: r.complaints,
        });
        if (r.items.length) await addItemsToJob(tx, garageId, job.id, r.items);
        return { ok: true, message: `Job #${job.number} khula: ${vehicle.plate}`, jobId: job.id, vehicleId: vehicle.id };
      }

      case 'add_complaint': {
        const job = await needJob();
        const patch: Partial<typeof s.jobCards.$inferInsert> = {
          complaints: [...job.complaints, ...r.complaints],
        };
        if (r.km) patch.kmIn = r.km;
        await touchJob(tx, job.id, patch);
        if (r.km) await tx.update(s.vehicles).set({ lastKm: r.km }).where(eq(s.vehicles.id, job.vehicleId));
        return { ok: true, message: r.km && !r.complaints.length ? `${r.km} km saved` : 'Complaint added', jobId: job.id };
      }

      case 'add_items': {
        const job = await needJob();
        if (!r.items.length) throw new HttpError(400, 'No parts or labour found');
        await addItemsToJob(tx, garageId, job.id, r.items);
        return { ok: true, message: `${r.items.length} item added`, jobId: job.id };
      }

      case 'set_status': {
        const job = await needJob();
        if (!r.status) throw new HttpError(400, 'Status not understood');
        await setJobStatus(tx, garageId, job.id, r.status);
        return { ok: true, message: 'Status updated', jobId: job.id };
      }

      case 'make_estimate': {
        const job = await needJob();
        if (job.status === 'received') await setJobStatus(tx, garageId, job.id, 'estimate_sent');
        return { ok: true, message: 'Estimate ready to send', jobId: job.id };
      }

      case 'make_bill': {
        const job = await needJob();
        if (r.customerName || r.customerPhone) {
          const c = await findOrCreateCustomer(tx, garageId, { name: r.customerName, phone: r.customerPhone });
          if (c && !job.customerId) await touchJob(tx, job.id, { customerId: c.id });
        }
        const { invoice, paidNow, due } = await makeBill(tx, garageId, job.id, {
          amount: r.paymentAmount,
          mode: r.paymentMode,
        });
        const msg = due > 0 ? `Bill ${rupees(invoice.total)}: ${rupees(paidNow)} mila, ${rupees(due)} udhaar` : `Bill ${rupees(invoice.total)} paid`;
        return { ok: true, message: msg, jobId: job.id, speak: say.bill(invoice.total, paidNow, due) };
      }

      case 'record_payment': {
        if (!r.paymentAmount) throw new HttpError(400, 'Amount not understood');
        const customer = await resolveCustomer(tx, garageId, r, jobId);
        const c = await recordUdhaarPayment(tx, garageId, customer.id, r.paymentAmount, r.paymentMode ?? 'cash');
        return {
          ok: true,
          message: `${rupees(r.paymentAmount)} received. Baaki udhaar ${rupees(c.udhaarBalance)}`,
          speak: say.payment(r.paymentAmount, c.udhaarBalance),
        };
      }

      case 'add_stock': {
        if (!r.stock.length) throw new HttpError(400, 'No stock items found');
        await addStock(tx, garageId, r.stock.filter((i) => i.qty > 0));
        return { ok: true, message: `${r.stock.length} item stock mein add` };
      }

      case 'add_expense': {
        if (!r.expenseAmount) throw new HttpError(400, 'Amount not understood');
        await tx.insert(s.expenses).values({ garageId, amount: Math.round(r.expenseAmount), note: r.expenseNote });
        return { ok: true, message: `Kharcha ${rupees(r.expenseAmount)} saved` };
      }

      case 'set_reminder': {
        const job = await needJob();
        await setReminder(tx, garageId, job.vehicleId, { months: r.reminderMonths, km: r.reminderKm });
        return { ok: true, message: 'Reminder set', jobId: job.id };
      }

      case 'find_vehicle': {
        if (!r.plate) throw new HttpError(400, 'Vehicle number not understood');
        const v = await findVehicleByPlate(tx, garageId, r.plate);
        if (!v) throw new HttpError(404, `${r.plate} not found. Say "new job" to add it.`);
        return { ok: true, message: v.plate, vehicleId: v.id };
      }

      case 'ask_summary': {
        const summary = await daySummary(tx, garageId);
        return {
          ok: true,
          message: `Aaj ${rupees(summary.collected)} mila, kul udhaar ${rupees(summary.totalUdhaar)}`,
          summary,
          speak: say.summary(summary.collected, summary.totalUdhaar),
        };
      }

      default:
        throw new HttpError(400, 'Command not understood. Please try again.');
    }
  });
}

async function resolveCustomer(q: Q, garageId: string, r: AiResult, jobId: string | null) {
  if (jobId) {
    const job = await getJobOrThrow(q, garageId, jobId);
    if (job.customerId) {
      const [c] = await q.select().from(s.customers).where(eq(s.customers.id, job.customerId));
      if (c) return c;
    }
  }
  if (r.customerPhone || r.customerName) {
    const rows = await q.select().from(s.customers).where(eq(s.customers.garageId, garageId));
    const phone = r.customerPhone?.replace(/\D/g, '').slice(-10);
    const name = r.customerName?.toLowerCase().replace(/\s*ji$/, '').trim();
    const match =
      rows.find((c) => phone && c.phone === phone) ??
      rows.find((c) => name && c.name.toLowerCase() === name) ??
      rows.find((c) => name && c.name.toLowerCase().includes(name));
    if (match) return match;
  }
  throw new HttpError(404, 'Customer not found');
}
