import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readJson } from '../_lib/body.js';
import { ApiError } from '../_lib/errors.js';
import { route } from '../_lib/handler.js';
import {
  RenderRequestSchema,
  detectServerRenderProvider,
  inferProviderFromKey,
  runPhotorealisticRender,
} from '../_lib/imageRenderProvider.js';

function applyCors(res: VercelResponse) {
  const origin = process.env.ALLOWED_ORIGIN?.trim() || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Render-Key, X-Render-Provider');
}

/**
 * GET / POST /api/ai/render
 * Real photorealistic fashion studio lookbook renderer supporting Fal.ai (FLUX), Hugging Face (FLUX.1-schnell),
 * and Google Gemini Image (gemini-2.5-flash-image). Never returns fake or stock images.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyCors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const wrapped = route(['GET', 'POST'], async (innerReq, innerRes) => {
    const serverAuth = detectServerRenderProvider();

    if (innerReq.method === 'GET') {
      innerRes.status(200).json({
        configured: serverAuth !== null,
        provider: serverAuth?.provider ?? null,
        supportedByokProviders: ['huggingface', 'fal', 'gemini'],
      });
      return;
    }

    const headerKey =
      typeof innerReq.headers['x-render-key'] === 'string'
        ? innerReq.headers['x-render-key'].trim()
        : '';
    const headerProvider =
      typeof innerReq.headers['x-render-provider'] === 'string'
        ? innerReq.headers['x-render-provider'].trim()
        : undefined;

    const auth = headerKey
      ? { provider: inferProviderFromKey(headerKey, headerProvider), key: headerKey }
      : serverAuth;

    if (!auth) {
      throw new ApiError(
        503,
        'render_provider_not_configured',
        'Генерация фото на живой модели требует ключ провайдера (бесплатный Hugging Face hf_..., Fal.ai или Gemini Image с биллингом).',
      );
    }

    const body = readJson(innerReq, RenderRequestSchema, 6_000_000);
    const result = await runPhotorealisticRender(body, auth);
    innerRes.status(200).json(result);
  });

  await wrapped(req, res);
}
