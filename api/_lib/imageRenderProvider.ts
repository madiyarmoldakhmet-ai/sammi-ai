import { z } from 'zod';
import { ApiError } from './errors.js';

export type ImageRenderProviderId = 'fal' | 'huggingface' | 'gemini' | 'flux_space' | 'aihorde';

export const RenderRequestSchema = z.object({
  garmentType: z.enum([
    'tshirt',
    'hoodie',
    'shirt',
    'trousers',
    'jeans',
    'skirt',
    'dress',
    'jacket',
    'coat',
  ]),
  fabricName: z.string().max(120),
  fabricHex: z.string().max(16),
  fabricShade: z.string().max(80),
  fabricMaterial: z.string().max(80),
  fabricComposition: z.string().max(160).optional(),
  details: z.object({
    pockets: z.string().max(40),
    buttons: z.string().max(40),
    zipper: z.string().max(40),
    collar: z.string().max(40),
    sleeves: z.string().max(40),
    cuffs: z.string().max(40),
    hood: z.boolean(),
    length: z.string().max(40),
    lengthAdjustCm: z.number().min(-25).max(25).optional(),
    waistRise: z.enum(['low', 'mid', 'high']).optional(),
    legStyle: z.enum(['straight', 'flare', 'wide', 'skinny']).optional(),
    fit: z.string().max(40),
    pattern: z.string().max(40),
    printText: z.string().max(40),
    laceZones: z.array(z.enum(['hem', 'sleeves', 'neckline'])).optional(),
  }),
  bodyType: z.enum(['female', 'male', 'neutral']).default('female'),
  heightCm: z.number().min(140).max(210).default(168),
  weightKg: z.number().min(35).max(140).default(56),
  measurementsText: z.string().max(300).optional(),
  angle: z.enum(['front', 'right', 'back', 'left']).default('front'),
  userPrompt: z.string().max(600).optional(),
  referenceImageDataUrl: z.string().max(4_000_000).nullable().optional(),
  facePhotoUrl: z.string().max(4_000_000).nullable().optional(),
});

export type RenderRequest = z.infer<typeof RenderRequestSchema>;

export interface RenderResult {
  provider: ImageRenderProviderId;
  model: string;
  imageDataUrl: string;
  promptUsed: string;
}

const GARMENT_EN: Record<RenderRequest['garmentType'], string> = {
  tshirt: 'tailored t-shirt',
  hoodie: 'heavyweight designer hoodie',
  shirt: 'tailored button-down shirt',
  trousers: 'tailored high-waisted trousers',
  jeans: 'structured 5-pocket designer denim jeans with golden-ochre contrast topstitching, belt loops, brass waist button, and copper pocket rivets',
  skirt: 'tailored A-line skirt',
  dress: 'structured contemporary fashion dress',
  jacket: 'tailored outerwear jacket',
  coat: 'tailored wool-style overcoat',
};

const ANGLE_EN: Record<RenderRequest['angle'], string> = {
  front: 'straight-on front full-body view facing the camera',
  right: 'clean right-side profile full-body view',
  back: 'straight-on full-body back view showing rear tailoring and seams',
  left: 'clean left-side profile full-body view',
};

const BODY_EN: Record<RenderRequest['bodyType'], string> = {
  female: 'female fashion editorial model',
  male: 'male fashion editorial model',
  neutral: 'androgynous fashion editorial model',
};

function describeColorEn(hex: string, shadeRu: string): string {
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 510;
    const s = max === min ? 0 : (max - min) / (l > 0.5 ? 510 - max - min : max + min);
    if (l < 0.16) return 'jet black';
    if (l > 0.88 && s < 0.25) return 'crisp milky off-white';
    if (s < 0.14) return l > 0.55 ? 'light dove gray' : 'charcoal gray';
    let h = 0;
    if (max === r) h = ((g - b) / (max - min)) * 60 + (g < b ? 360 : 0);
    else if (max === g) h = ((b - r) / (max - min)) * 60 + 120;
    else h = ((r - g) / (max - min)) * 60 + 240;
    if (h >= 255 && h <= 305) return l < 0.35 ? 'deep plum purple' : 'rich royal violet purple';
    if (h > 305 && h <= 345) return l > 0.65 ? 'soft blush pink' : 'vibrant magenta pink';
    if (h > 345 || h < 14) return l < 0.32 ? 'deep wine burgundy' : 'rich crimson red';
    if (h >= 14 && h < 38) return l < 0.35 ? 'rich espresso chocolate brown' : s < 0.45 ? 'warm camel beige' : 'terracotta rust orange';
    if (h >= 38 && h < 66) return l > 0.65 ? 'warm sandy cream beige' : 'mustard ochre yellow';
    if (h >= 66 && h < 165) return l > 0.62 ? 'soft sage mint green' : 'deep emerald green';
    if (h >= 165 && h < 210) return 'soft sky blue';
    if (h >= 210 && h < 255) return l < 0.28 ? 'deep midnight navy indigo blue' : 'classic denim blue';
  }
  return shadeRu;
}

