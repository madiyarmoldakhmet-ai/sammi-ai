import { getSessionToken } from '../../features/platform/platformApi';

const API_BASE =
  ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api').replace(/\/$/, '');

async function compressImageFile(file: File, maxDim = 1100, quality = 0.82): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Не удалось прочитать файл.'));
    reader.onerror = () => reject(new Error('Ошибка чтения изображения.'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(rawDataUrl);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const outType = file.type === 'image/png' && w <= 600 && h <= 600 ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outType, quality));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

/**
 * Compresses an uploaded image file and uploads it to SAMMI's Vercel Blob CDN.
 * Falls back gracefully to the compressed data URL if offline.
 */
export async function uploadSammiImage(
  file: File,
  folder: 'products' | 'portfolio' | 'kaspi-qr' | 'references' | 'avatars' | 'faces' | 'logos' | 'materials',
): Promise<string> {
  const compressed = await compressImageFile(
    file,
    folder === 'kaspi-qr' ? 760 : 1100,
    folder === 'kaspi-qr' ? 0.9 : 0.82,
  );

  try {
    const token = getSessionToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/platform/upload`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ dataUrl: compressed, folder }),
    });
    if (res.ok) {
      const json = (await res.json()) as { url?: string };
      if (json.url) return json.url;
    }
  } catch {
    // Offline fallback: return compressed data URL so UI still works
  }

  return compressed;
}
