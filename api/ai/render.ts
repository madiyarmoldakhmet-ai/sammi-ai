import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readJson } from '../_lib/body.js';
import { route } from '../_lib/handler.js';
import {
  RenderRequestSchema,
  detectServerRenderProvider,
  inferProviderFromKey,
  runPhotorealisticRender,
} from '../_lib/imageRenderProvider.js';
import { applyStrictCors, enforceRateLimit, getClientIp } from '../_lib/security.js';

/**
 * GET / POST /api/ai/render
 * Real photorealistic fashion studio lookbook renderer supporting Gemini Image, Fal.ai (FLUX),
 * Cloudflare Workers AI, and Hugging Face (FLUX.1-schnell). Never returns fake or stock images.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyStrictCors(
    req,
    res,
    'GET, POST, OPTIONS',
    'Content-Type, Authorization, X-Render-Key, X-Render-Provider',
  );
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const wrapped = route(['GET', 'POST'], async (innerReq, innerRes) => {
    const serverAuth = detectServerRenderProvider();

    if (innerReq.method === 'GET') {
      innerRes.status(200).json({
        configured: true,
        provider: serverAuth.provider,
        supportedByokProviders: ['flux_space', 'huggingface', 'fal', 'gemini'],
      });
      return;
    }

    await enforceRateLimit({
      bucket: 'ai_render',
      key: getClientIp(innerReq),
      limit: 16,
      windowMs: 10 * 60 * 1000,
      res: innerRes,
    });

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

    const body = readJson(innerReq, RenderRequestSchema, 6_000_000);
    const result = await runPhotorealisticRender(body, auth);
    innerRes.status(200).json(result);
  });

  await wrapped(req, res);
}
