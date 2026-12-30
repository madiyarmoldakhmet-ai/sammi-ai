/**
 * SAMMI Cloudflare Edge Shield + Native Workers AI (FLUX) Gateway
 * Deployed at: https://sammi-shield.sammi-fashion.workers.dev
 *
 * Responsibilities:
 * 1. Global Cloudflare Anycast L3/L4/L7 DDoS protection & Edge WAF in front of Vercel API.
 * 2. Edge blocking of scanner/exploit paths, SQLi/XSS query probes, bad methods, and oversized bodies.
 * 3. Strict Origin-allowlisted CORS + HSTS/nosniff/DENY headers on every response.
 * 4. Native Cloudflare Workers AI (`env.AI`) FLUX.1-schnell / FLUX.2-klein-4b image generation
 *    authenticated via constant-time SHA-256 `crypto.subtle.timingSafeEqual`.
 */

const ALLOWED_ORIGINS = new Set([
  'https://sammi-fashion-tech.web.app',
  'https://sammi-fashion-tech.firebaseapp.com',
  'https://sammi-fashion-tech.vercel.app',
]);

const LOCAL_DEV_ORIGIN_RE = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;

const ALLOWED_METHODS = new Set(['GET', 'POST', 'OPTIONS', 'HEAD']);
const MAX_BODY_BYTES = 9_500_000;

const BLOCKED_PATH_RE =
  /(?:\.\.|%2e%2e|\/\.env|\/\.git|\/wp-admin|\/wp-login|\/phpmyadmin|xmlrpc\.php|\/etc\/passwd|\/proc\/self)/i;

