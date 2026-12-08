'use client';

import type {
  FinalSettlementReceiptData,
  IndividualPaymentReceiptData,
  LoanStatementData,
} from '@/lib/finance/loanStatement';

export const BRAND_FOOTER_LINE_1 = 'DESIGNED & DEVELOPED BY C  VISHNU VARDHAN';
export const BRAND_FOOTER_LINE_2 = '© 2026 C VISHNU VARDHAN. ALL RIGHTS RESERVED.';

function fmtMoney(amount: number, currency: string = 'INR'): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `₹${amount.toFixed(2)}`;
  }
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

function escapeHtml(raw: string): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeWhatsAppDigits(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  return digits;
}

export function isValidWhatsAppDigits(digits: string): boolean {
  return digits.length >= 10 && digits.length <= 15;
}

export async function fetchPdfBlob(pdfUrl: string): Promise<Blob> {
  const res = await fetch(pdfUrl, { cache: 'no-store' });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || 'Failed to generate PDF document.');
  }
  return res.blob();
}

export async function downloadPdfDocument(pdfUrl: string, filename: string): Promise<void> {
  const blob = await fetchPdfBlob(pdfUrl);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function supportsNativeFileShare(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  );
}

export async function sharePdfViaDevice(params: {
  pdfUrl: string;
  filename: string;
  title: string;
  text: string;
}): Promise<{ status: 'shared' | 'cancelled' | 'unsupported'; message: string }> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return {
      status: 'unsupported',
      message: 'Native device sharing is unavailable on this browser. Please download the PDF or use WhatsApp sharing.',
    };
  }

  try {
    const blob = await fetchPdfBlob(params.pdfUrl);
    const pdfFile = new File([blob], params.filename, { type: 'application/pdf' });

    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] })) {
      await navigator.share({
        title: params.title,
        text: params.text,
        files: [pdfFile],
      });
      return {
        status: 'shared',
        message: 'Document PDF shared via your device share sheet.',
      };
    }

    // Fallback to text-only Web Share if file sharing isn't permitted by platform
    await navigator.share({
      title: params.title,
      text: params.text,
    });
    return {
      status: 'shared',
      message: 'Summary shared via device share sheet (attach downloaded PDF manually if needed).',
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { status: 'cancelled', message: 'Share was cancelled.' };
    }
    return {
      status: 'unsupported',
      message:
        err instanceof Error
          ? `Native share could not complete: ${err.message}`
          : 'Native share is not available on this device.',
    };
  }
}

export function openWhatsAppWithText(params: {
  phone?: string;
  message: string;
}): { opened: boolean; error?: string; url?: string } {
  const digits = params.phone ? normalizeWhatsAppDigits(params.phone) : '';
  if (params.phone?.trim() && !isValidWhatsAppDigits(digits)) {
    return {
      opened: false,
      error: 'Please enter a valid 10–15 digit WhatsApp number (with country code if outside India).',
    };
  }

  const baseUrl = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  const url = `${baseUrl}?text=${encodeURIComponent(params.message)}`;
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    return {
      opened: false,
      error: 'Pop-up blocked by browser. Please allow pop-ups or copy the summary text instead.',
    };
  }
  return { opened: true, url };
}

