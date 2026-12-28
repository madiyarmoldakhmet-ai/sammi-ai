import type {
  AtelierOrganization,
  AuditLogEntry,
  BrandStoreProfile,
  CommissionRecord,
  CustomDesignProject,
  CustomMeasurements,
  DeliveryAddress,
  FabricItem,
  OrderRecord,
  PaymentTransaction,
  PlacementFeeRecord,
  PlatformAnalyticsSummary,
  PlatformUserSummary,
  ReadyProduct,
  StaffMemberRecord,
  StandardSize,
  TailoringRequestRecord,
} from './types';

const API_BASE =
  ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api').replace(/\/$/, '');

const TOKEN_STORAGE_KEY = 'sammi_session_token_v2';

export function getSessionToken(): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export interface RemoteMePayload {
  id: string;
  contact: string;
  contactNorm: string;
  nickname: string;
  role: PlatformUserSummary['role'];
  email: string;
  phone: string;
  city: string;
  status: 'active' | 'blocked';
  hasSeenSizePrompt: boolean;
  gender?: 'female' | 'male';
  weightKg?: number;
  avatarUrl?: string;
  facePhotoUrl?: string;
  savedStandardSize: StandardSize;
  savedMeasurements: CustomMeasurements;
  addresses: DeliveryAddress[];
  favorites: string[];
  createdAt: string;
}

export interface PlatformCloudSnapshot {
  dbConnected: boolean;
  me: RemoteMePayload | null;
  products: ReadyProduct[];
  ateliers: AtelierOrganization[];
  brands?: BrandStoreProfile[];
  customFabrics: FabricItem[];
  orders: OrderRecord[];
  payments: PaymentTransaction[];
  users: PlatformUserSummary[];
  savedDesigns: CustomDesignProject[];
  tailoringRequests?: TailoringRequestRecord[];
  commissions?: CommissionRecord[];
  placementFees?: PlacementFeeRecord[];
  staff?: StaffMemberRecord[];
  auditLogs?: AuditLogEntry[];
  analytics?: PlatformAnalyticsSummary | null;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchPlatformSnapshot(guestOrderNumber?: string): Promise<PlatformCloudSnapshot | null> {
  try {
    const q = guestOrderNumber ? `?orderNumber=${encodeURIComponent(guestOrderNumber)}` : '';
    const res = await fetch(`${API_BASE}/platform${q}`, {
      method: 'GET',
      headers: authHeaders(),
    });
    if (!res.ok) return null;
    return (await res.json()) as PlatformCloudSnapshot;
  } catch {
    return null;
  }
}

export async function callPlatformAction<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}/platform`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action, payload }),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string }; message?: string } & T;
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || `Ошибка сервера (HTTP ${res.status})`);
  }
  return json;
}

export interface ProtectedQrOrderView {
  orderNumber: string;
  publicOrderCode: string;
  orderType: 'ready_made' | 'custom_design';
  partnerName: string;
  totalKzt: number;
  paymentStatus: string;
  fulfillmentStatus: string;
  isPaid: boolean;
  isCompleted: boolean;
  createdAt: string;
}

export async function fetchProtectedOrderByQrToken(qrToken: string): Promise<ProtectedQrOrderView | null> {
  try {
    const res = await fetch(`${API_BASE}/platform?qrToken=${encodeURIComponent(qrToken)}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { order?: ProtectedQrOrderView };
    return json.order ?? null;
  } catch {
    return null;
  }
}
