import { describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { assertSafeJsonStructure } from './body.js';
import { sendError } from './errors.js';
import {
  applyStrictCors,
  checkInMemoryRateLimit,
  getClientIp,
  isAllowedRemoteImageUrl,
  isOriginAllowed,
  maskOrderPiiForGuest,
  sanitizeExternalUrl,
  sanitizeMediaUrl,
  sanitizeText,
  timingSafeStringEqual,
  validateImageMagicBytes,
} from './security.js';

describe('SAMMI Cybersecurity Primitives', () => {
  describe('CORS allowlist & defensive headers', () => {
    it('allows official SAMMI origins and localhost dev', () => {
      expect(isOriginAllowed('https://sammi-fashion-tech.web.app')).toBe(true);
      expect(isOriginAllowed('https://sammi-fashion-tech.firebaseapp.com')).toBe(true);
      expect(isOriginAllowed('https://sammi-fashion-tech.vercel.app')).toBe(true);
      expect(isOriginAllowed('http://localhost:5173')).toBe(true);
      expect(isOriginAllowed('http://127.0.0.1:4173')).toBe(true);
    });

    it('rejects attacker origins and subdomain spoofing', () => {
      expect(isOriginAllowed('https://evil.com')).toBe(false);
      expect(isOriginAllowed('https://sammi-fashion-tech.web.app.evil.com')).toBe(false);
      expect(isOriginAllowed('http://sammi-fashion-tech.web.app')).toBe(false);
      expect(isOriginAllowed('null')).toBe(false);
      expect(isOriginAllowed('*')).toBe(false);
    });

    it('omits Access-Control-Allow-Origin for disallowed origins and sets HSTS/nosniff/DENY', () => {
      const headers: Record<string, string> = {};
      const res = {
        setHeader: (k: string, v: string) => {
          headers[k] = v;
        },
      } as unknown as VercelResponse;

      applyStrictCors({ headers: { origin: 'https://attacker.example' } } as unknown as VercelRequest, res);
      expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
      expect(headers['Vary']).toBe('Origin');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['Strict-Transport-Security']).toContain('max-age=63072000');

      const okHeaders: Record<string, string> = {};
      const okRes = {
        setHeader: (k: string, v: string) => {
          okHeaders[k] = v;
        },
      } as unknown as VercelResponse;
      applyStrictCors({ headers: { origin: 'https://sammi-fashion-tech.web.app' } } as unknown as VercelRequest, okRes);
      expect(okHeaders['Access-Control-Allow-Origin']).toBe('https://sammi-fashion-tech.web.app');
    });
  });

  describe('SSRF protection (isAllowedRemoteImageUrl)', () => {
    it('allows only HTTPS SAMMI CDN / Vercel Blob origins', () => {
      expect(isAllowedRemoteImageUrl('https://xyz123.public.blob.vercel-storage.com/sammi/ref.jpg')).toBe(true);
      expect(isAllowedRemoteImageUrl('https://sammi-fashion-tech.web.app/images/sample.jpg')).toBe(true);
      expect(isAllowedRemoteImageUrl('https://sammi-fashion-tech.vercel.app/images/sample.png')).toBe(true);
    });

    it('blocks cloud metadata, loopback, RFC1918 private IPs, HTTP, non-443 ports, credentials, and unknown hosts', () => {
      expect(isAllowedRemoteImageUrl('http://169.254.169.254/latest/meta-data/')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://169.254.169.254/latest/meta-data/')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://127.0.0.1/admin')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://localhost/secret')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://10.0.0.1/internal')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://192.168.1.1/router')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://[::1]/loopback')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://evil.com/ssrf.jpg')).toBe(false);
      expect(isAllowedRemoteImageUrl('http://sammi-fashion-tech.web.app/a.jpg')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://user:pass@sammi-fashion-tech.web.app/a.jpg')).toBe(false);
      expect(isAllowedRemoteImageUrl('https://sammi-fashion-tech.web.app:8443/a.jpg')).toBe(false);
    });
  });

  describe('Binary image magic-byte verification', () => {
    it('accepts valid JPEG, PNG, and WebP signatures', () => {
      const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      const webp = Buffer.from('RIFF1234WEBPxxxx', 'ascii');
      expect(validateImageMagicBytes(jpeg, 'image/jpeg')).toBe(true);
      expect(validateImageMagicBytes(png, 'image/png')).toBe(true);
      expect(validateImageMagicBytes(webp, 'image/webp')).toBe(true);
    });

    it('rejects HTML/JS/SVG payloads disguised as images and MIME mismatches', () => {
      const htmlPayload = Buffer.from('<script>alert(1)</script>', 'utf8');
      const svgPayload = Buffer.from('<svg onload="alert(1)"></svg>', 'utf8');
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      expect(validateImageMagicBytes(htmlPayload, 'image/png')).toBe(false);
      expect(validateImageMagicBytes(svgPayload, 'image/jpeg')).toBe(false);
      expect(validateImageMagicBytes(png, 'image/jpeg')).toBe(false);
      expect(validateImageMagicBytes(Buffer.from([0xff, 0xd8]), 'image/jpeg')).toBe(false);
    });
  });

  describe('URL & media XSS sanitization', () => {
    it('blocks javascript:, vbscript:, data:text/html, data:image/svg+xml, and path traversal', () => {
      expect(sanitizeExternalUrl('javascript:alert(1)')).toBeUndefined();
      expect(sanitizeExternalUrl('vbscript:msgbox(1)')).toBeUndefined();
      expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined();
      expect(sanitizeExternalUrl('http://127.0.0.1:8080/admin')).toBeUndefined();
      expect(sanitizeExternalUrl('https://instagram.com/sammi.kz')).toBe('https://instagram.com/sammi.kz');

      expect(sanitizeMediaUrl('javascript:alert(1)')).toBeUndefined();
      expect(sanitizeMediaUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBeUndefined();
      expect(sanitizeMediaUrl('data:text/html;base64,PHNjcmlwdD4=')).toBeUndefined();
      expect(sanitizeMediaUrl('/images/../../etc/passwd')).toBeUndefined();
      expect(sanitizeMediaUrl('/images/fabrics/silk.jpg')).toBe('/images/fabrics/silk.jpg');
      expect(sanitizeMediaUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe('data:image/jpeg;base64,/9j/4AAQ');
    });

    it('strips NUL and control characters from text', () => {
      expect(sanitizeText('  Hello\x00World\x07!  ')).toBe('HelloWorld!');
    });
  });

  describe('Guest order PII masking', () => {
    it('masks phone, email, name, address, parent data and strips qrToken', () => {
      const masked = maskOrderPiiForGuest({
        orderNumber: 'SAMMI-20261230-4242',
        buyerName: 'Сымбат',
        buyerPhone: '+77011234567',
        buyerEmail: 'symbat@example.com',
        deliveryAddress: 'ул. Абая 10, кв 5',
        parentPhone: '+77019998877',
        qrToken: 'secret-token-123',
        totalKzt: 45000,
      });
      expect(masked.qrToken).toBeUndefined();
      expect(masked.buyerPhone).toBe('+77***67');
      expect(masked.buyerEmail).toBe('s***@example.com');
      expect(masked.buyerName).toBe('С***');
      expect(masked.deliveryAddress).not.toContain('Абая');
      expect(masked.parentPhone).toBeUndefined();
      expect(masked.totalKzt).toBe(45000);
    });
  });

  describe('Rate limiting, IP extraction & prototype-pollution guard', () => {
    it('enforces fixed window limits and resets after expiration', () => {
      const key = `test-rl-${Date.now()}`;
      const t0 = 1_000_000;
      expect(checkInMemoryRateLimit(key, 2, 10_000, t0).allowed).toBe(true);
      expect(checkInMemoryRateLimit(key, 2, 10_000, t0 + 100).allowed).toBe(true);
      const blocked = checkInMemoryRateLimit(key, 2, 10_000, t0 + 200);
      expect(blocked.allowed).toBe(false);
      expect(blocked.retryAfterSec).toBeGreaterThan(0);
      expect(checkInMemoryRateLimit(key, 2, 10_000, t0 + 10_001).allowed).toBe(true);
    });

    it('prefers Cloudflare cf-connecting-ip over x-forwarded-for', () => {
      expect(
        getClientIp({
          headers: {
            'cf-connecting-ip': '203.0.113.5',
            'x-forwarded-for': '198.51.100.1, 10.0.0.1',
          },
        } as unknown as VercelRequest),
      ).toBe('203.0.113.5');
    });

    it('blocks prototype pollution keys and overly deep JSON payloads', () => {
      const evil = JSON.parse('{"__proto__":{"isAdmin":true}}');
      expect(() => assertSafeJsonStructure(evil)).toThrow();
      expect(() => assertSafeJsonStructure({ constructor: { prototype: {} } })).toThrow();

      let deep: Record<string, unknown> = { ok: true };
      for (let i = 0; i < 20; i += 1) deep = { child: deep };
      expect(() => assertSafeJsonStructure(deep)).toThrow();
    });

    it('converts ZodError into HTTP 400 invalid_body instead of HTTP 500', () => {
      const status = vi.fn().mockReturnThis();
      const json = vi.fn();
      const res = { status, json } as unknown as VercelResponse;
      try {
        z.object({ email: z.string().email() }).parse({ email: 'not-an-email' });
      } catch (err) {
        sendError(res, err);
      }
      expect(status).toHaveBeenCalledWith(400);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({ code: 'invalid_body' }),
        }),
      );
    });

    it('performs timing-safe string comparison', () => {
      expect(timingSafeStringEqual('abc123', 'abc123')).toBe(true);
      expect(timingSafeStringEqual('abc123', 'abc124')).toBe(false);
      expect(timingSafeStringEqual('abc', 'abcd')).toBe(false);
    });
  });
});