export function buildEditorialRenderPrompt(req: RenderRequest, faceIdentityDesc?: string): string {
  const isFlare = req.details.legStyle === 'flare' || /кл[её]ш|flare|bell[- ]?bottom/i.test(req.userPrompt ?? '');
  const isWide = req.details.legStyle === 'wide' || /труб|палаццо|широк|wide[- ]?leg/i.test(req.userPrompt ?? '');
  const isLowRise = req.details.waistRise === 'low' || /низк\w*\s+посадк|low[- ]?rise/i.test(req.userPrompt ?? '');
  const isHighRise = req.details.waistRise === 'high' || /высок\w*\s+посадк|high[- ]?rise/i.test(req.userPrompt ?? '');

  let garment = GARMENT_EN[req.garmentType];
  if (req.garmentType === 'jeans' && isFlare) {
    garment = isLowRise
      ? 'Y2K ULTRA LOW-RISE DRAMATIC BELL-BOTTOM FLARE JEANS (tightly fitted through hips, thighs, and knees, then flaring out dramatically wide from knee to floor-grazing hem; very low-rise waistband sitting low on the hip bones below the navel)'
      : 'DRAMATIC BELL-BOTTOM FLARE JEANS (tightly fitted through hips, thighs, and knees, then flaring out dramatically wide from knee to floor-grazing hem)';
  } else if (req.garmentType === 'jeans' && isLowRise) {
    garment = 'ultra low-rise designer denim jeans with waistband sitting low on the hip bones below the belly button';
  } else if (req.garmentType === 'trousers' && isFlare) {
    garment = 'tailored dramatic flare bell-bottom trousers fitted to the knee and wide flared to the floor';
  } else if ((req.garmentType === 'jeans' || req.garmentType === 'trousers') && isWide) {
    garment = `wide-leg palazzo ${req.garmentType}`;
  }

  const body = BODY_EN[req.bodyType];
  const angle = ANGLE_EN[req.angle];
  const colorEn = describeColorEn(req.fabricHex, req.fabricShade);

  const isBottom = req.garmentType === 'trousers' || req.garmentType === 'jeans' || req.garmentType === 'skirt';
  const companion = isBottom
    ? isLowRise
      ? 'paired with a fitted black cropped ribbed tank top showing the bare midriff and navel above the low-rise waistband, and minimalist black shoes'
      : 'paired with a fitted black ribbed tank top and minimalist black leather shoes'
    : 'paired with fitted black shorts and clean black studio shoes';

  const detailBits: string[] = [];
  if (req.details.fit && req.details.fit !== 'regular') detailBits.push(`${req.details.fit} fit`);
  if (isBottom && isLowRise) detailBits.push('very low-rise waist sitting low on the hip bones 8cm below the navel');
  else if (isBottom && isHighRise) detailBits.push('high-waisted rise above natural waist');
  if ((req.garmentType === 'jeans' || req.garmentType === 'trousers') && isFlare) {
    detailBits.push('extreme wide flared bell-bottom cuffs from knee to floor, NOT straight-leg, NOT skinny');
  }
  if (req.details.length === 'cropped') {
    detailBits.push(
      req.garmentType === 'skirt' || req.garmentType === 'dress'
        ? (req.details.lengthAdjustCm ?? 0) <= -6
          ? 'short mini length above mid-thigh'
          : 'mini mid-thigh length'
        : 'cropped waist length',
    );
  } else if (req.details.length && req.details.length !== 'regular') {
    detailBits.push(`${req.details.length} length`);
  }
  if (!isBottom) {
    if (req.details.collar && req.details.collar !== 'crew') detailBits.push(`${req.details.collar} collar`);
    if (req.details.hood) detailBits.push('attached hood');
    if (req.details.sleeves) detailBits.push(`${req.details.sleeves} sleeves`);
    if (req.details.cuffs && req.details.cuffs !== 'none') detailBits.push(`${req.details.cuffs} cuffs`);
  }
  if (req.details.pockets && req.details.pockets !== 'none') detailBits.push(`${req.details.pockets} pockets`);
  if (req.details.buttons && req.details.buttons !== 'none') detailBits.push(`${req.details.buttons} buttons`);
  if (req.details.zipper && req.details.zipper !== 'none') detailBits.push(`${req.details.zipper} zipper`);
  if (req.details.pattern === 'rhinestones') {
    detailBits.push('adorned with sparkling faceted crystal rhinestones scattered across the fabric');
  } else if (req.details.pattern === 'floral') {
    detailBits.push('vibrant botanical floral flower-print fabric');
  } else if (req.details.pattern === 'plaid') {
    detailBits.push('classic tailored tartan plaid check pattern');
  } else if (req.details.pattern === 'polka_dot') {
    detailBits.push('classic polka-dot print pattern');
  } else if (req.details.pattern === 'leopard') {
    detailBits.push('editorial leopard animal print fabric');
  } else if (req.details.pattern && req.details.pattern !== 'solid') {
    detailBits.push(`${req.details.pattern} subtle pattern`);
  }
  if (req.details.laceZones && req.details.laceZones.length > 0) {
    const laceBits = req.details.laceZones.map((z) =>
      z === 'hem'
        ? 'delicate scalloped guipure lace border along the bottom hem'
        : z === 'sleeves'
          ? 'delicate scalloped lace trim at the sleeve cuffs'
          : 'delicate scalloped lace trim along the collarbone neckline',
    );
    detailBits.push(laceBits.join(' and '));
  }
  if (req.details.printText.trim()) detailBits.push(`minimalist chest typography "${req.details.printText.trim()}"`);

  const extra = req.userPrompt?.trim() ? ` User design request: ${req.userPrompt.trim()}.` : '';
  const bodyProps = `${Math.round(req.heightCm)} cm tall, ${Math.round(req.weightKg)} kg build${req.measurementsText ? `, exact body measurements: ${req.measurementsText}` : ''}`;

  return [
    `WIDE FULL-BODY HEAD-TO-TOE STUDIO FASHION PORTRAIT (MUST SHOW COMPLETE HEAD, FULL CLEAR FACE, ENTIRE OUTFIT, AND SHOES FROM HEAD TO TOE — DO NOT CROP THE HEAD OR FACE), ${angle}.`,
    faceIdentityDesc
      ? `Subject: ${faceIdentityDesc}. Body proportions strictly: ${body} (${bodyProps}).`
      : `A real ${body} (${bodyProps}) standing naturally in full view on a seamless warm off-white studio cyclorama.`,
    `Wearing bespoke ${colorEn} ${garment} crafted from ${colorEn} (${req.fabricHex}) ${req.fabricMaterial} (${req.fabricName}${req.fabricComposition ? `, ${req.fabricComposition}` : ''}), ${companion}.`,
    detailBits.length > 0 ? `Tailoring details: ${detailBits.join(', ')}.` : '',
    `Photorealistic real-world fabric physics, natural gravity folds, crisp stitching, authentic textile weave texture, soft diffused fashion softbox lighting, full-length 50mm lens shot with generous headroom above head and below shoes, Zara Studio / Massimo Dutti campaign quality, no text watermarks.${extra}`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function detectServerRenderProvider(): { provider: ImageRenderProviderId; key: string } {
  const fal = process.env.FAL_KEY?.trim();
  if (fal) return { provider: 'fal', key: fal };

  const hf = process.env.HF_TOKEN?.trim();
  if (hf) return { provider: 'huggingface', key: hf };

  const gemImg = process.env.GEMINI_IMAGE_API_KEY?.trim();
  if (gemImg) return { provider: 'gemini', key: gemImg };

  // Built-in keyless FLUX.1-schnell studio renderer (with AI Horde automatic fallback)
  return { provider: 'flux_space', key: '' };
}

export function inferProviderFromKey(rawKey: string, hint?: string): ImageRenderProviderId {
  if (hint === 'fal' || hint === 'huggingface' || hint === 'gemini') return hint;
  if (rawKey.startsWith('hf_')) return 'huggingface';
  if (rawKey.startsWith('AIza') || rawKey.startsWith('AQ.')) return 'gemini';
  return 'fal';
}

async function runFalRender(prompt: string, key: string): Promise<RenderResult> {
  const res = await fetch('https://fal.run/fal-ai/flux/schnell', {
    method: 'POST',
    headers: {
      Authorization: `Key ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      image_size: 'portrait_4_3',
      num_inference_steps: 4,
      num_images: 1,
      enable_safety_checker: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new ApiError(res.status === 401 || res.status === 403 ? 401 : 502, 'fal_render_error', `Fal.ai вернул HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as { images?: Array<{ url?: string; content_type?: string }> };
  const imgUrl = json.images?.[0]?.url;
  if (!imgUrl) {
    throw new ApiError(502, 'fal_empty_image', 'Fal.ai не вернул изображение.');
  }

  // Fetch and convert to data URL so image renders cleanly without CORS / expiry issues
  const imgRes = await fetch(imgUrl);
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const mime = imgRes.headers.get('content-type') || 'image/jpeg';
  return {
    provider: 'fal',
    model: 'fal-ai/flux/schnell',
    imageDataUrl: `data:${mime};base64,${buf.toString('base64')}`,
    promptUsed: prompt,
  };
}

async function runHuggingFaceRender(prompt: string, token: string): Promise<RenderResult> {
  const res = await fetch(
    'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'image/jpeg',
      },
      body: JSON.stringify({
        inputs: prompt,
        parameters: { width: 768, height: 1024, num_inference_steps: 4 },
      }),
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new ApiError(
      res.status === 401 || res.status === 403 ? 401 : res.status === 429 ? 429 : 502,
      'hf_render_error',
      `Hugging Face FLUX вернул HTTP ${res.status}: ${errText.slice(0, 180)}`,
    );
  }

  const contentType = res.headers.get('content-type') || 'image/jpeg';
  if (!contentType.startsWith('image/')) {
    const txt = await res.text().catch(() => '');
    throw new ApiError(502, 'hf_non_image', `Hugging Face вернул неожиданный ответ: ${txt.slice(0, 160)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  return {
    provider: 'huggingface',
    model: 'FLUX.1-schnell',
    imageDataUrl: `data:${contentType};base64,${buf.toString('base64')}`,
    promptUsed: prompt,
  };
}

async function resolveImageToInline(urlOrData: string): Promise<{ mime_type: string; data: string } | null> {
  const match = urlOrData.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return { mime_type: match[1]!, data: match[2]! };
  }
  if (/^https?:\/\//i.test(urlOrData)) {
    try {
      const r = await fetch(urlOrData);
      if (!r.ok) return null;
      const mime = (r.headers.get('content-type') || 'image/jpeg').split(';')[0]!.trim();
      const buf = Buffer.from(await r.arrayBuffer());
      return { mime_type: mime.startsWith('image/') ? mime : 'image/jpeg', data: buf.toString('base64') };
    } catch {
      return null;
    }
  }
  return null;
}

async function describeFaceWithGeminiVision(
  faceInline: { mime_type: string; data: string },
  key: string,
): Promise<string | undefined> {
  try {
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash-lite';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { inline_data: faceInline },
                {
                  text: 'Describe ONLY the person face and hair in this photo in 1 concise English sentence for a studio fashion photographer (ethnicity/heritage, approximate age, hair color/length/texture/parting, eye shape and color, eyebrows, nose, lips, skin tone, facial structure). Do NOT mention clothes, background, height, or weight.',
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: 120 },
        }),
      },
    );
    if (!res.ok) return undefined;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const txt = json.candidates?.[0]?.content?.parts?.find((p) => p.text)?.text?.trim();
    return txt || undefined;
  } catch {
    return undefined;
  }
}

async function runGeminiImageRender(req: RenderRequest, prompt: string, key: string): Promise<RenderResult> {
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || 'gemini-2.5-flash-image';
  const parts: Array<Record<string, unknown>> = [];

  const faceSource = req.facePhotoUrl || req.referenceImageDataUrl;
  const faceInline = faceSource ? await resolveImageToInline(faceSource) : null;
  if (faceInline) {
    parts.push({ inline_data: faceInline });
  }
  const finalPrompt = req.facePhotoUrl && faceInline
    ? `CRITICAL IDENTITY PRESERVATION: The attached image is the user's real face photo. Generate a full-body head-to-toe studio fashion photograph of THIS EXACT PERSON — preserve their exact face, eyes, nose, lips, hairstyle, skin tone, and likeness 100% faithfully, while strictly matching the body height/weight/measurements specified below. ${prompt}`
    : prompt;
  parts.push({ text: finalPrompt });

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseModalities: ['IMAGE'] },
      }),
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new ApiError(
      res.status === 429 ? 429 : res.status === 401 || res.status === 403 ? 401 : 502,
      'gemini_image_error',
      res.status === 429
        ? 'На этом ключе Google AI Studio квота на генерацию фото = 0 (нужен включённый биллинг) или используйте бесплатный токен Hugging Face (hf_...).'
        : `Gemini Image вернул HTTP ${res.status}: ${errText.slice(0, 180)}`,
    );
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
    }>;
  };
  const inline = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!inline?.data) {
    throw new ApiError(502, 'gemini_empty_image', 'Gemini Image не вернул изображение.');
  }

  return {
    provider: 'gemini',
    model,
    imageDataUrl: `data:${inline.mimeType || 'image/png'};base64,${inline.data}`,
    promptUsed: finalPrompt,
  };
}

