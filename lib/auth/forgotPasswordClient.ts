export type ForgotPasswordStatus = 'idle' | 'loading' | 'success' | 'error';

export type ForgotPasswordErrorType = 'validation' | 'rate_limit' | 'server' | 'network';

export interface ForgotPasswordRequestOutcome {
  status: 'success' | 'error';
  message: string;
  canRetry: boolean;
  httpStatus?: number;
  errorType?: ForgotPasswordErrorType;
}

export const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'If an account exists with this email address, you will receive a password reset link shortly.';

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export async function submitForgotPasswordRequest(
  email: string,
  fetchImpl: FetchLike = fetch
): Promise<ForgotPasswordRequestOutcome> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    return {
      status: 'error',
      message: 'Please enter a valid email address.',
      canRetry: true,
      errorType: 'validation',
    };
  }

  let res: Response;
  try {
    res = await fetchImpl('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: trimmedEmail }),
    });
  } catch {
    return {
      status: 'error',
      message: 'Network error. Unable to reach the server. Please check your connection and try again.',
      canRetry: true,
      errorType: 'network',
    };
  }

  const data = (await res.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    error?: string;
  } | null;

  if (res.status === 200 && res.ok && data?.success === true) {
    return {
      status: 'success',
      message:
        typeof data.message === 'string' && data.message.trim().length > 0
          ? data.message
          : GENERIC_FORGOT_PASSWORD_MESSAGE,
      canRetry: false,
      httpStatus: res.status,
    };
  }

  if (res.status === 429) {
    return {
      status: 'error',
      message:
        data?.error ||
        'Too many password reset requests. Please wait a few minutes and try again.',
      canRetry: true,
      httpStatus: res.status,
      errorType: 'rate_limit',
    };
  }

  if (res.status >= 500) {
    return {
      status: 'error',
      message:
        data?.error ||
        'Server error while sending the password reset email. Please try again.',
      canRetry: true,
      httpStatus: res.status,
      errorType: 'server',
    };
  }

  return {
    status: 'error',
    message: data?.error || 'Failed to send password reset email. Please try again.',
    canRetry: true,
    httpStatus: res.status,
    errorType: 'validation',
  };
}
