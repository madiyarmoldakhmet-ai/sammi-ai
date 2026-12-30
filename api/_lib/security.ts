import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ApiError } from './errors.js';
import { getSql, isDatabaseConfigured } from './platformDb.js';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://sammi-fashion-tech.web.app',
  'https://sammi-fashion-tech.firebaseapp.com',
  'https://sammi-fashion-tech.vercel.app',
];

const LOCAL_DEV_ORIGIN_RE = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;

const ALLOWED_REMOTE_IMAGE_HOSTS = [
  'sammi-fashion-tech.web.app',
  'sammi-fashion-tech.firebaseapp.com',
  'sammi-fashion-tech.vercel.app',
];

const DATA_IMAGE_SAFE_RE = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function getAllowedOrigins(): Set<string> {
  const set = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const envRaw = process.env.ALLOWED_ORIGIN?.trim();
  if (envRaw && envRaw !== '*') {
    for (const entry of envRaw.split(',')) {
      const cleaned = entry.trim().replace(/\/+$/, '');
      if (cleaned && /^https?:\/\//i.test(cleaned)) {
        set.add(cleaned);
      }
    }
  }
  return set;
}

export function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (LOCAL_DEV_ORIGIN_RE.test(normalized)) return true;
  return getAllowedOrigins().has(normalized);
}

/**
 * Applies strict Origin-allowlisted CORS + defensive security headers on every API response.
 * Never falls back to wildcard `*` for cross-origin reads.
 */
export function applyStrictCors(
  req: VercelRequest,
  res: VercelResponse,
  methods = 'GET, POST, OPTIONS',
  allowHeaders = 'Content-Type, Authorization',
): void {
  const reqOrigin = typeof req.headers?.origin === 'string' ? req.headers.origin.trim() : undefined;
  res.setHeader('Vary', 'Origin');
  if (reqOrigin && isOriginAllowed(reqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', allowHeaders);
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cache-Control', 'no-store');
}

export function getClientIp(req: VercelRequest): string {
  const headers = req.headers ?? {};
  const cfIp = headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim().slice(0, 64);
  const vercelIp = headers['x-vercel-forwarded-for'] ?? headers['x-real-ip'];
  if (typeof vercelIp === 'string' && vercelIp.trim()) {
    return vercelIp.split(',')[0]!.trim().slice(0, 64);
  }
  const xff = headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0]!.trim().slice(0, 64);
  }
  const remote = req.socket?.remoteAddress;
  return (remote || 'unknown').slice(0, 64);
}

// Fast per-isolate fixed-window fallback + burst shield
const memoryWindows = new Map<string, { resetAt: number; count: number }>();

export function checkInMemoryRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): { allowed: boolean; count: number; retryAfterSec: number } {
  if (memoryWindows.size > 4000) {
    for (const [k, v] of memoryWindows.entries()) {
      if (v.resetAt <= now) memoryWindows.delete(k);
    }
  }
  const existing = memoryWindows.get(key);
  if (!existing || existing.resetAt <= now) {
    memoryWindows.set(key, { resetAt: now + windowMs, count: 1 });
    return { allowed: true, count: 1, retryAfterSec: Math.ceil(windowMs / 1000) };
  }
  existing.count += 1;
  const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return { allowed: existing.count <= limit, count: existing.count, retryAfterSec };
}

/**
 * Distributed rate limiter backed by PostgreSQL (`sammi_rate_limits`) with an
 * in-memory burst shield for warm serverless isolates.
 */
export async function enforceRateLimit(opts: {
  bucket: string;
  key: string;
  limit: number;
  windowMs: number;
  res?: VercelResponse;
}): Promise<void> {
  const safeKey = opts.key.replace(/[^a-zA-Z0-9._:@+-]/g, '_').slice(0, 100);
  const bucketKey = `${opts.bucket}:${safeKey}`;

  // 1. Immediate per-isolate burst guard (prevents flooding Neon on single-instance bursts)
  const mem = checkInMemoryRateLimit(bucketKey, opts.limit, opts.windowMs);
  if (!mem.allowed) {
    opts.res?.setHeader('Retry-After', String(mem.retryAfterSec));
    throw new ApiError(
      429,
      'rate_limited',
      'Слишком много запросов с вашего адреса. Подождите немного и попробуйте снова.',
    );
  }

  // 2. Distributed cross-isolate check in PostgreSQL when configured
  if (!isDatabaseConfigured()) return;

  try {
    const sql = getSql();
    const windowSeconds = Math.max(1, Math.ceil(opts.windowMs / 1000));
    const rows = (await sql`
      INSERT INTO sammi_rate_limits (bucket_key, window_start, count)
      VALUES (${bucketKey}, NOW(), 1)
      ON CONFLICT (bucket_key) DO UPDATE SET
        count = CASE
          WHEN sammi_rate_limits.window_start + (${windowSeconds} * INTERVAL '1 second') <= NOW() THEN 1
          ELSE sammi_rate_limits.count + 1
        END,
        window_start = CASE
          WHEN sammi_rate_limits.window_start + (${windowSeconds} * INTERVAL '1 second') <= NOW() THEN NOW()
          ELSE sammi_rate_limits.window_start
        END
      RETURNING
        count,
        GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_start + (${windowSeconds} * INTERVAL '1 second') - NOW()))))::int AS retry_after
    `) as Array<{ count: number; retry_after: number }>;

    const row = rows[0];
    if (row && Number(row.count) > opts.limit) {
      const retryAfter = Math.max(1, Number(row.retry_after) || windowSeconds);
      opts.res?.setHeader('Retry-After', String(retryAfter));
      throw new ApiError(
        429,
        'rate_limited',
        'Слишком много запросов. Повторите попытку чуть позже.',
      );
    }

    // Opportunistic low-cost cleanup of stale windows (> 24h)
    if (Math.random() < 0.01) {
      void sql`DELETE FROM sammi_rate_limits WHERE window_start < NOW() - INTERVAL '24 hours'`.catch(() => {});
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Fail open to the in-memory limiter if the rate-limit table isn't initialized yet
  }
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '::' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost')
  ) {
    return true;
  }
  // Block raw IPv4 private, loopback, link-local (AWS/GCP/Azure metadata 169.254.169.254), and CGNAT
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  // Block IPv6 link-local / unique-local
  if (h.includes(':')) {
    if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:')) {
      return true;
    }
  }
  return false;
}

