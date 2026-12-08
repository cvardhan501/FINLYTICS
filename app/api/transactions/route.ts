import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db/connect';
import { Transaction } from '@/models/Transaction';
import { getAuthenticatedUser } from '@/lib/auth/jwt';
import { transactionSchema } from '@/schemas';
import { syncAccountBalanceForTransaction } from '@/lib/finance/accountBalanceHelper';
import { isDuplicateKeyError } from '@/lib/finance/idempotency';

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = authUser.userId;
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');
    const category = searchParams.get('category');
    const search = searchParams.get('search');
    const account = searchParams.get('account');

    const db = await connectToDatabase();

    if (db) {
      const query: any = { userId };
      if (type && type !== 'all') query.type = type;
      if (category && category !== 'all') query.category = category;
      if (account && account !== 'all') query.account = account;
      if (search) {
        query.$or = [
          { description: { $regex: search, $options: 'i' } },
          { category: { $regex: search, $options: 'i' } },
          { notes: { $regex: search, $options: 'i' } },
        ];
      }

      const transactions = await Transaction.find(query).sort({ date: -1 }).lean();
      return NextResponse.json({ transactions });
    }

    return NextResponse.json({ transactions: [] });
  } catch (error: any) {
    console.error('Fetch transactions error:', error);
    return NextResponse.json({ error: 'Failed to fetch transactions' }, { status: 500 });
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
    const result = transactionSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ error: 'Validation failed', details: result.error.format() }, { status: 400 });
    }

    const txData = result.data;
    const db = await connectToDatabase();

    if (db) {
      if (txData.idempotencyKey) {
        const existingTx = await Transaction.findOne({
          userId,
          idempotencyKey: txData.idempotencyKey,
        }).lean();
        if (existingTx) {
          return NextResponse.json(
            {
              error: 'Duplicate transaction request ignored. This transaction was already recorded.',
              duplicate: true,
              transaction: existingTx,
            },
            { status: 409 }
          );
        }
      }

      let newTx;
      try {
        newTx = await Transaction.create({
          userId,
          ...txData,
          date: new Date(txData.date),
        });
      } catch (createErr) {
        if (isDuplicateKeyError(createErr) && txData.idempotencyKey) {
          const existingTx = await Transaction.findOne({
            userId,
            idempotencyKey: txData.idempotencyKey,
          }).lean();
          return NextResponse.json(
            {
              error: 'Duplicate transaction request ignored. This transaction was already recorded.',
              duplicate: true,
              transaction: existingTx,
            },
            { status: 409 }
          );
        }
        throw createErr;
      }

      try {
        const accountDoc = await syncAccountBalanceForTransaction(
          userId,
          txData.account,
          txData.amount,
          txData.type as 'income' | 'expense',
          1
        );
        if (accountDoc?._id) {
          newTx.accountId = accountDoc._id;
          await newTx.save();
        }
      } catch (balanceErr) {
        // Roll back created transaction if balance sync fails to avoid inconsistent records
        await Transaction.deleteOne({ _id: newTx._id, userId });
        throw balanceErr;
      }

      return NextResponse.json({ message: 'Transaction added successfully', transaction: newTx });
    }

    return NextResponse.json({ error: 'Database connection offline' }, { status: 503 });
  } catch (error: any) {
    console.error('Create transaction error:', error);
    return NextResponse.json({ error: 'Failed to add transaction' }, { status: 500 });
  }
}
