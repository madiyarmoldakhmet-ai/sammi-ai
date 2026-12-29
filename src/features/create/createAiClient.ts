import type {
  ColorFamilyId,
  CreateGarmentDetails,
  CreateGarmentType,
  FabricMaterialType,
} from '@/features/platform/types';
import { FIREBASE_AI_MODEL, generateWithFirebaseAI } from '@/lib/firebaseAi';

export interface GeminiStatus {
  configured: boolean;
  provider: 'gemini';
  model: string;
  supportsVision: boolean;
  mode: 'server' | 'firebase' | 'browser_key';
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

const STORAGE_KEY = 'sammi-gemini-api-key';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

const SYSTEM_INSTRUCTION = `Ты — профессиональный AI-дизайнер одежды платформы SAMMI (Fashion-Tech, Казахстан).
Твоя задача: проанализировать текстовое описание пользователя и/или прикреплённое фото (фото одежды, референс из Pinterest или рисунок от руки), понять конструкцию изделия и вернуть СТРОГО валидный JSON без лишнего текста.

Допустимые значения полей:
- garmentType: "tshirt" | "hoodie" | "shirt" | "trousers" | "jeans" | "skirt" | "dress" | "jacket" | "coat" (джинсовая накидка / джинсовка -> "jacket", materialType: "Деним"; пиджак / блейзер / жакет -> "jacket", collar: "lapel", materialType: "Шерсть", zipper: "none"; косуха -> "jacket", materialType: "Эко-кожа", zipper: "front_full"; свитер / джемпер / sweater -> "hoodie", hood: false, pockets: "none", collar: "crew", cuffs: "ribbed")
- colorFamily: "purple" | "pink" | "red" | "burgundy" | "terracotta" | "yellow" | "beige" | "brown" | "milk" | "gray" | "black" | "emerald" | "mint" | "sky" | "blue" | "navy" (исправляй опечатки: "темро сини" -> "navy", "бардовый" -> "burgundy")
- materialType: "Хлопок" | "Шерсть" | "Деним" | "Шёлк" | "Лён" | "Полиэстер" | "Кашемир" | "Вельвет" | "Эко-кожа" | "Твид"
- detailsPatch (только изменяемые поля):
  - pockets: "none" | "patch" | "welt" | "kangaroo" | "cargo"
  - buttons: "none" | "minimal" | "horn" | "metal" | "concealed"
  - zipper: "none" | "front_full" | "half_zip" | "hidden_side"
  - collar: "crew" | "classic" | "stand" | "lapel" | "v_neck" | "hood"
  - sleeves: "short" | "long" | "dropped" | "sleeveless" | "raglan"
  - cuffs: "none" | "ribbed" | "buttoned" | "raw"
  - hood: boolean
  - length: "cropped" | "regular" | "elongated" | "midi" | "maxi" ("cropped" = мини / укороченная / короткая)
  - lengthAdjustCm: число от -20 до +20
  - waistRise: "low" | "mid" | "high" ("низкая посадка" -> "low", "высокая посадка / закрыть живот" -> "high")
  - legStyle: "straight" | "flare" | "wide" | "skinny" ("джинсы клёш / клеш" -> "flare", "широкие / трубы / палаццо" -> "wide", "скинни" -> "skinny")
  - fit: "slim" | "regular" | "relaxed" | "oversized"
  - printText: string (до 24 символов, СТРОГО ТОЛЬКО текст буквами, НИКОГДА не название животного/рисунка!)
  - graphicPlacement: "none" | "center_chest" | "left_chest" | "right_chest" | "bottom_left" | "bottom_right" | "back_center" (для прикреплённого рисунка/фото как принта на одежде!)
  - graphicDescription: string (краткое английское описание рисунка)
  - pattern: "solid" | "rhinestones" | "floral" | "plaid" | "polka_dot" | "leopard" | "minimal_stripe" | "geometric" | "monogram"
  - laceZones: массив из ("hem" | "sleeves" | "neckline") (кружево внизу -> "hem", на рукавах -> "sleeves", около ключиц -> "neckline")

Верни JSON формата:
{
  "reply": "Краткий, профессиональный ответ пользователю на русском: что ты увидел на фото/в описании, какие детали применил к 3D-модели и что можно уточнить дальше.",
  "garmentType": "...",
  "colorFamily": "...",
  "materialType": "...",
  "suggestedTitle": "Короткое название дизайна",
  "detailsPatch": { ... },
  "styleNotes": ["короткий пункт 1", "короткий пункт 2"]
}`;

export function getSavedBrowserGeminiKey(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function setSavedBrowserGeminiKey(key: string): void {
  try {
    const clean = key.trim();
    if (clean) window.localStorage.setItem(STORAGE_KEY, clean);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function apiBaseUrl(): string {
  const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envBase) return envBase.replace(/\/+$/, '');
  return '/api';
}

export async function fetchGeminiStatus(): Promise<GeminiStatus | null> {
  try {
    const res = await fetch(`${apiBaseUrl()}/ai/chat`, { method: 'GET' });
    if (res.ok) {
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('application/json')) {
        const data = (await res.json()) as Partial<GeminiStatus>;
        if (data.configured === true) {
          return {
            configured: true,
            provider: 'gemini',
            model: data.model ?? DEFAULT_MODEL,
            supportsVision: data.supportsVision ?? true,
            mode: 'server',
          };
        }
      }
    }
  } catch {
    // Server backend not available; check browser key below
  }

  if (getSavedBrowserGeminiKey()) {
    return {
      configured: true,
      provider: 'gemini',
      model: DEFAULT_MODEL,
      supportsVision: true,
      mode: 'browser_key',
    };
  }

  // Built-in Firebase AI Logic (Gemini Developer API on sammi-fashion-tech, no manual key needed)
  return {
    configured: true,
    provider: 'gemini',
    model: FIREBASE_AI_MODEL,
    supportsVision: true,
    mode: 'firebase',
  };
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  return { mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1]!, base64: match[2]! };
}

function extractJson(raw: string): Record<string, unknown> {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw.trim());
  const text = (fenced?.[1] ?? raw).trim();
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s === -1 || e === -1 || e <= s) throw new Error('Gemini вернул не-JSON ответ.');
  return JSON.parse(text.slice(s, e + 1)) as Record<string, unknown>;
}

