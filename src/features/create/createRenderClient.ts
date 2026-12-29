import type {
  CreateGarmentDetails,
  CreateGarmentType,
  FabricItem,
  PlacedGarmentDetail,
} from '@/features/platform/types';
import type { BodyType, ViewDirectionIndex } from './ThreeGarmentViewer';

export type RenderProviderId = 'fal' | 'huggingface' | 'gemini' | 'flux_space' | 'aihorde';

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
const FLUX_SPACE_URL = 'https://black-forest-labs-flux-1-schnell.hf.space';

export interface RenderPlacedDetailPayload {
  kind: string;
  label: string;
  zone: string;
  colorHex?: string;
}

export function summarizePlacedDetailsForRender(
  placedDetails: PlacedGarmentDetail[] | undefined,
  garmentType: CreateGarmentType,
): RenderPlacedDetailPayload[] {
  if (!placedDetails || placedDetails.length === 0) return [];
  const isBottom = garmentType === 'jeans' || garmentType === 'trousers' || garmentType === 'skirt';
  return placedDetails.slice(0, 24).map((d) => {
    const face =
      d.nz > 0.35
        ? 'front'
        : d.nz < -0.35
          ? 'back'
          : d.nx >= 0
            ? 'left side'
            : 'right side';
    const lr =
      Math.abs(d.x) < 0.045
        ? 'center'
        : d.x > 0
          ? 'left'
          : 'right';
    const vert = isBottom
      ? d.y > 0.86
        ? 'waistband/hip'
        : d.y > 0.58
          ? 'upper thigh'
          : 'lower leg/hem'
      : d.y > 1.24
        ? 'upper chest/neckline'
        : d.y > 1.04
          ? 'mid torso'
          : 'lower waist/hem';
    const zone = face === 'front' || face === 'back' ? `${face} ${lr} ${vert}` : `${face} ${vert}`;
    return {
      kind: d.kind,
      label: d.label,
      zone,
      colorHex: d.colorHex,
    };
  });
}

function directionToAngle(dir: ViewDirectionIndex): 'front' | 'right' | 'back' | 'left' {
  if (dir === 1) return 'right';
  if (dir === 2) return 'back';
  if (dir === 3) return 'left';
  return 'front';
}

