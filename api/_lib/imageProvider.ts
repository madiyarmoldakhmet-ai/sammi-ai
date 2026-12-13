import { ApiError } from './errors.js';

export interface GeneratedImage {
  bytes: Uint8Array;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
}

/** Image generation behind an adapter, like AiProvider for text. Add another provider by implementing this interface. */
export interface ImageProvider {
  readonly name: string;
  readonly model: string;
  generate(input: { prompt: string }): Promise<GeneratedImage>;
}

export interface OpenAiImageConfig {
  apiKey: string;
  model: string;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Detects the real image type from the first bytes. Never trusts the provider's label. */
export function sniffImage(bytes: Uint8Array): GeneratedImage['mime'] | null {
  if (bytes.length > 12 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length > 12 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  const riff = String.fromCharCode(...bytes.slice(0, 4)), webp = String.fromCharCode(...bytes.slice(8, 12));
  if (bytes.length > 12 && riff === 'RIFF' && webp === 'WEBP') return 'image/webp';
  return null;
}

function errorCode(body: unknown): string {
  const e = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined;
  const code = typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : '';
}

/**
 * OpenAI Images API (gpt-image family) adapter. The key stays on the server and is never logged or returned.
 * Only the status code and the provider's error code are logged: never the prompt, never the response body.
 */
export function openAiImageProvider(cfg: OpenAiImageConfig, fetchImpl: typeof fetch = fetch, timeoutMs = 55_000): ImageProvider {
  return {
    name: 'openai',
    model: cfg.model,
    async generate({ prompt }) {
      if (!cfg.model.startsWith('gpt-image')) {
        console.error('IMAGE_MODEL is not a gpt-image model');
        throw new ApiError(500, 'server_misconfigured', 'The server is not configured correctly.');
      }
      let res: Response;
      try {
        res = await fetchImpl('https://api.openai.com/v1/images/generations', {
          method: 'POST',
          headers: { Authorization: `Bearer ${cfg.apiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model: cfg.model, prompt, n: 1, size: '1024x1024', quality: 'medium', output_format: 'jpeg', output_compression: 85 }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        console.error('Image provider unreachable:', err instanceof Error ? err.name : 'unknown');
        throw new ApiError(504, 'ai_unavailable', 'The image service did not respond in time. Try again.');
      }
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const code = errorCode(body);
        console.error('Image provider error:', res.status, code || 'no-code');
        if (code === 'moderation_blocked' || code === 'content_policy_violation') {
          throw new ApiError(422, 'ai_content_blocked', 'The image service declined this description. Try describing the garment differently.');
        }
        if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') {
          throw new ApiError(503, 'ai_quota_exhausted', 'The image service has no remaining quota. The administrator needs to check billing.');
        }
        if (res.status === 429 || res.status === 529) throw new ApiError(503, 'ai_busy', 'The image service is busy. Try again in a moment.');
        if (res.status === 401 || res.status === 403) throw new ApiError(502, 'ai_provider_auth', 'The image service rejected the server\'s access. The administrator needs to check the image API key and account access.');
        throw new ApiError(502, 'ai_provider_error', 'The image service returned an error.');
      }
      const data = typeof body === 'object' && body !== null ? (body as { data?: unknown }).data : undefined;
      const first = Array.isArray(data) ? (data[0] as { b64_json?: unknown } | undefined) : undefined;
      const b64 = typeof first?.b64_json === 'string' ? first.b64_json : '';
      if (b64 === '') throw new ApiError(502, 'ai_bad_output', 'The image service returned no image. Try again.');
      const bytes = new Uint8Array(Buffer.from(b64, 'base64'));
      const mime = sniffImage(bytes);
      if (!mime || bytes.length > MAX_IMAGE_BYTES) throw new ApiError(502, 'ai_bad_output', 'The image service returned an unusable image. Try again.');
      return { bytes, mime };
    },
  };
}
