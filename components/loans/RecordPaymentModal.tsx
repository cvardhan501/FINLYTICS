'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Loader2, X, AlertCircle } from 'lucide-react';
import { formatCurrency } from '@/lib/finance/calculations';
import { roundMoney } from '@/lib/finance/loanCalculations';
import type { LoanRecordDto } from './LoanFormModal';

type AllocationMode =
  | 'auto'
  | 'interest_only'
  | 'advance_interest'
  | 'principal_only'
  | 'custom';

interface RecordPaymentModalProps {
  loan: LoanRecordDto | null;
  currency?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

function createPaymentRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pay_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function RecordPaymentModal(props: RecordPaymentModalProps) {
  if (!props.loan) return null;
  return (
    <RecordPaymentModalInner
      key={props.loan.id || props.loan._id}
      loan={props.loan}
      currency={props.currency}
      onClose={props.onClose}
      onSuccess={props.onSuccess}
      onError={props.onError}
    />
  );
}

function RecordPaymentModalInner({
  loan,
  currency = 'INR',
  onClose,
  onSuccess,
  onError,
}: {
  loan: LoanRecordDto;
  currency?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [allocationMode, setAllocationMode] = useState<AllocationMode>(
    loan.remainingInterest > 0 ? 'auto' : 'principal_only'
  );
  const [paymentAmount, setPaymentAmount] = useState('');
  const [customInterest, setCustomInterest] = useState('0');
  const [customPrincipal, setCustomPrincipal] = useState('0');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paymentNote, setPaymentNote] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createPaymentRequestId());

  const previewSplit = useMemo(() => {

    if (allocationMode === 'custom') {
      const iPart = roundMoney(Math.max(0, parseFloat(customInterest) || 0));
      const pPart = roundMoney(Math.max(0, parseFloat(customPrincipal) || 0));
      return {
        total: roundMoney(iPart + pPart),
        interestPaid: iPart,
        principalPaid: pPart,
      };
    }

    const total = roundMoney(Math.max(0, parseFloat(paymentAmount) || 0));
    if (allocationMode === 'interest_only' || allocationMode === 'advance_interest') {
      return { total, interestPaid: total, principalPaid: 0 };
    }
    if (allocationMode === 'principal_only') {
      return { total, interestPaid: 0, principalPaid: total };
    }

    const iPart = roundMoney(Math.min(total, loan.remainingInterest));
    const pPart = roundMoney(Math.min(Math.max(0, total - iPart), loan.remainingPrincipal));
    return { total, interestPaid: iPart, principalPaid: pPart };
  }, [loan, allocationMode, paymentAmount, customInterest, customPrincipal]);

  const remainingTotal = loan.remainingAmount;
  const remainingPrincipalAfter = roundMoney(
    Math.max(0, loan.remainingPrincipal - previewSplit.principalPaid)
  );
  const remainingInterestAfter = roundMoney(
    Math.max(0, loan.remainingInterest - previewSplit.interestPaid)
  );
  const excessInterestPreview = roundMoney(
    Math.max(0, previewSplit.interestPaid - loan.remainingInterest)
  );
  const remainingTotalAfter = roundMoney(
    Math.max(0, remainingPrincipalAfter + remainingInterestAfter - excessInterestPreview)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSubmitting) return;

    const totalAmt = previewSplit.total;
    if (!totalAmt || totalAmt <= 0) {
      setPaymentError('Please enter a valid payment amount greater than 0.');
      return;
    }

    if (
      (allocationMode === 'interest_only' || allocationMode === 'advance_interest') &&
      loan.interestFrequency === 'none'
    ) {
      setPaymentError('This loan has no interest. Choose Principal Repayment Only.');
      return;
    }

    if (allocationMode === 'auto' && totalAmt > remainingTotal + 0.01) {
      setPaymentError(
        `Amount cannot exceed the remaining balance of ${formatCurrency(remainingTotal, currency)}.`
      );
      return;
    }

    if (allocationMode === 'principal_only' && totalAmt > loan.remainingPrincipal + 0.01) {
      setPaymentError(
        `Principal-only payment cannot exceed remaining principal of ${formatCurrency(loan.remainingPrincipal, currency)}.`
      );
      return;
    }

