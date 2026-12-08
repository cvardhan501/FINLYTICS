'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Loader2, X, Calendar, AlertCircle } from 'lucide-react';
import { formatCurrency } from '@/lib/finance/calculations';
import {
  addDurationToDate,
  calculateLoanScheduleAndBalances,
  computeInitialNextDueDate,
  LoanDurationUnit,
  LoanInterestFrequency,
} from '@/lib/finance/loanCalculations';

export interface LoanRecordDto {
  id: string;
  _id?: string;
  personName: string;
  borrowerPhone?: string;
  type: 'given' | 'borrowed';
  principal: number;
  interestRate: number;
  interestType: 'simple' | 'compound';
  interestFrequency: LoanInterestFrequency | 'legacy';
  durationValue: number;
  durationUnit: LoanDurationUnit;
  totalPeriods: number;
  startDate: string;
  dueDate: string;
  originalDueDate: string;
  currentDueDate: string;
  expectedCompletionDate: string;
  nextDueDate: string;
  settledAt?: string;
  settlementAmount?: number;
  settlementInterestAccrued?: number;
  overpaymentCredit?: number;
  originalExpectedCompletionDate?: string;
  notes?: string;
  status: 'active' | 'partially_paid' | 'overdue' | 'paid';
  displayStatus: 'Active' | 'Due Soon' | 'Overdue' | 'Partially Paid' | 'Fully Paid';
  isOverdue: boolean;
  isDueSoon: boolean;
  overdueDays: number;
  initialInterestPerPeriod: number;
  interestPerPeriodAtCurrentPrincipal: number;
  originalTotalPeriods?: number;
  extendedPeriods?: number;
  baselineTotalInterest?: number;
  totalInterestExpected: number;
  interestAccruedToDate: number;
  advanceInterestCreditToDate?: number;
  payoffAccruedInterest?: number;
  payoffRemainingPrincipal?: number;
  payoffRemainingInterest?: number;
  payoffAdvanceInterestCredit?: number;
  payoffTotalOutstanding?: number;
  totalExpectedRepayment: number;
  principalPaid: number;
  interestPaid: number;
  totalPaid: number;
  remainingPrincipal: number;
  remainingInterest: number;
  remainingAmount: number;
  extensionsCount: number;
  hasExtensions: boolean;
  dueDateExtensions?: Array<{
    previousDueDate: string;
    newDueDate: string;
    extendedAt: string;
    additionalDays?: number;
    reason?: string;
  }>;
  timeline?: Array<{
    id: string;
    type: 'loan_created' | 'payment_received' | 'due_date_extended' | 'loan_updated' | 'loan_settled';
    title: string;
    description: string;
    recordedAt: string;
    amount?: number;
    principalPaid?: number;
    interestPaid?: number;
    advanceInterest?: number;
    accruedInterest?: number;
    remainingPrincipalAfter?: number;
    remainingInterestAfter?: number;
    outstandingAfter?: number;
    paymentMethod?: string;
    previousDueDate?: string;
    newDueDate?: string;
    reason?: string;
  }>;
  payments?: Array<{
    id: string;
    amount: number;
    principalPaid?: number;
    interestPaid?: number;
    paymentDate: string;
    paymentMethod?: string;
    notes?: string;
  }>;
}

interface LoanFormModalProps {
  isOpen: boolean;
  initialType: 'given' | 'borrowed';
  currency?: string;
  onClose: () => void;
  onSuccess: (message: string, createdLoan?: LoanRecordDto) => void;
  onError: (message: string) => void;
}

