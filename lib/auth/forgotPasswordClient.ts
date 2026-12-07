export type ForgotPasswordStatus = 'idle' | 'loading' | 'success' | 'error';

export type ForgotPasswordErrorType =
  | 'validation'
  | 'not_found'
  | 'rate_limit'
  | 'server'
  | 'network';

export interface ForgotPasswordRequestOutcome {
  status: 'success' | 'error';
  message: string;
  canRetry: boolean;
  httpStatus?: number;
  errorType?: ForgotPasswordErrorType;
}

export const VALIDATION_ERROR_MESSAGE = 'Please enter a valid email address.';
export const EMAIL_NOT_FOUND_MESSAGE = 'Email not found. Please enter valid registered details.';
export const RESET_EMAIL_SENT_MESSAGE = 'Password reset link sent successfully!';
export const SEND_EMAIL_FAILED_MESSAGE = 'Failed to send password reset email. Please try again later.';

const CLIENT_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export function validateAndNormalizeEmail(rawEmail: string):
  | { valid: true; email: string }
  | { valid: false; error: string } {
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized || !CLIENT_EMAIL_PATTERN.test(normalized)) {
    return {
      valid: false,
      error: VALIDATION_ERROR_MESSAGE,
    };
  }
  return {
    valid: true,
    email: normalized,
  };
}

export async function submitForgotPasswordRequest(
  rawEmail: string,
  fetchImpl: FetchLike = fetch
): Promise<ForgotPasswordRequestOutcome> {
  const validated = validateAndNormalizeEmail(rawEmail);
  if (!validated.valid) {
    return {
      status: 'error',
      message: validated.error,
      canRetry: true,
      errorType: 'validation',
    };
  }

  let res: Response;
  try {
    res = await fetchImpl('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: validated.email }),
    });
  } catch {
    return {
      status: 'error',
      message: SEND_EMAIL_FAILED_MESSAGE,
      canRetry: true,
      errorType: 'network',
    };
  }

  const data = (await res.json().catch(() => null)) as {
    success?: boolean;
    code?: string;
    message?: string;
    error?: string;
  } | null;

  if (res.status === 200 && res.ok && data?.success === true) {
    return {
      status: 'success',
      message:
        typeof data.message === 'string' && data.message.trim().length > 0
          ? data.message
          : RESET_EMAIL_SENT_MESSAGE,
      canRetry: false,
      httpStatus: res.status,
    };
  }

  if (res.status === 404 || data?.code === 'ACCOUNT_NOT_FOUND') {
    return {
      status: 'error',
      message: data?.error || EMAIL_NOT_FOUND_MESSAGE,
      canRetry: true,
      httpStatus: res.status,
      errorType: 'not_found',
    };
  }

  if (res.status === 400 || data?.code === 'INVALID_EMAIL') {
    return {
      status: 'error',
      message: data?.error || VALIDATION_ERROR_MESSAGE,
      canRetry: true,
      httpStatus: res.status,
      errorType: 'validation',
    };
  }

  if (res.status === 429) {
    return {
      status: 'error',
      message:
        data?.error ||
        'Too many password reset requests. Please try again later.',
      canRetry: true,
      httpStatus: res.status,
      errorType: 'rate_limit',
    };
  }

  return {
    status: 'error',
    message: data?.error || SEND_EMAIL_FAILED_MESSAGE,
    canRetry: true,
    httpStatus: res.status,
    errorType: 'server',
  };
}
