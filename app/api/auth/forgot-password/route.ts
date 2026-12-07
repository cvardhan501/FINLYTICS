import { NextRequest } from 'next/server';
import { handleForgotPassword } from '@/lib/auth/forgotPasswordServer';

export async function POST(req: NextRequest) {
  return handleForgotPassword(req);
}
