import { route } from '../_lib/handler.js';
import { requireUser } from '../_lib/auth.js';
import { readJson } from '../_lib/body.js';
import { VisualizeRequestSchema } from '../_lib/designerSchemas.js';
import { createGeneration } from '../_lib/designerService.js';
import { ImageEnv, isEnvConfigured, readEnv } from '../_lib/env.js';
import { ApiError } from '../_lib/errors.js';
import { openAiImageProvider } from '../_lib/imageProvider.js';
import { enforceUsageLimit } from '../_lib/usage.js';

const HOURLY_LIMIT = 10;

/**
 * Stage 7: DesignBrief -> real image from the image model, stored privately. Without OPENAI_API_KEY it answers 503 and
 * produces nothing. A request counts against the hourly budget even if the provider then fails (it costs the provider anyway).
 */
export default route(['POST'], async (req, res) => {
  const user = await requireUser(req);
  if (!isEnvConfigured(ImageEnv)) throw new ApiError(503, 'ai_not_configured', 'Image generation is not configured on this server.');
  const body = readJson(req, VisualizeRequestSchema);

  await enforceUsageLimit(user.client, 'visualize', HOURLY_LIMIT, 60 * 60 * 1000);

  const env = readEnv(ImageEnv);
  const generation = await createGeneration(user.client, user.id, body, openAiImageProvider({ apiKey: env.OPENAI_API_KEY, model: env.IMAGE_MODEL }));
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ generation });
});
