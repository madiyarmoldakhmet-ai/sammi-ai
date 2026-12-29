import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readJson } from '../_lib/body.js';
import { ApiError } from '../_lib/errors.js';
import {
  CreateChatRequestSchema,
  readGeminiConfig,
  runGeminiCreateChat,
} from '../_lib/geminiProvider.js';
import { route } from '../_lib/handler.js';

function applyCors(res: VercelResponse) {
  const origin = process.env.ALLOWED_ORIGIN?.trim() || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

/**
 * GET / POST /api/ai/chat
 * Multimodal Gemini AI Designer endpoint for SAMMI CREATE (text + reference photo / sketch analysis).
 * Returns 503 if GEMINI_API_KEY is not configured on the server; never simulates AI.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyCors(res);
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
        model: cfg?.model ?? 'gemini-2.5-flash-lite',
        supportsVision: true,
      });
      return;
    }

    if (!cfg) {
      throw new ApiError(
        503,
        'gemini_not_configured',
        'GEMINI_API_KEY не задан на сервере. Добавьте бесплатный ключ Google AI Studio в переменные окружения.',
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
