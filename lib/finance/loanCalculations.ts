import { calculateInterest, InterestType, CompoundingFrequency } from './calculations';

export type LoanInterestFrequency = 'none' | 'weekly' | 'monthly';
export type LoanDurationUnit = 'days' | 'weeks' | 'months';
export type LoanDisplayStatus = 'Active' | 'Due Soon' | 'Overdue' | 'Partially Paid' | 'Fully Paid';

export interface DueDateExtensionRecord {
  previousDueDate: Date | string;
  newDueDate: Date | string;
  extendedAt: Date | string;
  additionalDays?: number;
  reason?: string;
}

export interface LoanActivityInput {
  type: 'loan_created' | 'payment_received' | 'due_date_extended' | 'loan_updated' | 'loan_settled';
  title: string;
  description: string;
  recordedAt: Date | string;
  amount?: number;
  principalPaid?: number;
  interestPaid?: number;
  outstandingAfter?: number;
}

export interface LoanInputLike {
  _id?: { toString: () => string } | string;
  id?: string;
  personName: string;
  borrowerPhone?: string;
  type: 'given' | 'borrowed';
  principal: number;
  interestRate?: number;
  interestType?: InterestType;
  compoundingFrequency?: CompoundingFrequency;
  interestFrequency?: LoanInterestFrequency;
  durationValue?: number;
  durationUnit?: LoanDurationUnit;
  durationMonths?: number;
  startDate: Date | string;
  dueDate: Date | string;
  originalDueDate?: Date | string;
  originalExpectedCompletionDate?: Date | string;
  expectedCompletionDate?: Date | string;
  nextDueDate?: Date | string;
  settledAt?: Date | string;
  settlementAmount?: number;
  settlementInterestAccrued?: number;
  overpaymentCredit?: number;
  notes?: string;
  status?: string;
  dueDateExtensions?: DueDateExtensionRecord[];
  activityHistory?: LoanActivityInput[];
  createdAt?: Date | string;
}

export interface LoanPaymentInputLike {
  _id?: { toString: () => string } | string;
  id?: string;
  amount: number;
  principalPaid?: number;
  interestPaid?: number;
  interestDueAtPayment?: number;
  advanceInterestCredit?: number;
  allocationType?:
  | 'auto'
  | 'interest_only'
  | 'advance_interest'
  | 'principal_only'
  | 'custom'
  | 'full'
  | 'settlement';
  paymentDate: Date | string;
  paymentMethod?: string;
  transactionRef?: string;
  notes?: string;
  outstandingAfter?: number;
  isSettlement?: boolean;
  settlementDate?: Date | string;
  accruedInterestAtPayment?: number;
  createdAt?: Date | string;
}

export interface TimelineEntry {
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
  transactionRef?: string;
  previousDueDate?: string;
  newDueDate?: string;
  reason?: string;
}

export interface LoanSettlementBreakdown {
  loanId: string;
  personName: string;
  type: 'given' | 'borrowed';
  originalPrincipal: number;
  interestFrequency: LoanInterestFrequency | 'legacy';
  interestRate: number;
  agreedPeriodInterest: number;
  interestType: InterestType;
  durationValue: number;
  durationUnit: LoanDurationUnit;
  originalAgreedPeriods: number;
  extendedPeriods: number;
  totalAgreedPeriods: number;
  startDate: string;
  originalDueDate: string;
  currentDueDate: string;
  expectedCompletionDate: string;
  settlementDate: string;
  dueDateExtensions: Array<{
    previousDueDate: string;
    newDueDate: string;
    extendedAt: string;
    additionalDays?: number;
    reason?: string;
  }>;
  elapsedDays: number;
  elapsedWeeks: number;
  periodsElapsed: number;
  baselineFullTermInterest: number;
  fullExpectedReturn: number;
  piecewiseFullTermInterest: number;
  interestAccruedUntilSettlement: number;
  interestCoveredByPayments: number;
  totalPayableUntilSettlement: number;
  interestSavedVsFullTerm: number;
  principalAlreadyReceived: number;
  interestAlreadyReceived: number;
  advanceInterestCredit: number;
  overpaymentCredit: number;
  totalAlreadyReceived: number;
  remainingPrincipal: number;
  remainingInterest: number;
  totalSettlementAmount: number;
  isAlreadyPaid: boolean;
  isPastDueDate: boolean;
  previousPaymentsCount: number;
}

export interface LoanComputedMetrics {
  originalPrincipal: number;
  interestFrequency: LoanInterestFrequency | 'legacy';
  interestRate: number;
  durationValue: number;
  durationUnit: LoanDurationUnit;
  originalTotalPeriods: number;
  extendedPeriods: number;
  totalPeriods: number;
  startDate: string;
  expectedCompletionDate: string;
  originalDueDate: string;
  currentDueDate: string;
  nextDueDate: string;
  settledAt?: string;
  settlementAmount?: number;
  settlementInterestAccrued?: number;
  overpaymentCredit: number;
  interestPerPeriodAtCurrentPrincipal: number;
  initialInterestPerPeriod: number;
  baselineTotalInterest: number;
  totalInterestExpected: number;
  interestAccruedToDate: number;
  advanceInterestCreditToDate: number;
  totalExpectedRepayment: number;
  principalPaid: number;
  interestPaid: number;
  totalPaid: number;
  remainingPrincipal: number;
  remainingInterest: number;
  remainingAmount: number;
  isOverdue: boolean;
  isDueSoon: boolean;
  overdueDays: number;
  status: 'active' | 'partially_paid' | 'overdue' | 'paid';
  displayStatus: LoanDisplayStatus;
  extensionsCount: number;
  hasExtensions: boolean;
  timeline: TimelineEntry[];
}

const MS_PER_DAY = 86_400_000;

/**
 * Normalizes any Date or ISO string to UTC midnight epoch ms for consistent day-count math.
 */
export function toUtcDayMs(dateInput: Date | string): number {
  const d = new Date(dateInput);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Rounds currency values safely to 2 decimal places avoiding IEEE-754 drift.
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Adds calendar months cleanly, clamping end-of-month dates (e.g. Jan 31 + 1m -> Feb 28/29).
 */
export function addMonthsSafe(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const wholeMonths = Math.trunc(months);
  const fractionalDays = Math.round((months - wholeMonths) * 30);

  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + wholeMonths);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));

  if (fractionalDays !== 0) {
    result.setTime(result.getTime() + fractionalDays * MS_PER_DAY);
  }
  return result;
}

