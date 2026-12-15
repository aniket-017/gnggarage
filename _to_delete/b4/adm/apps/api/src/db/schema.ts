import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  boolean,
  jsonb,
  index,
  uniqueIndex,
  real,
} from 'drizzle-orm/pg-core';
import type { AiResult } from '@gng/shared';

// Every business table has garage_id: a garage only ever sees its own rows.
const base = {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const garages = pgTable('garages', {
  ...base,
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  address: text('address'),
  gstin: text('gstin'),
  logoUrl: text('logo_url'),
  language: text('language').notNull().default('hi'),
  invoicePrefix: text('invoice_prefix').notNull().default('GNG'),
  /** GST % charged on labour when the garage has a GSTIN (usually 18; 0 for composition scheme). */
  labourGstRate: integer('labour_gst_rate').notNull().default(18),
  /** Set by the super admin to block the garage from logging in. */
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
  jobCounter: integer('job_counter').notNull().default(0),
  invoiceCounter: integer('invoice_counter').notNull().default(0),
});

export const users = pgTable(
  'users',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    phone: text('phone').notNull(),
    name: text('name'),
    role: text('role').notNull().default('owner'),
  },
  (t) => [uniqueIndex('users_phone_uq').on(t.phone)],
);

export const customers = pgTable(
  'customers',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    name: text('name').notNull(),
    phone: text('phone'),
    udhaarBalance: integer('udhaar_balance').notNull().default(0),
    notes: text('notes'),
  },
  (t) => [index('customers_garage_idx').on(t.garageId), index('customers_phone_idx').on(t.garageId, t.phone)],
);

export const vehicles = pgTable(
  'vehicles',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    customerId: uuid('customer_id').references(() => customers.id),
    plate: text('plate').notNull(),
    type: text('type').notNull().default('2W'),
    make: text('make'),
    model: text('model'),
    lastKm: integer('last_km'),
  },
  (t) => [uniqueIndex('vehicles_plate_uq').on(t.garageId, t.plate)],
);

export const jobCards = pgTable(
  'job_cards',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    vehicleId: uuid('vehicle_id').notNull().references(() => vehicles.id),
    customerId: uuid('customer_id').references(() => customers.id),
    number: integer('number').notNull(),
    status: text('status').notNull().default('received'),
    kmIn: integer('km_in'),
    fuelLevel: text('fuel_level'),
    complaints: jsonb('complaints').$type<string[]>().notNull().default([]),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  },
  (t) => [index('jobs_garage_status_idx').on(t.garageId, t.status)],
);

export const jobItems = pgTable(
  'job_items',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    jobCardId: uuid('job_card_id').notNull().references(() => jobCards.id),
    inventoryItemId: uuid('inventory_item_id').references(() => inventoryItems.id),
    kind: text('kind').notNull(), // part | labour
    name: text('name').notNull(),
    qty: real('qty').notNull().default(1),
    rate: integer('rate').notNull().default(0),
    gstRate: integer('gst_rate').notNull().default(0),
  },
  (t) => [index('job_items_job_idx').on(t.jobCardId)],
);

export const jobPhotos = pgTable(
  'job_photos',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    jobCardId: uuid('job_card_id').notNull().references(() => jobCards.id),
    /** Storage key of the file (see files.ts), not a public URL. */
    url: text('url').notNull(),
    tag: text('tag').notNull().default('before'), // before | damage | after
  },
  (t) => [index('job_photos_job_idx').on(t.jobCardId)],
);

export const inventoryItems = pgTable(
  'inventory_items',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    name: text('name').notNull(),
    aliases: jsonb('aliases').$type<string[]>().notNull().default([]),
    qty: real('qty').notNull().default(0),
    buyPrice: integer('buy_price').notNull().default(0),
    sellPrice: integer('sell_price').notNull().default(0),
    hsn: text('hsn'),
    gstRate: integer('gst_rate').notNull().default(0),
    lowStockAt: real('low_stock_at').notNull().default(2),
  },
  (t) => [index('inventory_garage_idx').on(t.garageId)],
);

export const stockMovements = pgTable('stock_movements', {
  ...base,
  garageId: uuid('garage_id').notNull().references(() => garages.id),
  itemId: uuid('item_id').notNull().references(() => inventoryItems.id),
  qty: real('qty').notNull(), // + in, - out
  reason: text('reason').notNull(), // bill | purchase | adjust
  refId: uuid('ref_id'),
});

export const invoices = pgTable('invoices', {
  ...base,
  garageId: uuid('garage_id').notNull().references(() => garages.id),
  jobCardId: uuid('job_card_id').notNull().references(() => jobCards.id),
  customerId: uuid('customer_id').references(() => customers.id),
  number: text('number').notNull(),
  subtotal: integer('subtotal').notNull(),
  gst: integer('gst').notNull().default(0),
  total: integer('total').notNull(),
  isGst: boolean('is_gst').notNull().default(false),
  pdfUrl: text('pdf_url'),
});

export const payments = pgTable(
  'payments',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    invoiceId: uuid('invoice_id').references(() => invoices.id),
    customerId: uuid('customer_id').references(() => customers.id),
    amount: integer('amount').notNull(),
    mode: text('mode').notNull(), // cash | upi | card | udhaar
  },
  (t) => [index('payments_garage_date_idx').on(t.garageId, t.createdAt)],
);

export const expenses = pgTable(
  'expenses',
  {
    ...base,
    garageId: uuid('garage_id').notNull().references(() => garages.id),
    amount: integer('amount').notNull(),
    note: text('note'),
  },
  (t) => [index('expenses_garage_date_idx').on(t.garageId, t.createdAt)],
);

export const reminders = pgTable('reminders', {
  ...base,
  garageId: uuid('garage_id').notNull().references(() => garages.id),
  vehicleId: uuid('vehicle_id').notNull().references(() => vehicles.id),
  dueDate: timestamp('due_date', { withTimezone: true }),
  dueKm: integer('due_km'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  /** Customer came back, or the mechanic cleared it: no longer shown. */
  doneAt: timestamp('done_at', { withTimezone: true }),
  channel: text('channel').notNull().default('whatsapp'),
});

export const aiCommands = pgTable('ai_commands', {
  ...base,
  garageId: uuid('garage_id').notNull().references(() => garages.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  kind: text('kind').notNull(), // voice | photo
  mimeType: text('mime_type'),
  transcript: text('transcript'),
  intent: text('intent'),
  resultJson: jsonb('result_json').$type<AiResult>(),
  confirmedJson: jsonb('confirmed_json').$type<AiResult>(),
  confirmed: boolean('confirmed').notNull().default(false),
  latencyMs: integer('latency_ms'),
});

/** Website form submissions: pilot sign-ups, contact messages, deletion requests. */
export const leads = pgTable('leads', {
  ...base,
  kind: text('kind').notNull(), // pilot | contact | deletion
  name: text('name'),
  phone: text('phone'),
  garageName: text('garage_name'),
  city: text('city'),
  message: text('message'),
  ip: text('ip'),
  handled: boolean('handled').notNull().default(false),
});
