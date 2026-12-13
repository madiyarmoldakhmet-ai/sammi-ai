import type { VercelResponse } from '@vercel/node';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Sends a uniform error body. Unknown errors are logged server-side and never leaked. */
export function sendError(res: VercelResponse, err: unknown): void {
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  console.error('Unhandled API error:', err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Something went wrong on our side.' } });
}