export function addDurationToDate(
  startDateInput: Date | string,
  durationValue: number,
  durationUnit: LoanDurationUnit
): Date {
  const start = new Date(startDateInput);
  const safeVal = Math.max(0, durationValue);

  if (durationUnit === 'days') {
    return new Date(start.getTime() + safeVal * MS_PER_DAY);
  }
  if (durationUnit === 'weeks') {
    return new Date(start.getTime() + safeVal * 7 * MS_PER_DAY);
  }
  return new Date(start.getTime() + Math.round(safeVal * 30) * MS_PER_DAY);
}

/**
 * Computes the number of interest periods for a given loan duration and interest frequency.
 * Conversion assumptions (documented):
 * - 1 month = 4 weeks for weekly interest over a month-based duration (e.g. 2 months = 8 weeks).
 * - 1 week = 7 days; 1 month = 30 days for day-based partial periods.
 */
export function getTotalInterestPeriods(
  durationValue: number,
  durationUnit: LoanDurationUnit,
  interestFrequency: LoanInterestFrequency
): number {
  const val = Math.max(0, durationValue);
  if (interestFrequency === 'none' || val <= 0) {
    return 0;
  }

  if (interestFrequency === 'weekly') {
    if (durationUnit === 'weeks') return val;
    if (durationUnit === 'months') return val * 4;
    return val / 7;
  }

  // monthly
  if (durationUnit === 'months') return val;
  if (durationUnit === 'weeks') return val / 4;
  return val / 30;
}

export function computeInitialNextDueDate(
  startDateInput: Date | string,
  expectedEndDateInput: Date | string,
  interestFrequency: LoanInterestFrequency
): Date {
  void startDateInput;
  void interestFrequency;
  return new Date(expectedEndDateInput);
}

export function convertDurationToMonthsApprox(value: number, unit: LoanDurationUnit): number {
  if (unit === 'months') return value;
  if (unit === 'weeks') return roundMoney(value / 4);
  return roundMoney(value / 30);
}

function resolvePaymentSplit(
  payment: LoanPaymentInputLike,
  remainingPrincipalBefore: number,
  remainingInterestBefore: number,
  isZeroInterest: boolean
): { principalPaid: number; interestPaid: number } {
  // Use explicit persisted splits when present
  if (
    typeof payment.principalPaid === 'number' &&
    typeof payment.interestPaid === 'number' &&
    payment.principalPaid + payment.interestPaid > 0
  ) {
    return {
      principalPaid: roundMoney(Math.max(0, payment.principalPaid)),
      interestPaid: roundMoney(Math.max(0, payment.interestPaid)),
    };
  }

  const amt = roundMoney(Math.max(0, payment.amount));
  if (isZeroInterest) {
    return {
      principalPaid: roundMoney(Math.min(amt, Math.max(0, remainingPrincipalBefore))),
      interestPaid: 0,
    };
  }

  if (payment.allocationType === 'interest_only' || payment.allocationType === 'advance_interest') {
    return {
      principalPaid: 0,
      interestPaid: amt,
    };
  }

  if (payment.allocationType === 'principal_only') {
    return {
      principalPaid: amt,
      interestPaid: 0,
    };
  }

  // Legacy or auto allocation: pay interest first up to remainingInterestBefore, then principal
  const interestPart = roundMoney(Math.min(amt, Math.max(0, remainingInterestBefore)));
  const principalPart = roundMoney(Math.max(0, amt - interestPart));
  return {
    principalPaid: principalPart,
    interestPaid: interestPart,
  };
}

/**
 * Computes piecewise simple interest over [startMs, endMs] respecting principal repayments
 * from their effective payment dates so repaid principal never accrues future interest.
 */
function computePiecewiseSimpleInterest(params: {
  originalPrincipal: number;
  ratePerPeriod: number;
  resolvedFrequency: LoanInterestFrequency | 'legacy';
  originalPeriods: number;
  startMs: number;
  originalEndMs: number;
  expectedEndMs: number;
  horizonMs: number;
  principalEvents: Array<{ dateMs: number; principalPaid: number }>;
}): number {
  const {
    originalPrincipal,
    ratePerPeriod,
    resolvedFrequency,
    originalPeriods,
    startMs,
    originalEndMs,
    expectedEndMs,
    horizonMs,
    principalEvents,
  } = params;

  if (originalPrincipal <= 0 || ratePerPeriod <= 0) {
    return 0;
  }

  const origWindowMs = Math.max(1, originalEndMs - startMs);
  const clampedHorizon = Math.max(startMs, Math.min(expectedEndMs, horizonMs));

  let runningPrincipal = originalPrincipal;
  let cursorMs = startMs;
  let totalInterest = 0;

  const sortedEvents = [...principalEvents].sort((a, b) => a.dateMs - b.dateMs);
  const phase1End = Math.min(clampedHorizon, originalEndMs);

  // Phase 1: Original agreed term [startMs, originalEndMs]
  if (originalPeriods > 0) {
    for (const ev of sortedEvents) {
      const effectiveMs = Math.max(startMs, Math.min(expectedEndMs, ev.dateMs));
      if (effectiveMs <= phase1End && effectiveMs > cursorMs && runningPrincipal > 0) {
        const segmentPeriods = ((effectiveMs - cursorMs) / origWindowMs) * originalPeriods;
        totalInterest += (runningPrincipal * (ratePerPeriod / 100)) * segmentPeriods;
        cursorMs = effectiveMs;
      }
      if (effectiveMs <= phase1End) {
        runningPrincipal = Math.max(0, roundMoney(runningPrincipal - ev.principalPaid));
      }
    }

    if (phase1End > cursorMs && runningPrincipal > 0) {
      const remainingPeriods = ((phase1End - cursorMs) / origWindowMs) * originalPeriods;
      totalInterest += (runningPrincipal * (ratePerPeriod / 100)) * remainingPeriods;
      cursorMs = phase1End;
    }
  }

  // Phase 2: Extended term beyond originalEndMs (if extended and horizon reaches past originalEndMs)
  if (clampedHorizon > originalEndMs && expectedEndMs > originalEndMs) {
    const daysPerPeriod = resolvedFrequency === 'weekly' ? 7 : 30;
    cursorMs = Math.max(cursorMs, originalEndMs);

    for (const ev of sortedEvents) {
      const effectiveMs = Math.max(startMs, Math.min(expectedEndMs, ev.dateMs));
      if (effectiveMs <= originalEndMs) continue;
      if (effectiveMs <= clampedHorizon && effectiveMs > cursorMs && runningPrincipal > 0) {
        const segPeriods = ((effectiveMs - cursorMs) / MS_PER_DAY) / daysPerPeriod;
        totalInterest += (runningPrincipal * (ratePerPeriod / 100)) * segPeriods;
        cursorMs = effectiveMs;
      }
      if (effectiveMs <= clampedHorizon) {
        runningPrincipal = Math.max(0, roundMoney(runningPrincipal - ev.principalPaid));
      }
    }

    if (clampedHorizon > cursorMs && runningPrincipal > 0) {
      const remPeriods = ((clampedHorizon - cursorMs) / MS_PER_DAY) / daysPerPeriod;
      totalInterest += (runningPrincipal * (ratePerPeriod / 100)) * remPeriods;
    }
  }

  return roundMoney(totalInterest);
}