async function runFluxSpaceRender(prompt: string): Promise<RenderResult> {
  const baseUrl = 'https://black-forest-labs-flux-1-schnell.hf.space';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const startRes = await fetch(`${baseUrl}/gradio_api/call/infer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [prompt, 0, true, 768, 1024, 4] }),
      signal: controller.signal,
    });
    if (!startRes.ok) {
      const txt = await startRes.text().catch(() => '');
      throw new ApiError(502, 'flux_space_init_error', `FLUX Studio HTTP ${startRes.status}: ${txt.slice(0, 140)}`);
    }
    const { event_id: eventId } = (await startRes.json()) as { event_id?: string };
    if (!eventId) {
      throw new ApiError(502, 'flux_space_no_event', 'FLUX Studio не вернул event_id.');
    }

    const sseRes = await fetch(`${baseUrl}/gradio_api/call/infer/${encodeURIComponent(eventId)}`, {
      signal: controller.signal,
    });
    if (!sseRes.ok) {
      throw new ApiError(502, 'flux_space_stream_error', `FLUX Studio stream HTTP ${sseRes.status}`);
    }
    const sseText = await sseRes.text();
    if (/event:\s*error/i.test(sseText)) {
      throw new ApiError(503, 'flux_space_quota', 'FLUX Studio временно занят.');
    }
    const dataMatch = /event:\s*complete[\s\S]*?data:\s*(\[[\s\S]*?\])(?:\r?\n|$)/i.exec(sseText);
    if (!dataMatch?.[1]) {
      throw new ApiError(502, 'flux_space_parse_error', 'FLUX Studio не вернул ссылку на изображение.');
    }
    const parsed = JSON.parse(dataMatch[1]) as Array<{ url?: string; path?: string }>;
    const imgUrl = parsed[0]?.url || (parsed[0]?.path ? `${baseUrl}/gradio_api/file=${parsed[0].path}` : '');
    if (!imgUrl) {
      throw new ApiError(502, 'flux_space_empty_url', 'FLUX Studio вернул пустую ссылку на фото.');
    }

    const imgRes = await fetch(imgUrl, { signal: controller.signal });
    if (!imgRes.ok) {
      throw new ApiError(502, 'flux_space_download_error', `Не удалось загрузить фото (HTTP ${imgRes.status}).`);
    }
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const mime = imgRes.headers.get('content-type') || 'image/webp';
    return {
      provider: 'flux_space',
      model: 'FLUX.1-schnell',
      imageDataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      promptUsed: prompt,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function runAiHordeRender(prompt: string): Promise<RenderResult> {
  const submitRes = await fetch('https://aihorde.net/api/v2/generate/async', {
    method: 'POST',
    headers: {
      apikey: '0000000000',
      'Content-Type': 'application/json',
      'Client-Agent': 'SAMMI-FashionTech:1.0:studio',
    },
    body: JSON.stringify({
      prompt: `${prompt} ### blurry, deformed, cartoon, watermark, text, low quality, nsfw`,
      params: {
        sampler_name: 'k_euler_a',
        cfg_scale: 7,
        width: 512,
        height: 704,
        steps: 20,
        n: 1,
      },
      nsfw: false,
      censor_nsfw: true,
      trusted_workers: false,
      slow_workers: true,
      r2: true,
      models: ['majicMIX realistic', 'AlbedoBase XL (SDXL)', 'Juggernaut XL', 'Deliberate'],
    }),
  });
  if (!submitRes.ok) {
    throw new ApiError(502, 'aihorde_submit_error', `Резервный рендер временно недоступен (HTTP ${submitRes.status}).`);
  }
  const { id } = (await submitRes.json()) as { id?: string };
  if (!id) throw new ApiError(502, 'aihorde_no_id', 'Резервный рендер не вернул ID задачи.');

  for (let attempt = 0; attempt < 14; attempt++) {
    await new Promise((r) => setTimeout(r, 2000));
    const checkRes = await fetch(`https://aihorde.net/api/v2/generate/check/${encodeURIComponent(id)}`, {
      headers: { 'Client-Agent': 'SAMMI-FashionTech:1.0:studio' },
    });
    if (!checkRes.ok) continue;
    const chk = (await checkRes.json()) as { done?: boolean; faulted?: boolean };
    if (chk.faulted) throw new ApiError(502, 'aihorde_faulted', 'Резервный рендер прерван.');
    if (chk.done) {
      const statusRes = await fetch(`https://aihorde.net/api/v2/generate/status/${encodeURIComponent(id)}`, {
        headers: { 'Client-Agent': 'SAMMI-FashionTech:1.0:studio' },
      });
      const st = (await statusRes.json()) as {
        generations?: Array<{ img?: string; model?: string }>;
      };
      const gen = st.generations?.[0];
      if (!gen?.img) throw new ApiError(502, 'aihorde_empty', 'Резервный рендер не вернул картинку.');
      if (gen.img.startsWith('http')) {
        const imgRes = await fetch(gen.img);
        const buf = Buffer.from(await imgRes.arrayBuffer());
        const mime = imgRes.headers.get('content-type') || 'image/webp';
        return {
          provider: 'aihorde',
          model: gen.model || 'SAMMI Lookbook SD',
          imageDataUrl: `data:${mime};base64,${buf.toString('base64')}`,
          promptUsed: prompt,
        };
      }
      return {
        provider: 'aihorde',
        model: gen.model || 'SAMMI Lookbook SD',
        imageDataUrl: `data:image/webp;base64,${gen.img}`,
        promptUsed: prompt,
      };
    }
  }
  throw new ApiError(504, 'aihorde_timeout', 'Сервер рендера сейчас перегружен — попробуйте ещё раз через пару секунд.');
}

