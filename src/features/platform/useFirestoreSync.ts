import { useEffect } from 'react';
import { usePlatformStore } from './platformStore';

/**
 * Keeps the SAMMI frontend synchronized in real time with the shared Neon PostgreSQL
 * production backend (`/api/platform`) across all phones, tablets, and desktops:
 * - Immediate hydration on app boot
 * - Instant refresh whenever the user returns to the tab/window
 * - Gentle background polling (20s) while the tab is visible so new BUY products,
 *   partner permissions, atelier approvals, and Kaspi orders appear live across devices.
 */
export function useFirestoreSync() {
  useEffect(() => {
    const sync = () => {
      void usePlatformStore.getState().syncFromCloud();
    };

    sync();

    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    const onFocus = () => sync();

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') sync();
    }, 20_000);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, []);
}
