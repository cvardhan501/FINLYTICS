'use client';

import React, { useMemo, useRef, useState } from 'react';
import { CalendarClock, Loader2, X, AlertCircle } from 'lucide-react';
import { formatCurrency } from '@/lib/finance/calculations';
import { calculateLoanScheduleAndBalances } from '@/lib/finance/loanCalculations';
import type { LoanRecordDto } from './LoanFormModal';

interface ExtendDueDateModalProps {
  loan: LoanRecordDto | null;
  currency?: string;
  onClose: () => void;
  onSuccess: (message: string, updatedLoan?: LoanRecordDto) => void;
}

export function ExtendDueDateModal({
  loan,
  currency = 'INR',
  onClose,
  onSuccess,
}: ExtendDueDateModalProps) {
  if (!loan) return null;
  return (
    <ExtendDueDateModalInner
      key={loan.id || loan._id}
      loan={loan}
      currency={currency}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

function ExtendDueDateModalInner({
  loan,
  currency = 'INR',
  onClose,
  onSuccess,
}: {
  loan: LoanRecordDto;
  currency?: string;
  onClose: () => void;
  onSuccess: (message: string, updatedLoan?: LoanRecordDto) => void;
}) {
  const [newDueDate, setNewDueDate] = useState(() => {
    const current = new Date(loan.currentDueDate || loan.dueDate);
    const completion = new Date(loan.expectedCompletionDate || current);
    const base = completion.getTime() > current.getTime() ? completion : current;
    const suggested = new Date(base.getTime() + 7 * 86_400_000);
    return suggested.toISOString().split('T')[0];
  });
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  const previewCalc = useMemo(() => {
    if (!newDueDate) return null;
    const parsed = new Date(`${newDueDate}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime())) return null;

    const currentExpected = new Date(
      loan.expectedCompletionDate || loan.currentDueDate || loan.dueDate
    );
    const nextExpected =
      parsed.getTime() > currentExpected.getTime() ? parsed : currentExpected;

    return calculateLoanScheduleAndBalances(
      {
        ...loan,
        interestType: loan.interestType || 'simple',
        interestFrequency:
          loan.interestFrequency === 'legacy' ? undefined : loan.interestFrequency,
        dueDate: parsed,
        expectedCompletionDate: nextExpected,
      },
      loan.payments || [],
      new Date()
    );
  }, [loan, newDueDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSubmitting) return;

    if (!newDueDate) {
      setError('Please select a new due date.');
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setError('');

    try {
      const res = await fetch(`/api/loans/${loan.id || loan._id}/extend-due-date`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newDueDate: new Date(`${newDueDate}T00:00:00.000Z`).toISOString(),
          reason: reason.trim(),
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || 'Failed to extend due date.');
        return;
      }

      onSuccess('Due date extended and interest recalculated.', data?.loan);
      onClose();
    } catch {
      setError('Network error while extending due date.');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl text-xs border border-gray-200 dark:border-slate-800">
        <div className="flex justify-between items-center border-b border-gray-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#187A4E]" />
            <span>Extend Due Date — {loan.personName}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-100 dark:border-slate-700 space-y-1">
          <div className="flex justify-between">
            <span className="text-gray-500">Original Due Date (Preserved):</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {new Date(loan.originalDueDate).toLocaleDateString('en-IN', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Current Due Date:</span>
            <span className="font-bold text-amber-600 dark:text-amber-400">
              {new Date(loan.currentDueDate).toLocaleDateString('en-IN', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Current Agreed Interest:</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {formatCurrency(loan.totalInterestExpected, currency)}
            </span>
          </div>
        </div>

        {previewCalc && (
          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-1 text-[11px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#187A4E] dark:text-emerald-400 block">
              Updated Schedule Preview After Extension
            </span>
            <div className="flex justify-between">
              <span className="text-gray-600 dark:text-slate-300">Effective Period Total:</span>
              <span className="font-bold text-gray-900 dark:text-white">
                {previewCalc.interestFrequency === 'none'
                  ? 'Without Interest'
                  : `${Number(previewCalc.totalPeriods.toFixed(2))} ${
                      previewCalc.interestFrequency === 'weekly' ? 'weeks' : 'months'
                    }`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600 dark:text-slate-300">New Total Agreed Interest:</span>
              <span className="font-extrabold text-[#187A4E] dark:text-emerald-400">
                {formatCurrency(previewCalc.totalInterestExpected, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600 dark:text-slate-300">
                Updated Remaining Interest / Total Pending:
              </span>
              <span className="font-extrabold text-gray-900 dark:text-white">
                {formatCurrency(previewCalc.remainingInterest, currency)} /{' '}
                {formatCurrency(previewCalc.remainingAmount, currency)}
              </span>
            </div>
          </div>
        )}

        <p className="text-[11px] text-gray-500 dark:text-slate-400">
          Extending beyond the expected completion date updates the agreed duration and recalculates
          simple interest up to the new due date while keeping original terms and prior history intact.
        </p>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <div>
            <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
              New Due Date
            </label>
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => {
                setNewDueDate(e.target.value);
                setError('');
              }}
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
              Reason for Extension (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Borrower requested 1 more week due to salary delay"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs"
            />
          </div>

          {error && (
            <div className="p-2.5 bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 font-bold rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-[#187A4E] hover:bg-[#13633F] text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Extension</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