function toDateInputValue(d: Date): string {
  return d.toISOString().split('T')[0];
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `loan_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function LoanFormModal(props: LoanFormModalProps) {
  if (!props.isOpen) return null;
  return <LoanFormModalInner key={props.initialType} {...props} />;
}

function LoanFormModalInner({
  initialType,
  currency = 'INR',
  onClose,
  onSuccess,
  onError,
}: LoanFormModalProps) {
  const [loanType, setLoanType] = useState<'given' | 'borrowed'>(initialType);
  const [personName, setPersonName] = useState('');
  const [borrowerPhone, setBorrowerPhone] = useState('');
  const [principal, setPrincipal] = useState('');
  const [interestFrequency, setInterestFrequency] = useState<LoanInterestFrequency>('none');
  const [interestRate, setInterestRate] = useState('0');
  const [durationValue, setDurationValue] = useState('1');
  const [durationUnit, setDurationUnit] = useState<LoanDurationUnit>('months');
  const [startDate, setStartDate] = useState(() => toDateInputValue(new Date()));
  const [manualNextDueDate, setManualNextDueDate] = useState('');
  const [dueDateManuallyEdited, setDueDateManuallyEdited] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());

  const parsedDuration = Math.max(1, parseFloat(durationValue) || 1);
  const parsedPrincipal = Math.max(0, parseFloat(principal) || 0);
  const parsedRate =
    interestFrequency === 'none' ? 0 : Math.max(0, parseFloat(interestRate) || 0);

  const autoExpectedCompletion = useMemo(() => {
    const baseStart = startDate ? new Date(`${startDate}T00:00:00.000Z`) : new Date();
    return addDurationToDate(baseStart, parsedDuration, durationUnit);
  }, [startDate, parsedDuration, durationUnit]);

  const autoNextDue = useMemo(() => {
    const baseStart = startDate ? new Date(`${startDate}T00:00:00.000Z`) : new Date();
    return computeInitialNextDueDate(baseStart, autoExpectedCompletion, interestFrequency);
  }, [startDate, autoExpectedCompletion, interestFrequency]);

  const nextDueDate = dueDateManuallyEdited
    ? manualNextDueDate
    : toDateInputValue(autoNextDue);

  const livePreview = useMemo(() => {
    const baseStart = startDate ? new Date(`${startDate}T00:00:00.000Z`) : new Date();
    const due = nextDueDate ? new Date(`${nextDueDate}T00:00:00.000Z`) : autoNextDue;
    return calculateLoanScheduleAndBalances(
      {
        personName: personName || 'Borrower',
        type: loanType,
        principal: parsedPrincipal,
        interestRate: parsedRate,
        interestType: 'simple',
        interestFrequency,
        durationValue: parsedDuration,
        durationUnit,
        startDate: baseStart,
        dueDate: due,
        expectedCompletionDate: autoExpectedCompletion,
      },
      [],
      baseStart
    );
  }, [
    personName,
    loanType,
    parsedPrincipal,
    parsedRate,
    interestFrequency,
    parsedDuration,
    durationUnit,
    startDate,
    nextDueDate,
    autoNextDue,
    autoExpectedCompletion,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSubmitting) return;

    if (!personName.trim()) {
      setFormError('Please enter the person or borrower name.');
      return;
    }
    if (!parsedPrincipal || parsedPrincipal <= 0) {
      setFormError('Please enter a valid principal amount greater than 0.');
      return;
    }
    if (parsedRate < 0 || Number.isNaN(parsedRate)) {
      setFormError('Interest rate cannot be negative.');
      return;
    }
    if (!parsedDuration || parsedDuration <= 0) {
      setFormError('Please enter a valid loan duration.');
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setFormError('');

    try {
      const startIso = new Date(`${startDate}T00:00:00.000Z`).toISOString();
      const dueIso = nextDueDate
        ? new Date(`${nextDueDate}T00:00:00.000Z`).toISOString()
        : autoNextDue.toISOString();
      const completionIso = autoExpectedCompletion.toISOString();

      const res = await fetch('/api/loans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personName: personName.trim(),
          borrowerPhone: borrowerPhone.trim(),
          type: loanType,
          principal: parsedPrincipal,
          interestRate: parsedRate,
          interestType: 'simple',
          interestFrequency,
          durationValue: parsedDuration,
          durationUnit,
          startDate: startIso,
          dueDate: completionIso,
          expectedCompletionDate: completionIso,
          nextDueDate: dueIso,
          notes: notes.trim(),
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });

      const data = await res.json().catch(() => null);

      if (res.status === 409) {
        onError(data?.error || 'Duplicate request ignored. Loan already recorded.');
        onClose();
        return;
      }

      const savedLoan: LoanRecordDto | undefined = data?.loan;
      if (!res.ok || !savedLoan || !(savedLoan.id || savedLoan._id)) {
        setFormError(data?.error || 'Failed to save loan record.');
        return;
      }

      idempotencyKeyRef.current = createIdempotencyKey();
      onSuccess(
        savedLoan.type === 'given'
          ? 'Money given loan recorded successfully!'
          : 'Money borrowed loan recorded successfully!',
        savedLoan
      );
      onClose();
    } catch {
      setFormError('Network error while saving loan. Please try again.');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl text-xs max-h-[92vh] overflow-y-auto border border-gray-200 dark:border-slate-800">
        <div className="flex justify-between items-center border-b border-gray-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
            {loanType === 'given' ? 'Record Given Money' : 'Record Borrowed Money'}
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

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                {loanType === 'given' ? 'Borrower / Person Name' : 'Lender / Person Name'}
              </label>
              <input
                type="text"
                placeholder="e.g. Ravi or Arun"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                WhatsApp / Phone (Optional)
              </label>
              <input
                type="tel"
                placeholder="e.g. 9876543210"
                value={borrowerPhone}
                onChange={(e) => setBorrowerPhone(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
              Loan Direction
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setLoanType('given')}
                className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-colors ${loanType === 'given'
                    ? 'bg-[#187A4E] text-white border-[#187A4E]'
                    : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                  }`}
              >
                Money Given (You Lent)
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setLoanType('borrowed')}
                className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-colors ${loanType === 'borrowed'
                    ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900'
                    : 'bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                  }`}
              >
                Money Borrowed (You Took)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Principal Amount ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                placeholder="8000"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Interest Type
              </label>
              <select
                value={interestFrequency}
                onChange={(e) => {
                  const val = e.target.value as LoanInterestFrequency;
                  setInterestFrequency(val);
                  if (val === 'none') setInterestRate('0');
                }}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-gray-900 dark:text-white"
              >
                <option value="none">Without Interest</option>
                <option value="weekly">Weekly Interest</option>
                <option value="monthly">Monthly Interest</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                {interestFrequency === 'weekly'
                  ? 'Rate (% per week)'
                  : interestFrequency === 'monthly'
                    ? 'Rate (% per month)'
                    : 'Interest Rate (%)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0"
                value={interestFrequency === 'none' ? '0' : interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                disabled={isSubmitting || interestFrequency === 'none'}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Loan Duration
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={durationValue}
                onChange={(e) => setDurationValue(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Duration Unit
              </label>
              <select
                value={durationUnit}
                onChange={(e) => setDurationUnit(e.target.value as LoanDurationUnit)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-gray-900 dark:text-white"
              >
                <option value="days">Days</option>
                <option value="weeks">Weeks</option>
                <option value="months">Months</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Date Given
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Expected Return Date
              </label>
              <div className="w-full px-3 py-2 bg-gray-100 dark:bg-slate-800/70 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-gray-700 dark:text-slate-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#187A4E] shrink-0" />
                <span>
                  {autoExpectedCompletion.toLocaleDateString('en-IN', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Next Due Date
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => {
                  setDueDateManuallyEdited(true);
                  setManualNextDueDate(e.target.value);
                }}
                disabled={isSubmitting}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white"
              />
            </div>
          </div>

          {/* Live Simple Interest Preview */}
          <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#187A4E] dark:text-emerald-400 uppercase tracking-wider text-[10px]">
                Simple Interest Calculation Preview
              </span>
              <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                {interestFrequency === 'none'
                  ? 'Without Interest'
                  : `${parsedRate}% / ${interestFrequency === 'weekly' ? 'week' : 'month'} • ${livePreview.totalPeriods} ${interestFrequency === 'weekly' ? 'weeks' : 'months'}`}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div>
                <span className="text-[10px] text-gray-500 dark:text-slate-400 block">
                  {interestFrequency === 'weekly'
                    ? 'Weekly Interest'
                    : interestFrequency === 'monthly'
                      ? 'Monthly Interest'
                      : 'Period Interest'}
                </span>
                <span className="font-extrabold text-gray-900 dark:text-white">
                  {formatCurrency(livePreview.initialInterestPerPeriod, currency)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 dark:text-slate-400 block">
                  Total Expected Interest
                </span>
                <span className="font-extrabold text-[#187A4E] dark:text-emerald-400">
                  {formatCurrency(livePreview.totalInterestExpected, currency)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 dark:text-slate-400 block">
                  Total Expected Return
                </span>
                <span className="font-extrabold text-gray-900 dark:text-white">
                  {formatCurrency(livePreview.totalExpectedRepayment, currency)}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 dark:text-slate-300 mb-1">
              Notes / Agreement Details (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Agreed weekly interest, return in 2 months"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-900 dark:text-white"
            />
          </div>

          {formError && (
            <div className="p-2.5 bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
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
                <span>Save Loan Record</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
