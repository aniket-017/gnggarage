/**
 * Demo data: a garage you can log into with mobile number 9876543210.
 * Run: npm run db:seed (after npm run db:push)
 */
import { eq } from 'drizzle-orm';
import { db, pool, schema as s } from './index.js';
import { STARTER_PARTS } from './starterParts.js';
import { addItemsToJob, createJob, findOrCreateCustomer, findOrCreateVehicle } from '../services.js';

const PHONE = '9876543210';
const PRICES: Record<string, [number, number, number]> = {
  // name: [qty, buy, sell]
  'Engine Oil': [12, 320, 380],
  'Oil Filter': [8, 90, 120],
  'Air Filter': [6, 140, 180],
  'Spark Plug': [10, 90, 120],
  'Brake Shoe': [6, 260, 350],
  'Brake Pad': [4, 380, 480],
  'Clutch Cable': [5, 110, 150],
  'Chain Sprocket Kit': [2, 1150, 1450],
  'Battery': [1, 1600, 1950],
  'Headlight Bulb': [1, 120, 160],
};

const [existing] = await db.select().from(s.users).where(eq(s.users.phone, PHONE));
if (existing) {
  console.log(`Demo garage already exists. Log in with ${PHONE}.`);
  await pool.end();
  process.exit(0);
}

await db.transaction(async (tx) => {
  const [garage] = await tx
    .insert(s.garages)
    .values({ name: 'Shree Ganesh Auto Garage', phone: PHONE, address: 'Kothrud, Pune', language: 'hi' })
    .returning();
  await tx.insert(s.users).values({ garageId: garage.id, phone: PHONE, name: 'Ramesh', role: 'owner' });
  await tx.insert(s.inventoryItems).values(
    STARTER_PARTS.map((p) => {
      const [qty, buy, sell] = PRICES[p.name] ?? [0, 0, 0];
      return { garageId: garage.id, name: p.name, aliases: p.aliases, qty, buyPrice: buy, sellPrice: sell };
    }),
  );

  const c1 = await findOrCreateCustomer(tx, garage.id, { name: 'Sharma ji', phone: '9822012345' });
  const v1 = await findOrCreateVehicle(tx, garage.id, { plate: 'MH12AB1234', type: '2W', make: 'Honda', model: 'Activa 6G', km: 18450, customerId: c1!.id });
  const j1 = await createJob(tx, garage.id, { vehicleId: v1.id, customerId: c1!.id, kmIn: 18450, complaints: ['Brake noise', 'Engine oil change'] });
  await addItemsToJob(tx, garage.id, j1.id, [
    { kind: 'part', name: 'Brake Shoe', qty: 1, rate: null },
    { kind: 'part', name: 'Engine Oil', qty: 1, rate: null },
    { kind: 'labour', name: 'Service labour', qty: 1, rate: 250 },
  ]);

  const c2 = await findOrCreateCustomer(tx, garage.id, { name: 'Patil', phone: '9890011122' });
  const v2 = await findOrCreateVehicle(tx, garage.id, { plate: 'MH14CX9087', type: '2W', make: 'Bajaj', model: 'Pulsar 150', km: 32100, customerId: c2!.id });
  const j2 = await createJob(tx, garage.id, { vehicleId: v2.id, customerId: c2!.id, kmIn: 32100, complaints: ['Chain loose', 'Clutch hard'] });
  await tx.update(s.jobCards).set({ status: 'in_progress' }).where(eq(s.jobCards.id, j2.id));
  await addItemsToJob(tx, garage.id, j2.id, [
    { kind: 'part', name: 'Chain Sprocket Kit', qty: 1, rate: null },
    { kind: 'part', name: 'Clutch Cable', qty: 1, rate: null },
    { kind: 'labour', name: 'Fitting labour', qty: 1, rate: 300 },
  ]);
});

console.log(`Demo garage created. Log in with mobile number ${PHONE}.`);
await pool.end();
