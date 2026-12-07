import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { User } from '@/models/User';
import { PasswordResetToken } from '@/models/PasswordResetToken';
import { generateRandomToken } from '@/lib/auth/passwords';
import { sendPasswordResetEmail } from '@/lib/email/gmail';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';
import { forgotPasswordSchema } from '@/schemas';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_IP = 10;
const MAX_REQUESTS_PER_EMAIL = 3;

const GENERIC_SUCCESS_RESPONSE = {
  success: true,
  message:
    'If an account exists with this email address, you will receive a password reset link shortly.',
};

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const ipRate = checkRateLimit(`forgot-password:ip:${clientIp}`, {
      maxRequests: MAX_REQUESTS_PER_IP,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });

    if (!ipRate.allowed) {
      return NextResponse.json(
        { error: 'Too many password reset requests. Please try again later.' },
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
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const result = forgotPasswordSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ error: 'Please enter a valid email address' }, { status: 400 });
    }

    const normalizedEmail = result.data.email.trim().toLowerCase();

    const emailRate = checkRateLimit(`forgot-password:email:${normalizedEmail}`, {
      maxRequests: MAX_REQUESTS_PER_EMAIL,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });

    if (!emailRate.allowed) {
      return NextResponse.json(
        { error: 'Too many password reset requests. Please try again later.' },
        {
          status: 429,
          headers: { 'Retry-After': String(emailRate.retryAfterSeconds) },
        }
      );
    }

    const db = await connectToDatabase();

    if (!db) {
      return NextResponse.json(
        { error: 'Database connection error. Please try again later.' },
        { status: 503 }
      );
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      // Return identical public response to prevent email enumeration; do not send email
      return NextResponse.json(GENERIC_SUCCESS_RESPONSE, { status: 200 });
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

    // Send email via Gmail API using OAuth2
    const emailResult = await sendPasswordResetEmail(user.email, rawToken);

    if (!emailResult.success) {
      // Invalidate the newly created token so failed delivery leaves no active token
      await PasswordResetToken.updateOne({ _id: tokenDoc._id }, { used: true });
      return NextResponse.json(
        { error: emailResult.message || 'Failed to send password reset email.' },
        { status: 500 }
      );
    }

    return NextResponse.json(GENERIC_SUCCESS_RESPONSE, { status: 200 });
  } catch (error) {
    const safeMsg = error instanceof Error ? error.message : 'Unknown error';
    console.error('Forgot password error:', safeMsg);
    return NextResponse.json(
      { error: 'Internal server error. Failed to process request.' },
      { status: 500 }
    );
  }
}
