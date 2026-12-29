import { z } from 'zod';

const GARMENT_TYPES = ['tshirt', 'hoodie', 'shirt', 'trousers', 'jeans', 'skirt', 'dress', 'jacket', 'coat'] as const;
const COLOR_FAMILIES = [
  'purple', 'pink', 'red', 'burgundy', 'terracotta', 'yellow', 'beige', 'brown',
  'milk', 'gray', 'black', 'emerald', 'mint', 'sky', 'blue', 'navy',
] as const;
const MATERIAL_TYPES = [
  'Хлопок', 'Шерсть', 'Деним', 'Шёлк', 'Лён', 'Полиэстер', 'Кашемир', 'Вельвет', 'Эко-кожа', 'Твид',
] as const;

const POCKETS = ['none', 'patch', 'welt', 'kangaroo', 'cargo'] as const;
const BUTTONS = ['none', 'minimal', 'horn', 'metal', 'concealed'] as const;
const ZIPPERS = ['none', 'front_full', 'half_zip', 'hidden_side'] as const;
const COLLARS = ['crew', 'classic', 'stand', 'lapel', 'v_neck', 'hood'] as const;
const SLEEVES = ['short', 'long', 'dropped', 'sleeveless', 'raglan'] as const;
const CUFFS = ['none', 'ribbed', 'buttoned', 'raw'] as const;
const LENGTHS = ['cropped', 'regular', 'elongated', 'midi', 'maxi'] as const;
const WAIST_RISES = ['low', 'mid', 'high'] as const;
const LEG_STYLES = ['straight', 'flare', 'wide', 'skinny'] as const;
const FITS = ['slim', 'regular', 'relaxed', 'oversized'] as const;
const PATTERNS = [
  'solid',
  'minimal_stripe',
  'geometric',
  'monogram',
  'rhinestones',
  'floral',
  'plaid',
  'polka_dot',
  'leopard',
] as const;

const LACE_ZONES = ['hem', 'sleeves', 'neckline'] as const;

function safeEnum<T extends readonly [string, ...string[]]>(values: T) {
  return z.unknown().transform((v): T[number] | undefined => {
    if (typeof v !== 'string') return undefined;
    return (values as readonly string[]).includes(v) ? (v as T[number]) : undefined;
  });
}

export const DetailsPatchSchema = z
  .object({
    pockets: safeEnum(POCKETS),
    buttons: safeEnum(BUTTONS),
    zipper: safeEnum(ZIPPERS),
    collar: safeEnum(COLLARS),
    sleeves: safeEnum(SLEEVES),
    cuffs: safeEnum(CUFFS),
    hood: z.unknown().transform((v) => (typeof v === 'boolean' ? v : undefined)),
    length: safeEnum(LENGTHS),
    lengthAdjustCm: z.unknown().transform((v) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(-20, Math.min(20, Math.round(v))) : undefined,
    ),
    waistRise: safeEnum(WAIST_RISES),
    legStyle: safeEnum(LEG_STYLES),
    fit: safeEnum(FITS),
    printText: z.unknown().transform((v) => (typeof v === 'string' ? v.slice(0, 24) : undefined)),
    pattern: safeEnum(PATTERNS),
    laceZones: z.unknown().transform((v) =>
      Array.isArray(v)
        ? v.filter((zItem): zItem is (typeof LACE_ZONES)[number] =>
            typeof zItem === 'string' && (LACE_ZONES as readonly string[]).includes(zItem),
          )
        : undefined,
    ),
  })
  .transform((obj) => {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) clean[k] = v;
    }
    return clean as {
      pockets?: (typeof POCKETS)[number];
      buttons?: (typeof BUTTONS)[number];
      zipper?: (typeof ZIPPERS)[number];
      collar?: (typeof COLLARS)[number];
      sleeves?: (typeof SLEEVES)[number];
      cuffs?: (typeof CUFFS)[number];
      hood?: boolean;
      length?: (typeof LENGTHS)[number];
      lengthAdjustCm?: number;
      waistRise?: (typeof WAIST_RISES)[number];
      legStyle?: (typeof LEG_STYLES)[number];
      fit?: (typeof FITS)[number];
      printText?: string;
      pattern?: (typeof PATTERNS)[number];
      laceZones?: Array<(typeof LACE_ZONES)[number]>;
    };
  });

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
  reply: z.unknown().transform((v) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, 2000) : 'Обновил параметры 3D-модели по вашему запросу.',
  ),
  garmentType: safeEnum(GARMENT_TYPES),
  colorFamily: safeEnum(COLOR_FAMILIES),
  materialType: safeEnum(MATERIAL_TYPES),
  suggestedTitle: z.unknown().transform((v) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : undefined,
  ),
  detailsPatch: z.unknown().transform((v) => {
    const parsed = DetailsPatchSchema.safeParse(v && typeof v === 'object' ? v : {});
    return parsed.success ? parsed.data : {};
  }),
  styleNotes: z.unknown().transform((v) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6)
      : [],
  ),
});

