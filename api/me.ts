import { route } from './_lib/handler.js';
import { requireUser } from './_lib/auth.js';
import { ApiError } from './_lib/errors.js';

export default route(['GET'], async (req, res) => {
  const user = await requireUser(req);
  const { data, error } = await user.client
    .from('profiles')
    .select('id, display_name, avatar_url, role')
    .eq('id', user.id)
    .single();
  if (error) {
    console.error('profile lookup failed:', error.message);
    throw new ApiError(500, 'profile_lookup_failed', 'Could not load your profile.');
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ profile: data });
});
