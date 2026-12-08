import {
  calculateLoanPayoffAtDate,
  LoanDurationUnit,
  LoanInputLike,
  LoanInterestFrequency,
  LoanPaymentInputLike,
  roundMoney,
  sortAndResolveChronologicalPayments,
  toUtcDayMs,
} from './loanCalculations';

export type StatementPaymentCategory =
  | 'Disbursement'
  | 'Interest'
  | 'Advance Interest'
  | 'Principal'
  | 'Custom'
  | 'Settlement';

export interface StatementExtensionItem {
  previousDueDate: string;
  newDueDate: string;
  extendedAt: string;
  additionalDays: number;
  reason: string;
}

export interface StatementTransactionEntry {
  id: string;
  paymentId?: string;
  receiptId?: string;
  sequenceNumber: number;
  transactionDate: string;
  description: string;
  paymentType: StatementPaymentCategory;
  paymentMethod: string;
  amountDisbursed: number;
  amountReceived: number;
  principalPaid: number;
  interestPaid: number;
  advanceInterestCreditAtTx: number;
  principalOutstandingAfter: number;
  interestOutstandingAfter: number;
  totalOutstandingAfter: number;
  isDisbursement: boolean;
  isSettlement: boolean;
  notes?: string;
}

export interface LoanStatementSummary {
  originalPrincipalGiven: number;
  totalPrincipalReceived: number;
  totalInterestAccrued: number;
  totalInterestReceived: number;
  advanceInterestCredit: number;
  overpaymentCredit: number;
  totalAmountReceived: number;
  outstandingPrincipal: number;
  remainingUnpaidInterest: number;
  finalOutstandingPayoff: number;
  elapsedDays: number;
  statementGenerationDate: string;
}

export interface LoanStatementData {
  branding: 'FINLYTICS';
  documentSubtitle: 'LOAN STATEMENT & PAYMENT HISTORY';
  loanReference: string;
  borrowerName: string;
  borrowerPhone: string;
  direction: 'given' | 'borrowed';
  currency: string;
  originalPrincipal: number;
  outstandingPrincipal: number;
  interestRate: number;
  interestType: 'simple' | 'compound';
  interestFrequency: LoanInterestFrequency | 'legacy';
  interestFrequencyLabel: string;
  loanStartDate: string;
  originalDurationValue: number;
  originalDurationUnit: LoanDurationUnit;
  originalDurationLabel: string;
  originalDueDate: string;
  currentDueDate: string;
  expectedCompletionDate: string;
  dueDateExtensions: StatementExtensionItem[];
  transactions: StatementTransactionEntry[];
  summary: LoanStatementSummary;
  status: string;
  isSettled: boolean;
  settledAt?: string;
  statementDate: string;
  generatedAt: string;
  notes?: string;
}

export interface IndividualPaymentReceiptData {
  branding: 'FINLYTICS';
  documentSubtitle: 'LOAN STATEMENT & PAYMENT HISTORY';
  receiptId: string;
  loanReference: string;
  borrowerName: string;
  borrowerPhone: string;
  direction: 'given' | 'borrowed';
  currency: string;
  paymentDate: string;
  amountReceived: number;
  principalPaid: number;
  interestPaid: number;
  advanceInterestCreditAtPayment: number;
  paymentType: Exclude<StatementPaymentCategory, 'Disbursement'>;
  paymentMethod: string;
  outstandingPrincipalAfter: number;
  remainingInterestAfter: number;
  totalRemainingBalanceAfter: number;
  receiptGeneratedAt: string;
  confirmationText: string;
  description: string;
  notes?: string;
}

export interface FinalSettlementReceiptData {
  branding: 'FINLYTICS';
  documentSubtitle: 'LOAN STATEMENT & PAYMENT HISTORY';
  receiptId: string;
  loanReference: string;
  borrowerName: string;
  borrowerPhone: string;
  direction: 'given' | 'borrowed';
  currency: string;
  originalPrincipal: number;
  totalInterestAccrued: number;
  totalPaymentsReceived: number;
  principalRepayments: number;
  interestPayments: number;
  advanceInterestCredits: number;
  overpaymentCredit: number;
  finalSettlementAmount: number;
  settlementDate: string;
  paymentMethod: string;
  finalStatus: 'FULLY PAID / SETTLED';
  receiptGeneratedAt: string;
  notes?: string;
}

