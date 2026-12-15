import { z } from 'zod';

/* ---------- Basic enums ---------- */

export const JOB_STATUSES = [
  'received', // gaadi aayi
  'estimate_sent', // estimate bheja
  'approved', // customer ne haan bola
  'in_progress', // kaam chalu
  'ready', // ready for delivery
  'billed', // bill bana
  'closed', // delivered and closed
] as const;
export const JobStatus = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof JobStatus>;

export const VehicleType = z.enum(['2W', '3W', '4W', 'CV']);
export type VehicleType = z.infer<typeof VehicleType>;

export const PaymentMode = z.enum(['cash', 'upi', 'card', 'udhaar']);
export type PaymentMode = z.infer<typeof PaymentMode>;

export const ItemKind = z.enum(['part', 'labour']);
export type ItemKind = z.infer<typeof ItemKind>;

export const Language = z.enum(['hi', 'mr', 'en']);
export type Language = z.infer<typeof Language>;

/* ---------- Helpers ---------- */

/** "mh 12 ab-1234" -> "MH12AB1234" */
export function normalizePlate(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Keep the last 10 digits of an Indian mobile number. */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  return digits.slice(-10);
}

export function isValidIndianMobile(input: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizePhone(input));
}

/* ---------- Auth ---------- */

export const LoginInput = z.object({
  phone: z.string().refine(isValidIndianMobile, 'Enter a valid 10-digit mobile number'),
  name: z.string().trim().max(80).optional(),
  garageName: z.string().trim().max(120).optional(),
  language: Language.optional(),
});
export type LoginInput = z.infer<typeof LoginInput>;

/* ---------- AI command result ---------- */

export const AI_INTENTS = [
  'new_job',
  'add_complaint',
  'add_items',
  'set_status',
  'make_estimate',
  'make_bill',
  'record_payment',
  'add_stock',
  'add_expense',
  'set_reminder',
  'find_vehicle',
  'ask_summary',
  'unknown',
] as const;
export const AiIntent = z.enum(AI_INTENTS);
export type AiIntent = z.infer<typeof AiIntent>;

export const AiItem = z.object({
  kind: ItemKind,
  name: z.string(),
  qty: z.number().default(1),
  rate: z.number().nonnegative().nullable().default(null),
});
export type AiItem = z.infer<typeof AiItem>;

export const AiStockItem = z.object({
  name: z.string(),
  qty: z.number(),
  buyPrice: z.number().nonnegative().nullable().default(null),
  sellPrice: z.number().nonnegative().nullable().default(null),
});
export type AiStockItem = z.infer<typeof AiStockItem>;

/**
 * What the AI understood from one voice clip or photo.
 * Kept flat on purpose: easy for Gemini to fill, easy to show on the confirm card.
 */
export const AiResult = z.object({
  intent: AiIntent,
  transcript: z.string().default(''),
  plate: z.string().nullable().default(null),
  vehicleType: VehicleType.nullable().default(null),
  make: z.string().nullable().default(null),
  model: z.string().nullable().default(null),
  customerName: z.string().nullable().default(null),
  customerPhone: z.string().nullable().default(null),
  km: z.number().nullable().default(null),
  complaints: z.array(z.string()).default([]),
  items: z.array(AiItem).default([]),
  stock: z.array(AiStockItem).default([]),
  status: JobStatus.nullable().default(null),
  paymentAmount: z.number().nullable().default(null),
  paymentMode: PaymentMode.nullable().default(null),
  expenseAmount: z.number().nullable().default(null),
  expenseNote: z.string().nullable().default(null),
  reminderMonths: z.number().nullable().default(null),
  reminderKm: z.number().nullable().default(null),
  /** Field names the AI is not sure about; shown in amber. */
  uncertain: z.array(z.string()).default([]),
  /** Short reply to say back to the mechanic, in his language. */
  reply: z.string().default(''),
  /** The reply written for text-to-speech (Devanagari for Hindi/Marathi, amounts in words). */
  speak: z.string().default(''),
});
export type AiResult = z.infer<typeof AiResult>;

