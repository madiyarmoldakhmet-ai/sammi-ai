import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';
import type { BodyType, ViewDirectionIndex } from './ThreeGarmentViewer';

export type RenderProviderId = 'fal' | 'huggingface' | 'gemini';

export interface RenderStatus {
  configured: boolean;
  provider: RenderProviderId | null;
  mode: 'server' | 'browser_key' | 'unconfigured';
}

export interface PhotorealisticRenderResponse {
  provider: RenderProviderId;
  model: string;
  imageDataUrl: string;
  promptUsed: string;
}

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api').replace(/\/+$/, '');
const RENDER_KEY_STORAGE = 'sammi-render-api-key';

export function getSavedRenderKey(): string {
  try {
    return window.localStorage.getItem(RENDER_KEY_STORAGE)?.trim() || '';
  } catch {
    return '';
  }
}

export function setSavedRenderKey(key: string): void {
  try {
    const clean = key.trim();
    if (!clean) window.localStorage.removeItem(RENDER_KEY_STORAGE);
    else window.localStorage.setItem(RENDER_KEY_STORAGE, clean);
  } catch {
    // ignore storage errors
  }
}

function directionToAngle(dir: ViewDirectionIndex): 'front' | 'right' | 'back' | 'left' {
  if (dir === 1) return 'right';
  if (dir === 2) return 'back';
  if (dir === 3) return 'left';
  return 'front';
}

export async function fetchRenderStatus(): Promise<RenderStatus> {
  try {
    const res = await fetch(`${API_BASE}/ai/render`, { method: 'GET' });
    if (res.ok) {
      const data = (await res.json()) as { configured?: boolean; provider?: RenderProviderId | null };
      if (data.configured && data.provider) {
        return { configured: true, provider: data.provider, mode: 'server' };
      }
    }
  } catch {
    // ignore network failure
  }

  const localKey = getSavedRenderKey();
  if (localKey) {
    const provider: RenderProviderId = localKey.startsWith('hf_')
      ? 'huggingface'
      : localKey.startsWith('AIza') || localKey.startsWith('AQ.')
        ? 'gemini'
        : 'fal';
    return { configured: true, provider, mode: 'browser_key' };
  }

  return { configured: false, provider: null, mode: 'unconfigured' };
}

export async function generatePhotorealisticLookbook(input: {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  bodyType: BodyType;
  heightCm: number;
  weightKg: number;
  directionIndex: ViewDirectionIndex;
  userPrompt?: string;
  referenceImageDataUrl?: string | null;
}): Promise<PhotorealisticRenderResponse> {
  const localKey = getSavedRenderKey();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (localKey) {
    headers['X-Render-Key'] = localKey;
  }

  const res = await fetch(`${API_BASE}/ai/render`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      garmentType: input.garmentType,
      fabricName: input.fabric.name,
      fabricHex: input.fabric.hex,
      fabricShade: input.fabric.shadeName,
      fabricMaterial: input.fabric.materialType,
      fabricComposition: input.fabric.composition,
      details: input.details,
      bodyType: input.bodyType,
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      angle: directionToAngle(input.directionIndex),
      userPrompt: input.userPrompt,
      referenceImageDataUrl: input.referenceImageDataUrl ?? null,
    }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(err.message || err.error || `Ошибка генерации фото (HTTP ${res.status})`);
  }

  return (await res.json()) as PhotorealisticRenderResponse;
}
