import type { VercelRequest, VercelResponse } from '@vercel/node';
import { route } from './_lib/handler.js';
import { UserScopedEnv, isEnvConfigured } from './_lib/env.js';
import { isDatabaseConfigured } from './_lib/platformDb.js';
import { readGeminiConfig } from './_lib/geminiProvider.js';
import { applyStrictCors } from './_lib/security.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyStrictCors(req, res, 'GET, OPTIONS', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const wrapped = route(['GET'], async (_innerReq, innerRes) => {
    innerRes.status(200).json({
      status: 'ok',
      time: new Date().toISOString(),
      services: {
        postgres: isDatabaseConfigured(),
        blob: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
        gemini: readGeminiConfig() !== null,
        supabase: isEnvConfigured(UserScopedEnv),
      },
    });
  });

  await wrapped(req, res);
}
