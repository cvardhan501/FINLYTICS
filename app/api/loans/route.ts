import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { Loan } from '@/models/Loan';
import { LoanPayment } from '@/models/LoanPayment';
import { getAuthenticatedUser } from '@/lib/auth/jwt';
import { loanSchema } from '@/schemas';
import {
  addDurationToDate,
  calculateLoanScheduleAndBalances,
  computeInitialNextDueDate,
  convertDurationToMonthsApprox,
  roundMoney,
} from '@/lib/finance/loanCalculations';
import { isDuplicateKeyError } from '@/lib/finance/idempotency';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = authUser.userId;
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');
    const status = searchParams.get('status');

    const db = await connectToDatabase();

    if (db) {
      const query: Record<string, unknown> = { userId };
      if (type && type !== 'all') query.type = type;

      const loansList = await Loan.find(query).sort({ createdAt: -1, dueDate: 1 }).lean();
      const loanIds = loansList.map((l) => l._id);
      const allPayments = await LoanPayment.find({
        loanId: { $in: loanIds },
        userId,
      })
        .sort({ paymentDate: -1, createdAt: -1 })
        .lean();

      const paymentsByLoanId = new Map<string, typeof allPayments>();
      for (const p of allPayments) {
        const key = p.loanId.toString();
        const existing = paymentsByLoanId.get(key) || [];
        existing.push(p);
        paymentsByLoanId.set(key, existing);
      }

      const now = new Date();

      const populatedLoans = loansList.map((l) => {
        const loanPayments = paymentsByLoanId.get(l._id.toString()) || [];
        const computed = calculateLoanScheduleAndBalances(l, loanPayments, now);

        return {
          ...l,
          id: l._id.toString(),
          status: computed.status,
          displayStatus: computed.displayStatus,
          isOverdue: computed.isOverdue,
          isDueSoon: computed.isDueSoon,
          overdueDays: computed.overdueDays,
          interestFrequency: computed.interestFrequency,
          durationValue: computed.durationValue,
          durationUnit: computed.durationUnit,
          totalPeriods: computed.totalPeriods,
          expectedCompletionDate: computed.expectedCompletionDate,
          originalDueDate: computed.originalDueDate,
          currentDueDate: computed.currentDueDate,
          nextDueDate: computed.nextDueDate,
          settledAt: computed.settledAt,
          settlementAmount: computed.settlementAmount,
          settlementInterestAccrued: computed.settlementInterestAccrued,
          overpaymentCredit: computed.overpaymentCredit,
          originalTotalPeriods: computed.originalTotalPeriods,
          extendedPeriods: computed.extendedPeriods,
          initialInterestPerPeriod: computed.initialInterestPerPeriod,
          interestPerPeriodAtCurrentPrincipal: computed.interestPerPeriodAtCurrentPrincipal,
          totalInterest: computed.totalInterestExpected,
          baselineTotalInterest: computed.baselineTotalInterest,
          totalInterestExpected: computed.totalInterestExpected,
          interestAccruedToDate: computed.interestAccruedToDate,
          advanceInterestCreditToDate: computed.advanceInterestCreditToDate,
          totalAmountDue: computed.totalExpectedRepayment,
          totalExpectedRepayment: computed.totalExpectedRepayment,
          principalPaid: computed.principalPaid,
          interestPaid: computed.interestPaid,
          totalPaid: computed.totalPaid,
          remainingPrincipal: computed.remainingPrincipal,
          remainingInterest: computed.remainingInterest,
          remainingAmount: computed.remainingAmount,
          extensionsCount: computed.extensionsCount,
          hasExtensions: computed.hasExtensions,
          timeline: computed.timeline,
          payments: loanPayments.map((p) => ({
            ...p,
            id: p._id.toString(),
          })),
        };
      });

      const filteredLoans =
        status && status !== 'all'
          ? populatedLoans.filter((l) =>
              status === 'due_soon' ? l.isDueSoon : l.status === status
            )
          : populatedLoans;

      // Given Summary Math
      const givenLoans = populatedLoans.filter((l) => l.type === 'given');
      const totalGivenPrincipal = roundMoney(givenLoans.reduce((acc, l) => acc + l.principal, 0));
      const totalGivenPaid = roundMoney(givenLoans.reduce((acc, l) => acc + l.totalPaid, 0));
      const totalGivenPrincipalPaid = roundMoney(givenLoans.reduce((acc, l) => acc + l.principalPaid, 0));
      const totalGivenInterestPaid = roundMoney(givenLoans.reduce((acc, l) => acc + l.interestPaid, 0));
      const totalGivenRemainingPrincipal = roundMoney(
        givenLoans.reduce((acc, l) => acc + l.remainingPrincipal, 0)
      );
      const totalGivenRemainingInterest = roundMoney(
        givenLoans.reduce((acc, l) => acc + l.remainingInterest, 0)
      );
      const totalGivenRemaining = roundMoney(
        givenLoans.reduce((acc, l) => acc + l.remainingAmount, 0)
      );
      const interestToReceive = roundMoney(
        givenLoans.reduce((acc, l) => acc + l.totalInterestExpected, 0)
      );

      // Borrowed Summary Math
      const borrowedLoans = populatedLoans.filter((l) => l.type === 'borrowed');
      const totalBorrowedPrincipal = roundMoney(
        borrowedLoans.reduce((acc, l) => acc + l.principal, 0)
      );
      const totalBorrowedPaid = roundMoney(borrowedLoans.reduce((acc, l) => acc + l.totalPaid, 0));
      const totalBorrowedRemaining = roundMoney(
        borrowedLoans.reduce((acc, l) => acc + l.remainingAmount, 0)
      );
      const interestToPay = roundMoney(
        borrowedLoans.reduce((acc, l) => acc + l.totalInterestExpected, 0)
      );

      return NextResponse.json(
        {
          loans: filteredLoans,
          summary: {
            totalGiven: totalGivenPrincipal,
            totalGivenPaid,
            totalGivenPrincipalPaid,
            totalGivenInterestPaid,
            totalGivenRemainingPrincipal,
            totalGivenRemainingInterest,
            totalGivenRemaining,
            interestToReceive,
            totalBorrowed: totalBorrowedPrincipal,
            totalBorrowedPaid,
            totalBorrowedRemaining,
            interestToPay,
            netPosition: roundMoney(totalGivenRemaining - totalBorrowedRemaining),
            activeLoansCount: populatedLoans.filter((l) => l.status !== 'paid').length,
            settledLoansCount: populatedLoans.filter((l) => l.status === 'paid').length,
            overdueLoansCount: populatedLoans.filter((l) => l.status === 'overdue').length,
            dueSoonLoansCount: populatedLoans.filter((l) => l.isDueSoon).length,
          },
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json({
      loans: [],
      summary: {
        totalGiven: 0,
        totalGivenPaid: 0,
        totalGivenPrincipalPaid: 0,
        totalGivenInterestPaid: 0,
        totalGivenRemainingPrincipal: 0,
        totalGivenRemainingInterest: 0,
        totalGivenRemaining: 0,
        interestToReceive: 0,
        totalBorrowed: 0,
        totalBorrowedPaid: 0,
        totalBorrowedRemaining: 0,
        interestToPay: 0,
        netPosition: 0,
        activeLoansCount: 0,
        settledLoansCount: 0,
        overdueLoansCount: 0,
        dueSoonLoansCount: 0,
      },
    });
  } catch (error) {
    console.error('Fetch loans error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to fetch loans' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = authUser.userId;
    const body = await req.json();
    const result = loanSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: result.error.format() },
        { status: 400 }
      );
    }

    const loanData = result.data;
    const db = await connectToDatabase();

    if (!db) {
      return NextResponse.json({ error: 'Database connection offline' }, { status: 503 });
    }

    if (loanData.idempotencyKey) {
      const existing = await Loan.findOne({
        userId,
        idempotencyKey: loanData.idempotencyKey,
      }).lean();
      if (existing) {
        return NextResponse.json(
          {
            error: 'Duplicate request ignored. This loan record has already been created.',
            duplicate: true,
            loan: existing,
          },
          { status: 409 }
        );
      }
    }

    const startDate = new Date(loanData.startDate);
    const durationUnit = loanData.durationUnit || 'months';
    const durationValue =
      loanData.durationValue || loanData.durationMonths || 1;
    const interestFrequency =
      loanData.interestFrequency ||
      (loanData.interestRate > 0 ? 'monthly' : 'none');
    const normalizedRate =
      interestFrequency === 'none' ? 0 : roundMoney(loanData.interestRate || 0);

    const expectedCompletionDate = loanData.expectedCompletionDate
      ? new Date(loanData.expectedCompletionDate)
      : addDurationToDate(startDate, durationValue, durationUnit);

    const dueDate = loanData.dueDate
      ? new Date(loanData.dueDate)
      : expectedCompletionDate;

    const nextDueDate = loanData.nextDueDate
      ? new Date(loanData.nextDueDate)
      : computeInitialNextDueDate(startDate, dueDate, interestFrequency);

    const durationMonths =
      loanData.durationMonths ||
      Math.max(0.1, convertDurationToMonthsApprox(durationValue, durationUnit));

    const freqText =
      interestFrequency === 'none'
        ? 'Without Interest'
        : `${normalizedRate}% ${interestFrequency}`;

    try {
      const newLoan = await Loan.create({
        userId,
        personName: loanData.personName,
        type: loanData.type,
        principal: roundMoney(loanData.principal),
        interestRate: normalizedRate,
        interestType: loanData.interestType || 'simple',
        interestFrequency,
        compoundingFrequency: loanData.compoundingFrequency || 'annual',
        durationValue,
        durationUnit,
        durationMonths,
        startDate,
        dueDate,
        originalDueDate: dueDate,
        originalExpectedCompletionDate: expectedCompletionDate,
        expectedCompletionDate,
        nextDueDate,
        notes: loanData.notes || '',
        ...(loanData.idempotencyKey ? { idempotencyKey: loanData.idempotencyKey } : {}),
        activityHistory: [
          {
            type: 'loan_created',
            title: loanData.type === 'given' ? 'Money Given Recorded' : 'Money Borrowed Recorded',
            description: `${loanData.type === 'given' ? 'Lent' : 'Borrowed'} ₹${roundMoney(loanData.principal).toLocaleString('en-IN')} (${freqText}, ${durationValue} ${durationUnit})`,
            recordedAt: new Date(),
            amount: roundMoney(loanData.principal),
          },
        ],
      });

      const computed = calculateLoanScheduleAndBalances(newLoan.toObject(), [], new Date());

      return NextResponse.json({
        message: 'Loan created successfully',
        loan: {
          ...newLoan.toObject(),
          id: newLoan._id.toString(),
          totalInterest: computed.totalInterestExpected,
          totalAmountDue: computed.totalExpectedRepayment,
          payments: [],
          ...computed,
        },
      });
    } catch (createErr) {
      if (isDuplicateKeyError(createErr) && loanData.idempotencyKey) {
        const existing = await Loan.findOne({
          userId,
          idempotencyKey: loanData.idempotencyKey,
        }).lean();
        return NextResponse.json(
          {
            error: 'Duplicate request ignored. This loan record has already been created.',
            duplicate: true,
            loan: existing,
          },
          { status: 409 }
        );
      }
      throw createErr;
    }
  } catch (error) {
    console.error('Create loan error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to create loan' }, { status: 500 });
  }
}