export type GeminiDesignResponse = z.infer<typeof GeminiDesignResponseSchema>;

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export function readGeminiConfig(env: NodeJS.ProcessEnv = process.env): GeminiConfig | null {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const rawModel = env.GEMINI_MODEL?.trim();
  // Normalize deprecated/non-existent 3.5 alias cleanly to live gemini-2.5-flash-lite
  const model = !rawModel || rawModel === 'gemini-3.5-flash-lite' ? 'gemini-2.5-flash-lite' : rawModel;
  return {
    apiKey,
    model,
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
  - ВАЖНО: «джинсовая накидка / джинсовая куртка / джинсовка / короткая куртка» -> garmentType: "jacket", materialType: "Деним", colorFamily: "blue" если не указан другой цвет, collar: "classic", buttons: "metal", zipper: "none", length: "cropped" если указано «укороченная / короткая»!
  - ВАЖНО: «пиджак / блейзер / жакет / blazer» -> garmentType: "jacket", collar: "lapel", materialType: "Шерсть" (если не указан другой материал), zipper: "none", pockets: "welt", buttons: "metal" если указаны золотые/металлические пуговицы (НЕ меняй colorFamily изделия на yellow из-за золотых пуговиц!).
  - ВАЖНО: «косуха / кожаная куртка» -> garmentType: "jacket", materialType: "Эко-кожа", zipper: "front_full", collar: "lapel".
- colorFamily: "purple" | "pink" | "red" | "burgundy" | "terracotta" | "yellow" | "beige" | "brown" | "milk" | "gray" | "black" | "emerald" | "mint" | "sky" | "blue" | "navy"
- materialType: "Хлопок" | "Шерсть" | "Деним" | "Шёлк" | "Лён" | "Полиэстер" | "Кашемир" | "Вельвет" | "Эко-кожа" | "Твид"
- detailsPatch (только изменяемые поля):
  - pockets: "none" | "patch" | "welt" | "kangaroo" | "cargo"
  - buttons: "none" | "minimal" | "horn" | "metal" | "concealed"
  - zipper: "none" | "front_full" | "half_zip" | "hidden_side"
  - collar: "crew" | "classic" | "stand" | "lapel" | "v_neck" | "hood"
  - sleeves: "short" | "long" | "dropped" | "sleeveless" | "raglan"
  - cuffs: "none" | "ribbed" | "buttoned" | "raw"
  - hood: boolean
  - length: "cropped" | "regular" | "elongated" | "midi" | "maxi" ("cropped" = мини / укороченная, "regular" = выше колена / стандартная, "elongated" = по колено / удлинённая, "midi" = миди, "maxi" = макси в пол)
  - lengthAdjustCm: число от -20 до +20 (точная корректировка длины в см; отрицательное значение делает изделие заметно короче — если пользователь пишет «короче», «ещё короче», «мини», «короткая юбка/платье/топ», обязательно ставь length: "cropped" и при запросе «ещё короче / очень короткая / ультра-мини» добавляй отрицательный lengthAdjustCm от -6 до -14)
  - waistRise: "low" | "mid" | "high" (высота посадки пояса для джинсов, брюк и юбок: если пользователь пишет «низкая посадка / низкой посадке / заниженная талия / на бёдрах / low rise» — обязательно ставь waistRise: "low"; если «высокая посадка / завышенная талия / закрыть живот» — "high"; если «средняя посадка» — "mid")
  - legStyle: "straight" | "flare" | "wide" | "skinny" (силуэт штанин для джинсов и брюк: если просят «клёш / клеш / расклешённые / flare» — ОБЯЗАТЕЛЬНО ставь legStyle: "flare"; если «трубы / широкие / палаццо / багги» — "wide"; если «скинни / узкие» — "skinny")
  - fit: "slim" | "regular" | "relaxed" | "oversized"
  - ВАЖНО: пользователь создаёт СТРОГО ОДИН предмет одежды за раз. Если просят «закрыть живот» у топа/футболки/худи — ставь length: "regular" или "elongated" и lengthAdjustCm: 6; у низа — waistRise: "high". Если просят цветочное платье без уточнения цветов — сам выбери красивый цветочный вариант (pattern: "floral") и подходящую ткань. Если ткань не указана — предложи подходящую самостоятельно.
  - ВАЖНО ПО ЦВЕТАМ И ОПЕЧАТКАМ: всегда понимай разговорную речь и опечатки (например, «темро сини / темно синий / тёмно-синий / dark blue» -> colorFamily: "navy"; «бардовый / бордовый / бардо / винный» -> colorFamily: "burgundy").
  - printText: string (до 24 символов, только если пользователь явно просит надпись)
  - pattern: "solid" | "rhinestones" | "floral" | "plaid" | "polka_dot" | "leopard" | "minimal_stripe" | "geometric" | "monogram"
    (ВАЖНО: если просят вещь со стразами / кристаллами / блестками / пайетками — обязательно ставь pattern: "rhinestones"; если просят ткань в цветы / цветочный принт / с цветами / ткань цветов — обязательно ставь pattern: "floral"; клетку — "plaid"; горошек — "polka_dot"; леопард — "leopard". Если просят джинсы и не указали другой цвет/материал — ставь garmentType: "jeans", materialType: "Деним", colorFamily: "blue" или "sky" для светлых/голубых джинсов.)
  - laceZones: массив из ["hem", "sleeves", "neckline"] (если пользователь просит кружева / гипюр: внизу/подол -> "hem", на рукавах -> "sleeves", около ключиц/вырез/декольте -> "neckline"; если просит просто "с кружевами" без уточнения -> ["neckline", "hem"])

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
): Promise<GeminiDesignResponse & { usedModel?: string }> {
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

  const fallbackModels = Array.from(
    new Set([cfg.model, 'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash-lite', 'gemini-2.0-flash']),
  );

  let lastError: Error | null = null;
  let text = '';
  let usedModel = cfg.model;

  for (const modelName of fallbackModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9_500);

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.35,
            responseMimeType: 'application/json',
          },
        }),
      });
    } catch (err) {
      clearTimeout(timer);
      lastError = new Error(`Gemini (${modelName}) timeout/network: ${err instanceof Error ? err.message : 'fetch failed'}`);
      continue;
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastError = new Error(`Gemini API HTTP ${res.status} (${modelName}): ${errText.slice(0, 200)}`);
      // Retry next fallback model on transient overload / quota / model-unavailable errors
      if (res.status === 503 || res.status === 429 || res.status === 500 || res.status === 404) {
        if (res.status === 429) {
          await new Promise((r) => setTimeout(r, 650));
        }
        continue;
      }
      throw lastError;
    }

    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    const candidateText = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (candidateText.trim()) {
      text = candidateText;
      usedModel = modelName;
      break;
    }
    lastError = new Error(`Gemini (${modelName}) returned an empty response.`);
  }

  // Secondary OpenAI-compatible AI Gateway fallback (e.g. Neon AI Gateway) if Gemini temporarily hits burst 429/503
  if (!text.trim() && !input.imageDataUrl) {
    const gwBase = process.env.NEON_AI_GATEWAY_BASE_URL?.trim().replace(/\/+$/, '');
    const gwToken = process.env.NEON_AI_GATEWAY_TOKEN?.trim();
    if (gwBase && gwToken) {
      for (const gwModel of ['glm-5-3-flash', 'deepseek-v4-1-flash-1017-fast', 'kimi-k3-1-pro-fast']) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9_000);
        try {
          const gwRes = await fetch(`${gwBase}/v1/chat/completions`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${gwToken}`,
              'Content-Type': 'application/json',
            },
            signal: controller.signal,
            body: JSON.stringify({
              model: gwModel,
              temperature: 0.3,
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: SYSTEM_INSTRUCTION },
                { role: 'user', content: promptText },
              ],
            }),
          });
          if (gwRes.ok) {
            const gwData = (await gwRes.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            const gwText = gwData.choices?.[0]?.message?.content?.trim() ?? '';
            if (gwText) {
              text = gwText;
              usedModel = gwModel;
              break;
            }
          }
        } catch {
          // try next gateway model
        } finally {
          clearTimeout(timer);
        }
      }
    }
  }

  if (!text.trim()) {
    throw lastError ?? new Error('Gemini returned an empty response.');
  }

  const jsonObj = extractJsonObject(text);
  return {
    ...GeminiDesignResponseSchema.parse(jsonObj),
    usedModel,
  };
}
