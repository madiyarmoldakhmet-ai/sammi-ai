import { useEffect } from 'react';
import { callPlatformAction } from './platformApi';
import { usePlatformStore } from './platformStore';

function getVisitorSessionId(): string {
  try {
    const key = 'sammi_visitor_sid_v1';
    let sid = sessionStorage.getItem(key);
    if (!sid) {
      sid = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(key, sid);
    }
    return sid;
  } catch {
    return `v-${Date.now().toString(36)}`;
  }
}

export function useFirestoreSync() {
  useEffect(() => {
    const sid = getVisitorSessionId();
    const ping = () => {
      void callPlatformAction('ping_visit', {
        sessionId: sid,
        path: typeof window !== 'undefined' ? window.location.pathname : '/',
      }).catch(() => {});
    };
    const sync = () => {
      void usePlatformStore.getState().syncFromCloud();
    };

    sync();
    ping();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        sync();
        ping();
      }
    };
    const onFocus = () => sync();

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sync();
        ping();
      }
    }, 20_000);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, []);
}
