import { useEffect } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { getFirebaseDb } from '@/shared/lib/firebase';
import { usePlatformStore } from './platformStore';
import type { AtelierOrganization, ReadyProduct } from './types';

/**
 * Subscribes to live Cloud Firestore public collections (`products`, `ateliers`)
 * when Cloud Firestore is enabled on the Firebase project.
 * Fails silently to local persisted state if Firestore API is not yet enabled.
 */
export function useFirestoreSync() {
  useEffect(() => {
    const db = getFirebaseDb();
    if (!db) return;

    const unsubs: Array<() => void> = [];

    try {
      const unsubProducts = onSnapshot(
        collection(db, 'products'),
        (snap) => {
          if (snap.empty) return;
          const remote = snap.docs.map((d) => ({ ...(d.data() as ReadyProduct), id: d.id }));
          usePlatformStore.setState({ products: remote });
        },
        () => {
          // Firestore not enabled or permission denied: keep local store cleanly
        },
      );
      unsubs.push(unsubProducts);

      const unsubAteliers = onSnapshot(
        query(collection(db, 'ateliers'), where('verificationStatus', '==', 'approved')),
        (snap) => {
          if (snap.empty) return;
          const remote = snap.docs.map((d) => ({ ...(d.data() as AtelierOrganization), id: d.id }));
          usePlatformStore.setState({ ateliers: remote });
        },
        () => {
          // Firestore not enabled or permission denied: keep local store cleanly
        },
      );
      unsubs.push(unsubAteliers);
    } catch {
      // Ignore initialization errors when offline
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, []);
}