function formatShortDateUtc(dateInput: Date | string): string {
  return new Date(dateInput).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

interface ParsedLoanTerms {
  originalPrincipal: number;
  start: Date;
  currentDue: Date;
  originalDue: Date;
  originalCompletion: Date;
  expectedCompletion: Date;
  durationUnit: LoanDurationUnit;
  durationValue: number;
  interestRate: number;
  interestType: InterestType;
  compoundingFrequency: CompoundingFrequency;
  resolvedFrequency: LoanInterestFrequency | 'legacy';
  originalPeriods: number;
  extraPeriods: number;
  totalPeriods: number;
  startMs: number;
  originalEndMs: number;
  expectedEndMs: number;
  baselineOriginalInterest: number;
  baselineTotalInterest: number;
}

function parseLoanTerms(loan: LoanInputLike, fallbackDate: Date): ParsedLoanTerms {
  const originalPrincipal = roundMoney(Math.max(0, Number(loan.principal || 0)));
  const start = new Date(loan.startDate || loan.createdAt || fallbackDate);
  const currentDue = new Date(loan.dueDate || start);
  const originalDue = new Date(loan.originalDueDate || currentDue);

  const durationUnit: LoanDurationUnit = loan.durationUnit || 'months';
  const durationValue =
    typeof loan.durationValue === 'number' && loan.durationValue > 0
      ? loan.durationValue
      : typeof loan.durationMonths === 'number' && loan.durationMonths > 0
        ? loan.durationMonths
        : 1;

  const baseDefaultCompletion = loan.expectedCompletionDate
    ? new Date(loan.expectedCompletionDate)
    : loan.durationUnit
      ? addDurationToDate(start, durationValue, durationUnit)
      : originalDue;

  const originalCompletion = loan.originalExpectedCompletionDate
    ? new Date(loan.originalExpectedCompletionDate)
    : baseDefaultCompletion;

  const candidateExpected = loan.expectedCompletionDate
    ? new Date(loan.expectedCompletionDate)
    : originalCompletion;
  const expectedCompletion =
    candidateExpected.getTime() >= originalCompletion.getTime()
      ? candidateExpected
      : originalCompletion;

  const interestRate = Math.max(0, Number(loan.interestRate || 0));
  const interestType: InterestType = loan.interestType || 'simple';
  const compoundingFrequency: CompoundingFrequency = loan.compoundingFrequency || 'annual';

  // Determine interest frequency cleanly (preserving legacy loans without interestFrequency)
  const resolvedFrequency: LoanInterestFrequency | 'legacy' = loan.interestFrequency
    ? interestRate <= 0
      ? 'none'
      : loan.interestFrequency
    : interestRate <= 0
      ? 'none'
      : 'legacy';

  const originalPeriods =
    resolvedFrequency === 'legacy'
      ? convertDurationToMonthsApprox(durationValue, durationUnit)
      : resolvedFrequency === 'none'
        ? 0
        : getTotalInterestPeriods(durationValue, durationUnit, resolvedFrequency);

  const extraDays = Math.max(
    0,
    Math.round((toUtcDayMs(expectedCompletion) - toUtcDayMs(originalCompletion)) / MS_PER_DAY)
  );
  const extraPeriods =
    resolvedFrequency === 'none' || extraDays <= 0
      ? 0
      : resolvedFrequency === 'weekly'
        ? extraDays / 7
        : extraDays / 30;

  const totalPeriods = originalPeriods + extraPeriods;

  const startMs = start.getTime();
  const originalEndMs = Math.max(startMs + 1, originalCompletion.getTime());
  const expectedEndMs = Math.max(originalEndMs, expectedCompletion.getTime());

  let baselineOriginalInterest = 0;
  let baselineTotalInterest = 0;
  if (resolvedFrequency === 'none') {
    baselineOriginalInterest = 0;
    baselineTotalInterest = 0;
  } else if (resolvedFrequency === 'legacy') {
    const durationYears = (loan.durationMonths || durationValue || 12) / 12;
    baselineOriginalInterest = calculateInterest({
      principal: originalPrincipal,
      rate: interestRate,
      durationYears,
      interestType,
      compoundingFrequency,
    }).interestAmount;
    const extendedYears = durationYears + extraDays / 365;
    baselineTotalInterest =
      extraDays > 0
        ? calculateInterest({
          principal: originalPrincipal,
          rate: interestRate,
          durationYears: extendedYears,
          interestType,
          compoundingFrequency,
        }).interestAmount
        : baselineOriginalInterest;
  } else {
    baselineOriginalInterest = roundMoney(originalPrincipal * (interestRate / 100) * originalPeriods);
    baselineTotalInterest = roundMoney(originalPrincipal * (interestRate / 100) * totalPeriods);
  }

  return {
    originalPrincipal,
    start,
    currentDue,
    originalDue,
    originalCompletion,
    expectedCompletion,
    durationUnit,
    durationValue,
    interestRate,
    interestType,
    compoundingFrequency,
    resolvedFrequency,
    originalPeriods,
    extraPeriods,
    totalPeriods,
    startMs,
    originalEndMs,
    expectedEndMs,
    baselineOriginalInterest,
    baselineTotalInterest,
  };
}

interface ResolvedPaymentRow {
  payment: LoanPaymentInputLike;
  principalPaid: number;
  interestPaid: number;
  dateMs: number;
  dayMs: number;
}

function resolveChronologicalPayments(
  terms: ParsedLoanTerms,
  payments: LoanPaymentInputLike[]
): ResolvedPaymentRow[] {
  const chronologicalPayments = [...payments].sort((a, b) => {
    const tA = new Date(a.paymentDate || a.createdAt || 0).getTime();
    const tB = new Date(b.paymentDate || b.createdAt || 0).getTime();
    if (tA !== tB) return tA - tB;
    const cA = new Date(a.createdAt || 0).getTime();
    const cB = new Date(b.createdAt || 0).getTime();
    return cA - cB;
  });

  let runningPrincipalPaid = 0;
  let runningInterestPaid = 0;
  const resolved: ResolvedPaymentRow[] = [];

  for (const p of chronologicalPayments) {
    const principalEventsSoFar = resolved.map((rp) => ({
      dateMs: rp.dateMs,
      principalPaid: rp.principalPaid,
    }));

    const expectedInterestSoFar =
      terms.resolvedFrequency === 'none'
        ? 0
        : terms.resolvedFrequency === 'legacy'
          ? terms.baselineTotalInterest
          : computePiecewiseSimpleInterest({
            originalPrincipal: terms.originalPrincipal,
            ratePerPeriod: terms.interestRate,
            resolvedFrequency: terms.resolvedFrequency,
            originalPeriods: terms.originalPeriods,
            startMs: terms.startMs,
            originalEndMs: terms.originalEndMs,
            expectedEndMs: terms.expectedEndMs,
            horizonMs: terms.expectedEndMs,
            principalEvents: principalEventsSoFar,
          });

    const remPrincipalBefore = roundMoney(Math.max(0, terms.originalPrincipal - runningPrincipalPaid));
    const remInterestBefore = roundMoney(Math.max(0, expectedInterestSoFar - runningInterestPaid));

    const split = resolvePaymentSplit(
      p,
      remPrincipalBefore,
      remInterestBefore,
      terms.resolvedFrequency === 'none'
    );

    runningPrincipalPaid = roundMoney(runningPrincipalPaid + split.principalPaid);
    runningInterestPaid = roundMoney(runningInterestPaid + split.interestPaid);

    const paymentDateVal = new Date(p.paymentDate || p.createdAt || terms.start);
    resolved.push({
      payment: p,
      principalPaid: split.principalPaid,
      interestPaid: split.interestPaid,
      dateMs: paymentDateVal.getTime(),
      dayMs: toUtcDayMs(paymentDateVal),
    });
  }

  return resolved;
}

/**
 * Computes accrued simple/legacy interest from loan start up to `targetDate` using exact elapsed
 * calendar days (7-day week / 30-day month convention) and piecewise principal reduction.
 * Never includes unaccrued future interest or overdue extension penalties.
 */
function computeAccruedInterestByDays(params: {
  terms: ParsedLoanTerms;
  principalEvents: Array<{ dayMs: number; principalPaid: number }>;
  targetDate: Date | string;
}): { interestAccrued: number; periodsElapsed: number; elapsedDays: number } {
  const { terms, principalEvents, targetDate } = params;

  const startDayMs = toUtcDayMs(terms.start);
  const targetDayMs = toUtcDayMs(targetDate);

  if (targetDayMs < startDayMs) {
    throw new Error('Settlement date cannot be before the loan start date.');
  }

  const elapsedDays = Math.max(0, Math.round((targetDayMs - startDayMs) / MS_PER_DAY));

  if (
    terms.resolvedFrequency === 'none' ||
    terms.originalPrincipal <= 0 ||
    terms.interestRate <= 0 ||
    elapsedDays === 0
  ) {
    return { interestAccrued: 0, periodsElapsed: 0, elapsedDays };
  }

  const relevantEvents = principalEvents
    .filter((ev) => ev.principalPaid > 0 && ev.dayMs <= targetDayMs)
    .sort((a, b) => a.dayMs - b.dayMs);

  if (terms.resolvedFrequency === 'legacy') {
    let runningPrincipal = terms.originalPrincipal;
    let cursorDayMs = startDayMs;
    let totalInterest = 0;

    for (const ev of relevantEvents) {
      const evDay = Math.max(startDayMs, Math.min(targetDayMs, ev.dayMs));
      if (evDay > cursorDayMs && runningPrincipal > 0) {
        const segDays = (evDay - cursorDayMs) / MS_PER_DAY;
        totalInterest += calculateInterest({
          principal: runningPrincipal,
          rate: terms.interestRate,
          durationYears: segDays / 365,
          interestType: terms.interestType,
          compoundingFrequency: terms.compoundingFrequency,
        }).interestAmount;
        cursorDayMs = evDay;
      }
      runningPrincipal = Math.max(0, roundMoney(runningPrincipal - ev.principalPaid));
    }

    if (targetDayMs > cursorDayMs && runningPrincipal > 0) {
      const remDays = (targetDayMs - cursorDayMs) / MS_PER_DAY;
      totalInterest += calculateInterest({
        principal: runningPrincipal,
        rate: terms.interestRate,
        durationYears: remDays / 365,
        interestType: terms.interestType,
        compoundingFrequency: terms.compoundingFrequency,
      }).interestAmount;
    }

    return {
      interestAccrued: roundMoney(totalInterest),
      periodsElapsed: Number((elapsedDays / 30).toFixed(4)),
      elapsedDays,
    };
  }

  const daysPerPeriod = terms.resolvedFrequency === 'weekly' ? 7 : 30;
  let runningPrincipal = terms.originalPrincipal;
  let cursorDayMs = startDayMs;
  let periodsConsumed = 0;
  let rawInterest = 0;

  for (const ev of relevantEvents) {
    const evDay = Math.max(startDayMs, Math.min(targetDayMs, ev.dayMs));
    if (evDay > cursorDayMs && runningPrincipal > 0) {
      const segDays = (evDay - cursorDayMs) / MS_PER_DAY;
      const segPeriods = segDays / daysPerPeriod;
      rawInterest += runningPrincipal * (terms.interestRate / 100) * segPeriods;
      periodsConsumed += segPeriods;
      cursorDayMs = evDay;
    }
    runningPrincipal = Math.max(0, roundMoney(runningPrincipal - ev.principalPaid));
  }

  if (targetDayMs > cursorDayMs && runningPrincipal > 0) {
    const remDays = (targetDayMs - cursorDayMs) / MS_PER_DAY;
    const remPeriods = remDays / daysPerPeriod;
    rawInterest += runningPrincipal * (terms.interestRate / 100) * remPeriods;
    periodsConsumed += remPeriods;
  }

  return {
    interestAccrued: roundMoney(rawInterest),
    periodsElapsed: Number(periodsConsumed.toFixed(4)),
    elapsedDays,
  };
}

/**
 * Calculates early settlement or current-date payoff breakdown strictly up to `settlementDate`.
 * Accounts for all previous repayments on/before `settlementDate`, applies piecewise principal
 * reductions, avoids future/unused interest, and never double-counts paid interest.
 */
export function calculateLoanPayoffAtDate(
  loan: LoanInputLike,
  payments: LoanPaymentInputLike[] = [],
  settlementDate: Date | string = new Date()
): LoanSettlementBreakdown {
  const targetDate = new Date(settlementDate);
  if (Number.isNaN(targetDate.getTime())) {
    throw new Error('Invalid settlement date provided.');
  }

  const terms = parseLoanTerms(loan, targetDate);
  const startDayMs = toUtcDayMs(terms.start);
  const requestedDayMs = toUtcDayMs(targetDate);

  if (requestedDayMs < startDayMs) {
    throw new Error('Settlement date cannot be before the loan start date.');
  }

  // Once a loan is formally settled and closed, interest stops accruing after settledAt
  const settledDayMs =
    loan.settledAt && loan.status === 'paid' ? toUtcDayMs(loan.settledAt) : null;
  const effectiveTargetDate =
    settledDayMs !== null && requestedDayMs > settledDayMs
      ? new Date(loan.settledAt as Date | string)
      : targetDate;
  const settlementDayMs = toUtcDayMs(effectiveTargetDate);

  const resolvedPayments = resolveChronologicalPayments(terms, payments);
  const paymentsUpToSettlement = resolvedPayments.filter((rp) => rp.dayMs <= settlementDayMs);

  const allPrincipalEvents = resolvedPayments.map((rp) => ({
    dateMs: rp.dateMs,
    principalPaid: rp.principalPaid,
  }));

  const piecewiseFullTermInterest =
    terms.resolvedFrequency === 'none'
      ? 0
      : terms.resolvedFrequency === 'legacy'
        ? terms.baselineTotalInterest
        : computePiecewiseSimpleInterest({
          originalPrincipal: terms.originalPrincipal,
          ratePerPeriod: terms.interestRate,
          resolvedFrequency: terms.resolvedFrequency,
          originalPeriods: terms.originalPeriods,
          startMs: terms.startMs,
          originalEndMs: terms.originalEndMs,
          expectedEndMs: terms.expectedEndMs,
          horizonMs: terms.expectedEndMs,
          principalEvents: allPrincipalEvents,
        });

  const accrual = computeAccruedInterestByDays({
    terms,
    principalEvents: paymentsUpToSettlement.map((rp) => ({
      dayMs: rp.dayMs,
      principalPaid: rp.principalPaid,
    })),
    targetDate: effectiveTargetDate,
  });

  const principalAlreadyReceived = roundMoney(
    Math.min(
      terms.originalPrincipal,
      paymentsUpToSettlement.reduce((sum, rp) => sum + rp.principalPaid, 0)
    )
  );
  const interestAlreadyReceived = roundMoney(
    paymentsUpToSettlement.reduce((sum, rp) => sum + rp.interestPaid, 0)
  );
  const totalAlreadyReceived = roundMoney(principalAlreadyReceived + interestAlreadyReceived);

  const remainingPrincipal = roundMoney(
    Math.max(0, terms.originalPrincipal - principalAlreadyReceived)
  );
  // Authoritative settlement formula:
  // Outstanding Principal + Accrued Interest Until Settlement - All Interest/Advance Payments Received
  const interestCoveredByPayments = roundMoney(
    Math.min(interestAlreadyReceived, accrual.interestAccrued)
  );
  const netInterestAfterCredit = roundMoney(accrual.interestAccrued - interestAlreadyReceived);
  const remainingInterest = netInterestAfterCredit > 0 ? netInterestAfterCredit : 0;
  const advanceInterestCredit =
    netInterestAfterCredit < 0 ? roundMoney(Math.abs(netInterestAfterCredit)) : 0;
  const totalPayableUntilSettlement = roundMoney(
    remainingPrincipal + accrual.interestAccrued
  );
  const rawPayoff = roundMoney(
    remainingPrincipal + accrual.interestAccrued - interestAlreadyReceived
  );
  const totalSettlementAmount = rawPayoff > 0 ? rawPayoff : 0;
  const overpaymentCredit = rawPayoff < 0 ? roundMoney(Math.abs(rawPayoff)) : 0;
  const isClosedSettlement = settledDayMs !== null && rawPayoff <= 0.01;
  const finalRemainingPrincipal = isClosedSettlement ? 0 : remainingPrincipal;
  const finalRemainingInterest = isClosedSettlement ? 0 : remainingInterest;
  const elapsedWeeks = Number((accrual.elapsedDays / 7).toFixed(4));
  const agreedPeriodInterest =
    terms.resolvedFrequency === 'weekly' || terms.resolvedFrequency === 'monthly'
      ? roundMoney(terms.originalPrincipal * (terms.interestRate / 100))
      : 0;
  const fullExpectedReturn = roundMoney(terms.originalPrincipal + terms.baselineTotalInterest);

  const dueEndCheck = new Date(terms.currentDue);
  dueEndCheck.setHours(23, 59, 59, 999);
  const isAlreadyPaid = loan.status === 'paid';
  const isPastDueDate = targetDate.getTime() > dueEndCheck.getTime();

  return {
    loanId: loan._id?.toString() || loan.id || '',
    personName: loan.personName,
    type: loan.type,
    originalPrincipal: terms.originalPrincipal,
    interestFrequency: terms.resolvedFrequency,
    interestRate: terms.interestRate,
    agreedPeriodInterest,
    interestType: terms.interestType,
    durationValue: terms.durationValue,
    durationUnit: terms.durationUnit,
    originalAgreedPeriods: Number(terms.originalPeriods.toFixed(4)),
    extendedPeriods: Number(terms.extraPeriods.toFixed(4)),
    totalAgreedPeriods: Number(terms.totalPeriods.toFixed(4)),
    startDate: terms.start.toISOString(),
    originalDueDate: terms.originalDue.toISOString(),
    currentDueDate: terms.currentDue.toISOString(),
    expectedCompletionDate: terms.expectedCompletion.toISOString(),
    settlementDate: targetDate.toISOString(),
    dueDateExtensions: (loan.dueDateExtensions || []).map((ext) => ({
      previousDueDate: new Date(ext.previousDueDate).toISOString(),
      newDueDate: new Date(ext.newDueDate).toISOString(),
      extendedAt: new Date(ext.extendedAt).toISOString(),
      ...(typeof ext.additionalDays === 'number' ? { additionalDays: ext.additionalDays } : {}),
      ...(ext.reason ? { reason: ext.reason } : {}),
    })),
    elapsedDays: accrual.elapsedDays,
    elapsedWeeks,
    periodsElapsed: accrual.periodsElapsed,
    baselineFullTermInterest: terms.baselineTotalInterest,
    fullExpectedReturn,
    piecewiseFullTermInterest,
    interestAccruedUntilSettlement: accrual.interestAccrued,
    interestCoveredByPayments,
    totalPayableUntilSettlement,
    interestSavedVsFullTerm: roundMoney(
      Math.max(0, terms.baselineTotalInterest - accrual.interestAccrued)
    ),
    principalAlreadyReceived,
    interestAlreadyReceived,
    advanceInterestCredit,
    overpaymentCredit,
    totalAlreadyReceived,
    remainingPrincipal: finalRemainingPrincipal,
    remainingInterest: finalRemainingInterest,
    totalSettlementAmount,
    isAlreadyPaid,
    isPastDueDate,
    previousPaymentsCount: paymentsUpToSettlement.length,
  };
}

export interface ResolvedChronologicalPayment {
  payment: LoanPaymentInputLike;
  principalPaid: number;
  interestPaid: number;
  dateMs: number;
  dayMs: number;
}

/**
 * Sorts and resolves chronological payment principal/interest allocations using the loan engine rules.
 */
export function sortAndResolveChronologicalPayments(
  loan: LoanInputLike,
  payments: LoanPaymentInputLike[],
  referenceDate: Date = new Date()
): ResolvedChronologicalPayment[] {
  const terms = parseLoanTerms(loan, referenceDate);
  return resolveChronologicalPayments(terms, payments);
}

/**
 * Centralized single source of truth for Loan interest, balances, due dates, statuses, and timeline.
 */
export function calculateLoanScheduleAndBalances(
  loan: LoanInputLike,
  payments: LoanPaymentInputLike[] = [],
  asOfDate: Date = new Date()
): LoanComputedMetrics {
  const terms = parseLoanTerms(loan, asOfDate);
  const {
    originalPrincipal,
    start,
    currentDue,
    originalDue,
    expectedCompletion,
    durationUnit,
    durationValue,
    interestRate,
    resolvedFrequency,
    originalPeriods,
    totalPeriods,
    startMs,
    originalEndMs,
    expectedEndMs,
    baselineTotalInterest,
  } = terms;

  const resolvedPayments = resolveChronologicalPayments(terms, payments);
  const principalEvents = resolvedPayments.map((rp) => ({
    dateMs: rp.dateMs,
    principalPaid: rp.principalPaid,
  }));
  const principalDayEvents = resolvedPayments.map((rp) => ({
    dayMs: rp.dayMs,
    principalPaid: rp.principalPaid,
  }));

  let piecewiseFullTermInterest = baselineTotalInterest;
  if (resolvedFrequency === 'none') {
    piecewiseFullTermInterest = 0;
  } else if (resolvedFrequency !== 'legacy') {
    piecewiseFullTermInterest = computePiecewiseSimpleInterest({
      originalPrincipal,
      ratePerPeriod: interestRate,
      resolvedFrequency,
      originalPeriods,
      startMs,
      originalEndMs,
      expectedEndMs,
      horizonMs: expectedEndMs,
      principalEvents,
    });
  }

  let totalInterestExpected = piecewiseFullTermInterest;
  let interestAccruedToDate = piecewiseFullTermInterest;

  if (resolvedFrequency === 'none') {
    totalInterestExpected = 0;
    interestAccruedToDate = 0;
  } else if (loan.settledAt) {
    // Early/final settlement closes total expected interest at what accrued up to the actual settlement date
    const settledAccrual = computeAccruedInterestByDays({
      terms,
      principalEvents: principalDayEvents,
      targetDate: loan.settledAt,
    });
    totalInterestExpected = settledAccrual.interestAccrued;
    interestAccruedToDate = settledAccrual.interestAccrued;
  } else if (resolvedFrequency !== 'legacy') {
    if (toUtcDayMs(asOfDate) > toUtcDayMs(expectedCompletion)) {
      const overdueAccrual = computeAccruedInterestByDays({
        terms,
        principalEvents: principalDayEvents,
        targetDate: asOfDate,
      });
      interestAccruedToDate = overdueAccrual.interestAccrued;
      totalInterestExpected = Math.max(piecewiseFullTermInterest, interestAccruedToDate);
    } else {
      interestAccruedToDate = computePiecewiseSimpleInterest({
        originalPrincipal,
        ratePerPeriod: interestRate,
        resolvedFrequency,
        originalPeriods,
        startMs,
        originalEndMs,
        expectedEndMs,
        horizonMs: asOfDate.getTime(),
        principalEvents,
      });
    }
  }

  const principalPaid = roundMoney(
    Math.min(
      originalPrincipal,
      resolvedPayments.reduce((sum, rp) => sum + rp.principalPaid, 0)
    )
  );
  const interestPaid = roundMoney(
    resolvedPayments.reduce((sum, rp) => sum + rp.interestPaid, 0)
  );
  const totalPaid = roundMoney(principalPaid + interestPaid);

  const rawRemainingPrincipal = roundMoney(Math.max(0, originalPrincipal - principalPaid));
  const rawRemainingInterest = roundMoney(Math.max(0, totalInterestExpected - interestPaid));
  const advanceInterestCreditToDate = roundMoney(Math.max(0, interestPaid - interestAccruedToDate));
  const excessOverTotalInterest = roundMoney(Math.max(0, interestPaid - totalInterestExpected));

  let remainingPrincipal = rawRemainingPrincipal;
  let remainingInterest = rawRemainingInterest;
  const rawNetRemaining = roundMoney(
    rawRemainingPrincipal + rawRemainingInterest - excessOverTotalInterest
  );
  let remainingAmount = rawNetRemaining > 0 ? rawNetRemaining : 0;
  let overpaymentCredit = roundMoney(
    Math.max(loan.overpaymentCredit || 0, rawNetRemaining < 0 ? Math.abs(rawNetRemaining) : 0)
  );

  // When loan is formally settled, ensure applied advance credits close out remaining principal/interest cleanly
  if (loan.settledAt) {
    const rawSettledNet = roundMoney(originalPrincipal + totalInterestExpected - totalPaid);
    if (rawSettledNet <= 0.01) {
      remainingPrincipal = 0;
      remainingInterest = 0;
      remainingAmount = 0;
      overpaymentCredit = roundMoney(
        Math.max(loan.overpaymentCredit || 0, rawSettledNet < -0.01 ? Math.abs(rawSettledNet) : 0)
      );
    }
  }

  const totalExpectedRepayment = roundMoney(originalPrincipal + totalInterestExpected);

  const initialInterestPerPeriod =
    resolvedFrequency === 'weekly' || resolvedFrequency === 'monthly'
      ? roundMoney(originalPrincipal * (interestRate / 100))
      : 0;
  const interestPerPeriodAtCurrentPrincipal =
    resolvedFrequency === 'weekly' || resolvedFrequency === 'monthly'
      ? roundMoney(remainingPrincipal * (interestRate / 100))
      : 0;

  // Next due date calculation
  let nextDue = loan.nextDueDate ? new Date(loan.nextDueDate) : currentDue;
  if (nextDue.getTime() < currentDue.getTime()) {
    nextDue = currentDue;
  }

  // Overdue & Due Soon detection (comparing calendar dates cleanly)
  const nowStartOfDay = new Date(asOfDate);
  nowStartOfDay.setHours(0, 0, 0, 0);
  const dueEndCheck = new Date(currentDue);
  dueEndCheck.setHours(23, 59, 59, 999);

  const diffDaysToDue = Math.ceil((dueEndCheck.getTime() - asOfDate.getTime()) / MS_PER_DAY);
  const isSettled = remainingAmount <= 0.01;
  const isOverdue = !isSettled && asOfDate.getTime() > dueEndCheck.getTime();
  const isDueSoon = !isSettled && !isOverdue && diffDaysToDue <= 3 && diffDaysToDue >= 0;
  const overdueDays = isOverdue
    ? Math.max(1, Math.floor((asOfDate.getTime() - dueEndCheck.getTime()) / MS_PER_DAY))
    : 0;

  let status: 'active' | 'partially_paid' | 'overdue' | 'paid' = 'active';
  let displayStatus: LoanDisplayStatus = 'Active';

  if (isSettled) {
    status = 'paid';
    displayStatus = 'Fully Paid';
  } else if (isOverdue) {
    status = 'overdue';
    displayStatus = 'Overdue';
  } else if (isDueSoon) {
    status = totalPaid > 0 ? 'partially_paid' : 'active';
    displayStatus = 'Due Soon';
  } else if (totalPaid > 0) {
    status = 'partially_paid';
    displayStatus = 'Partially Paid';
  }

  // Build chronological timeline with running outstanding balances after each payment
  const timeline: TimelineEntry[] = [];
  const freqLabel =
    resolvedFrequency === 'none'
      ? 'Without Interest'
      : resolvedFrequency === 'weekly'
        ? `${interestRate}% / week`
        : resolvedFrequency === 'monthly'
          ? `${interestRate}% / month`
          : `${interestRate}% p.a. (${loan.interestType || 'simple'})`;

  const createdTimestamp = loan.createdAt ? new Date(loan.createdAt) : start;
  const creationTimelineDate =
    start.getTime() < createdTimestamp.getTime() ? start : createdTimestamp;

  timeline.push({
    id: `created_${loan._id?.toString() || loan.id || 'loan'}`,
    type: 'loan_created',
    title: loan.type === 'given' ? 'Money Given Recorded' : 'Money Borrowed Recorded',
    description: `${loan.type === 'given' ? 'Lent' : 'Borrowed'} ₹${originalPrincipal.toLocaleString('en-IN')} (${freqLabel}, Agreed Duration: ${durationValue} ${durationUnit}, Original Due: ${formatShortDateUtc(originalDue)})${loan.notes ? ` — ${loan.notes}` : ''}`,
    recordedAt: creationTimelineDate.toISOString(),
    amount: originalPrincipal,
    outstandingAfter: roundMoney(originalPrincipal + terms.baselineOriginalInterest),
  });

  // Track running balances for payment timeline entries
  let cumPrincipal = 0;
  let cumInterest = 0;
  for (let idx = 0; idx < resolvedPayments.length; idx++) {
    const rp = resolvedPayments[idx];
    cumPrincipal = roundMoney(cumPrincipal + rp.principalPaid);
    cumInterest = roundMoney(cumInterest + rp.interestPaid);

    const eventsUpToHere = resolvedPayments.slice(0, idx + 1).map((e) => ({
      dateMs: e.dateMs,
      principalPaid: e.principalPaid,
    }));

    const paymentRecordedDate = new Date(
      rp.payment.settlementDate || rp.payment.paymentDate || rp.payment.createdAt || start
    );

    const accruedToStep =
      typeof rp.payment.accruedInterestAtPayment === 'number'
        ? rp.payment.accruedInterestAtPayment
        : toUtcDayMs(paymentRecordedDate) >= toUtcDayMs(start)
          ? computeAccruedInterestByDays({
            terms,
            principalEvents: resolvedPayments.slice(0, idx + 1).map((e) => ({
              dayMs: e.dayMs,
              principalPaid: e.principalPaid,
            })),
            targetDate: paymentRecordedDate,
          }).interestAccrued
          : 0;

    const piecewiseAtStep =
      resolvedFrequency === 'none'
        ? 0
        : resolvedFrequency === 'legacy'
          ? baselineTotalInterest
          : computePiecewiseSimpleInterest({
            originalPrincipal,
            ratePerPeriod: interestRate,
            resolvedFrequency,
            originalPeriods,
            startMs,
            originalEndMs,
            expectedEndMs,
            horizonMs: expectedEndMs,
            principalEvents: eventsUpToHere,
          });

    const expectedInterestAtStep =
      rp.payment.isSettlement && loan.settledAt && idx === resolvedPayments.length - 1
        ? totalInterestExpected
        : toUtcDayMs(paymentRecordedDate) > toUtcDayMs(expectedCompletion)
          ? Math.max(piecewiseAtStep, accruedToStep)
          : piecewiseAtStep;

    const remainingPrincipalAtStep = roundMoney(Math.max(0, originalPrincipal - cumPrincipal));
    const remainingInterestAtStep = roundMoney(
      Math.max(0, expectedInterestAtStep - cumInterest)
    );
    const advanceInterestAtStep = roundMoney(Math.max(0, cumInterest - accruedToStep));

    const outstandingAfterStep =
      typeof rp.payment.outstandingAfter === 'number'
        ? rp.payment.outstandingAfter
        : roundMoney(remainingPrincipalAtStep + remainingInterestAtStep);

    const paymentAmt = roundMoney(rp.payment.amount);
    const isFinalSettlementEntry = Boolean(
      rp.payment.isSettlement && outstandingAfterStep <= 0.01
    );

    timeline.push({
      id: rp.payment._id?.toString() || rp.payment.id || `payment_${idx}`,
      type: isFinalSettlementEntry ? 'loan_settled' : 'payment_received',
      title: isFinalSettlementEntry
        ? 'Final Settlement Completed'
        : rp.payment.isSettlement
          ? 'Early Settlement Payment'
          : loan.type === 'given'
            ? 'Payment Received'
            : 'Payment Made',
      description: `${rp.payment.paymentMethod || 'UPI'} — Principal: ₹${rp.principalPaid.toLocaleString('en-IN')}, Interest: ₹${rp.interestPaid.toLocaleString('en-IN')} • Accrued to date: ₹${accruedToStep.toLocaleString('en-IN')}${rp.payment.notes ? ` (${rp.payment.notes})` : ''}`,
      recordedAt: paymentRecordedDate.toISOString(),
      amount: paymentAmt,
      principalPaid: rp.principalPaid,
      interestPaid: rp.interestPaid,
      advanceInterest: advanceInterestAtStep,
      accruedInterest: accruedToStep,
      remainingPrincipalAfter: remainingPrincipalAtStep,
      remainingInterestAfter: remainingInterestAtStep,
      outstandingAfter: outstandingAfterStep,
      paymentMethod: rp.payment.paymentMethod || 'UPI',
    });
  }

  // Due-date extensions
  const extensions = loan.dueDateExtensions || [];
  extensions.forEach((ext, idx) => {
    timeline.push({
      id: `ext_${idx}_${new Date(ext.extendedAt).getTime()}`,
      type: 'due_date_extended',
      title: 'Due Date Extended',
      description: `Changed from ${formatShortDateUtc(ext.previousDueDate)} to ${formatShortDateUtc(ext.newDueDate)}${ext.reason ? ` — Reason: ${ext.reason}` : ''}`,
      recordedAt: new Date(ext.extendedAt).toISOString(),
      previousDueDate: new Date(ext.previousDueDate).toISOString(),
      newDueDate: new Date(ext.newDueDate).toISOString(),
      reason: ext.reason || '',
    });
  });

  // Any explicit update log entries
  (loan.activityHistory || [])
    .filter((a) => a.type === 'loan_updated')
    .forEach((act, idx) => {
      timeline.push({
        id: `act_${idx}_${new Date(act.recordedAt).getTime()}`,
        type: act.type,
        title: act.title,
        description: act.description,
        recordedAt: new Date(act.recordedAt).toISOString(),
      });
    });

  timeline.sort((a, b) => {
    const diff = new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime();
    if (diff !== 0) return diff;
    if (a.type === 'loan_created') return -1;
    if (b.type === 'loan_created') return 1;
    return 0;
  });

  return {
    originalPrincipal,
    interestFrequency: resolvedFrequency,
    interestRate,
    durationValue,
    durationUnit,
    originalTotalPeriods: Number(originalPeriods.toFixed(4)),
    extendedPeriods: Number(terms.extraPeriods.toFixed(4)),
    totalPeriods: Number(totalPeriods.toFixed(4)),
    startDate: start.toISOString(),
    expectedCompletionDate: expectedCompletion.toISOString(),
    originalDueDate: originalDue.toISOString(),
    currentDueDate: currentDue.toISOString(),
    nextDueDate: nextDue.toISOString(),
    ...(loan.settledAt ? { settledAt: new Date(loan.settledAt).toISOString() } : {}),
    ...(typeof loan.settlementAmount === 'number'
      ? { settlementAmount: loan.settlementAmount }
      : {}),
    ...(typeof loan.settlementInterestAccrued === 'number'
      ? { settlementInterestAccrued: loan.settlementInterestAccrued }
      : {}),
    overpaymentCredit,
    interestPerPeriodAtCurrentPrincipal,
    initialInterestPerPeriod,
    baselineTotalInterest,
    totalInterestExpected,
    interestAccruedToDate,
    advanceInterestCreditToDate,
    totalExpectedRepayment,
    principalPaid,
    interestPaid,
    totalPaid,
    remainingPrincipal,
    remainingInterest,
    remainingAmount,
    isOverdue,
    isDueSoon,
    overdueDays,
    status,
    displayStatus,
    extensionsCount: extensions.length,
    hasExtensions: extensions.length > 0,
    timeline,
  };
}
