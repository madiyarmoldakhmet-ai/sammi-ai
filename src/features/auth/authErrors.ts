export interface AuthErrorLike {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

const GENERIC = 'Something went wrong. Please try again.';

/** Maps Supabase Auth errors to safe, friendly messages. Raw provider text is never shown. */
export function describeAuthError(err: AuthErrorLike): string {
  switch (err.code) {
    case 'invalid_credentials':
      return 'Incorrect email or password.';
    case 'email_not_confirmed':
      return 'Confirm your email first. Check your inbox for the confirmation link.';
    // Deliberately vague: do not reveal whether an email is already registered.
    case 'user_already_exists':
    case 'email_exists':
      return 'We could not create that account. If you already have one, sign in or reset your password.';
    case 'weak_password':
      return 'Choose a stronger password.';
    case 'same_password':
      return 'Choose a password different from your current one.';
    case 'signup_disabled':
    case 'email_provider_disabled':
      return 'Sign-ups are currently disabled.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Too many attempts. Wait a few minutes and try again.';
    case 'session_not_found':
    case 'session_expired':
    case 'refresh_token_not_found':
    case 'bad_jwt':
      return 'Your session has expired. Sign in again.';
    default:
      break;
  }
  if (err.status === 429) return 'Too many attempts. Wait a few minutes and try again.';
  if (err.name === 'AuthRetryableFetchError' || err.status === 0) {
    return 'Could not reach the server. Check your connection.';
  }
  return GENERIC;
}
