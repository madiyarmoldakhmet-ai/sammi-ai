import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readJson } from '../_lib/body.js';
import { ApiError } from '../_lib/errors.js';
import {
  CreateChatRequestSchema,
  readGeminiConfig,
  runGeminiCreateChat,
} from '../_lib/geminiProvider.js';
import { route } from '../_lib/handler.js';
import { applyStrictCors, enforceRateLimit, getClientIp } from '../_lib/security.js';

/**
 * GET / POST /api/ai/chat
 * Multimodal Gemini AI Designer endpoint for SAMMI CREATE (text + reference photo / sketch analysis).
 * Returns 503 if GEMINI_API_KEY is not configured on the server; never simulates AI.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyStrictCors(req, res, 'GET, POST, OPTIONS', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const wrapped = route(['GET', 'POST'], async (innerReq, innerRes) => {
    const cfg = readGeminiConfig();

    if (innerReq.method === 'GET') {
      innerRes.status(200).json({
        provider: 'gemini',
        configured: cfg !== null,
        model: cfg?.model ?? 'gemini-3.5-flash-lite',
        supportsVision: true,
      });
      return;
    }

    await enforceRateLimit({
      bucket: 'ai_chat',
      key: getClientIp(innerReq),
      limit: 25,
      windowMs: 10 * 60 * 1000,
      res: innerRes,
    });

    if (!cfg) {
      throw new ApiError(
        503,
        'gemini_not_configured',
        'AI-сервис временно не настроен на сервере. Попробуйте позже.',
      );
    }

    const body = readJson(innerReq, CreateChatRequestSchema, 8_000_000);
    if (!body.message.trim() && !body.imageDataUrl) {
      throw new ApiError(400, 'empty_prompt', 'Отправьте текстовое описание или изображение.');
    }

    const { usedModel, ...result } = await runGeminiCreateChat(body, cfg);
    innerRes.status(200).json({
      provider: 'gemini',
      model: usedModel ?? cfg.model,
      ...result,
    });
  });

  await wrapped(req, res);
}
