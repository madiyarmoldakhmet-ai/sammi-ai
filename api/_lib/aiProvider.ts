import { ApiError } from './errors.js';

export interface AiProvider {
  complete(input: { system: string; user: string; maxTokens: number }): Promise<string>;
}

export interface AnthropicConfig {
  apiKey: string;
  model: string;
}

/** Anthropic Messages API adapter. The API key stays on the server and is never logged or returned. */
export function anthropicProvider(cfg: AnthropicConfig, fetchImpl: typeof fetch = fetch, timeoutMs = 25_000): AiProvider {
  return {
    async complete({ system, user, maxTokens }) {
      let res: Response;
      try {
        res = await fetchImpl('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({ model: cfg.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        console.error('AI provider unreachable:', err instanceof Error ? err.name : 'unknown');
        throw new ApiError(504, 'ai_unavailable', 'The AI service did not respond in time. Try again.');
      }
      if (!res.ok) {
        console.error('AI provider error status:', res.status);
        if (res.status === 429 || res.status === 529) throw new ApiError(503, 'ai_busy', 'The AI service is busy. Try again in a moment.');
        throw new ApiError(502, 'ai_provider_error', 'The AI service returned an error.');
      }
      const body: unknown = await res.json().catch(() => null);
      const content = typeof body === 'object' && body !== null ? (body as { content?: unknown }).content : undefined;
      const text = Array.isArray(content)
        ? content.map((b) => (typeof b === 'object' && b !== null && (b as { type?: unknown }).type === 'text' ? String((b as { text?: unknown }).text ?? '') : '')).join('')
        : '';
      if (text === '') throw new ApiError(502, 'ai_bad_output', 'The AI returned an empty answer. Try again.');
      return text;
    },
  };
}