function getShortId(rawId: string, length: number = 6): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!cleaned) return 'FIN001';
  return cleaned.slice(-length).padStart(length, '0');
}

function buildLoanReference(loan: LoanInputLike): string {
  const raw = loan._id?.toString() || loan.id || '';
  return raw ? `FIN-LN-${getShortId(raw, 6)}` : 'FIN-LN-PREVIEW';
}

function buildPaymentReceiptId(loanRef: string, seqIndex: number, paymentId: string): string {
  const suffix = getShortId(paymentId || `${seqIndex + 1}`, 4);
  return `FIN-RCP-${loanRef.replace('FIN-LN-', '')}-${String(seqIndex + 1).padStart(3, '0')}-${suffix}`;
}

function formatFrequencyLabel(
  freq: LoanInterestFrequency | 'legacy',
  rate: number
): string {
  if (freq === 'none' || rate <= 0) return 'Without Interest';
  if (freq === 'weekly') return `${rate}% Weekly`;
  if (freq === 'monthly') return `${rate}% Monthly`;
  return `${rate}% Annual`;
}

function resolvePaymentCategory(
  payment: LoanPaymentInputLike,
  principalPaid: number,
  interestPaid: number,
  advanceCreditAtTx: number
): Exclude<StatementPaymentCategory, 'Disbursement'> {
  if (payment.isSettlement || payment.allocationType === 'settlement') {
    return 'Settlement';
  }
  if (payment.allocationType === 'advance_interest') {
    return 'Advance Interest';
  }
  if (payment.allocationType === 'principal_only') {
    return 'Principal';
  }
  if (payment.allocationType === 'interest_only') {
    return advanceCreditAtTx > 0 ? 'Advance Interest' : 'Interest';
  }
  if (payment.allocationType === 'custom') {
    return 'Custom';
  }
  if (principalPaid > 0 && interestPaid === 0) {
    return 'Principal';
  }
  if (interestPaid > 0 && principalPaid === 0) {
    return advanceCreditAtTx > 0 ? 'Advance Interest' : 'Interest';
  }
  return 'Custom';
}

/**
 * Deduplicates payment rows cleanly by DB ID while preserving order of distinct records.
 */
function deduplicatePayments(payments: LoanPaymentInputLike[]): LoanPaymentInputLike[] {
  const seenIds = new Set<string>();
  const unique: LoanPaymentInputLike[] = [];

  for (const p of payments) {
    const pid = p._id?.toString() || p.id;
    if (pid) {
      if (seenIds.has(pid)) continue;
      seenIds.add(pid);
    }
    unique.push(p);
  }
  return unique;
}

/**
 * Builds the authoritative, complete Loan Statement & chronological balance history
 * anchored to Finalytics' exact elapsed-day calculation and settlement rules.
 */
