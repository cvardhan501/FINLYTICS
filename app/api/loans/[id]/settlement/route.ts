import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { Loan } from '@/models/Loan';
import { LoanPayment } from '@/models/LoanPayment';
import { getAuthenticatedUser } from '@/lib/auth/jwt';
import { loanSettlementSchema } from '@/schemas';
import {
  calculateLoanPayoffAtDate,
  calculateLoanScheduleAndBalances,
  roundMoney,
  toUtcDayMs,
} from '@/lib/finance/loanCalculations';
import { isDuplicateKeyError } from '@/lib/finance/idempotency';

function parseSettlementDateParam(dateParam: string | null): Date {
  if (!dateParam) {
    const todayIso = new Date().toISOString().split('T')[0];
    return new Date(`${todayIso}T00:00:00.000Z`);
  }
  const normalized =
    /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? `${dateParam}T00:00:00.000Z` : dateParam;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid settlement date format.');
  }
  return parsed;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection offline' }, { status: 503 });
    }

    const loan = await Loan.findOne({ _id: id, userId: authUser.userId }).lean();
    if (!loan) {
      return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
    }

    let settlementDate: Date;
    try {
      const { searchParams } = new URL(req.url);
      settlementDate = parseSettlementDateParam(searchParams.get('date'));
    } catch (dateErr) {
      return NextResponse.json(
        { error: dateErr instanceof Error ? dateErr.message : 'Invalid settlement date.' },
        { status: 400 }
      );
    }

    const existingPayments = await LoanPayment.find({
      loanId: loan._id,
      userId: authUser.userId,
    })
      .sort({ paymentDate: 1, createdAt: 1 })
      .lean();

    try {
      const breakdown = calculateLoanPayoffAtDate(loan, existingPayments, settlementDate);
      return NextResponse.json({ settlement: breakdown });
    } catch (calcErr) {
      return NextResponse.json(
        {
          error:
            calcErr instanceof Error
              ? calcErr.message
              : 'Failed to calculate settlement amount.',
        },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error('Calculate settlement error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to calculate settlement amount' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = loanSettlementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid settlement payment details', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { settlementDate: rawDate, amountReceived, paymentMethod, notes, idempotencyKey } =
      parsed.data;

    let parsedSettlementDate: Date;
    try {
      parsedSettlementDate =
        rawDate instanceof Date
          ? rawDate
          : parseSettlementDateParam(typeof rawDate === 'string' ? rawDate : null);
    } catch (dateErr) {
      return NextResponse.json(
        { error: dateErr instanceof Error ? dateErr.message : 'Invalid settlement date.' },
        { status: 400 }
      );
    }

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
            error: 'Duplicate settlement request ignored. This payment has already been recorded.',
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

    if (loan.status === 'paid' || loan.settledAt) {
      return NextResponse.json(
        { error: 'This loan is already fully paid.' },
        { status: 400 }
      );
    }

    const existingPayments = await LoanPayment.find({
      loanId: loan._id,
      userId: authUser.userId,
    })
      .sort({ paymentDate: 1, createdAt: 1 })
      .lean();

    if (toUtcDayMs(parsedSettlementDate) < toUtcDayMs(loan.startDate)) {
      return NextResponse.json(
        { error: 'Settlement date cannot be before the loan start date.' },
        { status: 400 }
      );
    }

    for (const prev of existingPayments) {
      if (toUtcDayMs(parsedSettlementDate) < toUtcDayMs(prev.paymentDate)) {
        return NextResponse.json(
          { error: 'Settlement date cannot be before a previously recorded repayment date.' },
          { status: 400 }
        );
      }
    }

    // Server-side authoritative payoff computation
    const payoff = calculateLoanPayoffAtDate(loan.toObject(), existingPayments, parsedSettlementDate);

    if (payoff.isAlreadyPaid) {
      return NextResponse.json(
        { error: 'This loan is already fully paid.' },
        { status: 400 }
      );
    }

    const roundedAmount = roundMoney(amountReceived);
    if (roundedAmount <= 0 && payoff.totalSettlementAmount > 0.01) {
      return NextResponse.json(
        { error: 'Please enter a settlement amount greater than 0.' },
        { status: 400 }
      );
    }

    const isFullSettlement = roundedAmount >= payoff.totalSettlementAmount - 0.01;
    const interestPaid = roundMoney(Math.min(roundedAmount, payoff.remainingInterest));
    const cashAfterInterest = roundMoney(Math.max(0, roundedAmount - interestPaid));
    const principalPaid = roundMoney(Math.min(cashAfterInterest, payoff.remainingPrincipal));
    const extraOverpaymentNow = roundMoney(Math.max(0, roundedAmount - payoff.totalSettlementAmount));
    const totalOverpaymentCredit = roundMoney(payoff.overpaymentCredit + extraOverpaymentNow);
    const transactionRef = idempotencyKey || `SET_${crypto.randomUUID()}`;

    let newPayment;
    try {
      newPayment = await LoanPayment.create({
        userId: authUser.userId,
        loanId: loan._id,
        amount: roundedAmount,
        principalPaid,
        interestPaid,
        interestDueAtPayment: payoff.remainingInterest,
        advanceInterestCredit: roundMoney(payoff.advanceInterestCredit + extraOverpaymentNow),
        allocationType: isFullSettlement ? 'settlement' : 'auto',
        isSettlement: true,
        settlementDate: parsedSettlementDate,
        accruedInterestAtPayment: payoff.interestAccruedUntilSettlement,
        paymentDate: parsedSettlementDate,
        paymentMethod: paymentMethod || 'UPI',
        transactionRef,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        notes:
          notes?.trim() ||
          (isFullSettlement
            ? `Early/final settlement after ${payoff.elapsedDays} day(s)`
            : `Partial settlement payment on day ${payoff.elapsedDays}`),
      });
    } catch (createErr) {
      if (isDuplicateKeyError(createErr) && idempotencyKey) {
        const existingPayment = await LoanPayment.findOne({
          userId: authUser.userId,
          idempotencyKey,
        }).lean();
        return NextResponse.json(
          {
            error: 'Duplicate settlement request ignored. This payment has already been recorded.',
            duplicate: true,
            payment: existingPayment,
          },
          { status: 409 }
        );
      }
      throw createErr;
    }

    if (isFullSettlement) {
      loan.settledAt = parsedSettlementDate;
      loan.settlementAmount = roundedAmount;
      loan.settlementInterestAccrued = payoff.interestAccruedUntilSettlement;
      loan.overpaymentCredit = totalOverpaymentCredit;
    }

    const allPaymentsNow = [...existingPayments, newPayment.toObject()];
    const postCalc = calculateLoanScheduleAndBalances(loan.toObject(), allPaymentsNow, new Date());

    newPayment.outstandingAfter = isFullSettlement ? 0 : postCalc.remainingAmount;
    await newPayment.save();

    loan.status = isFullSettlement ? 'paid' : postCalc.status;
    loan.activityHistory = [
      ...(loan.activityHistory || []),
      {
        type: isFullSettlement ? 'loan_settled' : 'payment_received',
        title: isFullSettlement ? 'Final Settlement Completed' : 'Partial Settlement Recorded',
        description: `${paymentMethod || 'UPI'} settlement payment of ₹${roundedAmount.toLocaleString('en-IN')} (Principal: ₹${principalPaid.toLocaleString('en-IN')}, Interest: ₹${interestPaid.toLocaleString('en-IN')}, Accrued Interest: ₹${payoff.interestAccruedUntilSettlement.toLocaleString('en-IN')}${
          totalOverpaymentCredit > 0
            ? `, Overpayment Credit: ₹${totalOverpaymentCredit.toLocaleString('en-IN')}`
            : ''
        })`,
        recordedAt: parsedSettlementDate,
        amount: roundedAmount,
        principalPaid,
        interestPaid,
        outstandingAfter: newPayment.outstandingAfter,
      },
    ];

    await loan.save();

    return NextResponse.json({
      message: isFullSettlement
        ? totalOverpaymentCredit > 0
          ? `Loan settled & marked Fully Paid with ₹${totalOverpaymentCredit.toLocaleString('en-IN')} overpayment credit!`
          : 'Loan settled and marked Fully Paid!'
        : 'Partial settlement payment recorded. Loan remains active.',
      isFullSettlement,
      settledAt: loan.settledAt ? loan.settledAt.toISOString() : undefined,
      overpaymentCredit: totalOverpaymentCredit,
      payoff,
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
      nextDueDate: postCalc.nextDueDate,
    });
  } catch (error) {
    console.error('Record settlement error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to record settlement payment' }, { status: 500 });
  }
}
