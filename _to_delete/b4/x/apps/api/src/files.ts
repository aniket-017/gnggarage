import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './env.js';
import { HttpError } from './services.js';

/**
 * Photos and logos are kept on the server's disk, outside the code folder that
 * deploys overwrite (default: <repo>/data/uploads; set UPLOAD_DIR to change).
 * Files are never public: the app and WhatsApp get links with a signature.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = env.uploadDir ? path.resolve(env.uploadDir) : path.resolve(here, '../../../data/uploads');

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function imageExt(mimeType: string, filename = ''): string {
  const ext = IMAGE_TYPES[mimeType.toLowerCase()];
  if (ext) return ext;
  const fromName = filename.toLowerCase().split('.').pop();
  if (fromName === 'jpeg' || fromName === 'jpg') return 'jpg';
  if (fromName === 'png' || fromName === 'webp') return fromName;
  throw new HttpError(400, 'Only JPG or PNG photos are allowed');
}

/** Save bytes under <garageId>/<folder>/; returns the storage key kept in the database. */
export async function saveFile(garageId: string, folder: 'photos' | 'logo', data: Buffer, ext: string) {
  const key = `${garageId}/${folder}/${randomUUID()}.${ext}`;
  const full = keyPath(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return key;
}

export async function readStored(key: string) {
  return readFile(keyPath(key));
}

export async function removeFile(key: string | null | undefined) {
  if (!key) return;
  try {
    await unlink(keyPath(key));
  } catch {
    // already gone
  }
}

function keyPath(key: string) {
  if (!/^[0-9a-f-]{36}\/(photos|logo)\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(key)) throw new HttpError(400, 'Bad file');
  return path.join(UPLOAD_DIR, key);
}

/* ---------- Signed links ---------- */

function sign(value: string) {
  return createHmac('sha256', env.jwtSecret).update(value).digest('base64url').slice(0, 32);
}

export function verify(value: string, sig: string | undefined) {
  if (!sig) return false;
  const a = Buffer.from(sign(value));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Path (under /api) for a stored file, valid for `days`. */
export function fileLink(key: string, days = 7) {
  // Round expiry to the day so the same photo keeps the same URL (image cache works).
  const exp = Math.floor(Date.now() / 86_400_000) * 86_400 + days * 86_400;
  return `/api/files/${key}?e=${exp}&s=${sign(`file:${key}:${exp}`)}`;
}

export function checkFileLink(key: string, exp: string | undefined, sig: string | undefined) {
  const e = Number(exp);
  if (!e || e * 1000 < Date.now()) return false;
  return verify(`file:${key}:${e}`, sig);
}

/** Path (under /api) of the bill or estimate PDF. Does not expire: customers keep the bill link. */
export function pdfLink(kind: 'bill' | 'estimate', jobId: string) {
  return `/api/pdf/${kind}/${jobId}?s=${sign(`pdf:${kind}:${jobId}`)}`;
}

export function checkPdfLink(kind: string, jobId: string, sig: string | undefined) {
  return verify(`pdf:${kind}:${jobId}`, sig);
}
