import { route } from './_lib/handler.js';
import { UserScopedEnv, isEnvConfigured } from './_lib/env.js';
import { isDatabaseConfigured } from './_lib/platformDb.js';
import { readGeminiConfig } from './_lib/geminiProvider.js';

export default route(['GET'], async (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN?.trim() || '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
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
