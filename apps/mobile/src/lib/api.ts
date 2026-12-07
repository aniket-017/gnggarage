import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type {
  AiResult,
  ApplyResponse,
  Customer,
  DaySummary,
  JobDetail,
  JobStatus,
  JobSummary,
  Language,
  PaymentMode,
} from '@gng/shared';

/**
 * Where the API lives.
 * 1. EXPO_PUBLIC_API_URL if set (use this for a deployed server).
 * 2. Otherwise the same computer that runs `expo start`, port 4000.
 *    This works when the phone and laptop are on the same Wi-Fi.
 */
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const hostUri = Constants.expoConfig?.hostUri; // e.g. "192.168.1.5:8081"
  const host = hostUri?.split(':')[0];
  if (host) return `http://${host}:4000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';
}

export const API_URL = resolveBaseUrl();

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

async function request<T>(method: string, path: string, body?: unknown, isForm = false): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    if (res.status === 401 && onUnauthorized) onUnauthorized();
    throw new ApiError(res.status, data.error ?? 'error');
  }
  return data as T;
}

export type Garage = { id: string; name: string; phone: string; address: string | null; gstin: string | null; language: Language };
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
  low: boolean;
};

export const api = {
  login: (body: { phone: string; name?: string; garageName?: string; language?: Language }) =>
    request<LoginResponse>('POST', '/auth/login', body),
  me: () => request<{ user: User; garage: Garage }>('GET', '/me'),
  updateGarage: (body: Partial<Pick<Garage, 'name' | 'address' | 'gstin' | 'language'>> & { ownerName?: string }) =>
    request<{ garage: Garage }>('PATCH', '/garage', body),

  today: () => request<DaySummary>('GET', '/summary/today'),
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
    request<{ vehicle: VehicleRow & { customerId: string | null }; customer: Customer | null; jobs: JobSummary[] }>('GET', `/vehicles/${id}`),
  newJobForVehicle: (id: string) => request<JobDetail>('POST', `/vehicles/${id}/jobs`),

  udhaarList: () => request<Customer[]>('GET', '/customers/udhaar'),
  receivePayment: (customerId: string, amount: number, mode: PaymentMode) =>
    request<Customer>('POST', `/customers/${customerId}/payments`, { amount, mode }),

  stock: () => request<StockRow[]>('GET', '/stock'),
  updateStock: (id: string, body: Partial<Pick<StockRow, 'qty' | 'sellPrice' | 'buyPrice' | 'name' | 'aliases'>>) =>
    request<{ ok: true }>('PATCH', `/stock/${id}`, body),

  /** Upload a voice clip or photo; returns what the AI understood (nothing saved yet). */
  understand: (file: { uri: string; mimeType: string; name: string }, kind: 'voice' | 'photo', opts: { jobId?: string | null; screen: string }) => {
    const form = new FormData();
    // React Native's FormData accepts { uri, name, type } for files.
    form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
    const qs = new URLSearchParams({ kind, screen: opts.screen });
    if (opts.jobId) qs.set('jobId', opts.jobId);
    return request<{ commandId: string; result: AiResult }>('POST', `/ai/understand?${qs.toString()}`, form, true);
  },
  apply: (body: { commandId?: string; result: AiResult; jobId?: string | null }) =>
    request<ApplyResponse>('POST', '/ai/apply', body),
};
