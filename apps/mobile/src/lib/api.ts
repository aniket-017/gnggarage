import Constants from 'expo-constants';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { Platform } from 'react-native';
import type {
  AiResult,
  ApplyResponse,
  Customer,
  DaySummary,
  Expense,
  JobDetail,
  JobPhoto,
  Period,
  PeriodSummary,
  PhotoTag,
  ReminderRow,
  JobStatus,
  JobSummary,
  Language,
  PaymentMode,
} from '@gng/shared';

/**
 * Where the API lives.
 * Prefer the same LAN host the phone already used to reach Metro — that
 * stays correct when the laptop IP changes. EXPO_PUBLIC_API_URL overrides
 * (deployed server).
 */
function isLanHost(host: string): boolean {
  if (!host || host === 'localhost' || host === '127.0.0.1') return false;
  // Tunnel hosts (*.expo.app / *.exp.direct) are not where the API runs.
  if (host.includes('expo.app') || host.includes('exp.direct')) return false;
  return true;
}

function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  // Metro host the phone is connected to right now (e.g. "192.168.1.36:8081").
  const hostUri =
    Constants.expoConfig?.hostUri ??
    Constants.expoGoConfig?.debuggerHost ??
    (Constants as { manifest?: { debuggerHost?: string } }).manifest?.debuggerHost;
  const host = hostUri?.split(':')[0];
  if (host && isLanHost(host)) return `http://${host}:7413`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:7413' : 'http://localhost:7413';
}

/** Server address (website at /, API at /api). Resolved on each access so a Metro reconnect picks up a new laptop IP. */
export function getServerUrl(): string {
  return resolveBaseUrl();
}

/** The API lives under /api on the server; the website is served at /. */
export function getApiUrl(): string {
  return `${resolveBaseUrl()}/api`;
}

export const API_URL = getApiUrl();

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setToken(t: string | null) {
  token = t;
}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function requestOnce<T>(method: string, path: string, body?: unknown, isForm = false): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  const base = resolveBaseUrl();
  const url = `${base}/api${path}`;
  const isAi = path.startsWith('/ai/');
  const started = Date.now();
  if (isAi) console.log('[GNG AI] fetch start', { method, url, isForm, hasToken: !!token });
  // expo/fetch is required for FormData file uploads on SDK 58+ (RN {uri,name,type} is rejected).
  const doFetch = isForm ? expoFetch : fetch;
  let res: Response;
  try {
    res = await doFetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch (err) {
    console.warn('[GNG AI] fetch network error', {
      url,
      ms: Date.now() - started,
      message: err instanceof Error ? err.message : String(err),
    });
    throw new ApiError(0, 'offline');
  }
  const text = await res.text();
  if (isAi) {
    console.log('[GNG AI] fetch response', {
      url,
      status: res.status,
      ms: Date.now() - started,
      bodyPreview: text.slice(0, 240),
    });
  }
  let data: Record<string, unknown> | unknown[] = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    console.warn('[GNG AI] non-JSON response', { status: res.status, preview: text.slice(0, 200) });
    throw new ApiError(res.status || 0, 'offline');
  }
  if (!res.ok) {
    if (res.status === 401 && onUnauthorized) onUnauthorized();
    throw new ApiError(res.status, (data as { error?: string }).error ?? 'error');
  }
  return data as T;
}

async function request<T>(method: string, path: string, body?: unknown, isForm = false): Promise<T> {
  try {
    return await requestOnce<T>(method, path, body, isForm);
  } catch (e) {
    // One retry for flaky LAN / Android connection pool drops.
    if (e instanceof ApiError && e.status === 0 && method === 'GET') {
      await new Promise((r) => setTimeout(r, 300));
      return requestOnce<T>(method, path, body, isForm);
    }
    throw e;
  }
}

export type Garage = {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  gstin: string | null;
  /** Signed link under /api, or null. Use fileUrl() to show it. */
  logoUrl: string | null;
  labourGstRate: number;
  language: Language;
};

/** Full address of a signed server link such as a photo or PDF ("/api/..."). */
export function fileUrl(path: string) {
  return `${resolveBaseUrl()}${path}`;
}

