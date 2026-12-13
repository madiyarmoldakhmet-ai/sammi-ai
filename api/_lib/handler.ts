import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ApiError, sendError } from './errors.js';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Handler = (req: VercelRequest, res: VercelResponse) => Promise<void>;

/** Wraps a route: enforces allowed methods and converts thrown errors to a uniform response. */
export function route(methods: Method[], handler: Handler) {
  return async (req: VercelRequest, res: VercelResponse): Promise<void> => {
    try {
      if (!methods.includes(req.method as Method)) {
        res.setHeader('Allow', methods.join(', '));
        throw new ApiError(405, 'method_not_allowed', 'Method not allowed.');
      }
      await handler(req, res);
    } catch (err) {
      sendError(res, err);
    }
  };
}
