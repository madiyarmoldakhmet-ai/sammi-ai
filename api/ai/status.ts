import { route } from '../_lib/handler.js';
import { requireUser } from '../_lib/auth.js';
import { AiEnv, ImageEnv, isEnvConfigured } from '../_lib/env.js';

/**
 * Tells the browser which AI features this server can really run. Each feature depends on its own provider:
 * text (suggestions, interpretation) needs ANTHROPIC_API_KEY + AI_MODEL; image visualization needs OPENAI_API_KEY.
 * `configured` stays true when text AI is available, as in Stage 5/6.
 */
export default route(['GET'], async (req, res) => {
  await requireUser(req);
  const text = isEnvConfigured(AiEnv);
  const image = isEnvConfigured(ImageEnv);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ configured: text, features: { suggestions: text, interpretation: text, visualization: image } });
});
