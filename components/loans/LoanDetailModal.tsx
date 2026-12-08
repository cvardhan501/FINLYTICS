'use client';

import React from 'react';
import {
  Calculator,
  CalendarClock,
  CreditCard,
  Download,
  FileCheck2,
  FileText,
  History,
  Printer,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency } from '@/lib/finance/calculations';
import { calculateLoanPayoffAtDate, toUtcDayMs } from '@/lib/finance/loanCalculations';
import { downloadPdfDocument } from '@/lib/pdf/loanShareClient';
import { LoanSummaryBreakdown } from './LoanSummaryBreakdown';
import type { LoanRecordDto } from './LoanFormModal';

interface LoanDetailModalProps {
  loan: LoanRecordDto | null;
  currency?: string;
  onClose: () => void;
  onRecordPayment: (loan: LoanRecordDto) => void;
  onExtendDueDate: (loan: LoanRecordDto) => void;
  onCalculateSettlement: (loan: LoanRecordDto) => void;
  onOpenStatement: (loan: LoanRecordDto) => void;
  onOpenPaymentReceipt: (loan: LoanRecordDto, paymentId: string) => void;
  onOpenSettlementReceipt: (loan: LoanRecordDto) => void;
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
  onOpenStatement,
  onOpenPaymentReceipt,
  onOpenSettlementReceipt,
  onDeleteLoan,
}: LoanDetailModalProps) {
  if (!loan) return null;

  const loanId = loan.id || loan._id || '';
  const isClosed = loan.status === 'paid' && Boolean(loan.settledAt);
  const isGiven = loan.type === 'given';
  const now = new Date();
  const payoffDate =
    isClosed && loan.settledAt
      ? new Date(loan.settledAt)
      : toUtcDayMs(now) < toUtcDayMs(loan.startDate)
        ? new Date(loan.startDate)
        : now;
  const summarySnapshot =
    loan.payoffTotalOutstanding !== undefined &&
    loan.payoffAccruedInterest !== undefined &&
    loan.payoffRemainingPrincipal !== undefined &&
    loan.payoffRemainingInterest !== undefined
      ? {
          originalPrincipal: loan.principal,
          principalPaid: loan.principalPaid,
          remainingPrincipal: loan.payoffRemainingPrincipal,
          accruedInterest: loan.payoffAccruedInterest,
          interestPaid: loan.interestPaid,
          remainingInterest: loan.payoffRemainingInterest,
          advanceInterestCredit: loan.payoffAdvanceInterestCredit ?? 0,
          totalPaid: loan.totalPaid,
          totalOutstanding: loan.payoffTotalOutstanding,
        }
      : (() => {
          const snap = calculateLoanPayoffAtDate(
            {
              ...loan,
              interestFrequency:
                loan.interestFrequency === 'legacy' ? undefined : loan.interestFrequency,
            },
            loan.payments || [],
            payoffDate
          );
          return {
            originalPrincipal: snap.originalPrincipal,
            principalPaid: snap.principalAlreadyReceived,
            remainingPrincipal: snap.remainingPrincipal,
            accruedInterest: snap.interestAccruedUntilSettlement,
            interestPaid: snap.interestAlreadyReceived,
            remainingInterest: snap.remainingInterest,
            advanceInterestCredit: snap.advanceInterestCredit,
            totalPaid: snap.totalAlreadyReceived,
            totalOutstanding: snap.totalSettlementAmount,
          };
        })();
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

        {/* Principal Summary, Interest Summary & Total Summary */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
            <span>
              Status:{' '}
              <strong
                className={
                  loan.isOverdue
                    ? 'text-red-600 dark:text-red-400'
                    : loan.isDueSoon
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#187A4E] dark:text-emerald-400'
                }
              >
                {loan.isOverdue
                  ? `${loan.overdueDays} day(s) overdue`
                  : loan.isDueSoon
                  ? 'Due Soon'
                  : isClosed
                  ? 'Settled & Closed'
                  : 'On Track'}
              </strong>
            </span>
            <span>
              Full Agreed Term Return:{' '}
              <strong className="text-gray-900 dark:text-white">
                {formatCurrency(
                  loan.principal + (loan.baselineTotalInterest ?? loan.totalInterestExpected),
                  currency
                )}
              </strong>
            </span>
          </div>

          <LoanSummaryBreakdown
            direction={loan.type}
            currency={currency}
            compact
            originalPrincipal={summarySnapshot.originalPrincipal}
            principalReceived={summarySnapshot.principalPaid}
            outstandingPrincipal={summarySnapshot.remainingPrincipal}
            totalInterestExpected={summarySnapshot.accruedInterest}
            interestReceived={summarySnapshot.interestPaid}
            outstandingInterest={summarySnapshot.remainingInterest}
            advanceInterestCredit={summarySnapshot.advanceInterestCredit}
            totalAmountReceived={summarySnapshot.totalPaid}
            totalOutstanding={summarySnapshot.totalOutstanding}
            scheduledTermInterest={loan.totalInterestExpected}
          />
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
        <div className="space-y-2">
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

          {/* Shareable Statement, PDF, Print & Final Settlement Receipt Actions */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenStatement(loan)}
              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-bold rounded-lg flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Complete Loan Statement</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenStatement(loan)}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 font-bold rounded-lg flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Preview Statement</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!loanId) return;
                downloadPdfDocument(
                  `/api/loans/${loanId}/statement?format=pdf`,
                  `Finalytics-Loan-Statement-${loanId.slice(-6).toUpperCase()}.pdf`
                ).catch(() => {
                  onOpenStatement(loan);
                });
              }}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 font-bold rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenStatement(loan)}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 font-bold rounded-lg flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            {isClosed && (
              <button
                type="button"
                onClick={() => onOpenSettlementReceipt(loan)}
                className="px-3 py-1.5 bg-[#187A4E] hover:bg-[#13633F] text-white font-bold rounded-lg flex items-center gap-1.5"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Share Final Settlement Receipt</span>
              </button>
            )}
          </div>
        </div>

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

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {typeof entry.outstandingAfter === 'number' && (
                      <div className="text-right">
                        <span className="text-[10px] text-gray-400 block">Outstanding After</span>
                        <span className="font-bold text-gray-900 dark:text-white">
                          {formatCurrency(entry.outstandingAfter, currency)}
                        </span>
                      </div>
                    )}
                    {(entry.type === 'payment_received' || entry.type === 'loan_settled') &&
                      entry.id && (
                        <button
                          type="button"
                          onClick={() => onOpenPaymentReceipt(loan, entry.id)}
                          className="px-2 py-1 text-[10px] font-bold text-[#187A4E] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 rounded-md flex items-center gap-1"
                          title="Preview & Share Individual Payment Receipt"
                        >
                          <Share2 className="w-3 h-3" />
                          <span>Share Receipt</span>
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
