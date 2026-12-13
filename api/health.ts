import { route } from './_lib/handler.js';
import { UserScopedEnv, isEnvConfigured } from './_lib/env.js';

export default route(['GET'], async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    status: 'ok',
    time: new Date().toISOString(),
    services: { supabase: isEnvConfigured(UserScopedEnv) },
  });
});