export function buildLoanStatementData(
  loan: LoanInputLike,
  payments: LoanPaymentInputLike[] = [],
  options: {
    statementDate?: Date | string;
    borrowerPhone?: string;
    currency?: string;
    generatedAt?: Date | string;
  } = {}
): LoanStatementData {
  const generatedAtDate = options.generatedAt ? new Date(options.generatedAt) : new Date();
  const isClosed = loan.status === 'paid' && Boolean(loan.settledAt);

  let targetStatementDate = options.statementDate
    ? new Date(options.statementDate)
    : isClosed && loan.settledAt
      ? new Date(loan.settledAt)
      : generatedAtDate;

  if (Number.isNaN(targetStatementDate.getTime())) {
    targetStatementDate = generatedAtDate;
  }

  const startMs = toUtcDayMs(loan.startDate || loan.createdAt || targetStatementDate);
  if (toUtcDayMs(targetStatementDate) < startMs) {
    throw new Error('Statement date cannot be before the loan start date.');
  }

  // Frozen accrual date for closed loans when viewing after settledAt
  const effectiveStatementDate =
    isClosed && loan.settledAt && toUtcDayMs(targetStatementDate) > toUtcDayMs(loan.settledAt)
      ? new Date(loan.settledAt)
      : targetStatementDate;
  const statementDayMs = toUtcDayMs(targetStatementDate);

  const uniquePayments = deduplicatePayments(payments);
  const resolvedPayments = sortAndResolveChronologicalPayments(loan, uniquePayments, targetStatementDate);
  const paymentsUpToStatement = resolvedPayments.filter((rp) => rp.dayMs <= statementDayMs);

  const loanRef = buildLoanReference(loan);
  const originalPrincipal = roundMoney(Math.max(0, Number(loan.principal || 0)));
  const isGiven = loan.type === 'given';
  const durationUnit: LoanDurationUnit = loan.durationUnit || 'months';
  const durationValue =
    typeof loan.durationValue === 'number' && loan.durationValue > 0
      ? loan.durationValue
      : typeof loan.durationMonths === 'number' && loan.durationMonths > 0
        ? loan.durationMonths
        : 1;

  const startIso = new Date(loan.startDate || loan.createdAt || targetStatementDate).toISOString();
  const originalDueIso = new Date(loan.originalDueDate || loan.dueDate || startIso).toISOString();
  const currentDueIso = new Date(loan.dueDate || originalDueIso).toISOString();
  const expectedCompletionIso = new Date(
    loan.expectedCompletionDate || currentDueIso
  ).toISOString();

  const statementPayoff = calculateLoanPayoffAtDate(
    loan,
    paymentsUpToStatement.map((rp) => rp.payment),
    effectiveStatementDate
  );

  const transactions: StatementTransactionEntry[] = [
    {
      id: `disbursement_${loanRef}`,
      sequenceNumber: 1,
      transactionDate: startIso,
      description: isGiven
        ? `Loan Disbursement — Principal given to ${loan.personName}`
        : `Loan Disbursement — Principal borrowed from ${loan.personName}`,
      paymentType: 'Disbursement',
      paymentMethod: 'Disbursement',
      amountDisbursed: originalPrincipal,
      amountReceived: 0,
      principalPaid: 0,
      interestPaid: 0,
      advanceInterestCreditAtTx: 0,
      principalOutstandingAfter: originalPrincipal,
      interestOutstandingAfter: 0,
      totalOutstandingAfter: originalPrincipal,
      isDisbursement: true,
      isSettlement: false,
      notes: loan.notes || '',
    },
  ];

  // Replay each payment chronologically to determine exact historical balances immediately after it
  for (let i = 0; i < paymentsUpToStatement.length; i++) {
    const rp = paymentsUpToStatement[i];
    const p = rp.payment;
    const rawPayId = p._id?.toString() || p.id || `pay_${i + 1}`;
    const receiptId = buildPaymentReceiptId(loanRef, i, rawPayId);

    const paymentsSlice = paymentsUpToStatement.slice(0, i + 1).map((item) => item.payment);
    const snapDateMs = Math.max(startMs, rp.dayMs);
    const snapDate = new Date(snapDateMs);

    // Note: pass loan without settledAt closure clamp when inspecting intermediate historical rows before settlement
    const loanSnapshotContext: LoanInputLike =
      p.isSettlement && isClosed
        ? loan
        : {
          ...loan,
          status: 'active',
          settledAt: undefined,
        };

    const snapPayoff = calculateLoanPayoffAtDate(loanSnapshotContext, paymentsSlice, snapDate);

    // If this payment completed settlement, balance after is cleanly 0 (and overpayment credit noted)
    const isClosingSettlement = Boolean(
      (p.isSettlement && isClosed && i === paymentsUpToStatement.length - 1) ||
      (p.isSettlement && snapPayoff.totalSettlementAmount <= 0.01)
    );

    const principalAfter = isClosingSettlement ? 0 : snapPayoff.remainingPrincipal;
    const interestAfter = isClosingSettlement ? 0 : snapPayoff.remainingInterest;
    const totalAfter = isClosingSettlement ? 0 : snapPayoff.totalSettlementAmount;

    const advanceCreditAtTx =
      typeof p.advanceInterestCredit === 'number' && p.advanceInterestCredit > 0
        ? roundMoney(p.advanceInterestCredit)
        : snapPayoff.advanceInterestCredit;

    const category = resolvePaymentCategory(
      p,
      rp.principalPaid,
      rp.interestPaid,
      advanceCreditAtTx
    );

    const amountReceived = roundMoney(p.amount);
    const method = p.paymentMethod || 'UPI';

    const descParts: string[] = [];
    if (category === 'Settlement') {
      descParts.push(
        isClosingSettlement ? 'Final Settlement Payment' : 'Partial Settlement Payment'
      );
    } else if (category === 'Advance Interest') {
      descParts.push('Advance Interest Payment');
    } else if (category === 'Principal') {
      descParts.push('Principal Repayment');
    } else if (category === 'Interest') {
      descParts.push('Interest Payment');
    } else {
      descParts.push('Custom Payment Allocation');
    }
    if (p.notes?.trim()) {
      descParts.push(p.notes.trim());
    }

    transactions.push({
      id: rawPayId,
      paymentId: rawPayId,
      receiptId,
      sequenceNumber: i + 2,
      transactionDate: new Date(p.paymentDate || p.createdAt || startIso).toISOString(),
      description: descParts.join(' — '),
      paymentType: category,
      paymentMethod: method,
      amountDisbursed: 0,
      amountReceived,
      principalPaid: rp.principalPaid,
      interestPaid: rp.interestPaid,
      advanceInterestCreditAtTx: advanceCreditAtTx,
      principalOutstandingAfter: principalAfter,
      interestOutstandingAfter: interestAfter,
      totalOutstandingAfter: totalAfter,
      isDisbursement: false,
      isSettlement: Boolean(p.isSettlement),
      notes: p.notes || '',
    });
  }

  const extensions: StatementExtensionItem[] = (loan.dueDateExtensions || [])
    .map((ext) => {
      const prev = new Date(ext.previousDueDate);
      const next = new Date(ext.newDueDate);
      const addDays =
        typeof ext.additionalDays === 'number'
          ? ext.additionalDays
          : Math.max(0, Math.round((toUtcDayMs(next) - toUtcDayMs(prev)) / (24 * 60 * 60 * 1000)));
      return {
        previousDueDate: prev.toISOString(),
        newDueDate: next.toISOString(),
        extendedAt: new Date(ext.extendedAt).toISOString(),
        additionalDays: addDays,
        reason: ext.reason || '',
      };
    })
    .sort((a, b) => new Date(a.extendedAt).getTime() - new Date(b.extendedAt).getTime());

  const finalOutstandingPrincipal = isClosed ? 0 : statementPayoff.remainingPrincipal;
  const finalRemainingInterest = isClosed ? 0 : statementPayoff.remainingInterest;
  const finalPayoffAmount = isClosed ? 0 : statementPayoff.totalSettlementAmount;

  return {
    branding: 'FINLYTICS',
    documentSubtitle: 'LOAN STATEMENT & PAYMENT HISTORY',
    loanReference: loanRef,
    borrowerName: loan.personName,
    borrowerPhone: (options.borrowerPhone ?? loan.borrowerPhone ?? '').trim(),
    direction: loan.type,
    currency: options.currency || 'INR',
    originalPrincipal,
    outstandingPrincipal: finalOutstandingPrincipal,
    interestRate: statementPayoff.interestRate,
    interestType: statementPayoff.interestType,
    interestFrequency: statementPayoff.interestFrequency,
    interestFrequencyLabel: formatFrequencyLabel(
      statementPayoff.interestFrequency,
      statementPayoff.interestRate
    ),
    loanStartDate: startIso,
    originalDurationValue: durationValue,
    originalDurationUnit: durationUnit,
    originalDurationLabel: `${durationValue} ${durationUnit}`,
    originalDueDate: originalDueIso,
    currentDueDate: currentDueIso,
    expectedCompletionDate: expectedCompletionIso,
    dueDateExtensions: extensions,
    transactions,
    summary: {
      originalPrincipalGiven: originalPrincipal,
      totalPrincipalReceived: statementPayoff.principalAlreadyReceived,
      totalInterestAccrued: statementPayoff.interestAccruedUntilSettlement,
      totalInterestReceived: statementPayoff.interestAlreadyReceived,
      advanceInterestCredit: statementPayoff.advanceInterestCredit,
      overpaymentCredit: roundMoney(
        Math.max(statementPayoff.overpaymentCredit, loan.overpaymentCredit || 0)
      ),
      totalAmountReceived: statementPayoff.totalAlreadyReceived,
      outstandingPrincipal: finalOutstandingPrincipal,
      remainingUnpaidInterest: finalRemainingInterest,
      finalOutstandingPayoff: finalPayoffAmount,
      elapsedDays: statementPayoff.elapsedDays,
      statementGenerationDate: generatedAtDate.toISOString(),
    },
    status: isClosed ? 'paid' : loan.status || 'active',
    isSettled: isClosed,
    ...(loan.settledAt ? { settledAt: new Date(loan.settledAt).toISOString() } : {}),
    statementDate: effectiveStatementDate.toISOString(),
    generatedAt: generatedAtDate.toISOString(),
    notes: loan.notes || '',
  };
}

