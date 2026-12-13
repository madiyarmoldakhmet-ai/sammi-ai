import http from 'node:http';
import {
  CreateChatRequestSchema,
  readGeminiConfig,
  runGeminiCreateChat,
} from '../api/_lib/geminiProvider.ts';

/**
 * Lightweight standalone Node HTTP server for Railway / Docker / Render hosting.
 * Serves the exact same /api/ai/chat Gemini multimodal endpoint as Vercel Functions.
 * Run with: node --experimental-strip-types server/index.mjs
 */
const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN?.trim() || '*';

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 8_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('body_too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('invalid_json'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const cfg = readGeminiConfig();

  if (url.pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, {
      status: 'ok',
      provider: 'gemini',
      geminiConfigured: cfg !== null,
      time: new Date().toISOString(),
    });
  }

  if (url.pathname === '/api/ai/chat' && req.method === 'GET') {
    return sendJson(res, 200, {
      provider: 'gemini',
      configured: cfg !== null,
      model: cfg?.model ?? 'gemini-3.5-flash-lite',
      supportsVision: true,
    });
  }

  if (url.pathname === '/api/ai/chat' && req.method === 'POST') {
    if (!cfg) {
      return sendJson(res, 503, {
        error: {
          code: 'gemini_not_configured',
          message: 'GEMINI_API_KEY не задан на сервере.',
        },
      });
    }
    try {
      const raw = await readBody(req);
      const parsed = CreateChatRequestSchema.safeParse(raw);
      if (!parsed.success) {
        return sendJson(res, 400, {
          error: { code: 'invalid_body', message: 'Некорректные данные запроса.' },
        });
      }
      const result = await runGeminiCreateChat(parsed.data, cfg);
      return sendJson(res, 200, { provider: 'gemini', model: cfg.model, ...result });
    } catch (err) {
      return sendJson(res, 502, {
        error: {
          code: 'gemini_error',
          message: err instanceof Error ? err.message : 'Ошибка Gemini API',
        },
      });
    }
  }

  sendJson(res, 404, { error: { code: 'not_found', message: 'Route not found.' } });
});

server.listen(PORT, () => {
  console.log(`SAMMI Gemini API server listening on :${PORT} (configured=${readGeminiConfig() !== null})`);
});
