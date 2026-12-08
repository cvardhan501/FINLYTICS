'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Loader2,
  MessageCircle,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import { formatCurrency } from '@/lib/finance/calculations';
import type {
  FinalSettlementReceiptData,
  IndividualPaymentReceiptData,
  LoanStatementData,
} from '@/lib/finance/loanStatement';
import {
  BRAND_FOOTER_LINE_1,
  BRAND_FOOTER_LINE_2,
  buildPaymentReceiptWhatsAppMessage,
  buildSettlementReceiptWhatsAppMessage,
  buildStatementWhatsAppMessage,
  downloadPdfDocument,
  openWhatsAppWithText,
  printDocumentHtml,
  sharePdfViaDevice,
} from '@/lib/pdf/loanShareClient';

export type LoanDocumentTarget =
  | { kind: 'statement'; loanId: string; personName: string; borrowerPhone?: string; settledAt?: string; status?: string }
  | { kind: 'payment_receipt'; loanId: string; paymentId: string; personName: string; borrowerPhone?: string }
  | { kind: 'settlement_receipt'; loanId: string; personName: string; borrowerPhone?: string };

interface LoanDocumentModalProps {
  target: LoanDocumentTarget | null;
  onClose: () => void;
  onNotify?: (variant: 'success' | 'error', message: string) => void;
}