/** Upload one image as multipart form data. */
async function uploadImage<T>(path: string, uri: string) {
  const form = new FormData();
  form.append('file', new File(uri));
  return request<T>('POST', path, form, true);
}
export type User = { id: string; phone: string; name: string | null; role: string };
export type LoginResponse =
  | { needsSignup: true }
  | { token: string; isNew: boolean; user: User; garage: Garage; needsSignup?: undefined };

export type VehicleRow = {
  id: string;
  plate: string;
  type: string;
  make: string | null;
  model: string | null;
  lastKm: number | null;
  customer: Customer | null;
};

export type StockRow = {
  id: string;
  name: string;
  aliases: string[];
  qty: number;
  buyPrice: number;
  sellPrice: number;
  gstRate: number;
  hsn: string | null;
  low: boolean;
};

export const api = {
  login: (body: { phone: string; name?: string; garageName?: string; language?: Language }) =>
    request<LoginResponse>('POST', '/auth/login', body),
  me: () => request<{ user: User; garage: Garage }>('GET', '/me'),
  updateGarage: (body: Partial<Pick<Garage, 'name' | 'address' | 'gstin' | 'language' | 'labourGstRate'>> & { ownerName?: string }) =>
    request<{ garage: Garage }>('PATCH', '/garage', body),
  uploadLogo: (uri: string) => uploadImage<{ garage: Garage }>('/garage/logo', uri),
  deleteLogo: () => request<{ garage: Garage }>('DELETE', '/garage/logo'),

  today: () => request<DaySummary>('GET', '/summary/today'),
  summary: (period: Period) => request<PeriodSummary>('GET', `/summary?period=${period}`),
  expenses: (period: Period) => request<Expense[]>('GET', `/expenses?period=${period}`),
  addExpense: (amount: number, note: string | null) => request<Expense>('POST', '/expenses', { amount, note }),
  deleteExpense: (id: string) => request<{ ok: true }>('DELETE', `/expenses/${id}`),

  reminders: () => request<ReminderRow[]>('GET', '/reminders'),
  reminderShare: (id: string) => request<{ text: string; phone: string | null }>('GET', `/reminders/${id}/share`),
  reminderSent: (id: string) => request<{ ok: true }>('POST', `/reminders/${id}/sent`),
  reminderDone: (id: string) => request<{ ok: true }>('POST', `/reminders/${id}/done`),
  setVehicleReminder: (vehicleId: string, body: { months: number | null; km: number | null }) =>
    request<{ ok: true }>('POST', `/vehicles/${vehicleId}/reminder`, body),

  uploadJobPhoto: (jobId: string, uri: string, tag: PhotoTag) => uploadImage<JobPhoto>(`/jobs/${jobId}/photos?tag=${tag}`, uri),
  deleteJobPhoto: (jobId: string, photoId: string) => request<JobDetail>('DELETE', `/jobs/${jobId}/photos/${photoId}`),
  jobs: (open = true) => request<JobSummary[]>('GET', `/jobs${open ? '?open=1' : ''}`),
  job: (id: string) => request<JobDetail>('GET', `/jobs/${id}`),
  createJob: (body: { plate: string; customerName?: string; customerPhone?: string; make?: string; model?: string; km?: number; complaints?: string[] }) =>
    request<JobDetail>('POST', '/jobs', body),
  setStatus: (id: string, status: JobStatus) => request<JobDetail>('PATCH', `/jobs/${id}`, { status }),
  updateComplaints: (id: string, complaints: string[]) => request<JobDetail>('PATCH', `/jobs/${id}`, { complaints }),
  updateItem: (jobId: string, itemId: string, body: { qty?: number; rate?: number; name?: string }) =>
    request<JobDetail>('PATCH', `/jobs/${jobId}/items/${itemId}`, body),
  deleteItem: (jobId: string, itemId: string) => request<JobDetail>('DELETE', `/jobs/${jobId}/items/${itemId}`),
  makeBill: (id: string, amount: number | null, mode: PaymentMode) =>
    request<JobDetail>('POST', `/jobs/${id}/bill`, { amount, mode }),
  shareText: (id: string, kind: 'estimate' | 'bill') =>
    request<{ text: string; phone: string | null }>('GET', `/jobs/${id}/share?kind=${kind}`),

  vehicles: (q: string) => request<VehicleRow[]>('GET', `/vehicles?q=${encodeURIComponent(q)}`),
  vehicle: (id: string) =>
    request<{ vehicle: VehicleRow & { customerId: string | null }; customer: Customer | null; jobs: JobSummary[]; reminder: ReminderRow | null }>(
      'GET',
      `/vehicles/${id}`,
    ),
  newJobForVehicle: (id: string) => request<JobDetail>('POST', `/vehicles/${id}/jobs`),

  udhaarList: () => request<Customer[]>('GET', '/customers/udhaar'),
  receivePayment: (customerId: string, amount: number, mode: PaymentMode) =>
    request<Customer>('POST', `/customers/${customerId}/payments`, { amount, mode }),

  stock: () => request<StockRow[]>('GET', '/stock'),
  addStock: (body: { name: string; qty: number; buyPrice: number | null; sellPrice: number | null; aliases: string[] }) =>
    request<{ id: string }>('POST', '/stock', body),
  updateStock: (id: string, body: Partial<Pick<StockRow, 'qty' | 'sellPrice' | 'buyPrice' | 'name' | 'aliases' | 'gstRate' | 'hsn'>> & { lowStockAt?: number }) =>
    request<{ ok: true }>('PATCH', `/stock/${id}`, body),

  /** Upload a voice clip or photo; returns what the AI understood (nothing saved yet). */
  understand: async (
    file: { uri: string; mimeType: string; name: string },
    kind: 'voice' | 'photo',
    opts: { jobId?: string | null; screen: string; hint?: string },
  ) => {
    // SDK 58: pass an expo-file-system File (Blob), not RN's { uri, name, type }.
    const upload = new File(file.uri);
    const form = new FormData();
    form.append('file', upload);
    const qs = new URLSearchParams({ kind, screen: opts.screen });
    if (opts.jobId) qs.set('jobId', opts.jobId);
    if (opts.hint) qs.set('hint', opts.hint.slice(0, 800));
    console.log('[GNG AI] understand upload', {
      kind,
      name: file.name,
      mimeType: file.mimeType,
      uriTail: file.uri.slice(-48),
      fileExists: upload.exists,
      fileSize: upload.size,
      screen: opts.screen,
      jobId: opts.jobId ?? null,
      api: resolveBaseUrl(),
    });
    const started = Date.now();
    try {
      const out = await request<{ commandId: string; result: AiResult }>(
        'POST',
        `/ai/understand?${qs.toString()}`,
        form,
        true,
      );
      console.log('[GNG AI] understand ok', {
        ms: Date.now() - started,
        commandId: out.commandId,
        intent: out.result.intent,
        transcript: out.result.transcript?.slice(0, 80) ?? null,
        reply: out.result.reply?.slice(0, 80) ?? null,
      });
      return out;
    } catch (e) {
      console.warn('[GNG AI] understand failed', {
        ms: Date.now() - started,
        status: e instanceof ApiError ? e.status : undefined,
        message: e instanceof Error ? e.message : String(e),
      });
      throw e;
    }
  },
  /** Send the words the phone's live speech recogniser heard (when no audio file is available). */
  understandText: (text: string, opts: { jobId?: string | null; screen: string }) =>
    request<{ commandId: string; result: AiResult }>('POST', '/ai/understand-text', {
      text,
      jobId: opts.jobId ?? null,
      screen: opts.screen,
    }),
  addItems: (jobId: string, items: AiResult['items']) =>
    request<JobDetail>('POST', `/jobs/${jobId}/items`, { items }),
  apply: async (body: { commandId?: string; result: AiResult; jobId?: string | null }) => {
    console.log('[GNG AI] apply start', {
      commandId: body.commandId ?? null,
      intent: body.result.intent,
      jobId: body.jobId ?? null,
    });
    try {
      const out = await request<ApplyResponse>('POST', '/ai/apply', body);
      console.log('[GNG AI] apply ok', { message: out.message, jobId: out.jobId ?? null });
      return out;
    } catch (e) {
      console.warn('[GNG AI] apply failed', {
        message: e instanceof Error ? e.message : String(e),
        status: e instanceof ApiError ? e.status : undefined,
      });
      throw e;
    }
  },
};
