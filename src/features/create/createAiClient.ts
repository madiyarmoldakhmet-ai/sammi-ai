import type {
  ColorFamilyId,
  CreateGarmentDetails,
  CreateGarmentType,
  FabricMaterialType,
} from '@/features/platform/types';

export interface GeminiStatus {
  configured: boolean;
  provider: 'gemini';
  model: string;
  supportsVision: boolean;
}

export interface GeminiChatReply {
  provider: 'gemini';
  model: string;
  reply: string;
  garmentType?: CreateGarmentType;
  colorFamily?: ColorFamilyId;
  materialType?: FabricMaterialType;
  suggestedTitle?: string;
  detailsPatch: Partial<CreateGarmentDetails>;
  styleNotes: string[];
}

function apiBaseUrl(): string {
  const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envBase) return envBase.replace(/\/+$/, '');
  return '/api';
}

export async function fetchGeminiStatus(): Promise<GeminiStatus | null> {
  try {
    const res = await fetch(`${apiBaseUrl()}/ai/chat`, { method: 'GET' });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) return null;
    const data = (await res.json()) as Partial<GeminiStatus>;
    if (typeof data.configured !== 'boolean') return null;
    return {
      configured: data.configured,
      provider: 'gemini',
      model: data.model ?? 'gemini-3.5-flash-lite',
      supportsVision: data.supportsVision ?? true,
    };
  } catch {
    return null;
  }
}

export async function sendGeminiCreateChat(payload: {
  message: string;
  imageDataUrl?: string | null;
  currentGarment: CreateGarmentType;
  currentFabricName?: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
}): Promise<GeminiChatReply> {
  const res = await fetch(`${apiBaseUrl()}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<GeminiChatReply> & {
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `Ошибка AI-сервера (HTTP ${res.status})`);
  }
  return {
    provider: 'gemini',
    model: data.model ?? 'gemini-3.5-flash-lite',
    reply: data.reply ?? 'Параметры обновлены.',
    garmentType: data.garmentType,
    colorFamily: data.colorFamily,
    materialType: data.materialType,
    suggestedTitle: data.suggestedTitle,
    detailsPatch: data.detailsPatch ?? {},
    styleNotes: data.styleNotes ?? [],
  };
}
