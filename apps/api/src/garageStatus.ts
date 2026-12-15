import { eq } from 'drizzle-orm';
import { db, schema as s } from './db/index.js';

/** Whether a garage has been blocked by the super admin. Cached for a minute per garage. */
const cache = new Map<string, { disabled: boolean; at: number }>();
const TTL_MS = 60_000;

export async function isGarageDisabled(garageId: string) {
  const hit = cache.get(garageId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.disabled;
  const [g] = await db.select({ disabledAt: s.garages.disabledAt }).from(s.garages).where(eq(s.garages.id, garageId));
  const disabled = !!g?.disabledAt;
  cache.set(garageId, { disabled, at: Date.now() });
  return disabled;
}

export function forgetGarageStatus(garageId: string) {
  cache.delete(garageId);
}

export const DISABLED_MESSAGE = 'This garage account is paused. Please contact GNG Garage support.';
