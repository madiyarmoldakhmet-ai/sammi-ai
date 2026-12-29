import { initializeApp, getApps } from 'firebase/app';
import { getAI, getGenerativeModel, GoogleAIBackend, type Part } from 'firebase/ai';

const firebaseConfig = {
  apiKey: 'AIzaSyAebshr3dEKjOOvHs9UTYYKX7IVBLdACE8',
  authDomain: 'sammi-fashion-tech.firebaseapp.com',
  projectId: 'sammi-fashion-tech',
  storageBucket: 'sammi-fashion-tech.firebasestorage.app',
  messagingSenderId: '1022326858431',
  appId: '1:1022326858431:web:c4047c4aea1bece9c8dc0a',
};

export const FIREBASE_AI_MODEL = 'gemini-3.5-flash-lite';

function getFirebaseApp() {
  const existing = getApps();
  return existing.length > 0 ? existing[0]! : initializeApp(firebaseConfig);
}

export async function generateWithFirebaseAI(
  systemInstruction: string,
  parts: Part[],
): Promise<string> {
  const app = getFirebaseApp();
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const model = getGenerativeModel(ai, {
    model: FIREBASE_AI_MODEL,
    systemInstruction,
    generationConfig: {
      temperature: 0.35,
      responseMimeType: 'application/json',
    },
  });
  const result = await model.generateContent(parts);
  return result.response.text();
}
