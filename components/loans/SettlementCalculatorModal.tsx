'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  FileCheck2,
  FileText,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { formatCurrency } from '@/lib/finance/calculations';
import { LoanSettlementBreakdown, roundMoney, toUtcDayMs } from '@/lib/finance/loanCalculations';
import type { LoanRecordDto } from './LoanFormModal';

interface SettlementCalculatorModalProps {
  loan: LoanRecordDto | null;
  currency?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onShareSettlementReceipt?: (loan: LoanRecordDto) => void;
  onOpenStatement?: (loan: LoanRecordDto) => void;
}

function createSettlementRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `settle_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function formatDate(d: string | Date): string {
  return new Date(d).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function SettlementCalculatorModal(props: SettlementCalculatorModalProps) {
  if (!props.loan) return null;
  return (
    <SettlementCalculatorModalInner
      key={props.loan.id || props.loan._id}
      loan={props.loan}
      currency={props.currency}
      onClose={props.onClose}
      onSuccess={props.onSuccess}
      onError={props.onError}
      onShareSettlementReceipt={props.onShareSettlementReceipt}
      onOpenStatement={props.onOpenStatement}
    />
  );
}

function SettlementCalculatorModalInner({
  loan,
  currency = 'INR',
  onClose,
  onSuccess,
  onError,
  onShareSettlementReceipt,
  onOpenStatement,
}: {
  loan: LoanRecordDto;
  currency?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onShareSettlementReceipt?: (loan: LoanRecordDto) => void;
  onOpenStatement?: (loan: LoanRecordDto) => void;
}) {
  const loanId = loan.id || loan._id || '';
  const startDateInput = new Date(loan.startDate).toISOString().split('T')[0];

  const [settlementDate, setSettlementDate] = useState(() => {
    const today = new Date().toISOString().split('T')[0];
    return today >= startDateInput ? today : startDateInput;
  });
  const [breakdown, setBreakdown] = useState<LoanSettlementBreakdown | null>(null);
  const [isCalculating, setIsCalculating] = useState(true);
  const [calcError, setCalcError] = useState('');

  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [closureConfirmation, setClosureConfirmation] = useState<{
    message: string;
    isFullSettlement: boolean;
  } | null>(null);

  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createSettlementRequestId());

  const dateValidationError = useMemo(() => {
    if (!settlementDate) return 'Please select a settlement date.';
    try {
      const selectedMs = toUtcDayMs(`${settlementDate}T00:00:00.000Z`);
      const loanStartMs = toUtcDayMs(loan.startDate);
      if (selectedMs < loanStartMs) {
        return 'Settlement date cannot be before the loan start date.';
      }
      return '';
    } catch {
      return 'Invalid settlement date.';
    }
  }, [settlementDate, loan.startDate]);

  useEffect(() => {
    if (dateValidationError || !loanId) return;

    let active = true;
    fetch(`/api/loans/${loanId}/settlement?date=${encodeURIComponent(settlementDate)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok) {
          setCalcError(data?.error || 'Failed to calculate settlement amount.');
          setBreakdown(null);
          return;
        }
        setBreakdown(data.settlement || null);
        setCalcError('');
      })
      .catch(() => {
        if (!active) return;
        setCalcError('Network error while calculating settlement payoff.');
        setBreakdown(null);
      })
      .finally(() => {
        if (active) setIsCalculating(false);
      });

    return () => {
      active = false;
    };
  }, [loanId, settlementDate, dateValidationError]);

  const effectiveAmountInput =
    amountOverride !== null
      ? amountOverride
      : breakdown
        ? String(breakdown.totalSettlementAmount)
        : '';

  const parsedAmountReceived = roundMoney(Math.max(0, parseFloat(effectiveAmountInput) || 0));
  const isPartialSettlement =
    breakdown !== null &&
    parsedAmountReceived > 0 &&
    parsedAmountReceived < breakdown.totalSettlementAmount - 0.01;
  const projectedOverpaymentCredit =
    breakdown !== null
      ? roundMoney(
        breakdown.overpaymentCredit +
        Math.max(0, parsedAmountReceived - breakdown.totalSettlementAmount)
      )
      : 0;

  const isGiven = loan.type === 'given';
  const verbLabel = isGiven ? 'Received' : 'Paid';

  const rateText =
    loan.interestFrequency === 'none'
      ? 'Without Interest'
      : loan.interestFrequency === 'weekly'
        ? `${loan.interestRate}% / week (${formatCurrency(loan.initialInterestPerPeriod, currency)})`
        : loan.interestFrequency === 'monthly'
          ? `${loan.interestRate}% / month (${formatCurrency(loan.initialInterestPerPeriod, currency)})`
          : `${loan.interestRate}% p.a. (${loan.interestType})`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSubmitting) return;
    if (dateValidationError || calcError || !breakdown) return;

    if (
      parsedAmountReceived < 0 ||
      Number.isNaN(parsedAmountReceived) ||
      (parsedAmountReceived === 0 && breakdown.totalSettlementAmount > 0.01)
    ) {
      setSubmitError('Please enter a valid settlement amount greater than 0.');
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError('');

    try {
      const res = await fetch(`/api/loans/${loanId}/settlement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settlementDate: new Date(`${settlementDate}T00:00:00.000Z`).toISOString(),
          amountReceived: parsedAmountReceived,
          paymentMethod,
          notes: notes.trim(),
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });

      const data = await res.json().catch(() => null);

      if (res.status === 409) {
        onError(data?.error || 'Duplicate settlement request ignored. Already recorded.');
        onClose();
        return;
      }

      if (!res.ok) {
        setSubmitError(data?.error || 'Failed to record settlement payment.');
        return;
      }

      idempotencyKeyRef.current = createSettlementRequestId();
      const successMessage =
        data?.message ||
        `Settlement payment of ${formatCurrency(parsedAmountReceived, currency)} recorded!`;
      onSuccess(successMessage);
      if (data?.isFullSettlement) {
        setClosureConfirmation({
          message: successMessage,
          isFullSettlement: true,
        });
      } else {
        onClose();
      }
    } catch {
      setSubmitError('Network error while recording settlement payment. Please try again.');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl text-xs max-h-[92vh] overflow-y-auto border border-gray-200 dark:border-slate-800">
        <div className="flex justify-between items-start border-b border-gray-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#187A4E]" />
              <span>Early Settlement &amp; Payoff Calculator</span>
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {loan.personName} &bull; {isGiven ? 'Money Given' : 'Money Borrowed'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Original & Extended Loan Terms Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-gray-50 dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700 text-[11px]">
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Borrower</span>
            <span className="font-extrabold text-gray-900 dark:text-white">{loan.personName}</span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Original Principal</span>
            <span className="font-extrabold text-gray-900 dark:text-white">
              {formatCurrency(loan.principal, currency)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Outstanding Principal</span>
            <span className="font-extrabold text-amber-600 dark:text-amber-400">
              {formatCurrency(breakdown ? breakdown.remainingPrincipal : loan.remainingPrincipal, currency)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Interest Rate</span>
            <span className="font-bold text-gray-900 dark:text-white">{rateText}</span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Start Date</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {formatDate(loan.startDate)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Original Duration</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {loan.durationValue} {loan.durationUnit}
              {breakdown && breakdown.interestFrequency === 'weekly'
                ? ` (${breakdown.originalAgreedPeriods}w)`
                : ''}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Original Due Date</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {formatDate(loan.originalDueDate)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">
              {loan.hasExtensions ? 'Extended Due Date' : 'Current Due Date'}
            </span>
            <span className="font-bold text-gray-900 dark:text-white">
              {formatDate(loan.currentDueDate)}
            </span>
          </div>
        </div>

        {/* Extension History Summary (if any extensions exist) */}
        {breakdown && breakdown.dueDateExtensions.length > 0 && (
          <div className="p-2.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl space-y-1 text-[11px]">
            <div className="flex items-center justify-between font-bold text-amber-900 dark:text-amber-200">
              <span>Extension History ({breakdown.dueDateExtensions.length})</span>
              <span>
                Total Agreed Duration:{' '}
                {Number(breakdown.totalAgreedPeriods.toFixed(2))}{' '}
                {breakdown.interestFrequency === 'weekly' ? 'weeks' : 'months'}
              </span>
            </div>
            {breakdown.dueDateExtensions.map((ext, i) => (
              <div key={i} className="text-[10px] text-amber-800 dark:text-amber-300">
                Extended {formatDate(ext.previousDueDate)} &rarr; {formatDate(ext.newDueDate)}
                {typeof ext.additionalDays === 'number' ? ` (+${ext.additionalDays}d)` : ''}
                {ext.reason ? ` — ${ext.reason}` : ''}
              </div>
            ))}
          </div>
        )}

        {/* Settlement Date Picker & Elapsed Days */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50 p-3.5 rounded-xl">
          <div className="flex-1">
            <label className="block font-bold text-gray-700 dark:text-slate-200 mb-1">
              Selected Settlement Date
            </label>
            <input
              type="date"
              min={startDateInput}
              disabled={isSubmitting}
              value={settlementDate}
              onChange={(e) => {
                setIsCalculating(true);
                setSettlementDate(e.target.value);
                setAmountOverride(null);
                setSubmitError('');
              }}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#187A4E]"
            />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3.5 py-2 text-center shrink-0">
            <span className="text-[10px] text-gray-400 uppercase block">Elapsed Duration</span>
            <span className="text-sm font-extrabold text-[#187A4E] dark:text-emerald-400">
              {dateValidationError
                ? '--'
                : isCalculating || !breakdown
                  ? '...'
                  : `${breakdown.elapsedDays} day${breakdown.elapsedDays === 1 ? '' : 's'} (${Number(
                    breakdown.elapsedWeeks.toFixed(2)
                  )} wk${breakdown.elapsedWeeks === 1 ? '' : 's'})`}
            </span>
          </div>
        </div>

        {(dateValidationError || calcError) && (
          <div className="p-2.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{dateValidationError || calcError}</span>
          </div>
        )}

        {closureConfirmation && (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#187A4E] dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-extrabold text-gray-900 dark:text-white">
                  Loan Closed &amp; Marked Fully Paid
                </h4>
                <p className="text-xs text-emerald-800 dark:text-emerald-200 mt-0.5">
                  {closureConfirmation.message}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {onShareSettlementReceipt && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onShareSettlementReceipt({
                      ...loan,
                      status: 'paid',
                      settledAt: new Date(`${settlementDate}T00:00:00.000Z`).toISOString(),
                    });
                  }}
                  className="px-3.5 py-2 bg-[#187A4E] hover:bg-[#13633F] text-white font-bold rounded-lg flex items-center gap-1.5"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>Share Final Settlement Receipt</span>
                </button>
              )}
              {onOpenStatement && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStatement({
                      ...loan,
                      status: 'paid',
                      settledAt: new Date(`${settlementDate}T00:00:00.000Z`).toISOString(),
                    });
                  }}
                  className="px-3 py-2 bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-gray-800 dark:text-slate-200 font-bold rounded-lg flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4" />
                  <span>Preview Statement</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 text-gray-700 dark:text-slate-300 font-bold rounded-lg ml-auto"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {/* Payoff Breakdown Table */}
        {!closureConfirmation && !dateValidationError && breakdown && (
          <div className="space-y-3">
            <div className="border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-gray-50 dark:bg-slate-800 text-[10px] uppercase text-gray-500">
                  <tr>
                    <th className="py-2 px-3 font-bold">Description</th>
                    <th className="py-2 px-3 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-800 text-xs">
                  <tr>
                    <td className="py-2 px-3 text-gray-600 dark:text-slate-300">
                      Original principal
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-gray-900 dark:text-white">
                      {formatCurrency(breakdown.originalPrincipal, currency)}
                    </td>
                  </tr>
                  {breakdown.principalAlreadyReceived > 0 && (
                    <tr>
                      <td className="py-2 px-3 text-gray-600 dark:text-slate-300">
                        Principal repayments already {verbLabel.toLowerCase()}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(breakdown.principalAlreadyReceived, currency)}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td className="py-2 px-3 text-gray-700 dark:text-slate-200 font-medium">
                      Outstanding principal
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-gray-900 dark:text-white">
                      {formatCurrency(breakdown.remainingPrincipal, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-gray-600 dark:text-slate-300">
                      Interest accrued until settlement ({breakdown.elapsedDays} day
                      {breakdown.elapsedDays === 1 ? '' : 's'}
                      {breakdown.interestFrequency === 'weekly'
                        ? ` / ${Number(breakdown.elapsedWeeks.toFixed(2))} wk`
                        : ''}
                      )
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-gray-900 dark:text-white">
                      {formatCurrency(breakdown.interestAccruedUntilSettlement, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-gray-600 dark:text-slate-300">
                      Total payable until settlement
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-gray-900 dark:text-white">
                      {formatCurrency(breakdown.totalPayableUntilSettlement, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-gray-600 dark:text-slate-300">
                      Interest already {verbLabel.toLowerCase()}
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(breakdown.interestAlreadyReceived, currency)}
                    </td>
                  </tr>
                  <tr
                    className={
                      breakdown.advanceInterestCredit > 0
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : ''
                    }
                  >
                    <td
                      className={
                        breakdown.advanceInterestCredit > 0
                          ? 'py-2 px-3 text-blue-800 dark:text-blue-200 font-semibold'
                          : 'py-2 px-3 text-gray-600 dark:text-slate-300'
                      }
                    >
                      Advance interest credit
                      {breakdown.advanceInterestCredit > 0 ? ' (applied toward final payoff)' : ''}
                    </td>
                    <td
                      className={
                        breakdown.advanceInterestCredit > 0
                          ? 'py-2 px-3 text-right font-bold text-blue-700 dark:text-blue-300'
                          : 'py-2 px-3 text-right font-semibold text-gray-700 dark:text-slate-300'
                      }
                    >
                      {formatCurrency(breakdown.advanceInterestCredit, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-gray-600 dark:text-slate-300">
                      Total payments already {verbLabel.toLowerCase()}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(breakdown.totalAlreadyReceived, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-gray-700 dark:text-slate-200 font-medium">
                      Remaining unpaid interest
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-gray-900 dark:text-white">
                      {formatCurrency(breakdown.remainingInterest, currency)}
                    </td>
                  </tr>
                  {breakdown.overpaymentCredit > 0 && (
                    <tr className="bg-amber-50/80 dark:bg-amber-950/30">
                      <td className="py-2 px-3 text-amber-800 dark:text-amber-200 font-semibold">
                        Overpayment credit balance
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-amber-700 dark:text-amber-300">
                        {formatCurrency(breakdown.overpaymentCredit, currency)}
                      </td>
                    </tr>
                  )}
                  <tr className="bg-emerald-50 dark:bg-emerald-950/40">
                    <td className="py-3 px-3 font-extrabold text-gray-900 dark:text-white">
                      Final payoff amount
                      <span className="block text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                        Final amount {isGiven ? 'borrower must pay' : 'you must pay'} to close the
                        loan
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-base font-extrabold text-[#187A4E] dark:text-emerald-300">
                      {formatCurrency(breakdown.totalSettlementAmount, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {breakdown.interestSavedVsFullTerm > 0 ? (
              <div className="px-3 py-2 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 rounded-lg flex items-center gap-2 text-[11px] text-blue-800 dark:text-blue-200">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Settling on {formatDate(`${settlementDate}T00:00:00.000Z`)} excludes future
                  unused duration, saving{' '}
                  <strong>{formatCurrency(breakdown.interestSavedVsFullTerm, currency)}</strong> vs
                  full agreed term interest.
                </span>
              </div>
            ) : breakdown.interestAccruedUntilSettlement > breakdown.baselineFullTermInterest ? (
              <div className="px-3 py-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg flex items-center gap-2 text-[11px] text-amber-800 dark:text-amber-200">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Settlement on {formatDate(`${settlementDate}T00:00:00.000Z`)} includes{' '}
                  <strong>
                    {formatCurrency(
                      breakdown.interestAccruedUntilSettlement - breakdown.baselineFullTermInterest,
                      currency
                    )}
                  </strong>{' '}
                  of additional elapsed interest accrued past the agreed term.
                </span>
              </div>
            ) : null}

            {/* Record Settlement Payment Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-3 pt-1 border-t border-gray-100 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                    Confirm Settlement Amount ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isSubmitting}
                    value={effectiveAmountInput}
                    onChange={(e) => {
                      setAmountOverride(e.target.value);
                      setSubmitError('');
                    }}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg font-bold focus:outline-hidden focus:ring-2 focus:ring-[#187A4E]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                    Payment Method
                  </label>
                  <select
                    disabled={isSubmitting}
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#187A4E]"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
              </div>

              <div className="text-[11px] flex items-center gap-1.5 text-gray-600 dark:text-slate-300">
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${isPartialSettlement ? 'text-amber-600' : 'text-[#187A4E]'
                    }`}
                />
                <span>
                  {isPartialSettlement
                    ? 'Amount is less than full payoff: this will be recorded as a partial repayment and the loan will remain active.'
                    : projectedOverpaymentCredit > 0
                      ? `Full payoff confirmed with ${formatCurrency(
                        projectedOverpaymentCredit,
                        currency
                      )} overpayment credit preserved. Loan will close as Fully Paid.`
                      : 'Full calculated payoff confirmed: recording will close this loan as Fully Paid on the selected settlement date.'}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  disabled={isSubmitting}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Borrower closed loan early via UPI"
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#187A4E]"
                />
              </div>

              {submitError && (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onClose}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-300 font-bold rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || isCalculating || breakdown.isAlreadyPaid}
                  className="flex-[1.5] py-2.5 bg-[#187A4E] hover:bg-[#13633F] text-white font-bold rounded-lg shadow-xs disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Recording Settlement...</span>
                    </>
                  ) : (
                    <span>Record Settlement Payment</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