const BLOCKED_QUERY_RE =
  /(?:<script|javascript:|union\s+select|sleep\s*\(|benchmark\s*\(|\/etc\/passwd|;\s*(?:cat|sh|bash|curl|wget)\b)/i;

const BLOCKED_UA_RE =
  /(?:sqlmap|nikto|nmap|masscan|zgrab|dirbuster|gobuster|wpscan|nuclei|acunetix|nessus|openvas|havij)/i;

function isOriginAllowed(origin) {
  if (!origin) return false;
  const clean = origin.trim().replace(/\/+$/, '');
  return ALLOWED_ORIGINS.has(clean) || LOCAL_DEV_ORIGIN_RE.test(clean);
}

function buildSecurityHeaders(reqOrigin, cfColo, extra = {}) {
  const headers = new Headers(extra);
  headers.set('Vary', 'Origin');
  headers.delete('Access-Control-Allow-Origin');
  if (reqOrigin && isOriginAllowed(reqOrigin)) {
    headers.set('Access-Control-Allow-Origin', reqOrigin.trim().replace(/\/+$/, ''));
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  headers.set(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Render-Key, X-Render-Provider',
  );
  headers.set('Access-Control-Max-Age', '600');
  headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-SAMMI-Edge', 'cloudflare-shield');
  if (cfColo) headers.set('X-SAMMI-Edge-Colo', String(cfColo));
  return headers;
}

function jsonResponse(body, status, reqOrigin, cfColo) {
  const headers = buildSecurityHeaders(reqOrigin, cfColo, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  return new Response(JSON.stringify(body), { status, headers });
}

async function verifyEdgeSecret(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) {
    return false;
  }
  const encoder = new TextEncoder();
  const [aHash, bHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(aHash, bHash);
}

function base64ToUint8Array(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function handleWorkersAiFlux(request, env, reqOrigin, cfColo) {
  const providedSecret = request.headers.get('x-sammi-edge-secret') || '';
  const authorized = await verifyEdgeSecret(providedSecret, env.SAMMI_EDGE_SECRET || '');
  if (!authorized) {
    return jsonResponse(
      { error: { code: 'unauthorized', message: 'Forbidden.' } },
      401,
      reqOrigin,
      cfColo,
    );
  }

  if (!env.AI) {
    return jsonResponse(
      { error: { code: 'ai_not_bound', message: 'Workers AI binding unavailable.' } },
      503,
      reqOrigin,
      cfColo,
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: { code: 'invalid_json', message: 'Invalid JSON payload.' } },
      400,
      reqOrigin,
      cfColo,
    );
  }

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
  if (!prompt) {
    return jsonResponse(
      { error: { code: 'empty_prompt', message: 'Prompt is required.' } },
      400,
      reqOrigin,
      cfColo,
    );
  }

  const steps = Math.min(8, Math.max(1, Number(body?.steps) || 4));
  const seed =
    typeof body?.seed === 'number' && Number.isFinite(body.seed)
      ? Math.max(1, Math.floor(body.seed))
      : undefined;

  // If a verified reference image was provided, try FLUX.2-klein-4b (image-guided 4-step) first
  if (
    typeof body?.referenceImageBase64 === 'string' &&
    body.referenceImageBase64.length > 64 &&
    body.referenceImageBase64.length <= 5_500_000
  ) {
    try {
      const mime =
        body.referenceMimeType === 'image/png' || body.referenceMimeType === 'image/webp'
          ? body.referenceMimeType
          : 'image/jpeg';
      const bytes = base64ToUint8Array(body.referenceImageBase64);
      const form = new FormData();
      form.append('prompt', prompt);
      form.append('width', '768');
      form.append('height', '1024');
      if (seed !== undefined) form.append('seed', String(seed));
      form.append('input_image_0', new Blob([bytes], { type: mime }), 'reference.jpg');

      const serialized = new Response(form);
      const aiRes = await env.AI.run('@cf/black-forest-labs/flux-2-klein-4b', {
        multipart: {
          body: serialized.body,
          contentType: serialized.headers.get('content-type') || 'multipart/form-data',
        },
      });
      if (aiRes && typeof aiRes.image === 'string' && aiRes.image.length > 100) {
        return jsonResponse(
          { ok: true, model: 'FLUX.2-klein-4b (Cloudflare AI)', imageBase64: aiRes.image },
          200,
          reqOrigin,
          cfColo,
        );
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'flux2_klein_fallback',
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  // Primary ultra-fast FLUX.1-schnell inference on Cloudflare GPUs (zero data retention; accepts prompt & steps only)
  const aiRes = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', { prompt, steps });
  if (!aiRes || typeof aiRes.image !== 'string' || aiRes.image.length < 100) {
    return jsonResponse(
      { error: { code: 'cf_empty_image', message: 'Cloudflare Workers AI returned no image.' } },
      502,
      reqOrigin,
      cfColo,
    );
  }

  return jsonResponse(
    { ok: true, model: 'FLUX.1-schnell (Cloudflare AI)', imageBase64: aiRes.image },
    200,
    reqOrigin,
    cfColo,
  );
}

export default {
  async fetch(request, env) {
    const cfColo = request.cf?.colo || '';
    const reqOrigin = request.headers.get('origin') || undefined;

    try {
      const url = new URL(request.url);
      const pathname = url.pathname;
      const ua = request.headers.get('user-agent') || '';

      // 1. Edge WAF: block disallowed HTTP methods
      if (!ALLOWED_METHODS.has(request.method)) {
        return jsonResponse(
          { error: { code: 'method_not_allowed', message: 'Method not allowed.' } },
          405,
          reqOrigin,
          cfColo,
        );
      }

      // 2. Edge WAF: block vulnerability scanners & exploit probes before touching origin
      if (
        BLOCKED_UA_RE.test(ua) ||
        BLOCKED_PATH_RE.test(pathname) ||
        (url.search && BLOCKED_QUERY_RE.test(decodeURIComponent(url.search).slice(0, 2000)))
      ) {
        console.warn(
          JSON.stringify({
            event: 'waf_blocked',
            path: pathname,
            colo: cfColo,
            ip: request.headers.get('cf-connecting-ip') || 'unknown',
          }),
        );
        return jsonResponse(
          { error: { code: 'waf_blocked', message: 'Request blocked by Cloudflare Edge Shield.' } },
          403,
          reqOrigin,
          cfColo,
        );
      }

      // 3. Edge WAF: reject oversized bodies at the edge
      const contentLength = Number(request.headers.get('content-length') || '0');
      if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        return jsonResponse(
          { error: { code: 'body_too_large', message: 'Payload exceeds edge limit.' } },
          413,
          reqOrigin,
          cfColo,
        );
      }

      // 4. Preflight CORS handled directly at Cloudflare Edge (0ms origin latency)
      if (request.method === 'OPTIONS') {
        const headers = buildSecurityHeaders(reqOrigin, cfColo);
        return new Response(null, { status: 204, headers });
      }

      // 5. Edge health endpoint
      if (pathname === '/_edge/health' && request.method === 'GET') {
        return jsonResponse(
          {
            status: 'ok',
            edge: 'cloudflare-workers',
            colo: cfColo || 'unknown',
            country: request.cf?.country || 'unknown',
            wafActive: true,
            aiBound: Boolean(env.AI),
          },
          200,
          reqOrigin,
          cfColo,
        );
      }

      // 6. Authenticated internal Workers AI FLUX endpoint
      if (pathname === '/_cf-ai/flux' && request.method === 'POST') {
        return await handleWorkersAiFlux(request, env, reqOrigin, cfColo);
      }

      // 7. Stream /api/* requests through Cloudflare Edge Shield to Vercel Origin
      if (pathname.startsWith('/api/')) {
        const upstreamBase = (env.UPSTREAM_ORIGIN || 'https://sammi-fashion-tech.vercel.app').replace(
          /\/+$/,
          '',
        );
        const targetUrl = `${upstreamBase}${pathname}${url.search}`;

        const forwardHeaders = new Headers();
        const passthrough = [
          'content-type',
          'authorization',
          'origin',
          'accept',
          'x-render-key',
          'x-render-provider',
        ];
        for (const h of passthrough) {
          const val = request.headers.get(h);
          if (val) forwardHeaders.set(h, val);
        }
        const cfIp = request.headers.get('cf-connecting-ip');
        if (cfIp) forwardHeaders.set('cf-connecting-ip', cfIp);
        forwardHeaders.set('x-sammi-via', 'cloudflare-shield');

        const upstreamRes = await fetch(targetUrl, {
          method: request.method,
          headers: forwardHeaders,
          body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
          redirect: 'manual',
        });

        // Stream response body without buffering in memory
        const resHeaders = buildSecurityHeaders(reqOrigin, cfColo, {
          'Content-Type': upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8',
        });
        const retryAfter = upstreamRes.headers.get('retry-after');
        if (retryAfter) resHeaders.set('Retry-After', retryAfter);

        return new Response(upstreamRes.body, {
          status: upstreamRes.status,
          headers: resHeaders,
        });
      }

      return jsonResponse(
        { error: { code: 'not_found', message: 'Endpoint not found.' } },
        404,
        reqOrigin,
        cfColo,
      );
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'edge_error',
          error: err instanceof Error ? err.message : String(err),
          colo: cfColo,
        }),
      );
      return jsonResponse(
        { error: { code: 'edge_error', message: 'Edge shield error. Please retry.' } },
        502,
        reqOrigin,
        cfColo,
      );
    }
  },
};
