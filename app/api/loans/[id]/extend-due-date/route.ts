import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { Loan } from '@/models/Loan';
import { LoanPayment } from '@/models/LoanPayment';
import { getAuthenticatedUser } from '@/lib/auth/jwt';
import { extendDueDateSchema } from '@/schemas';
import { calculateLoanScheduleAndBalances, toUtcDayMs } from '@/lib/finance/loanCalculations';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const result = extendDueDateSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues[0]?.message || 'Invalid due date extension details' },
        { status: 400 }
      );
    }

    const { newDueDate, reason } = result.data;
    const parsedNewDueDate = new Date(newDueDate);
    if (Number.isNaN(parsedNewDueDate.getTime())) {
      return NextResponse.json({ error: 'Please select a valid due date.' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection offline' }, { status: 503 });
    }

    const loan = await Loan.findOne({ _id: id, userId: authUser.userId });
    if (!loan) {
      return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
    }

    const payments = await LoanPayment.find({
      loanId: loan._id,
      userId: authUser.userId,
    }).lean();

    const preCalc = calculateLoanScheduleAndBalances(loan.toObject(), payments, new Date());
    if (preCalc.status === 'paid') {
      return NextResponse.json(
        { error: 'Cannot extend due date on a fully settled loan.' },
        { status: 400 }
      );
    }

    const previousDueDate = new Date(loan.dueDate);
    if (parsedNewDueDate.getTime() <= previousDueDate.getTime()) {
      return NextResponse.json(
        { error: 'New due date must be later than the current due date.' },
        { status: 400 }
      );
    }

    // Preserve originalDueDate and originalExpectedCompletionDate permanently
    if (!loan.originalDueDate) {
      loan.originalDueDate = previousDueDate;
    }
    const previousExpectedCompletion = new Date(
      loan.expectedCompletionDate || preCalc.expectedCompletionDate || previousDueDate
    );
    if (!loan.originalExpectedCompletionDate) {
      loan.originalExpectedCompletionDate = previousExpectedCompletion;
    }

    const additionalDays = Math.max(
      0,
      Math.round((toUtcDayMs(parsedNewDueDate) - toUtcDayMs(previousDueDate)) / 86_400_000)
    );
    const extensionTimestamp = new Date();
    loan.dueDateExtensions = [
      ...(loan.dueDateExtensions || []),
      {
        previousDueDate,
        newDueDate: parsedNewDueDate,
        extendedAt: extensionTimestamp,
        additionalDays,
        reason: reason || '',
      },
    ];

    loan.dueDate = parsedNewDueDate;
    loan.nextDueDate = parsedNewDueDate;
    if (parsedNewDueDate.getTime() > previousExpectedCompletion.getTime()) {
      loan.expectedCompletionDate = parsedNewDueDate;
    }

    // Recalculate updated expected interest & balances through the newly extended due date
    const postCalc = calculateLoanScheduleAndBalances(loan.toObject(), payments, new Date());

    loan.activityHistory = [
      ...(loan.activityHistory || []),
      {
        type: 'due_date_extended',
        title: 'Due Date Extended',
        description: `Extended from ${previousDueDate.toLocaleDateString('en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })} to ${parsedNewDueDate.toLocaleDateString('en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })} (+${additionalDays} day${additionalDays === 1 ? '' : 's'}) — Updated Expected Interest: ₹${postCalc.totalInterestExpected.toLocaleString('en-IN')}${reason ? ` — Reason: ${reason}` : ''}`,
        recordedAt: extensionTimestamp,
      },
    ];

    if (loan.status !== 'overdue') {
      loan.status = postCalc.status;
    }

    await loan.save();

    return NextResponse.json({
      message: 'Due date extended successfully',
      loan: {
        ...loan.toObject(),
        id: loan._id.toString(),
        ...postCalc,
      },
    });
  } catch (error) {
    console.error('Extend due date error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to extend due date' }, { status: 500 });
  }
}
