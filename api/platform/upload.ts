import type { VercelRequest, VercelResponse } from '@vercel/node';
import { put } from '@vercel/blob';
import { z } from 'zod';
import { readJson } from '../_lib/body.js';
import { ApiError } from '../_lib/errors.js';
import { route } from '../_lib/handler.js';

function applyCors(res: VercelResponse) {
  const origin = process.env.ALLOWED_ORIGIN?.trim() || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

const UploadSchema = z.object({
  dataUrl: z.string().min(20).max(5_000_000),
  folder: z
    .enum(['products', 'portfolio', 'kaspi-qr', 'references', 'avatars', 'faces', 'logos', 'materials'])
    .default('products'),
});

const DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyCors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const wrapped = route(['POST'], async (innerReq, innerRes) => {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      throw new ApiError(503, 'blob_not_configured', 'Облачное хранилище фото не настроено на сервере.');
    }

    const body = readJson(innerReq, UploadSchema, 6_000_000);
    const match = DATA_URL_RE.exec(body.dataUrl.trim());
    if (!match) {
      throw new ApiError(400, 'invalid_image', 'Поддерживаются только изображения JPEG, PNG или WebP.');
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]!;
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const buffer = Buffer.from(match[2]!, 'base64');
    if (buffer.byteLength > 3_500_000) {
      throw new ApiError(413, 'image_too_large', 'Размер изображения превышает 3.5 МБ.');
    }

    const pathname = `sammi/${body.folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const blob = await put(pathname, buffer, {
      access: 'public',
      contentType: mimeType,
      addRandomSuffix: false,
    });

    innerRes.status(200).json({ url: blob.url, size: buffer.byteLength });
  });

  await wrapped(req, res);
}