    if (allocationMode === 'custom') {
      if (previewSplit.principalPaid > loan.remainingPrincipal + 0.01) {
        setPaymentError('Principal allocation exceeds remaining principal.');
        return;
      }
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setPaymentError('');

    try {
      const res = await fetch(`/api/loans/${loan.id || loan._id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: totalAmt,
          paymentDate: new Date(`${paymentDate}T00:00:00.000Z`).toISOString(),
          paymentMethod,
          allocationType:
            totalAmt >= remainingTotal - 0.01 && allocationMode === 'auto'
              ? 'full'
              : allocationMode,
          ...(allocationMode === 'custom'
            ? {
                principalPaid: previewSplit.principalPaid,
                interestPaid: previewSplit.interestPaid,
              }
            : {}),
          notes: paymentNote.trim(),
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });

      const data = await res.json().catch(() => null);

      if (res.status === 409) {
        onError(data?.error || 'Duplicate payment ignored. Already recorded.');
        onClose();
        return;
      }

      if (!res.ok) {
        setPaymentError(data?.error || 'Failed to record payment.');
        return;
      }

      idempotencyKeyRef.current = createPaymentRequestId();
      onSuccess(
        loan.type === 'given'
          ? `Payment of ${formatCurrency(totalAmt, currency)} received!`
          : `Payment of ${formatCurrency(totalAmt, currency)} recorded!`
      );
      onClose();
    } catch {
      setPaymentError('Network error while recording payment. Please try again.');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl text-xs max-h-[92vh] overflow-y-auto border border-gray-200 dark:border-slate-800">
        <div className="flex justify-between items-center border-b border-gray-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
            {loan.type === 'given'
              ? `Record Payment from ${loan.personName}`
              : `Record Payment to ${loan.personName}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current & Post-Payment Breakdown */}
        <div className="p-3 bg-gray-50 dark:bg-slate-800 rounded-xl space-y-1.5 border border-gray-100 dark:border-slate-700">
          <div className="flex justify-between">
            <span className="text-gray-500">Remaining Principal:</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {formatCurrency(loan.remainingPrincipal, currency)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Remaining Interest:</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {formatCurrency(loan.remainingInterest, currency)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Total Outstanding:</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {formatCurrency(remainingTotal, currency)}
            </span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-gray-200 dark:border-slate-700">
            <span className="font-semibold text-gray-700 dark:text-slate-300">
              After Payment (Principal / Interest):
            </span>
            <span className="font-extrabold text-[#187A4E] dark:text-emerald-400">
              {formatCurrency(remainingPrincipalAfter, currency)} /{' '}
              {formatCurrency(remainingInterestAfter, currency)}
            </span>
          </div>
          {excessInterestPreview > 0 && (
            <div className="flex justify-between text-blue-700 dark:text-blue-300 font-semibold">
              <span>Advance Interest Credit:</span>
              <span>{formatCurrency(excessInterestPreview, currency)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="font-semibold text-gray-700 dark:text-slate-300">
              Total Remaining After Payment:
            </span>
            <span className="font-extrabold text-amber-600 dark:text-amber-400">
              {formatCurrency(remainingTotalAfter, currency)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          {/* Allocation Mode */}
          <div>
            <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
              Payment Allocation
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { key: 'auto', label: 'Auto (Interest First)' },
                { key: 'interest_only', label: 'Interest Payment Only' },
                { key: 'advance_interest', label: 'Advance Interest Payment' },
                { key: 'principal_only', label: 'Principal Repayment Only' },
                { key: 'custom', label: 'Custom Allocation' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setAllocationMode(opt.key as AllocationMode);
                    setPaymentError('');
                  }}
                  className={`py-2 px-2.5 rounded-lg font-semibold border text-[11px] transition-colors ${
                    allocationMode === opt.key
                      ? 'bg-[#187A4E] text-white border-[#187A4E]'
                      : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {allocationMode === 'custom' ? (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                  Interest Paid ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={customInterest}
                  onChange={(e) => {
                    setCustomInterest(e.target.value);
                    setPaymentError('');
                  }}
                  disabled={isSubmitting}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                  Principal Repaid ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={customPrincipal}
                  onChange={(e) => {
                    setCustomPrincipal(e.target.value);
                    setPaymentError('');
                  }}
                  disabled={isSubmitting}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs"
                />
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-gray-700 dark:text-slate-300">
                  Payment Amount ({currency})
                </label>
                <div className="flex gap-1.5">
                  {loan.remainingInterest > 0 && allocationMode !== 'principal_only' && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setAllocationMode('interest_only');
                        setPaymentAmount(String(loan.remainingInterest));
                        setPaymentError('');
                      }}
                      className="text-[10px] font-bold text-[#187A4E] dark:text-emerald-400 hover:underline"
                    >
                      All Interest
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setAllocationMode('auto');
                      setPaymentAmount(String(remainingTotal));
                      setPaymentError('');
                    }}
                    className="text-[10px] font-bold text-[#187A4E] dark:text-emerald-400 hover:underline"
                  >
                    Full Repayment
                  </button>
                </div>
              </div>
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Enter amount"
                value={paymentAmount}
                onChange={(e) => {
                  setPaymentAmount(e.target.value);
                  setPaymentError('');
                }}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white"
              />
            </div>
          )}

          {previewSplit.principalPaid > 0 && loan.interestFrequency !== 'none' && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1.5 rounded-lg">
              Repaying principal updates future simple interest calculations to use the remaining principal from the payment date.
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Payment Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-semibold"
              >
                <option value="UPI">UPI / GPay / PhonePe</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Week 1 interest or partial principal"
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs"
            />
          </div>

          {paymentError && (
            <div className="p-2.5 bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{paymentError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 font-bold rounded-lg disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="px-4 py-2 bg-[#187A4E] hover:bg-[#13633F] text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Confirm Payment</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
