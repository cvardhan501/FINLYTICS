import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { Person } from '@/models/Person';
import { Loan } from '@/models/Loan';
import { LoanPayment } from '@/models/LoanPayment';
import { getAuthenticatedUser } from '@/lib/auth/jwt';
import { calculateLoanScheduleAndBalances, roundMoney } from '@/lib/finance/loanCalculations';

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await connectToDatabase();

    if (db) {
      const [dbPeople, loans, payments] = await Promise.all([
        Person.find({ userId: authUser.userId }).lean(),
        Loan.find({ userId: authUser.userId }).lean(),
        LoanPayment.find({ userId: authUser.userId }).lean(),
      ]);

      const paymentsByLoan = new Map<string, typeof payments>();
      for (const p of payments) {
        const key = p.loanId.toString();
        const arr = paymentsByLoan.get(key) || [];
        arr.push(p);
        paymentsByLoan.set(key, arr);
      }

      const peopleMap: Record<
        string,
        {
          id: string;
          name: string;
          phone?: string;
          gave: number;
          received: number;
          remainingGave: number;
          borrowed: number;
          paid: number;
          remainingBorrowed: number;
          givenCount: number;
          borrowedCount: number;
          netBalance: number;
          isSettled: boolean;
        }
      > = {};

      dbPeople.forEach((p) => {
        peopleMap[p.name.toLowerCase()] = {
          id: p._id.toString(),
          name: p.name,
          phone: p.phone,
          gave: 0,
          received: 0,
          remainingGave: 0,
          borrowed: 0,
          paid: 0,
          remainingBorrowed: 0,
          givenCount: 0,
          borrowedCount: 0,
          netBalance: 0,
          isSettled: true,
        };
      });

      const now = new Date();
      loans.forEach((l) => {
        const key = l.personName.toLowerCase();
        if (!peopleMap[key]) {
          peopleMap[key] = {
            id: 'p_' + key,
            name: l.personName,
            gave: 0,
            received: 0,
            remainingGave: 0,
            borrowed: 0,
            paid: 0,
            remainingBorrowed: 0,
            givenCount: 0,
            borrowedCount: 0,
            netBalance: 0,
            isSettled: true,
          };
        }

        const loanPayments = paymentsByLoan.get(l._id.toString()) || [];
        const calc = calculateLoanScheduleAndBalances(l, loanPayments, now);
        const item = peopleMap[key];

        if (l.type === 'given') {
          item.givenCount += 1;
          item.gave = roundMoney(item.gave + l.principal);
          item.received = roundMoney(item.received + calc.totalPaid);
          item.remainingGave = roundMoney(item.remainingGave + calc.remainingAmount);
        } else {
          item.borrowedCount += 1;
          item.borrowed = roundMoney(item.borrowed + l.principal);
          item.paid = roundMoney(item.paid + calc.totalPaid);
          item.remainingBorrowed = roundMoney(item.remainingBorrowed + calc.remainingAmount);
        }

        item.netBalance = roundMoney(item.remainingGave - item.remainingBorrowed);
        item.isSettled = item.remainingGave <= 0.01 && item.remainingBorrowed <= 0.01;
      });

      const list = Object.values(peopleMap);
      return NextResponse.json({ people: list });
    }

    return NextResponse.json({ people: [] });
  } catch (error) {
    console.error('Fetch people error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to fetch people relationships' }, { status: 500 });
  }
}
