import { supabase } from '@/shared/lib/supabase';
import { ProfileSchema, type Profile } from './profileSchema';

/** Reads the signed-in user's own profile. Row-level security guarantees nobody else's row is returned. */
export async function fetchProfile(userId: string): Promise<Profile> {
  if (!supabase) throw new Error('Authentication is not configured.');
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url, role, created_at')
    .eq('id', userId)
    .single();
  if (error) {
    console.error('Profile load failed:', error.message);
    throw new Error('Could not load your profile.');
  }
  const parsed = ProfileSchema.safeParse(data);
  if (!parsed.success) throw new Error('Your profile has an unexpected format.');
  return parsed.data;
}

/** Only display_name is writable by clients (column-level grant); role can never be changed here. */
export async function updateDisplayName(userId: string, displayName: string): Promise<void> {
  if (!supabase) throw new Error('Authentication is not configured.');
  const { error } = await supabase.from('profiles').update({ display_name: displayName }).eq('id', userId);
  if (error) {
    console.error('Profile update failed:', error.message);
    throw new Error('Could not save your name. Please try again.');
  }
}
