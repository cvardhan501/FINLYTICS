import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { Loan } from '@/models/Loan';
import { LoanPayment } from '@/models/LoanPayment';
import { getAuthenticatedUser } from '@/lib/auth/jwt';
import { loanPaymentSchema } from '@/schemas';
import {
  addDurationToDate,
  calculateLoanPayoffAtDate,
  calculateLoanScheduleAndBalances,
  roundMoney,
  toUtcDayMs,
} from '@/lib/finance/loanCalculations';
import { isDuplicateKeyError } from '@/lib/finance/idempotency';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const result = loanPaymentSchema.safeParse({ ...body, loanId: id });

    if (!result.success) {
      return NextResponse.json(
        { error: 'Invalid repayment details', details: result.error.format() },
        { status: 400 }
      );
    }

    const {
      amount,
      paymentDate,
      paymentMethod,
      allocationType,
      principalPaid: requestedPrincipalPaid,
      interestPaid: requestedInterestPaid,
      notes,
      idempotencyKey,
    } = result.data;

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection offline' }, { status: 503 });
    }

    if (idempotencyKey) {
      const existingPayment = await LoanPayment.findOne({
        userId: authUser.userId,
        idempotencyKey,
      }).lean();
      if (existingPayment) {
        return NextResponse.json(
          {
            error: 'Duplicate payment request ignored. This payment has already been recorded.',
            duplicate: true,
            payment: existingPayment,
          },
          { status: 409 }
        );
      }
    }

    const loan = await Loan.findOne({ _id: id, userId: authUser.userId });
    if (!loan) {
      return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
    }

    const existingPayments = await LoanPayment.find({
      loanId: loan._id,
      userId: authUser.userId,
    }).lean();

    const preCalc = calculateLoanScheduleAndBalances(loan.toObject(), existingPayments, new Date());

    if (preCalc.remainingAmount <= 0.01) {
      return NextResponse.json(
        { error: 'This loan is already fully paid.' },
        { status: 400 }
      );
    }

    const roundedAmount = roundMoney(amount);

    // Resolve and validate payment allocation
    let principalPaid = 0;
    let interestPaid = 0;

    if (allocationType === 'interest_only' || allocationType === 'advance_interest') {
      if (preCalc.interestFrequency === 'none') {
        return NextResponse.json(
          { error: 'This is a zero-interest loan. Please record a principal repayment instead.' },
          { status: 400 }
        );
      }
      // Always allow full interest & advance interest payments without discarding excess
      interestPaid = roundedAmount;
      principalPaid = 0;
    } else if (allocationType === 'principal_only') {
      if (roundedAmount > preCalc.remainingPrincipal + 0.01) {
        return NextResponse.json(
          {
            error: `Principal-only payment cannot exceed remaining principal of ₹${preCalc.remainingPrincipal.toLocaleString('en-IN')}.`,
          },
          { status: 400 }
        );
      }
      principalPaid = roundMoney(Math.min(roundedAmount, preCalc.remainingPrincipal));
      interestPaid = 0;
    } else if (allocationType === 'custom') {
      const pPart = roundMoney(requestedPrincipalPaid ?? 0);
      const iPart = roundMoney(requestedInterestPaid ?? 0);

      if (pPart < 0 || iPart < 0) {
        return NextResponse.json(
          { error: 'Principal and interest allocations must be non-negative.' },
          { status: 400 }
        );
      }

      if (Math.abs(roundMoney(pPart + iPart) - roundedAmount) > 0.01) {
        return NextResponse.json(
          { error: 'Principal allocation plus interest allocation must equal the total payment amount.' },
          { status: 400 }
        );
      }

      if (pPart > preCalc.remainingPrincipal + 0.01) {
        return NextResponse.json(
          {
            error: `Principal allocation cannot exceed remaining principal of ₹${preCalc.remainingPrincipal.toLocaleString('en-IN')}.`,
          },
          { status: 400 }
        );
      }

      principalPaid = Math.min(pPart, preCalc.remainingPrincipal);
      interestPaid = iPart;
    } else {
      // 'full' or 'auto': satisfy remaining interest first, then apply remainder to principal
      if (roundedAmount > preCalc.remainingAmount + 0.01) {
        return NextResponse.json(
          {
            error: `Payment amount cannot exceed the remaining outstanding balance of ₹${preCalc.remainingAmount.toLocaleString('en-IN')}.`,
          },
          { status: 400 }
        );
      }
      interestPaid = roundMoney(Math.min(roundedAmount, preCalc.remainingInterest));
      principalPaid = roundMoney(
        Math.min(Math.max(0, roundedAmount - interestPaid), preCalc.remainingPrincipal)
      );
    }

    const parsedPaymentDate = new Date(paymentDate);
    let interestDueAtPayment = preCalc.remainingInterest;
    if (toUtcDayMs(parsedPaymentDate) >= toUtcDayMs(loan.startDate)) {
      const snap = calculateLoanPayoffAtDate(loan.toObject(), existingPayments, parsedPaymentDate);
      interestDueAtPayment = snap.remainingInterest;
    }
    const advanceInterestCredit = roundMoney(Math.max(0, interestPaid - interestDueAtPayment));
    const transactionRef = idempotencyKey || `PAY_${crypto.randomUUID()}`;

    // Create LoanPayment with DB-level unique idempotency protection
    let newPayment;
    try {
      newPayment = await LoanPayment.create({
        userId: authUser.userId,
        loanId: id,
        amount: roundedAmount,
        principalPaid,
        interestPaid,
        interestDueAtPayment,
        advanceInterestCredit,
        allocationType,
        paymentDate: parsedPaymentDate,
        paymentMethod: paymentMethod || 'UPI',
        transactionRef,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        notes: notes || '',
      });
    } catch (createErr) {
      if (isDuplicateKeyError(createErr) && idempotencyKey) {
        const existingPayment = await LoanPayment.findOne({
          userId: authUser.userId,
          idempotencyKey,
        }).lean();
        return NextResponse.json(
          {
            error: 'Duplicate payment request ignored. This payment has already been recorded.',
            duplicate: true,
            payment: existingPayment,
          },
          { status: 409 }
        );
      }
      throw createErr;
    }

    const allPaymentsNow = [...existingPayments, newPayment.toObject()];
    const postCalc = calculateLoanScheduleAndBalances(loan.toObject(), allPaymentsNow, new Date());

    newPayment.outstandingAfter = postCalc.remainingAmount;
    await newPayment.save();

    // Do not auto-close a loan solely from an interest-only/advance-interest payment while principal remains open
    if (
      (allocationType === 'interest_only' || allocationType === 'advance_interest') &&
      postCalc.remainingPrincipal > 0.01
    ) {
      loan.status = postCalc.status === 'paid' ? 'partially_paid' : postCalc.status;
    } else {
      loan.status = postCalc.status;
    }
    if (postCalc.overpaymentCredit > 0) {
      loan.overpaymentCredit = postCalc.overpaymentCredit;
    }

    // Advance nextDueDate by 1 period if loan is still open, paid on/past current nextDueDate, and within completion date
    if (postCalc.status !== 'paid' && loan.interestFrequency && loan.interestFrequency !== 'none') {
      const currentNext = new Date(loan.nextDueDate || loan.dueDate);
      if (parsedPaymentDate.getTime() >= currentNext.getTime()) {
        const unit = loan.interestFrequency === 'weekly' ? 'weeks' : 'months';
        const candidateNext = addDurationToDate(currentNext, 1, unit);
        const endLimit = new Date(postCalc.expectedCompletionDate);
        loan.nextDueDate =
          candidateNext.getTime() < endLimit.getTime() ? candidateNext : endLimit;
      }
    }

    loan.activityHistory = [
      ...(loan.activityHistory || []),
      {
        type: 'payment_received',
        title: loan.type === 'given' ? 'Payment Received' : 'Payment Made',
        description: `${paymentMethod || 'UPI'} payment of ₹${roundedAmount.toLocaleString('en-IN')} (Principal: ₹${principalPaid.toLocaleString('en-IN')}, Interest: ₹${interestPaid.toLocaleString('en-IN')})`,
        recordedAt: new Date(),
        amount: roundedAmount,
        principalPaid,
        interestPaid,
        outstandingAfter: postCalc.remainingAmount,
      },
    ];

    await loan.save();

    return NextResponse.json({
      message: 'Payment recorded successfully',
      payment: newPayment,
      paidAmount: postCalc.totalPaid,
      principalPaid: postCalc.principalPaid,
      interestPaid: postCalc.interestPaid,
      remainingPrincipal: postCalc.remainingPrincipal,
      remainingInterest: postCalc.remainingInterest,
      remainingAmount: postCalc.remainingAmount,
      totalInterestExpected: postCalc.totalInterestExpected,
      status: postCalc.status,
      displayStatus: postCalc.displayStatus,
    });
  } catch (error) {
    console.error('Repayment error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to record repayment' }, { status: 500 });
  }
}