export function buildStatementWhatsAppMessage(statement: LoanStatementData): string {
  const cur = statement.currency || 'INR';
  return [
    `*FINLYTICS — LOAN STATEMENT*`,
    `Loan Ref: ${statement.loanReference}`,
    `Borrower: ${statement.borrowerName}`,
    `Start Date: ${fmtDate(statement.loanStartDate)} | As Of: ${fmtDate(statement.statementDate)}`,
    `Original Principal: ${fmtMoney(statement.originalPrincipal, cur)}`,
    `Interest Accrued (${statement.summary.elapsedDays} days): ${fmtMoney(statement.summary.totalInterestAccrued, cur)}`,
    `Total Paid: ${fmtMoney(statement.summary.totalAmountReceived, cur)} (P: ${fmtMoney(statement.summary.totalPrincipalReceived, cur)}, I: ${fmtMoney(statement.summary.totalInterestReceived, cur)})`,
    statement.summary.advanceInterestCredit > 0
      ? `Advance Interest Credit: ${fmtMoney(statement.summary.advanceInterestCredit, cur)}`
      : null,
    `Outstanding Payoff Balance: *${fmtMoney(statement.summary.finalOutstandingPayoff, cur)}*`,
    statement.isSettled ? `Status: *FULLY PAID / SETTLED*` : `Current Due Date: ${fmtDate(statement.currentDueDate)}`,
    ``,
    `_Please download/attach the full PDF statement for complete chronological payment rows._`,
    BRAND_FOOTER_LINE_1,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildPaymentReceiptWhatsAppMessage(receipt: IndividualPaymentReceiptData): string {
  const cur = receipt.currency || 'INR';
  return [
    `*FINLYTICS — PAYMENT RECEIPT*`,
    `Receipt ID: ${receipt.receiptId}`,
    `Loan Ref: ${receipt.loanReference}`,
    `Borrower: ${receipt.borrowerName}`,
    `Payment Date: ${fmtDate(receipt.paymentDate)}`,
    `Amount Received: *${fmtMoney(receipt.amountReceived, cur)}* (${receipt.paymentType} via ${receipt.paymentMethod})`,
    `Outstanding Principal After: ${fmtMoney(receipt.outstandingPrincipalAfter, cur)}`,
    `Remaining Interest After: ${fmtMoney(receipt.remainingInterestAfter, cur)}`,
    `Total Balance Remaining: *${fmtMoney(receipt.totalRemainingBalanceAfter, cur)}*`,
    ``,
    BRAND_FOOTER_LINE_1,
  ].join('\n');
}

export function buildSettlementReceiptWhatsAppMessage(receipt: FinalSettlementReceiptData): string {
  const cur = receipt.currency || 'INR';
  return [
    `*FINLYTICS — FINAL SETTLEMENT RECEIPT*`,
    `Receipt ID: ${receipt.receiptId}`,
    `Loan Ref: ${receipt.loanReference}`,
    `Borrower: ${receipt.borrowerName}`,
    `Original Principal: ${fmtMoney(receipt.originalPrincipal, cur)}`,
    `Total Interest Accrued: ${fmtMoney(receipt.totalInterestAccrued, cur)}`,
    `Total Payments Received: ${fmtMoney(receipt.totalPaymentsReceived, cur)}`,
    `Final Settlement Amount: *${fmtMoney(receipt.finalSettlementAmount, cur)}*`,
    `Settlement Date: ${fmtDate(receipt.settlementDate)}`,
    `Final Status: *${receipt.finalStatus}*`,
    ``,
    BRAND_FOOTER_LINE_1,
  ].join('\n');
}

/**
 * Opens an isolated print iframe with repeated header & footer across printed pages so modals never clip.
 */
export function printDocumentHtml(title: string, bodyHtml: string, reference: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm 18mm 14mm; }
  * { box-sizing: border-box; font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif; }
  body { margin: 0; color: #111827; font-size: 11px; line-height: 1.45; }
  table.print-shell { width: 100%; border-collapse: collapse; }
  thead.print-chrome td { padding-bottom: 10px; border-bottom: 2px solid #187A4E; }
  tfoot.print-chrome td { padding-top: 10px; border-top: 1px solid #E5E7EB; text-align: center; }
  .brand { font-size: 16px; font-weight: 800; color: #187A4E; letter-spacing: 0.04em; }
  .sub { font-size: 9px; font-weight: 700; color: #6B7280; letter-spacing: 0.08em; }
  .ref { font-size: 10px; font-weight: 700; color: #111827; text-align: right; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin: 12px 0; padding: 10px; background: #F8FAF9; border: 1px solid #E5E7EB; border-radius: 6px; }
  .kv-label { font-size: 9px; color: #6B7280; text-transform: uppercase; }
  .kv-val { font-size: 11px; font-weight: 700; color: #111827; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #187A4E; margin: 14px 0 6px; border-bottom: 1px solid #E5E7EB; padding-bottom: 3px; }
  table.data { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  table.data th { background: #187A4E; color: #fff; text-align: left; padding: 6px 7px; font-size: 9.5px; }
  table.data th.num, table.data td.num { text-align: right; }
  table.data td { padding: 6px 7px; border-bottom: 1px solid #E5E7EB; font-size: 10px; vertical-align: top; }
  table.data tr:nth-child(even) td { background: #F8FAF9; }
  table.data tr { break-inside: avoid; page-break-inside: avoid; }
  .summary-box { break-inside: avoid; page-break-inside: avoid; margin-top: 10px; border: 1px solid #E5E7EB; border-radius: 6px; overflow: hidden; }
  .summary-row { display: flex; justify-content: space-between; padding: 6px 10px; border-bottom: 1px solid #E5E7EB; }
  .summary-row.highlight { background: #EBF7F1; font-weight: 800; color: #187A4E; }
  .footer-dev { font-size: 10px; font-weight: 700; color: #187A4E; white-space: pre-wrap; }
  .footer-copy { font-size: 9px; color: #6B7280; margin-top: 2px; }
</style>
</head>
<body>
<table class="print-shell">
  <thead class="print-chrome">
    <tr>
      <td>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;">
          <div>
            <div class="brand">FINLYTICS</div>
            <div class="sub">LOAN STATEMENT &amp; PAYMENT HISTORY</div>
          </div>
          <div class="ref">${escapeHtml(reference)}</div>
        </div>
      </td>
    </tr>
  </thead>
  <tbody>
    <tr><td style="padding: 10px 0;">${bodyHtml}</td></tr>
  </tbody>
  <tfoot class="print-chrome">
    <tr>
      <td>
        <div class="footer-dev">${escapeHtml(BRAND_FOOTER_LINE_1)}</div>
        <div class="footer-copy">${escapeHtml(BRAND_FOOTER_LINE_2)}</div>
      </td>
    </tr>
  </tfoot>
</table>
</body>
</html>`;

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 1500);
    }
  }, 250);
}
