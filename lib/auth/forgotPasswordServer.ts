import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { User } from '@/models/User';
import { PasswordResetToken } from '@/models/PasswordResetToken';
import { generateRandomToken } from '@/lib/auth/passwords';
import { SendEmailResult, sendPasswordResetEmail } from '@/lib/email/gmail';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';
import { forgotPasswordSchema } from '@/schemas';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_IP = 10;
const MAX_REQUESTS_PER_EMAIL = 3;

export interface ForgotPasswordServerDeps {
  sendEmail?: (toEmail: string, resetToken: string) => Promise<SendEmailResult>;
}

export async function handleForgotPassword(
  req: NextRequest,
  deps?: ForgotPasswordServerDeps
): Promise<NextResponse> {
  try {
    const clientIp = getClientIp(req);
    const ipRate = checkRateLimit(`forgot-password:ip:${clientIp}`, {
      maxRequests: MAX_REQUESTS_PER_IP,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });

    if (!ipRate.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: 'RATE_LIMITED',
          error: 'Too many password reset requests. Please try again later.',
        },
        {
          status: 429,
          headers: { 'Retry-After': String(ipRate.retryAfterSeconds) },
        }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          code: 'INVALID_EMAIL',
          error: 'Please enter a valid email address.',
        },
        { status: 400 }
      );
    }

    const result = forgotPasswordSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          code: 'INVALID_EMAIL',
          error: 'Please enter a valid email address.',
        },
        { status: 400 }
      );
    }

    const normalizedEmail = result.data.email;

    const emailRate = checkRateLimit(`forgot-password:email:${normalizedEmail}`, {
      maxRequests: MAX_REQUESTS_PER_EMAIL,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });

    if (!emailRate.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: 'RATE_LIMITED',
          error: 'Too many password reset requests. Please try again later.',
        },
        {
          status: 429,
          headers: { 'Retry-After': String(emailRate.retryAfterSeconds) },
        }
      );
    }

    const db = await connectToDatabase();

    if (!db) {
      return NextResponse.json(
        {
          success: false,
          code: 'DB_UNAVAILABLE',
          error: 'Failed to send password reset email. Please try again later.',
        },
        { status: 503 }
      );
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          code: 'ACCOUNT_NOT_FOUND',
          error: 'Email not found. Please enter valid registered details.',
        },
        { status: 404 }
      );
    }

    // Invalidate prior unused reset tokens for user
    await PasswordResetToken.updateMany({ userId: user._id, used: false }, { used: true });

    // Generate secure random short-lived token (15 mins) and store only its SHA-256 hash
    const { rawToken, hashedToken } = generateRandomToken();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const tokenDoc = await PasswordResetToken.create({
      userId: user._id,
      tokenHash: hashedToken,
      expiresAt,
      used: false,
    });

    const sendEmail = deps?.sendEmail || sendPasswordResetEmail;
    const emailResult = await sendEmail(user.email, rawToken);

    if (!emailResult.success) {
      // Invalidate the newly created token so failed delivery leaves no active token
      await PasswordResetToken.updateOne({ _id: tokenDoc._id }, { used: true });

      const status =
        emailResult.code === 'MISSING_CONFIG' ||
        emailResult.code === 'OAUTH_TOKEN_INVALID' ||
        emailResult.code === 'OAUTH_CLIENT_ERROR'
          ? 503
          : 500;

      return NextResponse.json(
        {
          success: false,
          code: emailResult.code || 'EMAIL_SEND_FAILED',
          error: 'Failed to send password reset email. Please try again later.',
        },
        { status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        code: 'RESET_EMAIL_SENT',
        message: 'Password reset link sent successfully!',
      },
      { status: 200 }
    );
  } catch (error) {
    const safeMsg = error instanceof Error ? error.message : 'Unknown error';
    console.error('[FINLYTICS AUTH] Forgot password error:', safeMsg);
    return NextResponse.json(
      {
        success: false,
        code: 'INTERNAL_ERROR',
        error: 'Failed to send password reset email. Please try again later.',
      },
      { status: 500 }
    );
  }
}
