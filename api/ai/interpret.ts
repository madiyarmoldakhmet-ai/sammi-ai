import { route } from '../_lib/handler.js';
import { requireUser } from '../_lib/auth.js';
import { readJson } from '../_lib/body.js';
import { InterpretRequestSchema } from '../_lib/designerSchemas.js';
import { interpretBrief } from '../_lib/designerService.js';
import { AiEnv, isEnvConfigured, readEnv } from '../_lib/env.js';
import { ApiError } from '../_lib/errors.js';
import { anthropicProvider } from '../_lib/aiProvider.js';
import { enforceUsageLimit } from '../_lib/usage.js';

const HOURLY_LIMIT = 30;

/** Stage 7: free text (or a refinement of an earlier brief) -> DesignBrief. Real model call; 503 when not configured. */
export default route(['POST'], async (req, res) => {
  const user = await requireUser(req);
  if (!isEnvConfigured(AiEnv)) throw new ApiError(503, 'ai_not_configured', 'The AI Designer is not configured on this server.');
  const body = readJson(req, InterpretRequestSchema);

  await enforceUsageLimit(user.client, 'interpret', HOURLY_LIMIT, 60 * 60 * 1000);

  const env = readEnv(AiEnv);
  const brief = await interpretBrief(body, anthropicProvider({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL }));
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ brief });
});