async function callGeminiDirectFromBrowser(
  apiKey: string,
  payload: {
    message: string;
    imageDataUrl?: string | null;
    currentGarment: CreateGarmentType;
    currentFabricName?: string;
    lang?: 'ru' | 'kz' | 'en';
    history?: { role: 'user' | 'assistant'; text: string }[];
  },
): Promise<GeminiChatReply> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (payload.imageDataUrl) {
    const img = parseDataUrl(payload.imageDataUrl);
    if (img) parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  }
  const historyLines = (payload.history ?? [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Пользователь' : 'AI'}: ${h.text}`)
    .join('\n');
  parts.push({
    text: [
      `Текущее изделие на модели: ${payload.currentGarment}${payload.currentFabricName ? `, ткань: ${payload.currentFabricName}` : ''}.`,
      historyLines ? `Контекст:\n${historyLines}` : '',
      `Сообщение пользователя: ${payload.message.trim() || 'Проанализируй прикреплённое фото/эскиз и предложи дизайн и ткань.'}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.35, responseMimeType: 'application/json' },
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Gemini API HTTP ${res.status}${txt ? `: ${txt.slice(0, 140)}` : ''}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  const obj = extractJson(rawText);

  return {
    provider: 'gemini',
    model: DEFAULT_MODEL,
    reply: typeof obj.reply === 'string' && obj.reply.trim() ? obj.reply : 'Параметры обновлены.',
    garmentType: obj.garmentType as CreateGarmentType | undefined,
    colorFamily: obj.colorFamily as ColorFamilyId | undefined,
    materialType: obj.materialType as FabricMaterialType | undefined,
    suggestedTitle: typeof obj.suggestedTitle === 'string' ? obj.suggestedTitle : undefined,
    detailsPatch: (obj.detailsPatch as Partial<CreateGarmentDetails>) ?? {},
    styleNotes: Array.isArray(obj.styleNotes) ? obj.styleNotes.filter((x): x is string => typeof x === 'string') : [],
  };
}

async function callGeminiViaFirebase(payload: {
  message: string;
  imageDataUrl?: string | null;
  currentGarment: CreateGarmentType;
  currentFabricName?: string;
  lang?: 'ru' | 'kz' | 'en';
  history?: { role: 'user' | 'assistant'; text: string }[];
}): Promise<GeminiChatReply> {
  const parts: Array<
    { type: 'text'; text: string } | { type: 'inlineData'; inlineData: { mimeType: string; data: string } }
  > = [];
  if (payload.imageDataUrl) {
    const img = parseDataUrl(payload.imageDataUrl);
    if (img) parts.push({ type: 'inlineData', inlineData: { mimeType: img.mimeType, data: img.base64 } });
  }
  const historyLines = (payload.history ?? [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Пользователь' : 'AI'}: ${h.text}`)
    .join('\n');
  parts.push({
    type: 'text',
    text: [
      `Текущее изделие на модели: ${payload.currentGarment}${payload.currentFabricName ? `, ткань: ${payload.currentFabricName}` : ''}.`,
      historyLines ? `Контекст:\n${historyLines}` : '',
      `Сообщение пользователя: ${payload.message.trim() || 'Проанализируй прикреплённое фото/эскиз и предложи дизайн и ткань.'}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  });

  const rawText = await generateWithFirebaseAI(SYSTEM_INSTRUCTION, parts);
  const obj = extractJson(rawText);

  return {
    provider: 'gemini',
    model: FIREBASE_AI_MODEL,
    reply: typeof obj.reply === 'string' && obj.reply.trim() ? obj.reply : 'Параметры обновлены.',
    garmentType: obj.garmentType as CreateGarmentType | undefined,
    colorFamily: obj.colorFamily as ColorFamilyId | undefined,
    materialType: obj.materialType as FabricMaterialType | undefined,
    suggestedTitle: typeof obj.suggestedTitle === 'string' ? obj.suggestedTitle : undefined,
    detailsPatch: (obj.detailsPatch as Partial<CreateGarmentDetails>) ?? {},
    styleNotes: Array.isArray(obj.styleNotes) ? obj.styleNotes.filter((x): x is string => typeof x === 'string') : [],
  };
}

export async function sendGeminiCreateChat(
  payload: {
    message: string;
    imageDataUrl?: string | null;
    currentGarment: CreateGarmentType;
    currentFabricName?: string;
    lang?: 'ru' | 'kz' | 'en';
    history?: { role: 'user' | 'assistant'; text: string }[];
  },
  mode: 'server' | 'firebase' | 'browser_key' = 'server',
): Promise<GeminiChatReply> {
  if (mode === 'firebase') {
    return callGeminiViaFirebase(payload);
  }
  if (mode === 'browser_key') {
    const key = getSavedBrowserGeminiKey();
    if (!key) throw new Error('Ключ Gemini API не задан.');
    return callGeminiDirectFromBrowser(key, payload);
  }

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
    model: data.model ?? DEFAULT_MODEL,
    reply: data.reply ?? 'Параметры обновлены.',
    garmentType: data.garmentType,
    colorFamily: data.colorFamily,
    materialType: data.materialType,
    suggestedTitle: data.suggestedTitle,
    detailsPatch: data.detailsPatch ?? {},
    styleNotes: data.styleNotes ?? [],
  };
}
