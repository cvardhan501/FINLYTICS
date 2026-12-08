'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from '@/components/layout/Header';
import { MobileNav } from '@/components/layout/MobileNav';
import { DesktopSidebar } from '@/components/layout/DesktopSidebar';
import { InterestCalculatorModal } from '@/components/loans/InterestCalculatorModal';
import { LoanFormModal, LoanRecordDto } from '@/components/loans/LoanFormModal';
import { RecordPaymentModal } from '@/components/loans/RecordPaymentModal';
import { ExtendDueDateModal } from '@/components/loans/ExtendDueDateModal';
import { SettlementCalculatorModal } from '@/components/loans/SettlementCalculatorModal';
import { LoanDetailModal } from '@/components/loans/LoanDetailModal';
import { AddTransactionModal } from '@/components/transactions/AddTransactionModal';
import { AnimatedMoney } from '@/components/common/AnimatedMoney';
import { Toast, ToastState } from '@/components/common/Toast';
import { useAuth } from '@/components/providers/AuthProvider';
import {
  HandCoins,
  ArrowUpRight,
  ArrowDownLeft,
  Calculator,
  Plus,
  Users,
  CheckCircle2,
  History,
  Filter,
  AlertTriangle,
  CreditCard,
  CalendarClock,
  Clock,
} from 'lucide-react';
import { formatCurrency } from '@/lib/finance/calculations';

interface PersonLedgerDto {
  id: string;
  name: string;
  givenCount: number;
  borrowedCount: number;
  netBalance: number;
}

interface LoanSummaryDto {
  totalGiven: number;
  totalGivenPaid: number;
  totalGivenPrincipalPaid: number;
  totalGivenInterestPaid: number;
  totalGivenRemainingPrincipal: number;
  totalGivenRemainingInterest: number;
  totalGivenRemaining: number;
  interestToReceive: number;
  totalBorrowed: number;
  totalBorrowedPaid: number;
  totalBorrowedRemaining: number;
  interestToPay: number;
}