/**
 * Sanitizes external links (Instagram, TikTok, 2GIS, video links).
 * Rejects `javascript:`, `data:`, `vbscript:`, control characters, and private/internal hosts.
 */
export function sanitizeExternalUrl(raw: unknown, maxLen = 400): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
    if (u.username || u.password) return undefined;
    if (isPrivateOrLocalHostname(u.hostname)) return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

/**
 * Sanitizes image/media URLs (product photos, avatars, logos, Kaspi QR, portfolio).
 * Permits HTTPS URLs, safe relative asset paths (`/images/...`), or safe base64 JPEG/PNG/WebP data URLs.
 * Explicitly blocks `javascript:`, `data:text/html`, and `data:image/svg+xml` (stored XSS vector).
 */
export function sanitizeMediaUrl(raw: unknown, maxLen = 3_500_000): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return undefined;

  if (trimmed.startsWith('data:')) {
    return DATA_IMAGE_SAFE_RE.test(trimmed) ? trimmed : undefined;
  }
  if (trimmed.startsWith('/images/') || trimmed.startsWith('/models/')) {
    if (trimmed.includes('..') || trimmed.includes('//') || trimmed.includes('\\')) return undefined;
    return trimmed.length <= 300 ? trimmed : undefined;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return undefined;
    if (u.username || u.password) return undefined;
    if (isPrivateOrLocalHostname(u.hostname)) return undefined;
    return u.toString().length <= 1000 ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Strips NUL and non-printable ASCII control characters while preserving newlines and tabs.
 */
export function sanitizeText(raw: unknown, maxLen = 1000): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Verifies real binary file headers (magic bytes) against the declared image MIME type.
 * Prevents uploading HTML/JS/SVG/polyglot payloads disguised with a fake `data:image/...` prefix.
 */
export function validateImageMagicBytes(buf: Buffer, declaredMime: string): boolean {
  if (buf.byteLength < 12) return false;
  if (declaredMime === 'image/jpeg' || declaredMime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (declaredMime === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (declaredMime === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

/**
 * Strict SSRF allowlist for server-side image fetches (e.g., reference images in Gemini render).
 * Allows ONLY HTTPS URLs on SAMMI's own hosting / Vercel Blob CDN — never internal/private/arbitrary hosts.
 */
export function isAllowedRemoteImageUrl(rawUrl: string): boolean {
  if (!rawUrl || rawUrl.length > 1000 || /[\x00-\x1f\x7f]/.test(rawUrl)) return false;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    if (u.port && u.port !== '443') return false;
    const host = u.hostname.toLowerCase();
    if (isPrivateOrLocalHostname(host)) return false;
    // Block raw IP addresses unconditionally
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':')) return false;

    if (host.endsWith('.public.blob.vercel-storage.com')) return true;
    if (ALLOWED_REMOTE_IMAGE_HOSTS.includes(host)) return true;

    const extra = process.env.ALLOWED_IMAGE_HOSTS?.trim();
    if (extra) {
      for (const h of extra.split(',')) {
        const cleaned = h.trim().toLowerCase();
        if (cleaned && (host === cleaned || (cleaned.startsWith('*.') && host.endsWith(cleaned.slice(1))))) {
          return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

function maskPhone(phone: unknown): string {
  const s = typeof phone === 'string' ? phone.trim() : '';
  if (s.length < 4) return '—';
  return `${s.slice(0, 3)}***${s.slice(-2)}`;
}

function maskEmail(email: unknown): string {
  const s = typeof email === 'string' ? email.trim() : '';
  const at = s.indexOf('@');
  if (at <= 0) return '—';
  return `${s[0]}***${s.slice(at)}`;
}

/**
 * Redacts buyer PII on unauthenticated `?orderNumber=` lookups so order number enumeration
 * cannot leak customer names, phone numbers, emails, addresses, or qrTokens.
 */
export function maskOrderPiiForGuest(order: Record<string, unknown>): Record<string, unknown> {
  const masked: Record<string, unknown> = {
    ...order,
    buyerName: typeof order.buyerName === 'string' && order.buyerName ? `${order.buyerName[0]}***` : 'Покупатель',
    buyerPhone: maskPhone(order.buyerPhone),
    buyerEmail: maskEmail(order.buyerEmail),
    deliveryAddress: 'Скрыто (доступно по QR-токену или в личном кабинете)',
    deliveryNotes: undefined,
    parentName: undefined,
    parentPhone: undefined,
  };
  delete masked.qrToken;
  return masked;
}
