import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { User } from '@/models/User';
import { PasswordResetToken } from '@/models/PasswordResetToken';
import { hashToken, hashPassword } from '@/lib/auth/passwords';
import { resetPasswordSchema } from '@/schemas';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = resetPasswordSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ error: 'Invalid password or token format' }, { status: 400 });
    }

    const { token, newPassword } = result.data;
    const db = await connectToDatabase();

    if (!db) {
      return NextResponse.json({ message: 'Password reset successfully (mock mode).' });
    }

    const hashedToken = hashToken(token);
    const tokenDoc = await PasswordResetToken.findOneAndUpdate(
      {
        tokenHash: hashedToken,
        used: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { returnDocument: 'before' }
    );

    if (!tokenDoc) {
      return NextResponse.json(
        { error: 'Invalid or expired password reset token. Please request a new link.' },
        { status: 400 }
      );
    }

    const user = await User.findById(tokenDoc.userId);
    if (!user) {
      return NextResponse.json({ error: 'User account not found' }, { status: 404 });
    }

    // Update password using existing bcrypt hashing implementation
    user.passwordHash = await hashPassword(newPassword);
    await user.save();

    // Ensure any other unused reset tokens for this user are also invalidated
    await PasswordResetToken.updateMany({ userId: user._id, used: false }, { used: true });

    return NextResponse.json({ message: 'Password reset successfully. You can now log in with your new password.' });
  } catch (error) {
    const safeMsg = error instanceof Error ? error.message : 'Unknown error';
    console.error('Reset password error:', safeMsg);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
