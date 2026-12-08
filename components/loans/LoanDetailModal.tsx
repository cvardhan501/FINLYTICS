'use client';

import React from 'react';
import { Calculator, CalendarClock, CreditCard, History, Trash2, X } from 'lucide-react';
import { formatCurrency } from '@/lib/finance/calculations';
import type { LoanRecordDto } from './LoanFormModal';

interface LoanDetailModalProps {
  loan: LoanRecordDto | null;
  currency?: string;
  onClose: () => void;
  onRecordPayment: (loan: LoanRecordDto) => void;
  onExtendDueDate: (loan: LoanRecordDto) => void;
  onCalculateSettlement: (loan: LoanRecordDto) => void;
  onDeleteLoan: (loanId: string) => void;
}

function formatDate(d: string | Date): string {
  return new Date(d).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(d: string | Date): string {
  return new Date(d).toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LoanDetailModal({
  loan,
  currency = 'INR',
  onClose,
  onRecordPayment,
  onExtendDueDate,
  onCalculateSettlement,
  onDeleteLoan,
}: LoanDetailModalProps) {
  if (!loan) return null;

  const isGiven = loan.type === 'given';
  const freqLabel =
    loan.interestFrequency === 'none'
      ? 'Without Interest'
      : loan.interestFrequency === 'weekly'
      ? `${loan.interestRate}% / week`
      : loan.interestFrequency === 'monthly'
      ? `${loan.interestRate}% / month`
      : `${loan.interestRate}% p.a.`;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-xl text-xs max-h-[92vh] overflow-y-auto border border-gray-200 dark:border-slate-800">
        <div className="flex justify-between items-start border-b border-gray-100 dark:border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                {loan.personName}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#187A4E] dark:bg-emerald-950/60 dark:text-emerald-300">
                {loan.displayStatus}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {isGiven ? 'Money Given (Receivable)' : 'Money Borrowed (Payable)'} &bull; {freqLabel} &bull; {loan.durationValue} {loan.durationUnit}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDeleteLoan(loan.id || loan._id || '')}
              className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-lg"
              title="Delete Loan"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Normal Loan Summary (Agreed Schedule) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Normal Loan Summary (Agreed Schedule)
            </h4>
            <span className="text-[11px] text-gray-500">
              Full Expected Return:{' '}
              <strong className="text-gray-900 dark:text-white">
                {formatCurrency(
                  loan.principal + (loan.baselineTotalInterest ?? loan.totalInterestExpected),
                  currency
                )}
              </strong>
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-gray-50 dark:bg-slate-800 p-3.5 rounded-xl border border-gray-100 dark:border-slate-700">
            <div>
              <span className="text-[10px] text-gray-400 block uppercase">Original Principal</span>
              <span className="font-extrabold text-gray-900 dark:text-white">
                {formatCurrency(loan.principal, currency)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 block uppercase">
                {loan.settledAt ? 'Settled Interest' : 'Full Agreed Interest'}
              </span>
              <span className="font-extrabold text-gray-900 dark:text-white">
                {formatCurrency(loan.totalInterestExpected, currency)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 block uppercase">
                Principal {isGiven ? 'Received' : 'Paid'}
              </span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(loan.principalPaid, currency)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 block uppercase">
                Interest {isGiven ? 'Received' : 'Paid'}
              </span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(loan.interestPaid, currency)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 block uppercase">Remaining Principal</span>
              <span className="font-extrabold text-amber-600 dark:text-amber-400">
                {formatCurrency(loan.remainingPrincipal, currency)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 block uppercase">Remaining Interest</span>
              <span className="font-extrabold text-amber-600 dark:text-amber-400">
                {formatCurrency(loan.remainingInterest, currency)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 block uppercase">Remaining Total</span>
              <span className="font-extrabold text-red-600 dark:text-red-400">
                {formatCurrency(loan.remainingAmount, currency)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 block uppercase">
                {(loan.advanceInterestCreditToDate || 0) > 0 ? 'Advance Interest Credit' : 'Overdue Status'}
              </span>
              <span className="font-extrabold text-gray-900 dark:text-white">
                {(loan.advanceInterestCreditToDate || 0) > 0
                  ? formatCurrency(loan.advanceInterestCreditToDate || 0, currency)
                  : loan.isOverdue
                  ? `${loan.overdueDays} day(s) overdue`
                  : loan.isDueSoon
                  ? 'Due Soon'
                  : 'On Track'}
              </span>
            </div>
          </div>
        </div>

        {/* Dates Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl p-3">
          <div>
            <span className="text-gray-400 block">Money Given Date</span>
            <span className="font-bold text-gray-800 dark:text-slate-200">
              {formatDate(loan.startDate)}
            </span>
          </div>
          <div>
            <span className="text-gray-400 block">Original Due Date</span>
            <span className="font-bold text-gray-800 dark:text-slate-200">
              {formatDate(loan.originalDueDate)}
            </span>
          </div>
          <div>
            <span className="text-gray-400 block">
              {loan.settledAt ? 'Settled Date' : 'Current Due Date'}
            </span>
            <span className="font-bold text-gray-800 dark:text-slate-200">
              {loan.settledAt ? formatDate(loan.settledAt) : formatDate(loan.currentDueDate)}
            </span>
          </div>
          <div>
            <span className="text-gray-400 block">
              {loan.settledAt ? 'Settlement Paid' : 'Next Due Date'}
            </span>
            <span className="font-bold text-[#187A4E] dark:text-emerald-400">
              {loan.settledAt
                ? formatCurrency(loan.settlementAmount ?? loan.totalPaid, currency)
                : formatDate(loan.nextDueDate)}
            </span>
          </div>
        </div>

        {/* Action Bar */}
        {loan.status !== 'paid' && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onRecordPayment(loan)}
              className="px-3 py-2 bg-[#187A4E] hover:bg-[#13633F] text-white font-bold rounded-lg flex items-center gap-1.5"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Record Payment</span>
            </button>
            <button
              type="button"
              onClick={() => onCalculateSettlement(loan)}
              className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-[#187A4E] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold rounded-lg flex items-center gap-1.5"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Calculate Settlement Amount</span>
            </button>
            <button
              type="button"
              onClick={() => onExtendDueDate(loan)}
              className="px-3 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold rounded-lg flex items-center gap-1.5"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Extend Due Date</span>
            </button>
          </div>
        )}

        {/* Chronological Loan History */}
        <div className="space-y-2.5 pt-1">
          <h4 className="text-xs font-extrabold text-gray-900 dark:text-white flex items-center gap-1.5">
            <History className="w-4 h-4 text-[#187A4E]" />
            <span>Chronological Loan History ({loan.timeline?.length || 0})</span>
          </h4>

          {!loan.timeline || loan.timeline.length === 0 ? (
            <p className="text-gray-400 text-center py-4 italic">No activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-slate-800 border border-gray-100 dark:border-slate-800 rounded-xl overflow-hidden">
              {loan.timeline.map((entry) => (
                <div
                  key={entry.id}
                  className={`p-3 flex items-start justify-between gap-3 ${
                    entry.type === 'loan_settled' ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-gray-900 dark:text-white">{entry.title}</p>
                      {entry.type === 'loan_settled' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-[#187A4E] dark:bg-emerald-950 dark:text-emerald-300">
                          Final Settlement
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-600 dark:text-slate-300">
                      {entry.description}
                    </p>
                    {(typeof entry.principalPaid === 'number' ||
                      typeof entry.interestPaid === 'number' ||
                      typeof entry.accruedInterest === 'number' ||
                      typeof entry.remainingPrincipalAfter === 'number') && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                        {typeof entry.principalPaid === 'number' && (
                          <span className="px-1.5 py-0.5 bg-gray-100 dark:bg-slate-800 rounded">
                            Principal: {formatCurrency(entry.principalPaid, currency)}
                          </span>
                        )}
                        {typeof entry.interestPaid === 'number' && (
                          <span className="px-1.5 py-0.5 bg-gray-100 dark:bg-slate-800 rounded">
                            Interest: {formatCurrency(entry.interestPaid, currency)}
                          </span>
                        )}
                        {typeof entry.advanceInterest === 'number' && entry.advanceInterest > 0 && (
                          <span className="px-1.5 py-0.5 bg-emerald-50 text-[#187A4E] dark:bg-emerald-950/60 dark:text-emerald-300 rounded font-semibold">
                            Advance Interest: {formatCurrency(entry.advanceInterest, currency)}
                          </span>
                        )}
                        {typeof entry.accruedInterest === 'number' && (
                          <span className="px-1.5 py-0.5 bg-gray-100 dark:bg-slate-800 rounded">
                            Accrued Interest: {formatCurrency(entry.accruedInterest, currency)}
                          </span>
                        )}
                        {typeof entry.remainingPrincipalAfter === 'number' && (
                          <span className="px-1.5 py-0.5 bg-amber-50/70 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 rounded">
                            Rem. Principal: {formatCurrency(entry.remainingPrincipalAfter, currency)}
                          </span>
                        )}
                        {typeof entry.remainingInterestAfter === 'number' && (
                          <span className="px-1.5 py-0.5 bg-amber-50/70 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 rounded">
                            Rem. Interest: {formatCurrency(entry.remainingInterestAfter, currency)}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-[10px] text-gray-400">{formatDateTime(entry.recordedAt)}</p>
                  </div>

                  {typeof entry.outstandingAfter === 'number' && (
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-gray-400 block">Outstanding After</span>
                      <span className="font-bold text-gray-900 dark:text-white">
                        {formatCurrency(entry.outstandingAfter, currency)}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
