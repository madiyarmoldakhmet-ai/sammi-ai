import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { put } from '@vercel/blob';
import { z } from 'zod';
import { readJson } from '../_lib/body.js';
import { ApiError } from '../_lib/errors.js';
import { route } from '../_lib/handler.js';
import { ensureSchema, getSql, isDatabaseConfigured, verifySessionToken } from '../_lib/platformDb.js';
import {
  applyStrictCors,
  enforceRateLimit,
  getClientIp,
  validateImageMagicBytes,
} from '../_lib/security.js';

const UploadSchema = z.object({
  dataUrl: z.string().min(20).max(5_000_000),
  folder: z
    .enum(['products', 'portfolio', 'kaspi-qr', 'references', 'avatars', 'faces', 'logos', 'materials'])
    .default('products'),
});

const DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyStrictCors(req, res, 'POST, OPTIONS', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const wrapped = route(['POST'], async (innerReq, innerRes) => {
    // 1. Require valid authenticated SAMMI session to prevent anonymous blob storage abuse
    const authHeader = typeof innerReq.headers.authorization === 'string' ? innerReq.headers.authorization : null;
    const session = verifySessionToken(authHeader);
    if (!session) {
      throw new ApiError(401, 'unauthorized', 'Войдите в аккаунт для загрузки изображений.');
    }

    if (isDatabaseConfigured()) {
      await ensureSchema();
      const sql = getSql();
      const rows = (await sql`
        SELECT id, status FROM sammi_users WHERE id = ${session.uid} LIMIT 1
      `) as Array<{ id: string; status: string }>;
      if (!rows[0] || rows[0].status !== 'active') {
        throw new ApiError(401, 'unauthorized', 'Сессия недействительна или аккаунт заблокирован.');
      }
    }

    // 2. Distributed rate limit per user & IP (20 uploads / 10 min)
    await enforceRateLimit({
      bucket: 'upload',
      key: `${session.uid}:${getClientIp(innerReq)}`,
      limit: 20,
      windowMs: 10 * 60 * 1000,
      res: innerRes,
    });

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

    // 3. Verify real binary magic bytes so spoofed HTML/JS/SVG cannot be uploaded as an image
    if (!validateImageMagicBytes(buffer, mimeType)) {
      throw new ApiError(400, 'invalid_image_bytes', 'Файл повреждён или не является корректным изображением.');
    }

    const randHex = crypto.randomBytes(8).toString('hex');
    const pathname = `sammi/${body.folder}/${Date.now()}-${randHex}.${ext}`;
    const blob = await put(pathname, buffer, {
      access: 'public',
      contentType: mimeType,
      addRandomSuffix: false,
    });

    innerRes.status(200).json({ url: blob.url, size: buffer.byteLength });
  });

  await wrapped(req, res);
}
