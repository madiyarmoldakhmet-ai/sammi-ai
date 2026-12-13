import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchProfile } from './profileApi';

/** The signed-in user's own profile (shared cache key with the account page). */
export function useProfile() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  return useQuery({ queryKey: ['profile', userId], queryFn: () => fetchProfile(userId), enabled: userId !== '' });
}