export const ApplyInput = z.object({
  result: AiResult,
  jobId: z.string().uuid().nullable().optional(),
});
export type ApplyInput = z.infer<typeof ApplyInput>;

/* ---------- API shapes returned to the app ---------- */

export type Customer = {
  id: string;
  name: string;
  phone: string | null;
  udhaarBalance: number;
};

export type Vehicle = {
  id: string;
  customerId: string | null;
  plate: string;
  type: VehicleType;
  make: string | null;
  model: string | null;
  lastKm: number | null;
};

export type JobItem = {
  id: string;
  kind: ItemKind;
  name: string;
  qty: number;
  rate: number;
  gstRate: number;
  inventoryItemId: string | null;
};

export type JobSummary = {
  id: string;
  number: number;
  status: JobStatus;
  plate: string;
  vehicleLabel: string;
  customerName: string | null;
  total: number;
  complaintsCount: number;
  updatedAt: string;
};

export type JobDetail = {
  id: string;
  number: number;
  status: JobStatus;
  kmIn: number | null;
  complaints: string[];
  createdAt: string;
  vehicle: Vehicle;
  customer: Customer | null;
  items: JobItem[];
  invoice: { id: string; number: string; total: number; paid: number } | null;
  totals: { parts: number; labour: number; gst: number; total: number };
  photos: JobPhoto[];
  /** Links (under /api) to the estimate and bill PDFs; bill is null until the bill is made. */
  pdf: { estimate: string; bill: string | null };
};

export const PHOTO_TAGS = ['before', 'damage', 'after'] as const;
export const PhotoTag = z.enum(PHOTO_TAGS);
export type PhotoTag = z.infer<typeof PhotoTag>;

export type JobPhoto = {
  id: string;
  tag: PhotoTag;
  /** Signed link under /api; prefix with the server address. */
  url: string;
  createdAt: string;
};

export const PERIODS = ['today', 'week', 'month'] as const;
export const Period = z.enum(PERIODS);
export type Period = z.infer<typeof Period>;

/** Hisaab for today, this week (from Monday) or this month, in India time. */
export type PeriodSummary = {
  period: Period;
  from: string;
  /** Money that came in: bill payments and udhaar paid back. */
  collected: number;
  byMode: { cash: number; upi: number; card: number };
  /** Part of `collected` that was old udhaar paid back. */
  udhaarReceived: number;
  billed: number;
  billsCount: number;
  expenses: number;
  newUdhaar: number;
  /** collected − expenses */
  net: number;
  totalUdhaar: number;
  /** One entry per day of the period, oldest first (empty for today). */
  days: { date: string; collected: number; expenses: number }[];
};

export type Expense = { id: string; amount: number; note: string | null; createdAt: string };

export type ReminderRow = {
  id: string;
  vehicleId: string;
  plate: string;
  vehicleLabel: string;
  customer: { id: string; name: string; phone: string | null } | null;
  dueDate: string | null;
  dueKm: number | null;
  lastKm: number | null;
  /** Estimated km today, from the vehicle's past visits. */
  estKm: number | null;
  /** Earliest of the date and the day the km is likely reached. */
  dueOn: string;
  /** overdue: past dueOn; due: within 7 days; upcoming: later. */
  state: 'overdue' | 'due' | 'upcoming';
  sentAt: string | null;
};

export type DaySummary = {
  date: string;
  collected: number;
  billed: number;
  expenses: number;
  newUdhaar: number;
  totalUdhaar: number;
  jobsOpen: number;
  jobsBilledToday: number;
};

export type ApplyResponse = {
  ok: true;
  message: string;
  jobId?: string;
  vehicleId?: string;
  summary?: DaySummary;
  /** Text for the voice when the numbers come from the server (bill, payment, summary). */
  speak?: string;
};

/** Money: everything is stored in whole rupees (integers). */
export function rupees(n: number): string {
  return '₹' + Math.round(n).toLocaleString('en-IN');
}
