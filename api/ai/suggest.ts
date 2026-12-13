import { route } from '../_lib/handler.js';
import { requireUser } from '../_lib/auth.js';
import { readJson } from '../_lib/body.js';
import { AiEnv, isEnvConfigured, readEnv } from '../_lib/env.js';
import { ApiError } from '../_lib/errors.js';
import { SuggestRequestSchema, SuggestResponseSchema } from '../_lib/aiSchemas.js';
import { buildSuggestPrompt, extractJson } from '../_lib/aiPrompt.js';
import { anthropicProvider } from '../_lib/aiProvider.js';
import { enforceUsageLimit } from '../_lib/usage.js';

const HOURLY_LIMIT = 20;

/** Real AI suggestions via the configured provider. Without a key it answers 503; it never invents output. */
export default route(['POST'], async (req, res) => {
  const user = await requireUser(req);
  if (!isEnvConfigured(AiEnv)) throw new ApiError(503, 'ai_not_configured', 'The AI Designer is not configured on this server.');
  const body = readJson(req, SuggestRequestSchema);

  await enforceUsageLimit(user.client, 'suggest', HOURLY_LIMIT, 60 * 60 * 1000);

  const env = readEnv(AiEnv);
  const { system, user: prompt } = buildSuggestPrompt(body);
  const text = await anthropicProvider({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL }).complete({ system, user: prompt, maxTokens: 1500 });

  const parsed = SuggestResponseSchema.safeParse(extractJson(text));
  if (!parsed.success) throw new ApiError(502, 'ai_bad_output', 'The AI returned an unusable answer. Try again.');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(parsed.data);
});