function fmtDate(d: string | Date): string {
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function escapePrintText(raw: string): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function LoanDocumentModal({ target, onClose, onNotify }: LoanDocumentModalProps) {
  if (!target) return null;
  const targetKey =
    target.kind === 'payment_receipt'
      ? `${target.kind}_${target.loanId}_${target.paymentId}`
      : `${target.kind}_${target.loanId}`;
  return <LoanDocumentModalInner key={targetKey} target={target} onClose={onClose} onNotify={onNotify} />;
}

function LoanDocumentModalInner({
  target,
  onClose,
  onNotify,
}: {
  target: LoanDocumentTarget;
  onClose: () => void;
  onNotify?: (variant: 'success' | 'error', message: string) => void;
}) {
  const defaultDateInput = useMemo(() => {
    if (target.kind === 'statement' && target.status === 'paid' && target.settledAt) {
      return new Date(target.settledAt).toISOString().split('T')[0];
    }
    return new Date().toISOString().split('T')[0];
  }, [target]);

  const [statementDate, setStatementDate] = useState<string>(defaultDateInput);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [statementData, setStatementData] = useState<LoanStatementData | null>(null);
  const [paymentReceipt, setPaymentReceipt] = useState<IndividualPaymentReceiptData | null>(null);
  const [settlementReceipt, setSettlementReceipt] = useState<FinalSettlementReceiptData | null>(null);

  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState(target.borrowerPhone || '');
  const [shareFeedback, setShareFeedback] = useState('');
  const [busyAction, setBusyAction] = useState<'pdf' | 'share' | null>(null);

  const jsonUrl = useMemo(() => {
    if (target.kind === 'statement') {
      return `/api/loans/${target.loanId}/statement?date=${encodeURIComponent(statementDate)}`;
    }
    if (target.kind === 'payment_receipt') {
      return `/api/loans/${target.loanId}/payments/${target.paymentId}/receipt`;
    }
    return `/api/loans/${target.loanId}/settlement/receipt`;
  }, [target, statementDate]);

  const loading = loadedUrl !== jsonUrl;
  const pdfUrl = useMemo(() => `${jsonUrl}${jsonUrl.includes('?') ? '&' : '?'}format=pdf`, [jsonUrl]);

  useEffect(() => {
    let active = true;

    fetch(jsonUrl, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok || !data) {
          setError(data?.error || 'Failed to load document preview.');
          return;
        }
        setError('');
        if (target.kind === 'statement') {
          setStatementData(data.statement);
          const phone = data.statement?.borrowerPhone || '';
          if (phone) setWhatsappPhone((prev) => prev || phone);
        } else if (target.kind === 'payment_receipt') {
          setPaymentReceipt(data.receipt);
          const phone = data.receipt?.borrowerPhone || '';
          if (phone) setWhatsappPhone((prev) => prev || phone);
        } else {
          setSettlementReceipt(data.receipt);
          const phone = data.receipt?.borrowerPhone || '';
          if (phone) setWhatsappPhone((prev) => prev || phone);
        }
      })
      .catch(() => {
        if (active) setError('Network error while loading loan document.');
      })
      .finally(() => {
        if (active) setLoadedUrl(jsonUrl);
      });

    return () => {
      active = false;
    };
  }, [jsonUrl, target.kind]);

  const docMeta = useMemo(() => {
    if (target.kind === 'statement' && statementData) {
      return {
        title: `Loan Statement — ${statementData.borrowerName}`,
        filename: `Finalytics-Loan-Statement-${statementData.loanReference}.pdf`,
        reference: `Loan Ref: ${statementData.loanReference}`,
        shareText: buildStatementWhatsAppMessage(statementData),
        currency: statementData.currency,
      };
    }
    if (target.kind === 'payment_receipt' && paymentReceipt) {
      return {
        title: `Payment Receipt — ${paymentReceipt.receiptId}`,
        filename: `Finalytics-Payment-Receipt-${paymentReceipt.receiptId}.pdf`,
        reference: `Receipt: ${paymentReceipt.receiptId}`,
        shareText: buildPaymentReceiptWhatsAppMessage(paymentReceipt),
        currency: paymentReceipt.currency,
      };
    }
    if (target.kind === 'settlement_receipt' && settlementReceipt) {
      return {
        title: `Final Settlement Receipt — ${settlementReceipt.receiptId}`,
        filename: `Finalytics-Settlement-Receipt-${settlementReceipt.receiptId}.pdf`,
        reference: `Settlement Receipt: ${settlementReceipt.receiptId}`,
        shareText: buildSettlementReceiptWhatsAppMessage(settlementReceipt),
        currency: settlementReceipt.currency,
      };
    }
    return null;
  }, [target.kind, statementData, paymentReceipt, settlementReceipt]);

  const handleDownloadPdf = async () => {
    if (!docMeta) return;
    setBusyAction('pdf');
    setShareFeedback('');
    try {
      await downloadPdfDocument(pdfUrl, docMeta.filename);
      onNotify?.('success', `Downloaded ${docMeta.filename}`);
      setShareFeedback(`PDF downloaded: ${docMeta.filename}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF download failed.';
      onNotify?.('error', msg);
      setShareFeedback(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeShare = async () => {
    if (!docMeta) return;
    setBusyAction('share');
    setShareFeedback('');
    try {
      const result = await sharePdfViaDevice({
        pdfUrl,
        filename: docMeta.filename,
        title: docMeta.title,
        text: docMeta.shareText,
      });
      setShareFeedback(result.message);
      if (result.status === 'shared') {
        onNotify?.('success', result.message);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleWhatsAppSend = () => {
    if (!docMeta) return;
    const res = openWhatsAppWithText({
      phone: whatsappPhone,
      message: docMeta.shareText,
    });
    if (!res.opened) {
      const errMsg = res.error || 'Could not open WhatsApp.';
      setShareFeedback(errMsg);
      onNotify?.('error', errMsg);
      return;
    }
    const notice =
      'WhatsApp opened with pre-filled summary. Download & attach the PDF file inside WhatsApp if needed, then tap Send.';
    setShareFeedback(notice);
  };

  const handleCopyText = async () => {
    if (!docMeta) return;
    try {
      await navigator.clipboard.writeText(docMeta.shareText);
      setShareFeedback('Document summary copied to clipboard.');
      onNotify?.('success', 'Summary copied to clipboard.');
    } catch {
      setShareFeedback('Unable to copy automatically — please download the PDF instead.');
    }
  };

  const handlePrint = () => {
    if (!docMeta) return;
    let bodyHtml = '';

    if (target.kind === 'statement' && statementData) {
      const cur = statementData.currency;
      const extHtml =
        statementData.dueDateExtensions.length > 0
          ? `<h2>Due-Date Extensions (${statementData.dueDateExtensions.length})</h2>
             <table class="data">
               <thead><tr><th>Extended On</th><th>Previous Due</th><th>Revised Due</th><th>Days</th><th>Reason</th></tr></thead>
               <tbody>
                 ${statementData.dueDateExtensions
                   .map(
                     (ext) =>
                       `<tr><td>${escapePrintText(fmtDate(ext.extendedAt))}</td><td>${escapePrintText(fmtDate(ext.previousDueDate))}</td><td>${escapePrintText(fmtDate(ext.newDueDate))}</td><td>+${ext.additionalDays}d</td><td>${escapePrintText(ext.reason || 'Due date extended')}</td></tr>`
                   )
                   .join('')}
               </tbody>
             </table>`
          : '';

      const txHtml = `<h2>Complete Transaction &amp; Payment History</h2>
        <table class="data">
          <thead>
            <tr><th>Date</th><th>Description &amp; Method</th><th>Type</th><th class="num">Amount</th><th class="num">Prin. After</th><th class="num">Int. After</th><th class="num">Bal. After</th></tr>
          </thead>
          <tbody>
            ${statementData.transactions
              .map(
                (tx) => `<tr>
                  <td>${escapePrintText(fmtDate(tx.transactionDate))}</td>
                  <td>${escapePrintText(tx.description)}${tx.isDisbursement ? '' : ` (${escapePrintText(tx.paymentMethod)})`}</td>
                  <td>${escapePrintText(tx.paymentType)}</td>
                  <td class="num">${escapePrintText(formatCurrency(tx.isDisbursement ? tx.amountDisbursed : tx.amountReceived, cur))}</td>
                  <td class="num">${escapePrintText(formatCurrency(tx.principalOutstandingAfter, cur))}</td>
                  <td class="num">${escapePrintText(formatCurrency(tx.interestOutstandingAfter, cur))}</td>
                  <td class="num">${escapePrintText(formatCurrency(tx.totalOutstandingAfter, cur))}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`;

      bodyHtml = `
        <div class="grid">
          <div><div class="kv-label">Borrower Name</div><div class="kv-val">${escapePrintText(statementData.borrowerName)}</div></div>
          <div><div class="kv-label">Borrower Phone</div><div class="kv-val">${escapePrintText(statementData.borrowerPhone || 'Not provided')}</div></div>
          <div><div class="kv-label">Original Principal</div><div class="kv-val">${escapePrintText(formatCurrency(statementData.originalPrincipal, cur))}</div></div>
          <div><div class="kv-label">Outstanding Principal</div><div class="kv-val">${escapePrintText(formatCurrency(statementData.outstandingPrincipal, cur))}</div></div>
          <div><div class="kv-label">Interest Rate &amp; Basis</div><div class="kv-val">${escapePrintText(statementData.interestFrequencyLabel)}</div></div>
          <div><div class="kv-label">Original Duration</div><div class="kv-val">${escapePrintText(statementData.originalDurationLabel)}</div></div>
          <div><div class="kv-label">Loan Start Date</div><div class="kv-val">${escapePrintText(fmtDate(statementData.loanStartDate))}</div></div>
          <div><div class="kv-label">Original / Current Due Date</div><div class="kv-val">${escapePrintText(fmtDate(statementData.originalDueDate))} / ${escapePrintText(fmtDate(statementData.currentDueDate))}</div></div>
        </div>
        ${extHtml}
        ${txHtml}
        <h2>Statement Summary (As Of ${escapePrintText(fmtDate(statementData.statementDate))})</h2>
        <div class="summary-box">
          <div class="summary-row"><span>Original Principal Given</span><span>${escapePrintText(formatCurrency(statementData.summary.originalPrincipalGiven, cur))}</span></div>
          <div class="summary-row"><span>Total Principal Received</span><span>${escapePrintText(formatCurrency(statementData.summary.totalPrincipalReceived, cur))}</span></div>
          <div class="summary-row"><span>Total Interest Accrued (${statementData.summary.elapsedDays} days)</span><span>${escapePrintText(formatCurrency(statementData.summary.totalInterestAccrued, cur))}</span></div>
          <div class="summary-row"><span>Total Interest Received</span><span>${escapePrintText(formatCurrency(statementData.summary.totalInterestReceived, cur))}</span></div>
          <div class="summary-row"><span>Advance Interest Credit</span><span>${escapePrintText(formatCurrency(statementData.summary.advanceInterestCredit, cur))}</span></div>
          <div class="summary-row"><span>Total Amount Received</span><span><strong>${escapePrintText(formatCurrency(statementData.summary.totalAmountReceived, cur))}</strong></span></div>
          <div class="summary-row"><span>Outstanding Principal</span><span>${escapePrintText(formatCurrency(statementData.summary.outstandingPrincipal, cur))}</span></div>
          <div class="summary-row"><span>Remaining Unpaid Interest</span><span>${escapePrintText(formatCurrency(statementData.summary.remainingUnpaidInterest, cur))}</span></div>
          <div class="summary-row highlight"><span>Final Outstanding Payoff Amount</span><span>${escapePrintText(formatCurrency(statementData.summary.finalOutstandingPayoff, cur))}</span></div>
          <div class="summary-row"><span>Statement Generation Date</span><span>${escapePrintText(fmtDate(statementData.summary.statementGenerationDate))}</span></div>
        </div>`;
    } else if (target.kind === 'payment_receipt' && paymentReceipt) {
      const cur = paymentReceipt.currency;
      bodyHtml = `
        <h2>Payment Receipt Confirmation</h2>
        <p>${escapePrintText(paymentReceipt.confirmationText)}</p>
        <div class="summary-box">
          <div class="summary-row"><span>Receipt ID</span><span><strong>${escapePrintText(paymentReceipt.receiptId)}</strong></span></div>
          <div class="summary-row"><span>Loan Reference</span><span>${escapePrintText(paymentReceipt.loanReference)}</span></div>
          <div class="summary-row"><span>Borrower Name</span><span><strong>${escapePrintText(paymentReceipt.borrowerName)}</strong></span></div>
          <div class="summary-row"><span>Payment Date</span><span>${escapePrintText(fmtDate(paymentReceipt.paymentDate))}</span></div>
          <div class="summary-row highlight"><span>Amount Received</span><span>${escapePrintText(formatCurrency(paymentReceipt.amountReceived, cur))}</span></div>
          <div class="summary-row"><span>Payment Type</span><span>${escapePrintText(paymentReceipt.paymentType)}</span></div>
          <div class="summary-row"><span>Payment Method</span><span>${escapePrintText(paymentReceipt.paymentMethod)}</span></div>
          <div class="summary-row"><span>Outstanding Principal After Payment</span><span>${escapePrintText(formatCurrency(paymentReceipt.outstandingPrincipalAfter, cur))}</span></div>
          <div class="summary-row"><span>Remaining Interest After Payment</span><span>${escapePrintText(formatCurrency(paymentReceipt.remainingInterestAfter, cur))}</span></div>
          <div class="summary-row highlight"><span>Total Remaining Balance After Payment</span><span>${escapePrintText(formatCurrency(paymentReceipt.totalRemainingBalanceAfter, cur))}</span></div>
          <div class="summary-row"><span>Receipt Generation Date</span><span>${escapePrintText(fmtDate(paymentReceipt.receiptGeneratedAt))}</span></div>
        </div>`;
    } else if (target.kind === 'settlement_receipt' && settlementReceipt) {
      const cur = settlementReceipt.currency;
      bodyHtml = `
        <h2>Final Settlement Receipt — ${escapePrintText(settlementReceipt.finalStatus)}</h2>
        <div class="summary-box">
          <div class="summary-row"><span>Receipt ID</span><span><strong>${escapePrintText(settlementReceipt.receiptId)}</strong></span></div>
          <div class="summary-row"><span>Loan Reference</span><span>${escapePrintText(settlementReceipt.loanReference)}</span></div>
          <div class="summary-row"><span>Borrower Name</span><span><strong>${escapePrintText(settlementReceipt.borrowerName)}</strong></span></div>
          <div class="summary-row"><span>Original Principal</span><span>${escapePrintText(formatCurrency(settlementReceipt.originalPrincipal, cur))}</span></div>
          <div class="summary-row"><span>Total Interest Accrued</span><span>${escapePrintText(formatCurrency(settlementReceipt.totalInterestAccrued, cur))}</span></div>
          <div class="summary-row"><span>Principal Repayments</span><span>${escapePrintText(formatCurrency(settlementReceipt.principalRepayments, cur))}</span></div>
          <div class="summary-row"><span>Interest Payments</span><span>${escapePrintText(formatCurrency(settlementReceipt.interestPayments, cur))}</span></div>
          <div class="summary-row"><span>Advance Interest Credits</span><span>${escapePrintText(formatCurrency(settlementReceipt.advanceInterestCredits, cur))}</span></div>
          <div class="summary-row"><span>Total Payments Received</span><span><strong>${escapePrintText(formatCurrency(settlementReceipt.totalPaymentsReceived, cur))}</strong></span></div>
          <div class="summary-row highlight"><span>Final Settlement Amount</span><span>${escapePrintText(formatCurrency(settlementReceipt.finalSettlementAmount, cur))}</span></div>
          <div class="summary-row"><span>Settlement Date</span><span>${escapePrintText(fmtDate(settlementReceipt.settlementDate))}</span></div>
          <div class="summary-row highlight"><span>Final Status</span><span>${escapePrintText(settlementReceipt.finalStatus)}</span></div>
          <div class="summary-row"><span>Receipt Generation Date</span><span>${escapePrintText(fmtDate(settlementReceipt.receiptGeneratedAt))}</span></div>
        </div>`;
    }

    printDocumentHtml(docMeta.title, bodyHtml, docMeta.reference);
  };

  return (
    <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full shadow-2xl border border-gray-200 dark:border-slate-800 flex flex-col max-h-[94vh] overflow-hidden text-xs">
        {/* Top Action Toolbar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-gray-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gray-50 dark:bg-slate-900/95">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#187A4E] text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">
                {target.kind === 'statement'
                  ? 'Loan Statement & Payment History'
                  : target.kind === 'payment_receipt'
                    ? 'Payment Receipt'
                    : 'Final Settlement Receipt'}
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {target.personName}
                {docMeta ? ` • ${docMeta.reference}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-1.5">
            {target.kind === 'statement' && (
              <label className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 px-2 py-1 rounded-lg">
                <span>As Of:</span>
                <input
                  type="date"
                  value={statementDate}
                  onChange={(e) => setStatementDate(e.target.value)}
                  className="bg-transparent font-semibold text-gray-900 dark:text-white focus:outline-hidden"
                />
              </label>
            )}

            <button
              type="button"
              disabled={loading || !!error || busyAction === 'pdf'}
              onClick={handleDownloadPdf}
              className="px-2.5 py-1.5 bg-[#187A4E] hover:bg-[#13633F] disabled:opacity-50 text-white font-bold rounded-lg flex items-center gap-1.5"
            >
              {busyAction === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              disabled={loading || !!error}
              onClick={handlePrint}
              className="px-2.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-700 text-gray-800 dark:text-slate-200 font-bold rounded-lg flex items-center gap-1.5 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              disabled={loading || !!error || busyAction === 'share'}
              onClick={handleNativeShare}
              className="px-2.5 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-bold rounded-lg flex items-center gap-1.5 disabled:opacity-50"
            >
              {busyAction === 'share' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>Share</span>
            </button>

            <button
              type="button"
              disabled={loading || !!error}
              onClick={() => setWhatsappOpen((prev) => !prev)}
              className="px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-[#187A4E] dark:text-emerald-300 font-bold rounded-lg flex items-center gap-1.5 disabled:opacity-50"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-slate-200 rounded-lg"
              aria-label="Close document preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* WhatsApp & Fallback Share Drawer */}
        {whatsappOpen && !loading && !error && docMeta && (
          <div className="px-4 sm:px-6 py-3 bg-emerald-50/70 dark:bg-emerald-950/30 border-b border-emerald-200 dark:border-emerald-900 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1">
                <label className="block text-[10px] font-bold uppercase text-emerald-900 dark:text-emerald-200 mb-1">
                  Borrower WhatsApp Number (optional — leave blank to pick contact in WhatsApp)
                </label>
                <input
                  type="tel"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  placeholder="e.g. 9876543210 or +919876543210"
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-gray-900 dark:text-white"
                />
              </div>
              <div className="flex items-center gap-2 pt-3 sm:pt-4">
                <button
                  type="button"
                  onClick={handleWhatsAppSend}
                  className="px-3 py-1.5 bg-[#187A4E] hover:bg-[#13633F] text-white font-bold rounded-lg flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Open WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-200 font-semibold rounded-lg flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Text</span>
                </button>
              </div>
            </div>
            <p className="text-[10px] text-emerald-800 dark:text-emerald-300">
              Note: On desktop browsers where WhatsApp Web cannot directly auto-attach PDF files, use
              &ldquo;Download PDF&rdquo; and attach the file inside WhatsApp alongside this summary, or
              use &ldquo;Share&rdquo; on mobile devices to send the PDF directly.
            </p>
          </div>
        )}

        {shareFeedback && (
          <div className="px-4 sm:px-6 py-2 bg-blue-50 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-900 text-[11px] text-blue-800 dark:text-blue-200 font-medium">
            {shareFeedback}
          </div>
        )}

        {/* Scrollable Financial Document Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-gray-100/70 dark:bg-slate-950/60">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-gray-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#187A4E]" />
              <span>Preparing financial document...</span>
            </div>
          ) : error ? (
            <div className="p-4 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-xs p-4 sm:p-6 space-y-5">
              {/* Document Brand Header */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b-2 border-[#187A4E]">
                <div>
                  <h2 className="text-lg font-extrabold tracking-wide text-[#187A4E] dark:text-emerald-400">
                    FINALYTICS
                  </h2>
                  <p className="text-[10px] font-bold tracking-wider uppercase text-gray-500 dark:text-slate-400">
                    LOAN STATEMENT &amp; PAYMENT HISTORY
                  </p>
                </div>
                {docMeta && (
                  <div className="sm:text-right text-[11px] text-gray-600 dark:text-slate-300">
                    <p className="font-bold text-gray-900 dark:text-white">{docMeta.reference}</p>
                    <p>Generated: {fmtDate(new Date())}</p>
                  </div>
                )}
              </div>

              {/* Statement View */}
              {target.kind === 'statement' && statementData && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 dark:bg-slate-800/80 p-3.5 rounded-xl border border-gray-200 dark:border-slate-700">
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Borrower</span>
                      <span className="font-bold text-gray-900 dark:text-white">{statementData.borrowerName}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Phone</span>
                      <span className="font-semibold text-gray-800 dark:text-slate-200">
                        {statementData.borrowerPhone || 'Not provided'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Original Principal</span>
                      <span className="font-bold text-gray-900 dark:text-white">
                        {formatCurrency(statementData.originalPrincipal, statementData.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Outstanding Principal</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {formatCurrency(statementData.outstandingPrincipal, statementData.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Interest Rate</span>
                      <span className="font-bold text-gray-900 dark:text-white">
                        {statementData.interestFrequencyLabel}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Original Duration</span>
                      <span className="font-bold text-gray-900 dark:text-white">
                        {statementData.originalDurationLabel}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Start / Original Due</span>
                      <span className="font-bold text-gray-900 dark:text-white">
                        {fmtDate(statementData.loanStartDate)} &rarr; {fmtDate(statementData.originalDueDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Current Due / Status</span>
                      <span className="font-bold text-[#187A4E] dark:text-emerald-400">
                        {fmtDate(statementData.currentDueDate)} ({statementData.isSettled ? 'SETTLED' : statementData.status.toUpperCase()})
                      </span>
                    </div>
                  </div>

                  {statementData.dueDateExtensions.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#187A4E] dark:text-emerald-400">
                        Due-Date Extensions ({statementData.dueDateExtensions.length})
                      </h4>
                      <div className="overflow-x-auto border border-gray-200 dark:border-slate-800 rounded-xl">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead className="bg-emerald-50 dark:bg-emerald-950/40 text-[#187A4E] dark:text-emerald-300">
                            <tr>
                              <th className="py-2 px-3 font-bold">Extended On</th>
                              <th className="py-2 px-3 font-bold">Previous Due</th>
                              <th className="py-2 px-3 font-bold">Revised Due</th>
                              <th className="py-2 px-3 font-bold">Days</th>
                              <th className="py-2 px-3 font-bold">Reason</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                            {statementData.dueDateExtensions.map((ext, i) => (
                              <tr key={i}>
                                <td className="py-2 px-3">{fmtDate(ext.extendedAt)}</td>
                                <td className="py-2 px-3">{fmtDate(ext.previousDueDate)}</td>
                                <td className="py-2 px-3 font-semibold">{fmtDate(ext.newDueDate)}</td>
                                <td className="py-2 px-3 font-bold text-amber-600">+{ext.additionalDays}d</td>
                                <td className="py-2 px-3">{ext.reason || 'Extended due date'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#187A4E] dark:text-emerald-400">
                      Complete Chronological Transaction History ({statementData.transactions.length})
                    </h4>
                    <div className="overflow-x-auto border border-gray-200 dark:border-slate-800 rounded-xl">
                      <table className="w-full text-left border-collapse text-[11px] min-w-[640px]">
                        <thead className="bg-[#187A4E] text-white">
                          <tr>
                            <th className="py-2 px-2.5 font-bold">Date</th>
                            <th className="py-2 px-2.5 font-bold">Description &amp; Method</th>
                            <th className="py-2 px-2.5 font-bold">Type</th>
                            <th className="py-2 px-2.5 font-bold text-right">Amount</th>
                            <th className="py-2 px-2.5 font-bold text-right">Prin. After</th>
                            <th className="py-2 px-2.5 font-bold text-right">Int. After</th>
                            <th className="py-2 px-2.5 font-bold text-right">Bal. After</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                          {statementData.transactions.map((tx) => (
                            <tr
                              key={tx.id}
                              className={
                                tx.isDisbursement
                                  ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                                  : tx.isSettlement
                                    ? 'bg-amber-50/50 dark:bg-amber-950/20'
                                    : ''
                              }
                            >
                              <td className="py-2 px-2.5 whitespace-nowrap">{fmtDate(tx.transactionDate)}</td>
                              <td className="py-2 px-2.5">
                                <div className="font-semibold text-gray-900 dark:text-white">
                                  {tx.description}
                                </div>
                                {!tx.isDisbursement && (
                                  <div className="text-[10px] text-gray-500 dark:text-slate-400">
                                    Method: {tx.paymentMethod} &bull; Prin:{' '}
                                    {formatCurrency(tx.principalPaid, statementData.currency)}, Int:{' '}
                                    {formatCurrency(tx.interestPaid, statementData.currency)}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-2.5 font-semibold whitespace-nowrap">{tx.paymentType}</td>
                              <td className="py-2 px-2.5 text-right font-bold whitespace-nowrap">
                                {formatCurrency(
                                  tx.isDisbursement ? tx.amountDisbursed : tx.amountReceived,
                                  statementData.currency
                                )}
                              </td>
                              <td className="py-2 px-2.5 text-right whitespace-nowrap">
                                {formatCurrency(tx.principalOutstandingAfter, statementData.currency)}
                              </td>
                              <td className="py-2 px-2.5 text-right whitespace-nowrap">
                                {formatCurrency(tx.interestOutstandingAfter, statementData.currency)}
                              </td>
                              <td className="py-2 px-2.5 text-right font-bold whitespace-nowrap">
                                {formatCurrency(tx.totalOutstandingAfter, statementData.currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Statement Summary Table */}
                  <div className="border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="bg-gray-50 dark:bg-slate-800 px-3.5 py-2 font-extrabold text-[11px] uppercase tracking-wider text-gray-700 dark:text-slate-200">
                      Statement Summary (As Of {fmtDate(statementData.statementDate)})
                    </div>
                    <div className="divide-y divide-gray-100 dark:divide-slate-800 text-xs">
                      {[
                        ['Original principal given', formatCurrency(statementData.summary.originalPrincipalGiven, statementData.currency)],
                        ['Total principal received', formatCurrency(statementData.summary.totalPrincipalReceived, statementData.currency)],
                        [`Total interest accrued (${statementData.summary.elapsedDays} days)`, formatCurrency(statementData.summary.totalInterestAccrued, statementData.currency)],
                        ['Total interest received', formatCurrency(statementData.summary.totalInterestReceived, statementData.currency)],
                        ['Advance interest credit', formatCurrency(statementData.summary.advanceInterestCredit, statementData.currency)],
                        ['Total amount received', formatCurrency(statementData.summary.totalAmountReceived, statementData.currency)],
                        ['Outstanding principal', formatCurrency(statementData.summary.outstandingPrincipal, statementData.currency)],
                        ['Remaining unpaid interest', formatCurrency(statementData.summary.remainingUnpaidInterest, statementData.currency)],
                      ].map(([label, val]) => (
                        <div key={label} className="px-3.5 py-2 flex justify-between gap-4">
                          <span className="text-gray-600 dark:text-slate-300">{label}</span>
                          <span className="font-semibold text-gray-900 dark:text-white">{val}</span>
                        </div>
                      ))}
                      <div className="px-3.5 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 flex justify-between gap-4 font-extrabold text-[#187A4E] dark:text-emerald-300">
                        <span>Final outstanding payoff amount</span>
                        <span>{formatCurrency(statementData.summary.finalOutstandingPayoff, statementData.currency)}</span>
                      </div>
                      <div className="px-3.5 py-2 flex justify-between gap-4 text-[11px] text-gray-500">
                        <span>Statement generation date</span>
                        <span>{fmtDate(statementData.summary.statementGenerationDate)}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Individual Payment Receipt Preview */}
              {target.kind === 'payment_receipt' && paymentReceipt && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-[#187A4E] dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-extrabold text-sm text-gray-900 dark:text-white">
                        Payment Confirmed: {formatCurrency(paymentReceipt.amountReceived, paymentReceipt.currency)}
                      </p>
                      <p className="text-xs text-emerald-800 dark:text-emerald-200 mt-0.5">
                        {paymentReceipt.confirmationText}
                      </p>
                    </div>
                  </div>

                  <div className="border border-gray-200 dark:border-slate-800 rounded-xl divide-y divide-gray-100 dark:divide-slate-800 text-xs">
                    {[
                      ['Receipt ID', paymentReceipt.receiptId],
                      ['Loan Reference', paymentReceipt.loanReference],
                      ['Borrower Name', paymentReceipt.borrowerName],
                      ['Payment Date', fmtDate(paymentReceipt.paymentDate)],
                      ['Amount Received', formatCurrency(paymentReceipt.amountReceived, paymentReceipt.currency)],
                      ['Payment Type', paymentReceipt.paymentType],
                      ['Payment Method', paymentReceipt.paymentMethod],
                      ['Principal Paid', formatCurrency(paymentReceipt.principalPaid, paymentReceipt.currency)],
                      ['Interest Paid', formatCurrency(paymentReceipt.interestPaid, paymentReceipt.currency)],
                      ['Outstanding Principal After Payment', formatCurrency(paymentReceipt.outstandingPrincipalAfter, paymentReceipt.currency)],
                      ['Remaining Interest After Payment', formatCurrency(paymentReceipt.remainingInterestAfter, paymentReceipt.currency)],
                      ['Total Remaining Balance After Payment', formatCurrency(paymentReceipt.totalRemainingBalanceAfter, paymentReceipt.currency)],
                      ['Receipt Generation Date', fmtDate(paymentReceipt.receiptGeneratedAt)],
                    ].map(([label, val]) => (
                      <div key={label} className="px-3.5 py-2.5 flex justify-between gap-4">
                        <span className="text-gray-600 dark:text-slate-300">{label}</span>
                        <span className="font-bold text-gray-900 dark:text-white">{val}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Final Settlement Receipt Preview */}
              {target.kind === 'settlement_receipt' && settlementReceipt && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#187A4E] dark:text-emerald-400">
                        Official Loan Closure Certificate
                      </p>
                      <h4 className="text-base font-extrabold text-gray-900 dark:text-white">
                        {settlementReceipt.borrowerName}
                      </h4>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#187A4E] text-white font-extrabold text-[11px]">
                      {settlementReceipt.finalStatus}
                    </span>
                  </div>

                  <div className="border border-gray-200 dark:border-slate-800 rounded-xl divide-y divide-gray-100 dark:divide-slate-800 text-xs">
                    {[
                      ['Receipt ID', settlementReceipt.receiptId],
                      ['Loan Reference', settlementReceipt.loanReference],
                      ['Borrower Name', settlementReceipt.borrowerName],
                      ['Original Principal', formatCurrency(settlementReceipt.originalPrincipal, settlementReceipt.currency)],
                      ['Total Interest Accrued', formatCurrency(settlementReceipt.totalInterestAccrued, settlementReceipt.currency)],
                      ['Principal Repayments', formatCurrency(settlementReceipt.principalRepayments, settlementReceipt.currency)],
                      ['Interest Payments', formatCurrency(settlementReceipt.interestPayments, settlementReceipt.currency)],
                      ['Advance Interest Credits', formatCurrency(settlementReceipt.advanceInterestCredits, settlementReceipt.currency)],
                      ['Total Payments Received', formatCurrency(settlementReceipt.totalPaymentsReceived, settlementReceipt.currency)],
                      ['Final Settlement Amount', formatCurrency(settlementReceipt.finalSettlementAmount, settlementReceipt.currency)],
                      ['Settlement Date', fmtDate(settlementReceipt.settlementDate)],
                      ['Final Status', settlementReceipt.finalStatus],
                      ['Receipt Generation Date', fmtDate(settlementReceipt.receiptGeneratedAt)],
                    ].map(([label, val]) => (
                      <div key={label} className="px-3.5 py-2.5 flex justify-between gap-4">
                        <span className="text-gray-600 dark:text-slate-300">{label}</span>
                        <span className="font-bold text-gray-900 dark:text-white">{val}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Preview Footer Branding */}
              <div className="pt-4 border-t border-gray-200 dark:border-slate-800 text-center space-y-0.5">
                <p className="text-[11px] font-bold text-[#187A4E] dark:text-emerald-400 whitespace-pre-wrap">
                  {BRAND_FOOTER_LINE_1}
                </p>
                <p className="text-[10px] text-gray-400 dark:text-slate-500">
                  {BRAND_FOOTER_LINE_2}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