/**
 * Generates an Individual Payment Receipt with exact post-payment historical balances.
 */
export function buildPaymentReceiptData(
  loan: LoanInputLike,
  payments: LoanPaymentInputLike[],
  targetPaymentId: string,
  options: {
    borrowerPhone?: string;
    currency?: string;
    generatedAt?: Date | string;
  } = {}
): IndividualPaymentReceiptData {
  const generatedAtDate = options.generatedAt ? new Date(options.generatedAt) : new Date();
  const uniquePayments = deduplicatePayments(payments);
  const resolved = sortAndResolveChronologicalPayments(loan, uniquePayments, generatedAtDate);
  const targetIdx = resolved.findIndex(
    (rp) => (rp.payment._id?.toString() || rp.payment.id) === targetPaymentId
  );

  if (targetIdx === -1) {
    throw new Error('Payment record not found for this loan.');
  }

  const targetRow = resolved[targetIdx];
  const statementAtPayment = buildLoanStatementData(loan, uniquePayments, {
    statementDate: new Date(
      Math.max(toUtcDayMs(loan.startDate), toUtcDayMs(targetRow.payment.paymentDate))
    ),
    borrowerPhone: options.borrowerPhone,
    currency: options.currency,
    generatedAt: generatedAtDate,
  });

  const matchingTx = statementAtPayment.transactions.find(
    (tx) => !tx.isDisbursement && tx.paymentId === targetPaymentId
  );

  if (!matchingTx) {
    // Handle case where multiple identical payment timestamps exist up to statementDate
    const fallbackTx = statementAtPayment.transactions
      .filter((tx) => !tx.isDisbursement)
      .slice(-1)[0];
    if (!fallbackTx) {
      throw new Error('Unable to resolve payment transaction ledger row.');
    }
    return {
      branding: 'FINLYTICS',
      documentSubtitle: 'LOAN STATEMENT & PAYMENT HISTORY',
      receiptId: fallbackTx.receiptId || buildPaymentReceiptId(statementAtPayment.loanReference, targetIdx, targetPaymentId),
      loanReference: statementAtPayment.loanReference,
      borrowerName: statementAtPayment.borrowerName,
      borrowerPhone: statementAtPayment.borrowerPhone,
      direction: statementAtPayment.direction,
      currency: statementAtPayment.currency,
      paymentDate: fallbackTx.transactionDate,
      amountReceived: fallbackTx.amountReceived,
      principalPaid: fallbackTx.principalPaid,
      interestPaid: fallbackTx.interestPaid,
      advanceInterestCreditAtPayment: fallbackTx.advanceInterestCreditAtTx,
      paymentType: fallbackTx.paymentType as Exclude<StatementPaymentCategory, 'Disbursement'>,
      paymentMethod: fallbackTx.paymentMethod,
      outstandingPrincipalAfter: fallbackTx.principalOutstandingAfter,
      remainingInterestAfter: fallbackTx.interestOutstandingAfter,
      totalRemainingBalanceAfter: fallbackTx.totalOutstandingAfter,
      receiptGeneratedAt: generatedAtDate.toISOString(),
      confirmationText:
        loan.type === 'given'
          ? 'This receipt confirms that the above payment was received and credited to your Finalytics loan account.'
          : 'This receipt confirms that the above repayment was recorded in your Finalytics loan account.',
      description: fallbackTx.description,
      notes: fallbackTx.notes,
    };
  }

  return {
    branding: 'FINLYTICS',
    documentSubtitle: 'LOAN STATEMENT & PAYMENT HISTORY',
    receiptId:
      matchingTx.receiptId ||
      buildPaymentReceiptId(statementAtPayment.loanReference, targetIdx, targetPaymentId),
    loanReference: statementAtPayment.loanReference,
    borrowerName: statementAtPayment.borrowerName,
    borrowerPhone: statementAtPayment.borrowerPhone,
    direction: statementAtPayment.direction,
    currency: statementAtPayment.currency,
    paymentDate: matchingTx.transactionDate,
    amountReceived: matchingTx.amountReceived,
    principalPaid: matchingTx.principalPaid,
    interestPaid: matchingTx.interestPaid,
    advanceInterestCreditAtPayment: matchingTx.advanceInterestCreditAtTx,
    paymentType: matchingTx.paymentType as Exclude<StatementPaymentCategory, 'Disbursement'>,
    paymentMethod: matchingTx.paymentMethod,
    outstandingPrincipalAfter: matchingTx.principalOutstandingAfter,
    remainingInterestAfter: matchingTx.interestOutstandingAfter,
    totalRemainingBalanceAfter: matchingTx.totalOutstandingAfter,
    receiptGeneratedAt: generatedAtDate.toISOString(),
    confirmationText:
      loan.type === 'given'
        ? 'This receipt confirms that the above payment was received and credited to your Finalytics loan account.'
        : 'This receipt confirms that the above repayment was recorded in your Finalytics loan account.',
    description: matchingTx.description,
    notes: matchingTx.notes,
  };
}