export async function runPhotorealisticRender(
  req: RenderRequest,
  auth: { provider: ImageRenderProviderId; key: string },
): Promise<RenderResult> {
  const geminiKey = process.env.GEMINI_IMAGE_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || '';

  // 1. When user uploaded a personal face photo: try REAL Gemini Image-to-Image face preservation FIRST!
  if (req.facePhotoUrl && geminiKey) {
    const basePrompt = buildEditorialRenderPrompt(req);
    try {
      return await runGeminiImageRender(req, basePrompt, geminiKey);
    } catch {
      // If Gemini Image quota is unavailable on this key, extract REAL facial appearance via Gemini Vision
      // and feed it into FLUX full-body portrait so the uploaded face photo is genuinely analyzed!
      const faceInline = await resolveImageToInline(req.facePhotoUrl);
      const faceDesc = faceInline ? await describeFaceWithGeminiVision(faceInline, geminiKey) : undefined;
      const visionPrompt = buildEditorialRenderPrompt(req, faceDesc);
      try {
        const fluxRes = await runFluxSpaceRender(visionPrompt);
        return {
          ...fluxRes,
          model: faceDesc ? 'Gemini Vision + FLUX.1-schnell' : fluxRes.model,
        };
      } catch {
        return await runAiHordeRender(visionPrompt);
      }
    }
  }

  const prompt = buildEditorialRenderPrompt(req);
  if (auth.provider === 'fal') return runFalRender(prompt, auth.key);
  if (auth.provider === 'huggingface') return runHuggingFaceRender(prompt, auth.key);
  if (auth.provider === 'gemini') return runGeminiImageRender(req, prompt, auth.key);

  // Built-in keyless FLUX.1-schnell with automatic AI Horde backup
  try {
    return await runFluxSpaceRender(prompt);
  } catch {
    return await runAiHordeRender(prompt);
  }
}
