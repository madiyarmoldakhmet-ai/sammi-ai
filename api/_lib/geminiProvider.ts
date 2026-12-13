import { z } from 'zod';

const GARMENT_TYPES = ['tshirt', 'hoodie', 'shirt', 'trousers', 'jeans', 'skirt', 'dress', 'jacket', 'coat'] as const;
const COLOR_FAMILIES = ['purple', 'black', 'milk', 'gray', 'blue', 'beige', 'emerald', 'burgundy'] as const;
const MATERIAL_TYPES = ['Хлопок', 'Шерсть', 'Деним', 'Шёлк', 'Лён', 'Полиэстер'] as const;

export const DetailsPatchSchema = z
  .object({
    pockets: z.enum(['none', 'patch', 'welt', 'kangaroo', 'cargo']).optional(),
    buttons: z.enum(['none', 'minimal', 'horn', 'metal', 'concealed']).optional(),
    zipper: z.enum(['none', 'front_full', 'half_zip', 'hidden_side']).optional(),
    collar: z.enum(['crew', 'classic', 'stand', 'lapel', 'v_neck', 'hood']).optional(),
    sleeves: z.enum(['short', 'long', 'dropped', 'sleeveless', 'raglan']).optional(),
    cuffs: z.enum(['none', 'ribbed', 'buttoned', 'raw']).optional(),
    hood: z.boolean().optional(),
    length: z.enum(['cropped', 'regular', 'elongated', 'midi', 'maxi']).optional(),
    fit: z.enum(['slim', 'regular', 'relaxed', 'oversized']).optional(),
    printText: z.string().max(24).optional(),
    pattern: z.enum(['solid', 'minimal_stripe', 'geometric', 'monogram']).optional(),
  })
  .strict();

export const CreateChatRequestSchema = z.object({
  message: z.string().max(1500).default(''),
  imageDataUrl: z.string().max(6_000_000).optional().nullable(),
  currentGarment: z.enum(GARMENT_TYPES),
  currentFabricName: z.string().max(120).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(800),
      }),
    )
    .max(12)
    .optional(),
});

export type CreateChatRequest = z.infer<typeof CreateChatRequestSchema>;

export const GeminiDesignResponseSchema = z.object({
  reply: z.string().min(1).max(2000),
  garmentType: z.enum(GARMENT_TYPES).optional(),
  colorFamily: z.enum(COLOR_FAMILIES).optional(),
  materialType: z.enum(MATERIAL_TYPES).optional(),
  suggestedTitle: z.string().max(120).optional(),
  detailsPatch: DetailsPatchSchema.default({}),
  styleNotes: z.array(z.string().max(160)).max(6).default([]),
});

export type GeminiDesignResponse = z.infer<typeof GeminiDesignResponseSchema>;

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export function readGeminiConfig(env: NodeJS.ProcessEnv = process.env): GeminiConfig | null {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    model: env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  };
}

export function parseImageDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]!;
  return { mimeType, base64: match[2]! };
}

export function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = (fenced?.[1] ?? trimmed).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Gemini did not return a JSON object.');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

const SYSTEM_INSTRUCTION = `Ты — профессиональный AI-дизайнер одежды платформы SAMMI (Fashion-Tech, Казахстан).
Твоя задача: проанализировать текстовое описание пользователя и/или прикреплённое фото (фото одежды, референс из Pinterest или рисунок от руки), понять конструкцию изделия и вернуть СТРОГО валидный JSON без лишнего текста.

Допустимые значения полей:
- garmentType: "tshirt" | "hoodie" | "shirt" | "trousers" | "jeans" | "skirt" | "dress" | "jacket" | "coat"
- colorFamily: "purple" | "black" | "milk" | "gray" | "blue" | "beige" | "emerald" | "burgundy"
- materialType: "Хлопок" | "Шерсть" | "Деним" | "Шёлк" | "Лён" | "Полиэстер"
- detailsPatch (только изменяемые поля):
  - pockets: "none" | "patch" | "welt" | "kangaroo" | "cargo"
  - buttons: "none" | "minimal" | "horn" | "metal" | "concealed"
  - zipper: "none" | "front_full" | "half_zip" | "hidden_side"
  - collar: "crew" | "classic" | "stand" | "lapel" | "v_neck" | "hood"
  - sleeves: "short" | "long" | "dropped" | "sleeveless" | "raglan"
  - cuffs: "none" | "ribbed" | "buttoned" | "raw"
  - hood: boolean
  - length: "cropped" | "regular" | "elongated" | "midi" | "maxi"
  - fit: "slim" | "regular" | "relaxed" | "oversized"
  - printText: string (до 24 символов, только если пользователь явно просит надпись)
  - pattern: "solid" | "minimal_stripe" | "geometric" | "monogram"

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

export async function runGeminiCreateChat(
  input: CreateChatRequest,
  cfg: GeminiConfig,
): Promise<GeminiDesignResponse> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (input.imageDataUrl) {
    const parsedImg = parseImageDataUrl(input.imageDataUrl);
    if (parsedImg) {
      parts.push({
        inlineData: {
          mimeType: parsedImg.mimeType,
          data: parsedImg.base64,
        },
      });
    }
  }

  const historyLines = (input.history ?? [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Пользователь' : 'AI'}: ${h.text}`)
    .join('\n');

  const promptText = [
    `Текущее изделие на модели: ${input.currentGarment}${input.currentFabricName ? `, ткань: ${input.currentFabricName}` : ''}.`,
    historyLines ? `Контекст переписки:\n${historyLines}` : '',
    `Новое сообщение пользователя: ${input.message.trim() || 'Проанализируй прикреплённое фото/эскиз и предложи подходящий дизайн и ткань.'}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  parts.push({ text: promptText });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const payload = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text.trim()) {
    throw new Error('Gemini returned an empty response.');
  }

  const jsonObj = extractJsonObject(text);
  const parsed = GeminiDesignResponseSchema.safeParse(jsonObj);
  if (!parsed.success) {
    throw new Error(`Gemini response failed schema validation: ${parsed.error.issues[0]?.message ?? 'invalid'}`);
  }
  return parsed.data;
}
