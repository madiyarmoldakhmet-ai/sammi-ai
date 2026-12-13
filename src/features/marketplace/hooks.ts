import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchCartCount } from './cartApi';
import { fetchCategories, fetchCurrency } from './marketplaceApi';

export function useCategories() {
  return useQuery({ queryKey: ['mk-categories'], queryFn: fetchCategories, staleTime: 5 * 60_000 });
}

export function useCurrency() {
  return useQuery({ queryKey: ['mk-currency'], queryFn: fetchCurrency, staleTime: 5 * 60_000 });
}

/** Number of lines in the signed-in user's cart; nothing is requested for a visitor who is not signed in. */
export function useCartCount() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  return useQuery({ queryKey: ['cart-count', userId], queryFn: fetchCartCount, enabled: userId !== '' });
}