function buildClientPrompt(input: {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  bodyType: BodyType;
  heightCm: number;
  weightKg: number;
  measurementsText?: string;
  faceReferenceNote?: boolean;
  placedDetails?: PlacedGarmentDetail[];
  directionIndex: ViewDirectionIndex;
  userPrompt?: string;
}): string {
  const garmentMap: Record<CreateGarmentType, string> = {
    tshirt: 'tailored t-shirt',
    hoodie: 'heavyweight designer hoodie',
    shirt: 'tailored button-down shirt',
    trousers: 'tailored high-waisted trousers',
    jeans: 'structured 5-pocket designer denim jeans with contrast ochre topstitching, belt loops, brass button, and copper rivets',
    skirt: 'tailored A-line skirt',
    dress: 'structured contemporary fashion dress',
    jacket: 'tailored outerwear jacket',
    coat: 'tailored wool-style overcoat',
  };
  const bodyMap: Record<BodyType, string> = {
    female: 'female fashion editorial model',
    male: 'male fashion editorial model',
    neutral: 'androgynous fashion editorial model',
  };
  const angleMap: Record<ViewDirectionIndex, string> = {
    0: 'straight-on front full-body view facing the camera',
    1: 'clean right-side profile full-body view',
    2: 'straight-on full-body back view',
    3: 'clean left-side profile full-body view',
  };
  const isBottom = input.garmentType === 'trousers' || input.garmentType === 'jeans' || input.garmentType === 'skirt';
  const companion = isBottom
    ? 'paired with a fitted black ribbed tank top and minimalist black studio shoes'
    : 'paired with fitted black basic shorts and clean black studio shoes';

  const extras: string[] = [];
  if (input.details.fit && input.details.fit !== 'regular') extras.push(`${input.details.fit} tailored fit`);
  if (isBottom && input.details.waistRise === 'low') {
    extras.push('very low-rise waistband sitting low on the hip bones below the navel');
  } else if (isBottom && input.details.waistRise === 'high') {
    extras.push('high-waisted rise above natural waist');
  }
  if ((input.garmentType === 'jeans' || input.garmentType === 'trousers') && input.details.legStyle === 'flare') {
    extras.push('dramatic flared bell-bottom legs, fitted tightly through hips and knees with wide flared hem from knee to floor');
  } else if ((input.garmentType === 'jeans' || input.garmentType === 'trousers') && input.details.legStyle === 'wide') {
    extras.push('wide-leg palazzo silhouette');
  } else if ((input.garmentType === 'jeans' || input.garmentType === 'trousers') && input.details.legStyle === 'skinny') {
    extras.push('skinny fitted leg silhouette');
  }
  if (input.details.length === 'cropped') {
    extras.push(input.garmentType === 'skirt' || input.garmentType === 'dress' ? 'mini mid-thigh length' : 'cropped length');
  } else if (input.details.length && input.details.length !== 'regular') {
    extras.push(`${input.details.length} length`);
  }
  if (input.details.pattern === 'rhinestones') extras.push('adorned with sparkling crystal rhinestones scattered across the fabric');
  else if (input.details.pattern === 'floral') extras.push('vibrant botanical floral flower-print fabric');
  else if (input.details.pattern === 'plaid') extras.push('classic tartan plaid check pattern');
  else if (input.details.pattern === 'polka_dot') extras.push('classic polka-dot pattern');
  else if (input.details.pattern === 'leopard') extras.push('editorial leopard print');
  if (input.details.laceZones && input.details.laceZones.length > 0) {
    extras.push(
      input.details.laceZones
        .map((z) =>
          z === 'hem'
            ? 'delicate scalloped lace border along the bottom hem'
            : z === 'sleeves'
              ? 'delicate scalloped lace cuffs on sleeves'
              : 'delicate scalloped lace trim along collarbone neckline',
        )
        .join(' and '),
    );
  }
  if (input.details.printText.trim()) extras.push(`minimalist chest text "${input.details.printText.trim()}"`);
  const placedSummary = summarizePlacedDetailsForRender(input.placedDetails, input.garmentType);
  if (placedSummary.length > 0) {
    extras.push(
      `custom added details clearly visible on garment: ${placedSummary.map((p) => `${p.label} on ${p.zone}`).join(', ')}`,
    );
  }

  return [
    `HEADLESS E-COMMERCE FASHION LOOKBOOK STUDIO PHOTOGRAPH (CROPPED CLEANLY AT THE NECK/COLLARBONE — DO NOT SHOW HEAD OR FACE, SHOW ONLY NECK TO SHOES AND FULL OUTFIT), ${angleMap[input.directionIndex]}.`,
    `A real ${bodyMap[input.bodyType]} (${Math.round(input.heightCm)} cm tall, ${Math.round(input.weightKg)} kg build${input.measurementsText ? `, exact body proportions: ${input.measurementsText}` : ''}) standing naturally from neck to shoes on a seamless warm off-white studio cyclorama.`,
    `Wearing a bespoke ${garmentMap[input.garmentType]} crafted from ${input.fabric.shadeName} (${input.fabric.hex}) ${input.fabric.materialType} (${input.fabric.name}), ${companion}.`,
    extras.length > 0 ? `Details: ${extras.join(', ')}.` : '',
    `Photorealistic real-world fabric physics, natural gravity folds, crisp stitching, soft diffused studio softbox lighting, neck-to-shoes e-commerce framing like Zara Studio / Massimo Dutti, no head, no face, no text watermarks.`,
    input.userPrompt?.trim() ? `Additional styling note: ${input.userPrompt.trim()}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

async function runBrowserFluxSpaceFallback(prompt: string): Promise<PhotorealisticRenderResponse> {
  const startRes = await fetch(`${FLUX_SPACE_URL}/gradio_api/call/infer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [prompt, 0, true, 768, 1024, 4] }),
  });
  if (!startRes.ok) {
    throw new Error(`AI-студия временно занята (HTTP ${startRes.status}). Попробуйте ещё раз через пару секунд.`);
  }
  const { event_id: eventId } = (await startRes.json()) as { event_id?: string };
  if (!eventId) throw new Error('AI-студия не вернула идентификатор задачи.');

  const sseRes = await fetch(`${FLUX_SPACE_URL}/gradio_api/call/infer/${encodeURIComponent(eventId)}`);
  if (!sseRes.ok) {
    throw new Error(`AI-студия не ответила (HTTP ${sseRes.status}).`);
  }
  const sseText = await sseRes.text();
  const dataMatch = /event:\s*complete[\s\S]*?data:\s*(\[[\s\S]*?\])(?:\r?\n|$)/i.exec(sseText);
  if (!dataMatch?.[1]) {
    throw new Error('AI-студия сейчас перегружена. Повторите попытку через 5–10 секунд.');
  }
  const parsed = JSON.parse(dataMatch[1]) as Array<{ url?: string; path?: string }>;
  const imgUrl = parsed[0]?.url || (parsed[0]?.path ? `${FLUX_SPACE_URL}/gradio_api/file=${parsed[0].path}` : '');
  if (!imgUrl) throw new Error('Не удалось получить ссылку на сгенерированное фото.');

  return {
    provider: 'flux_space',
    model: 'FLUX.1-schnell',
    imageDataUrl: imgUrl,
    promptUsed: prompt,
  };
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
    // Built-in FLUX Studio fallback still works directly from browser
  }
  return { configured: true, provider: 'flux_space', mode: 'server' };
}

export async function generatePhotorealisticLookbook(input: {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  bodyType: BodyType;
  heightCm: number;
  weightKg: number;
  measurementsText?: string;
  faceReferenceNote?: boolean;
  facePhotoUrl?: string | null;
  placedDetails?: PlacedGarmentDetail[];
  directionIndex: ViewDirectionIndex;
  userPrompt?: string;
  referenceImageDataUrl?: string | null;
}): Promise<PhotorealisticRenderResponse> {
  const placedSummary = summarizePlacedDetailsForRender(input.placedDetails, input.garmentType);
  try {
    const res = await fetch(`${API_BASE}/ai/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
        measurementsText: input.measurementsText,
        angle: directionToAngle(input.directionIndex),
        userPrompt: input.userPrompt,
        referenceImageDataUrl: input.referenceImageDataUrl ?? null,
        facePhotoUrl: input.facePhotoUrl ?? null,
        placedDetails: placedSummary.length > 0 ? placedSummary : undefined,
      }),
    });

    if (res.ok) {
      return (await res.json()) as PhotorealisticRenderResponse;
    }
  } catch {
    // Fall through to direct browser FLUX Studio call (uses user's own IP quota)
  }

  const prompt = buildClientPrompt(input);
  return runBrowserFluxSpaceFallback(prompt);
}
