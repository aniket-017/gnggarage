import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { Language, LoginInput, normalizePhone } from '@gng/shared';
import { db, schema as s } from '../db/index.js';
import { HttpError } from '../services.js';
import { DISABLED_MESSAGE } from '../garageStatus.js';
import { fileLink, imageExt, removeFile, saveFile } from '../files.js';
import { STARTER_PARTS } from '../db/starterParts.js';

/**
 * Version 1 login: mobile number only, no OTP.
 * The number identifies the garage owner; a signed token is kept on the phone.
 * Before public launch, add OTP or a PIN here (see plan, "Risks").
 */
export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/login', async (req) => {
    const input = LoginInput.parse(req.body);
    const phone = normalizePhone(input.phone);

    let [user] = await db.select().from(s.users).where(eq(s.users.phone, phone)).limit(1);
    let isNew = false;
    if (!user) {
      if (!input.garageName) {
        // App first asks only the number; if it's new, it asks for garage details.
        return { needsSignup: true as const };
      }
      isNew = true;
      user = await db.transaction(async (tx) => {
        const [garage] = await tx
          .insert(s.garages)
          .values({ name: input.garageName!, phone, language: input.language ?? 'hi' })
          .returning();
        const [u] = await tx
          .insert(s.users)
          .values({ garageId: garage.id, phone, name: input.name || null, role: 'owner' })
          .returning();
        await tx
          .insert(s.inventoryItems)
          .values(STARTER_PARTS.map((p) => ({ garageId: garage.id, name: p.name, aliases: p.aliases })));
        return u;
      });
    }
    const [garage] = await db.select().from(s.garages).where(eq(s.garages.id, user.garageId));
    if (garage.disabledAt) throw new HttpError(403, DISABLED_MESSAGE);
    const token = app.jwt.sign({ userId: user.id, garageId: user.garageId });
    return { token, isNew, user: publicUser(user), garage: publicGarage(garage) };
  });

  app.get('/me', { onRequest: [app.authenticate] }, async (req) => {
    const [user] = await db.select().from(s.users).where(eq(s.users.id, req.user.userId));
    if (!user) throw new HttpError(401, 'Please log in again');
    const [garage] = await db.select().from(s.garages).where(eq(s.garages.id, user.garageId));
    return { user: publicUser(user), garage: publicGarage(garage) };
  });

  const GaragePatch = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    address: z.string().trim().max(300).nullable().optional(),
    gstin: z.string().trim().max(20).nullable().optional(),
    language: Language.optional(),
    labourGstRate: z.number().int().min(0).max(28).optional(),
    ownerName: z.string().trim().max(80).optional(),
  });

  app.patch('/garage', { onRequest: [app.authenticate] }, async (req) => {
    const { ownerName, ...patch } = GaragePatch.parse(req.body);
    if (patch.gstin !== undefined) patch.gstin = patch.gstin ? patch.gstin.toUpperCase() : null;
    const [garage] = await db
      .update(s.garages)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(s.garages.id, req.user.garageId))
      .returning();
    if (ownerName !== undefined) {
      await db.update(s.users).set({ name: ownerName }).where(eq(s.users.id, req.user.userId));
    }
    return { garage: publicGarage(garage) };
  });

  /** Garage logo, printed on bills (JPG or PNG). */
  app.post('/garage/logo', { onRequest: [app.authenticate] }, async (req) => {
    const file = await req.file();
    if (!file) throw new HttpError(400, 'No photo received');
    const ext = imageExt(file.mimetype, file.filename);
    if (ext === 'webp') throw new HttpError(400, 'Use a JPG or PNG logo');
    const key = await saveFile(req.user.garageId, 'logo', await file.toBuffer(), ext);
    const [old] = await db.select({ logoUrl: s.garages.logoUrl }).from(s.garages).where(eq(s.garages.id, req.user.garageId));
    const [garage] = await db
      .update(s.garages)
      .set({ logoUrl: key, updatedAt: new Date() })
      .where(eq(s.garages.id, req.user.garageId))
      .returning();
    await removeFile(old?.logoUrl);
    return { garage: publicGarage(garage) };
  });

  app.delete('/garage/logo', { onRequest: [app.authenticate] }, async (req) => {
    const [old] = await db.select({ logoUrl: s.garages.logoUrl }).from(s.garages).where(eq(s.garages.id, req.user.garageId));
    const [garage] = await db
      .update(s.garages)
      .set({ logoUrl: null, updatedAt: new Date() })
      .where(eq(s.garages.id, req.user.garageId))
      .returning();
    await removeFile(old?.logoUrl);
    return { garage: publicGarage(garage) };
  });
}

function publicUser(u: typeof s.users.$inferSelect) {
  return { id: u.id, phone: u.phone, name: u.name, role: u.role };
}

function publicGarage(g: typeof s.garages.$inferSelect) {
  return {
    id: g.id,
    name: g.name,
    phone: g.phone,
    address: g.address,
    gstin: g.gstin,
    logoUrl: g.logoUrl ? fileLink(g.logoUrl, 30) : null,
    labourGstRate: g.labourGstRate,
    language: g.language as z.infer<typeof Language>,
  };
}