export default function LoansPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'given' | 'borrowed' | 'people'>('given');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isAddTransactionModalOpen, setIsAddTransactionModalOpen] = useState(false);

  const [loans, setLoans] = useState<LoanRecordDto[]>([]);
  const [people, setPeople] = useState<PersonLedgerDto[]>([]);
  const [summary, setSummary] = useState<LoanSummaryDto>({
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
  });
  const [loading, setLoading] = useState(true);

  const [addLoanModalType, setAddLoanModalType] = useState<'given' | 'borrowed' | null>(null);
  const [paymentLoan, setPaymentLoan] = useState<LoanRecordDto | null>(null);
  const [extendLoan, setExtendLoan] = useState<LoanRecordDto | null>(null);
  const [settlementLoan, setSettlementLoan] = useState<LoanRecordDto | null>(null);
  const [selectedLoan, setSelectedLoan] = useState<LoanRecordDto | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastSeqRef = useRef(0);

  const showToast = useCallback((variant: ToastState['variant'], message: string) => {
    toastSeqRef.current += 1;
    setToast({ id: toastSeqRef.current, variant, message });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const fetchLoansData = useCallback(async () => {
    try {
      const [lRes, pRes] = await Promise.all([
        fetch('/api/loans', { cache: 'no-store' }),
        fetch('/api/people', { cache: 'no-store' }),
      ]);
      const lData = await lRes.json().catch(() => null);
      const pData = await pRes.json().catch(() => null);

      if (!lRes.ok || !lData) {
        showToast('error', lData?.error || 'Failed to refresh loan records.');
        return;
      }

      const fetchedLoans: LoanRecordDto[] = lData.loans || [];
      setLoans(fetchedLoans);
      if (pRes.ok && pData) {
        setPeople(pData.people || []);
      }
      if (lData.summary) setSummary(lData.summary);

      setSelectedLoan((prev) => {
        if (!prev) return null;
        return fetchedLoans.find((l) => (l.id || l._id) === (prev.id || prev._id)) || null;
      });
    } catch (e) {
      console.error('Error fetching loans:', e);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [lRes, pRes] = await Promise.all([
          fetch('/api/loans', { cache: 'no-store' }),
          fetch('/api/people', { cache: 'no-store' }),
        ]);
        const lData = await lRes.json().catch(() => null);
        const pData = await pRes.json().catch(() => null);
        if (!active) return;
        if (lRes.ok && lData) {
          setLoans(lData.loans || []);
          if (lData.summary) setSummary(lData.summary);
        }
        if (pRes.ok && pData) {
          setPeople(pData.people || []);
        }
      } catch (e) {
        console.error('Error fetching loans:', e);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleDeleteLoan = async (loanId: string) => {
    if (!confirm('Delete this loan? This will remove the loan and its complete payment history.')) {
      return;
    }
    try {
      const res = await fetch(`/api/loans/${loanId}`, { method: 'DELETE' });
      if (res.ok) {
        setSelectedLoan(null);
        showToast('success', 'Loan deleted successfully.');
        fetchLoansData();
      } else {
        showToast('error', 'Failed to delete loan.');
      }
    } catch {
      showToast('error', 'Error deleting loan.');
    }
  };

  const currentTabLoans = loans.filter((l) => l.type === activeTab);
  const filteredLoans = currentTabLoans.filter((l) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'due_soon') return l.isDueSoon;
    return l.status === statusFilter;
  });

  const renderStatusBadge = (loan: LoanRecordDto) => {
    if (loan.displayStatus === 'Fully Paid') {
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" /> Fully Paid
        </span>
      );
    }
    if (loan.displayStatus === 'Overdue') {
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" /> Overdue ({loan.overdueDays}d)
        </span>
      );
    }
    if (loan.displayStatus === 'Due Soon') {
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300 flex items-center gap-1">
          <Clock className="w-3 h-3" /> Due Soon
        </span>
      );
    }
    if (loan.displayStatus === 'Partially Paid') {
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          Partially Paid
        </span>
      );
    }
    return (
      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
        Active
      </span>
    );
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F8FAF9] dark:bg-slate-950 text-gray-900 dark:text-slate-100">
      <Toast toast={toast} onDismiss={dismissToast} />
      <Header userName={user?.name} currency={user?.currency || 'INR'} />

      <div className="flex-1 max-w-6xl w-full mx-auto flex overflow-hidden">
        <DesktopSidebar onOpenAddModal={() => setIsAddTransactionModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 max-w-4xl pb-24 md:pb-6">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold text-gray-900 dark:text-white">
                Loans & Interest
              </h1>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Track Given &amp; Borrowed Money, interest schedules, due-date extensions &amp; full payment history
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setIsCalculatorOpen(true)}
                className="px-3 py-2 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <Calculator className="w-4 h-4 text-[#187A4E]" />
                <span className="hidden sm:inline">Interest Calculator</span>
              </button>

              <button
                type="button"
                onClick={() => setAddLoanModalType('given')}
                className="px-3 py-2 bg-[#187A4E] hover:bg-[#13633F] text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Record Given Money</span>
              </button>

              <button
                type="button"
                onClick={() => setAddLoanModalType('borrowed')}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Record Borrowed Money</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-gray-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('given')}
              className={`py-2.5 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
                activeTab === 'given'
                  ? 'border-[#187A4E] text-[#187A4E] dark:text-emerald-400'
                  : 'border-transparent text-gray-500 hover:text-gray-900'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>Money Given</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('borrowed')}
              className={`py-2.5 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
                activeTab === 'borrowed'
                  ? 'border-[#187A4E] text-[#187A4E] dark:text-emerald-400'
                  : 'border-transparent text-gray-500 hover:text-gray-900'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>Money Borrowed</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('people')}
              className={`py-2.5 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
                activeTab === 'people'
                  ? 'border-[#187A4E] text-[#187A4E] dark:text-emerald-400'
                  : 'border-transparent text-gray-500 hover:text-gray-900'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>People Ledger ({people.length})</span>
            </button>
          </div>

          {/* Money Given Summary Dashboard */}
          {activeTab === 'given' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs">
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">
                  Original Principal
                </span>
                <p className="text-base font-extrabold text-gray-900 dark:text-white mt-1">
                  <AnimatedMoney value={summary.totalGiven || 0} currency={user?.currency} />
                </p>
                <span className="text-[10px] text-gray-500">
                  Interest Exp: {formatCurrency(summary.interestToReceive || 0, user?.currency)}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs">
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">
                  Principal Received
                </span>
                <p className="text-base font-extrabold text-[#187A4E] dark:text-emerald-400 mt-1">
                  <AnimatedMoney
                    value={summary.totalGivenPrincipalPaid || 0}
                    currency={user?.currency}
                  />
                </p>
                <span className="text-[10px] text-gray-500">
                  Interest Rec: {formatCurrency(summary.totalGivenInterestPaid || 0, user?.currency)}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs">
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">
                  Remaining Principal
                </span>
                <p className="text-base font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                  <AnimatedMoney
                    value={summary.totalGivenRemainingPrincipal || 0}
                    currency={user?.currency}
                  />
                </p>
                <span className="text-[10px] text-gray-500">
                  Rem. Interest: {formatCurrency(summary.totalGivenRemainingInterest || 0, user?.currency)}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs">
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">
                  Total Outstanding
                </span>
                <p className="text-base font-extrabold text-red-600 dark:text-red-400 mt-1">
                  <AnimatedMoney
                    value={summary.totalGivenRemaining || 0}
                    currency={user?.currency}
                  />
                </p>
                <span className="text-[10px] text-gray-500">
                  Total Rec: {formatCurrency(summary.totalGivenPaid || 0, user?.currency)}
                </span>
              </div>
            </div>
          )}

          {/* Money Borrowed Summary Cards */}
          {activeTab === 'borrowed' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">
                  Total Borrowed
                </span>
                <p className="text-lg font-extrabold text-gray-900 dark:text-white mt-1">
                  <AnimatedMoney value={summary.totalBorrowed || 0} currency={user?.currency} />
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">
                  Total Paid
                </span>
                <p className="text-lg font-extrabold text-[#187A4E] dark:text-emerald-400 mt-1">
                  <AnimatedMoney value={summary.totalBorrowedPaid || 0} currency={user?.currency} />
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">
                  Remaining Outstanding
                </span>
                <p className="text-lg font-extrabold text-red-600 dark:text-red-400 mt-1">
                  <AnimatedMoney
                    value={summary.totalBorrowedRemaining || 0}
                    currency={user?.currency}
                  />
                </p>
              </div>
            </div>
          )}

          {/* Filter Bar */}
          {activeTab !== 'people' && (
            <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-1">
              <Filter className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              {[
                { key: 'all', label: 'All' },
                { key: 'active', label: 'Active' },
                { key: 'due_soon', label: 'Due Soon' },
                { key: 'partially_paid', label: 'Partially Paid' },
                { key: 'overdue', label: 'Overdue' },
                { key: 'paid', label: 'Fully Paid' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`px-3 py-1 rounded-full font-medium transition-colors whitespace-nowrap ${
                    statusFilter === f.key
                      ? 'bg-[#187A4E] text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {/* Loans List */}
          {activeTab !== 'people' && (
            <div className="space-y-3">
              {loading ? (
                <div className="p-8 text-center text-xs text-gray-400">Loading loans...</div>
              ) : filteredLoans.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-800 p-8 text-center space-y-3 shadow-xs">
                  <HandCoins className="w-8 h-8 text-[#187A4E] mx-auto" />
                  <p className="text-sm font-bold text-gray-800 dark:text-slate-200">
                    No matching loans found
                  </p>
                  <p className="text-xs text-gray-500">
                    Record money given or borrowed with flexible interest rates, durations, and payment tracking.
                  </p>
                  <div className="flex justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setAddLoanModalType('given')}
                      className="px-3.5 py-2 bg-[#187A4E] text-white font-bold text-xs rounded-lg shadow-xs"
                    >
                      + Record Given Money
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddLoanModalType('borrowed')}
                      className="px-3.5 py-2 bg-slate-800 text-white font-bold text-xs rounded-lg shadow-xs"
                    >
                      + Record Borrowed Money
                    </button>
                  </div>
                </div>
              ) : (
                filteredLoans.map((loan) => {
                  const isGiven = loan.type === 'given';
                  const isSettled = loan.status === 'paid';
                  const freqTag =
                    loan.interestFrequency === 'none'
                      ? 'Without Interest'
                      : loan.interestFrequency === 'weekly'
                      ? `${loan.interestRate}% / week`
                      : loan.interestFrequency === 'monthly'
                      ? `${loan.interestRate}% / month`
                      : `${loan.interestRate}% p.a.`;

                  return (
                    <div
                      key={loan.id || loan._id}
                      className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-800 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-emerald-500/50 transition-colors"
                    >
                      <div
                        onClick={() => setSelectedLoan(loan)}
                        className="space-y-1.5 cursor-pointer flex-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-extrabold text-gray-900 dark:text-white">
                            {loan.personName}
                          </h4>
                          {renderStatusBadge(loan)}
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300">
                            {freqTag}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                          <span>
                            {isGiven ? 'Principal' : 'Borrowed'}:{' '}
                            <strong className="text-gray-900 dark:text-white">
                              {formatCurrency(loan.principal, user?.currency)}
                            </strong>
                          </span>
                          <span>&bull;</span>
                          <span>
                            Interest Exp:{' '}
                            <strong className="text-gray-900 dark:text-white">
                              {formatCurrency(loan.totalInterestExpected, user?.currency)}
                            </strong>
                          </span>
                          <span>&bull;</span>
                          <span>
                            {isGiven ? 'Received' : 'Paid'}:{' '}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(loan.totalPaid, user?.currency)}
                            </strong>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-500 dark:text-slate-400">
                          <span>
                            Rem. Principal:{' '}
                            <strong>{formatCurrency(loan.remainingPrincipal, user?.currency)}</strong>
                          </span>
                          <span>&bull;</span>
                          <span>
                            Rem. Interest:{' '}
                            <strong>{formatCurrency(loan.remainingInterest, user?.currency)}</strong>
                          </span>
                          <span>&bull;</span>
                          <span>
                            Next Due:{' '}
                            <strong className="text-gray-800 dark:text-slate-200">
                              {new Date(loan.nextDueDate).toLocaleDateString('en-IN', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </strong>
                          </span>
                          {loan.hasExtensions && (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">
                              (Orig. Due:{' '}
                              {new Date(loan.originalDueDate).toLocaleDateString('en-IN', {
                                month: 'short',
                                day: 'numeric',
                              })}
                              )
                            </span>
                          )}
                        </div>

                        {loan.notes && (
                          <p className="text-[11px] text-gray-400 italic">&ldquo;{loan.notes}&rdquo;</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 text-right">
                        <div>
                          <p className="text-[10px] text-gray-400 uppercase font-semibold">
                            Outstanding
                          </p>
                          <p
                            className={`text-base font-extrabold ${
                              isSettled
                                ? 'text-gray-400 line-through'
                                : isGiven
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {formatCurrency(loan.remainingAmount || 0, user?.currency)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {!isSettled && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPaymentLoan(loan)}
                                className="px-3 py-1.5 bg-[#187A4E] hover:bg-[#13633F] text-white text-xs font-bold rounded-lg shadow-xs transition-colors flex items-center gap-1"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>Record Payment</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setExtendLoan(loan)}
                                className="p-2 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/60 rounded-lg border border-amber-200/70 dark:border-amber-900"
                                title="Extend Due Date"
                              >
                                <CalendarClock className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedLoan(loan)}
                            className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-slate-200 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800"
                            title="View History & Details"
                          >
                            <History className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* People Ledger */}
          {activeTab === 'people' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-800 divide-y divide-gray-100 dark:divide-slate-800 shadow-xs">
              {people.length === 0 ? (
                <div className="p-8 text-center space-y-2 text-xs text-gray-500">
                  No contacts found in your debt ledger yet.
                </div>
              ) : (
                people.map((p) => (
                  <div key={p.name} className="p-4 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-100 text-[#187A4E] dark:bg-emerald-950 dark:text-emerald-300 font-extrabold flex items-center justify-center text-sm shadow-xs">
                        {p.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="font-bold text-gray-900 dark:text-white text-sm">
                          {p.name}
                        </h4>
                        <p className="text-[11px] text-gray-500">
                          {p.givenCount || 0} Given &bull; {p.borrowedCount || 0} Borrowed
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="font-bold text-gray-900 dark:text-white">
                        Net Outstanding: {formatCurrency(p.netBalance || 0, user?.currency)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </main>
      </div>

      <MobileNav onOpenAddModal={() => setIsAddTransactionModalOpen(true)} />
      <AddTransactionModal
        isOpen={isAddTransactionModalOpen}
        onClose={() => setIsAddTransactionModalOpen(false)}
      />
      <InterestCalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
      />

      <LoanFormModal
        isOpen={addLoanModalType !== null}
        initialType={addLoanModalType || 'given'}
        currency={user?.currency || 'INR'}
        onClose={() => setAddLoanModalType(null)}
        onSuccess={(msg, createdLoan) => {
          if (createdLoan) {
            const newId = createdLoan.id || createdLoan._id;
            setLoans((prev) => [
              createdLoan,
              ...prev.filter((l) => (l.id || l._id) !== newId),
            ]);
            if (createdLoan.type === 'given' || createdLoan.type === 'borrowed') {
              setActiveTab(createdLoan.type);
            }
            setStatusFilter('all');
          }
          showToast('success', msg);
          void fetchLoansData();
        }}
        onError={(msg) => showToast('error', msg)}
      />

      <RecordPaymentModal
        loan={paymentLoan}
        currency={user?.currency || 'INR'}
        onClose={() => setPaymentLoan(null)}
        onSuccess={(msg) => {
          showToast('success', msg);
          fetchLoansData();
        }}
        onError={(msg) => showToast('error', msg)}
      />

      <ExtendDueDateModal
        loan={extendLoan}
        currency={user?.currency || 'INR'}
        onClose={() => setExtendLoan(null)}
        onSuccess={(msg, updatedLoan) => {
          if (updatedLoan) {
            const updId = updatedLoan.id || updatedLoan._id;
            setLoans((prev) =>
              prev.map((l) => ((l.id || l._id) === updId ? updatedLoan : l))
            );
          }
          showToast('success', msg);
          void fetchLoansData();
        }}
      />

      <SettlementCalculatorModal
        loan={settlementLoan}
        currency={user?.currency || 'INR'}
        onClose={() => setSettlementLoan(null)}
        onSuccess={(msg) => {
          showToast('success', msg);
          fetchLoansData();
        }}
        onError={(msg) => showToast('error', msg)}
      />

      <LoanDetailModal
        loan={selectedLoan}
        currency={user?.currency || 'INR'}
        onClose={() => setSelectedLoan(null)}
        onRecordPayment={(l) => {
          setSelectedLoan(null);
          setPaymentLoan(l);
        }}
        onExtendDueDate={(l) => {
          setSelectedLoan(null);
          setExtendLoan(l);
        }}
        onCalculateSettlement={(l) => {
          setSelectedLoan(null);
          setSettlementLoan(l);
        }}
        onDeleteLoan={handleDeleteLoan}
      />
    </div>
  );
}
