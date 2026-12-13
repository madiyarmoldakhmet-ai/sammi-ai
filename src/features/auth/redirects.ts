const AUTH_PATHS = ['/login', '/signup', '/forgot-password', '/reset-password'];

/**
 * Validates a post-login `next` target. Only same-origin absolute paths are allowed,
 * which prevents open redirects (`//evil.com`, `https://evil.com`, `/\evil.com`, `javascript:`).
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/account'): string {
  if (!raw || raw.length > 512) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  const path = raw.split(/[?#]/)[0] ?? '';
  if (AUTH_PATHS.includes(path)) return fallback;
  return raw;
}
