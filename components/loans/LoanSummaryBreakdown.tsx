'use client';

import React from 'react';
import { AnimatedMoney } from '@/components/common/AnimatedMoney';
import { formatCurrency } from '@/lib/finance/calculations';

interface LoanSummaryBreakdownProps {
  direction: 'given' | 'borrowed';
  currency?: string;
  originalPrincipal: number;
  principalReceived: number;
  outstandingPrincipal: number;
  totalInterestExpected: number;
  interestReceived: number;
  outstandingInterest: number;
  advanceInterestCredit?: number;
  totalAmountReceived: number;
  totalOutstanding: number;
  scheduledTermInterest?: number;
  animated?: boolean;
  compact?: boolean;
}

export function LoanSummaryBreakdown({
  direction,
  currency = 'INR',
  originalPrincipal,
  principalReceived,
  outstandingPrincipal,
  totalInterestExpected,
  interestReceived,
  outstandingInterest,
  advanceInterestCredit = 0,
  totalAmountReceived,
  totalOutstanding,
  scheduledTermInterest,
  animated = false,
  compact = false,
}: LoanSummaryBreakdownProps) {
  const isGiven = direction === 'given';
  const showScheduledHint =
    typeof scheduledTermInterest === 'number' &&
    Math.abs(scheduledTermInterest - totalInterestExpected) > 0.05;

  const renderAmount = (val: number) =>
    animated ? (
      <AnimatedMoney value={val} currency={currency} />
    ) : (
      formatCurrency(val, currency)
    );

  const cardPad = compact ? 'p-2.5 sm:p-3' : 'p-3.5';
  const valueSize = compact ? 'text-sm sm:text-base' : 'text-base';

  return (
    <div className="space-y-3">
      {/* Two-Column Responsive Grid for Principal Summary & Interest Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* 1. PRINCIPAL SUMMARY */}
        <section
          aria-label="Principal Summary"
          className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-2.5 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-2">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-gray-800 dark:text-slate-200">
              Principal Summary
            </h4>
            <span className="text-[10px] font-semibold text-gray-400 dark:text-slate-500">
              {isGiven ? 'Disbursed Capital' : 'Borrowed Capital'}
            </span>
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 gap-2">
            <div
              className={`bg-gray-50 dark:bg-slate-800/70 border border-gray-200/80 dark:border-slate-700/80 rounded-lg ${cardPad}`}
            >
              <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-400 block leading-snug">
                {isGiven ? 'Original Amount Given' : 'Original Amount Borrowed'}
              </span>
              <p className={`${valueSize} font-extrabold text-gray-900 dark:text-white mt-1 tabular-nums`}>
                {renderAmount(originalPrincipal)}
              </p>
            </div>

            <div
              className={`bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/60 rounded-lg ${cardPad}`}
            >
              <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-400 block leading-snug">
                {isGiven ? 'Principal Received' : 'Principal Paid'}
              </span>
              <p
                className={`${valueSize} font-extrabold text-[#187A4E] dark:text-emerald-400 mt-1 tabular-nums`}
              >
                {renderAmount(principalReceived)}
              </p>
            </div>

            <div
              className={`min-[360px]:col-span-2 sm:col-span-1 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/60 rounded-lg ${cardPad}`}
            >
              <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-400 block leading-snug">
                Outstanding Principal
              </span>
              <p
                className={`${valueSize} font-extrabold text-amber-700 dark:text-amber-400 mt-1 tabular-nums`}
              >
                {renderAmount(outstandingPrincipal)}
              </p>
            </div>
          </div>
        </section>

        {/* 2. INTEREST SUMMARY */}
        <section
          aria-label="Interest Summary"
          className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-2.5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-gray-100 dark:border-slate-800 pb-2">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-gray-800 dark:text-slate-200">
              Interest Summary
            </h4>
            {showScheduledHint ? (
              <span className="text-[10px] font-medium text-gray-500 dark:text-slate-400 truncate">
                Full Term: {formatCurrency(scheduledTermInterest || 0, currency)}
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-gray-400 dark:text-slate-500">
                Accrued to Date
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 gap-2">
            <div
              className={`bg-gray-50 dark:bg-slate-800/70 border border-gray-200/80 dark:border-slate-700/80 rounded-lg ${cardPad}`}
            >
              <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-400 block leading-snug">
                Total Interest Expected
              </span>
              <p className={`${valueSize} font-extrabold text-gray-900 dark:text-white mt-1 tabular-nums`}>
                {renderAmount(totalInterestExpected)}
              </p>
            </div>

            <div
              className={`bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/60 rounded-lg ${cardPad}`}
            >
              <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-400 block leading-snug">
                {isGiven ? 'Interest Received' : 'Interest Paid'}
              </span>
              <p
                className={`${valueSize} font-extrabold text-[#187A4E] dark:text-emerald-400 mt-1 tabular-nums`}
              >
                {renderAmount(interestReceived)}
              </p>
            </div>

            <div
              className={`min-[360px]:col-span-2 sm:col-span-1 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/60 rounded-lg ${cardPad}`}
            >
              <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-400 block leading-snug">
                Outstanding Interest
              </span>
              <p
                className={`${valueSize} font-extrabold text-amber-700 dark:text-amber-400 mt-1 tabular-nums`}
              >
                {renderAmount(Math.max(0, outstandingInterest))}
              </p>
              {advanceInterestCredit > 0 && (
                <span className="inline-block mt-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                  Advance credit: {formatCurrency(advanceInterestCredit, currency)}
                </span>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* 3. TOTAL SUMMARY */}
      <section
        aria-label="Total Summary"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        <div
          className={`bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/70 rounded-xl ${cardPad} flex items-center justify-between gap-3`}
        >
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#187A4E] dark:text-emerald-400 block">
              Total Summary
            </span>
            <span className="text-xs font-bold text-gray-800 dark:text-slate-200">
              {isGiven ? 'Total Amount Received' : 'Total Amount Paid'}
            </span>
            <span className="block text-[10px] text-gray-500 dark:text-slate-400">
              Principal + Interest {isGiven ? 'Received' : 'Paid'}
            </span>
          </div>
          <p className="text-base sm:text-lg font-extrabold text-[#187A4E] dark:text-emerald-400 tabular-nums shrink-0">
            {renderAmount(totalAmountReceived)}
          </p>
        </div>

        <div
          className={`bg-red-50/55 dark:bg-red-950/25 border border-red-200/80 dark:border-red-900/60 rounded-xl ${cardPad} flex items-center justify-between gap-3`}
        >
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-700 dark:text-red-400 block">
              Total Summary
            </span>
            <span className="text-xs font-bold text-gray-800 dark:text-slate-200">
              Total Outstanding
            </span>
            <span className="block text-[10px] text-gray-500 dark:text-slate-400">
              {advanceInterestCredit > 0
                ? 'Outstanding P + I − Advance Credit'
                : 'Outstanding Principal + Interest'}
            </span>
          </div>
          <p className="text-base sm:text-lg font-extrabold text-red-700 dark:text-red-400 tabular-nums shrink-0">
            {renderAmount(Math.max(0, totalOutstanding))}
          </p>
        </div>
      </section>
    </div>
  );
}
