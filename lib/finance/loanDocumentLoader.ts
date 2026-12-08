import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { getAuthenticatedUser } from '@/lib/auth/jwt';
import { Loan, ILoan } from '@/models/Loan';
import { LoanPayment, ILoanPayment } from '@/models/LoanPayment';
import { Person } from '@/models/Person';
import { User } from '@/models/User';

export interface AuthorizedLoanContext {
  userId: string;
  currency: string;
  loan: ILoan;
  payments: ILoanPayment[];
  borrowerPhone: string;
}

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function buildPdfHttpResponse(pdfBytes: Uint8Array, filename: string): NextResponse {
  const safeName = sanitizeFilename(filename);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

export async function loadAuthorizedLoanContext(
  req: NextRequest,
  loanId: string
): Promise<
  | { ok: true; context: AuthorizedLoanContext }
  | { ok: false; response: NextResponse }
> {
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const db = await connectToDatabase();
  if (!db) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Database connection offline' }, { status: 503 }),
    };
  }

  if (!mongoose.Types.ObjectId.isValid(loanId)) {
    return { ok: false, response: NextResponse.json({ error: 'Loan not found' }, { status: 404 }) };
  }

  const loan = await Loan.findOne({ _id: loanId, userId: authUser.userId }).lean<ILoan>();
  if (!loan) {
    return { ok: false, response: NextResponse.json({ error: 'Loan not found' }, { status: 404 }) };
  }

  const [payments, userDoc, personDoc] = await Promise.all([
    LoanPayment.find({ loanId: loan._id, userId: authUser.userId })
      .sort({ paymentDate: 1, createdAt: 1 })
      .lean<ILoanPayment[]>(),
    User.findById(authUser.userId).select('currency').lean<{ currency?: string }>(),
    loan.personId
      ? Person.findOne({ _id: loan.personId, userId: authUser.userId })
          .select('phone')
          .lean<{ phone?: string }>()
      : Person.findOne({
          userId: authUser.userId,
          name: {
            $regex: `^${loan.personName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
            $options: 'i',
          },
        })
          .select('phone')
          .lean<{ phone?: string }>(),
  ]);

  const borrowerPhone = (loan.borrowerPhone || personDoc?.phone || '').trim();
  const currency = userDoc?.currency || authUser.currency || 'INR';

  return {
    ok: true,
    context: {
      userId: authUser.userId,
      currency,
      loan,
      payments,
      borrowerPhone,
    },
  };
}