/**
 * Generates a Final Settlement Receipt strictly for verified closed/settled loans.
 */
export function buildFinalSettlementReceiptData(
  loan: LoanInputLike,
  payments: LoanPaymentInputLike[],
  options: {
    borrowerPhone?: string;
    currency?: string;
    generatedAt?: Date | string;
  } = {}
): FinalSettlementReceiptData {
  if (loan.status !== 'paid' || !loan.settledAt) {
    throw new Error(
      'Final Settlement Receipt is only available after the loan is officially settled and closed.'
    );
  }

  const generatedAtDate = options.generatedAt ? new Date(options.generatedAt) : new Date();
  const statement = buildLoanStatementData(loan, payments, {
    statementDate: loan.settledAt,
    borrowerPhone: options.borrowerPhone,
    currency: options.currency,
    generatedAt: generatedAtDate,
  });

  if (statement.summary.finalOutstandingPayoff > 0.01) {
    throw new Error('Cannot issue Final Settlement Receipt while an unpaid balance remains.');
  }

  const paymentRows = statement.transactions.filter((tx) => !tx.isDisbursement);
  const closingSettlementTx =
    [...paymentRows].reverse().find((tx) => tx.isSettlement) ||
    paymentRows[paymentRows.length - 1];

  // Advance interest credits = interest paid exceeding accrued interest up to settlement (plus overpayment)
  const excessInterestOverAccrued = roundMoney(
    Math.max(0, statement.summary.totalInterestReceived - statement.summary.totalInterestAccrued)
  );
  const maxStepAdvanceCredit = paymentRows.reduce(
    (maxVal, row) => Math.max(maxVal, row.advanceInterestCreditAtTx || 0),
    0
  );
  const advanceInterestCredits = roundMoney(
    Math.max(
      excessInterestOverAccrued,
      maxStepAdvanceCredit,
      statement.summary.advanceInterestCredit
    )
  );

  const finalSettlementAmount = roundMoney(
    typeof loan.settlementAmount === 'number'
      ? loan.settlementAmount
      : closingSettlementTx?.amountReceived || 0
  );

  return {
    branding: 'FINLYTICS',
    documentSubtitle: 'LOAN STATEMENT & PAYMENT HISTORY',
    receiptId: `FIN-SET-${statement.loanReference.replace('FIN-LN-', '')}`,
    loanReference: statement.loanReference,
    borrowerName: statement.borrowerName,
    borrowerPhone: statement.borrowerPhone,
    direction: statement.direction,
    currency: statement.currency,
    originalPrincipal: statement.originalPrincipal,
    totalInterestAccrued: statement.summary.totalInterestAccrued,
    totalPaymentsReceived: statement.summary.totalAmountReceived,
    principalRepayments: statement.summary.totalPrincipalReceived,
    interestPayments: statement.summary.totalInterestReceived,
    advanceInterestCredits,
    overpaymentCredit: statement.summary.overpaymentCredit,
    finalSettlementAmount,
    settlementDate: new Date(loan.settledAt).toISOString(),
    paymentMethod: closingSettlementTx?.paymentMethod || 'UPI',
    finalStatus: 'FULLY PAID / SETTLED',
    receiptGeneratedAt: generatedAtDate.toISOString(),
    notes: closingSettlementTx?.notes || loan.notes || '',
  };
}
