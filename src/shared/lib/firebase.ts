import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined) || 'AIzaSyAebshr3dEKjOOvHs9UTYYKX7IVBLdACE8',
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) || 'sammi-fashion-tech.firebaseapp.com',
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) || 'sammi-fashion-tech',
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) || 'sammi-fashion-tech.firebasestorage.app',
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) || '1022326858431',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined) || '1:1022326858431:web:c4047c4aea1bece9c8dc0a',
};

let cachedDb: Firestore | null = null;

export function getFirebaseDb(): Firestore | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!cachedDb) {
      const app = getApps().length > 0 ? getApps()[0]! : initializeApp(firebaseConfig);
      cachedDb = getFirestore(app);
    }
    return cachedDb;
  } catch {
    return null;
  }
}
