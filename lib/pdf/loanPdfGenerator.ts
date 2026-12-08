import fs from 'fs';
import path from 'path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'pdf-lib';
import type {
  FinalSettlementReceiptData,
  IndividualPaymentReceiptData,
  LoanStatementData,
} from '@/lib/finance/loanStatement';

export const PDF_FOOTER_LINE_1 = 'DESIGNED & DEVELOPED BY C  VISHNU VARDHAN';
export const PDF_FOOTER_LINE_2 = '© 2026 C VISHNU VARDHAN. ALL RIGHTS RESERVED.';

const PAGE_WIDTH = 595.28; // A4 Portrait
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2; // 523.28
const CONTENT_TOP_Y = 738;
const CONTENT_BOTTOM_Y = 78;

const COLOR_BRAND = rgb(0.094, 0.478, 0.306); // #187A4E
const COLOR_BRAND_LIGHT = rgb(0.922, 0.969, 0.945); // #EBF7F1
const COLOR_DARK = rgb(0.067, 0.094, 0.153); // #111827
const COLOR_TEXT = rgb(0.216, 0.255, 0.318); // #374151
const COLOR_MUTED = rgb(0.42, 0.447, 0.502); // #6B7280
const COLOR_BORDER = rgb(0.898, 0.906, 0.922); // #E5E7EB
const COLOR_SURFACE = rgb(0.973, 0.98, 0.976); // #F8FAF9
const COLOR_AMBER_BG = rgb(1, 0.984, 0.922); // #FFFBEB
const COLOR_AMBER_TEXT = rgb(0.706, 0.325, 0.035); // #B45309
const COLOR_WHITE = rgb(1, 1, 1);

let cachedRegularFontBytes: Uint8Array | null = null;
let cachedBoldFontBytes: Uint8Array | null = null;

function loadFontBytes(): { regular: Uint8Array; bold: Uint8Array } {
  if (cachedRegularFontBytes && cachedBoldFontBytes) {
    return { regular: cachedRegularFontBytes, bold: cachedBoldFontBytes };
  }

  const candidateDirs = [
    path.join(process.cwd(), 'lib', 'pdf', 'fonts'),
    path.join(process.cwd(), 'node_modules', 'dejavu-fonts-ttf', 'ttf'),
  ];

  for (const dir of candidateDirs) {
    const regPath = path.join(dir, 'DejaVuSans.ttf');
    const boldPath = path.join(dir, 'DejaVuSans-Bold.ttf');
    if (fs.existsSync(regPath) && fs.existsSync(boldPath)) {
      cachedRegularFontBytes = fs.readFileSync(regPath);
      cachedBoldFontBytes = fs.readFileSync(boldPath);
      return { regular: cachedRegularFontBytes, bold: cachedBoldFontBytes };
    }
  }

  throw new Error('Required Unicode font files (DejaVuSans.ttf) not found for PDF generation.');
}

function formatPdfMoney(amount: number, currency: string = 'INR'): string {
  const safeAmt = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmt);
  } catch {
    return `₹${safeAmt.toFixed(2)}`;
  }
}

function formatPdfDate(iso: string | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  });
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) lines.push(currentLine);
      // Break ultra-long unspaced tokens cleanly
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let slice = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(slice + ch, fontSize) > maxWidth && slice) {
            lines.push(slice);
            slice = ch;
          } else {
            slice += ch;
          }
        }
        currentLine = slice;
      } else {
        currentLine = word;
      }
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

interface PdfContext {
  doc: PDFDocument;
  bodyRegular: PDFFont;
  bodyBold: PDFFont;
  chromeRegular: PDFFont;
  chromeBold: PDFFont;
  pages: PDFPage[];
  currentPage: PDFPage;
  cursorY: number;
  headerMeta: {
    subtitle: string;
    referenceLabel: string;
    generatedDateLabel: string;
  };
  onNewPage?: () => void;
}

async function createPdfContext(headerMeta: PdfContext['headerMeta']): Promise<PdfContext> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const { regular, bold } = loadFontBytes();
  const bodyRegular = await doc.embedFont(regular, { subset: true });
  const bodyBold = await doc.embedFont(bold, { subset: true });
  const chromeRegular = await doc.embedFont(StandardFonts.Helvetica);
  const chromeBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const firstPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  return {
    doc,
    bodyRegular,
    bodyBold,
    chromeRegular,
    chromeBold,
    pages: [firstPage],
    currentPage: firstPage,
    cursorY: CONTENT_TOP_Y,
    headerMeta,
  };
}

function addPage(ctx: PdfContext): PDFPage {
  const page = ctx.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  ctx.pages.push(page);
  ctx.currentPage = page;
  ctx.cursorY = CONTENT_TOP_Y;
  if (ctx.onNewPage) {
    ctx.onNewPage();
  }
  return page;
}

function ensureSpace(ctx: PdfContext, neededHeight: number): void {
  if (ctx.cursorY - neededHeight < CONTENT_BOTTOM_Y) {
    addPage(ctx);
  }
}

function drawRightAlignedText(
  page: PDFPage,
  text: string,
  rightX: number,
  y: number,
  font: PDFFont,
  size: number,
  color = COLOR_DARK
): void {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: rightX - w, y, size, font, color });
}

function drawCenteredText(
  page: PDFPage,
  text: string,
  y: number,
  font: PDFFont,
  size: number,
  color = COLOR_DARK
): void {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (PAGE_WIDTH - w) / 2, y, size, font, color });
}

function applyHeaderAndFooterToAllPages(ctx: PdfContext): void {
  const totalPages = ctx.pages.length;

  ctx.pages.forEach((page, idx) => {
    const pageNum = idx + 1;

    // Top Header Band (repeated cleanly on every page)
    page.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - 86,
      width: PAGE_WIDTH,
      height: 86,
      color: COLOR_SURFACE,
    });
    page.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - 86,
      width: PAGE_WIDTH,
      height: 2,
      color: COLOR_BRAND,
    });
    // Left emerald accent pill
    page.drawRectangle({
      x: MARGIN_X,
      y: PAGE_HEIGHT - 64,
      width: 5,
      height: 34,
      color: COLOR_BRAND,
    });

    page.drawText('FINLYTICS', {
      x: MARGIN_X + 13,
      y: PAGE_HEIGHT - 44,
      size: 16,
      font: ctx.chromeBold,
      color: COLOR_BRAND,
    });
    page.drawText(ctx.headerMeta.subtitle, {
      x: MARGIN_X + 13,
      y: PAGE_HEIGHT - 60,
      size: 8.5,
      font: ctx.chromeBold,
      color: COLOR_MUTED,
    });

    drawRightAlignedText(
      page,
      ctx.headerMeta.referenceLabel,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 41,
      ctx.chromeBold,
      9,
      COLOR_DARK
    );
    drawRightAlignedText(
      page,
      `Generated: ${ctx.headerMeta.generatedDateLabel}  |  Page ${pageNum} of ${totalPages}`,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 56,
      ctx.chromeRegular,
      8,
      COLOR_MUTED
    );

    // Bottom Footer Band (repeated on every page with ample bottom clearance)
    page.drawLine({
      start: { x: MARGIN_X, y: 58 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: 58 },
      thickness: 0.75,
      color: COLOR_BORDER,
    });

    drawCenteredText(page, PDF_FOOTER_LINE_1, 41, ctx.chromeBold, 8.5, COLOR_BRAND);
    drawCenteredText(page, PDF_FOOTER_LINE_2, 26, ctx.chromeRegular, 7.5, COLOR_MUTED);
  });
}

function drawSectionHeading(ctx: PdfContext, title: string): void {
  ensureSpace(ctx, 26);
  ctx.currentPage.drawText(title.toUpperCase(), {
    x: MARGIN_X,
    y: ctx.cursorY,
    size: 9,
    font: ctx.bodyBold,
    color: COLOR_BRAND,
  });
  ctx.currentPage.drawLine({
    start: { x: MARGIN_X, y: ctx.cursorY - 5 },
    end: { x: PAGE_WIDTH - MARGIN_X, y: ctx.cursorY - 5 },
    thickness: 0.75,
    color: COLOR_BORDER,
  });
  ctx.cursorY -= 16;
}

/**
 * Generates a multi-page A4 PDF for the Complete Shareable Loan Statement.
 */
export async function generateLoanStatementPdf(statement: LoanStatementData): Promise<Uint8Array> {
  const ctx = await createPdfContext({
    subtitle: 'LOAN STATEMENT & PAYMENT HISTORY',
    referenceLabel: `Loan Ref: ${statement.loanReference}`,
    generatedDateLabel: formatPdfDate(statement.generatedAt),
  });

  const cur = statement.currency || 'INR';

  // Document Status Banner
  ensureSpace(ctx, 42);
  ctx.currentPage.drawRectangle({
    x: MARGIN_X,
    y: ctx.cursorY - 30,
    width: CONTENT_WIDTH,
    height: 34,
    color: statement.isSettled ? COLOR_BRAND_LIGHT : COLOR_AMBER_BG,
    borderColor: COLOR_BORDER,
    borderWidth: 0.75,
  });
  ctx.currentPage.drawText(
    `${statement.direction === 'given' ? 'MONEY GIVEN' : 'MONEY BORROWED'} — ${statement.borrowerName}`,
    {
      x: MARGIN_X + 10,
      y: ctx.cursorY - 12,
      size: 10.5,
      font: ctx.bodyBold,
      color: COLOR_DARK,
    }
  );
  ctx.currentPage.drawText(
    `Statement As Of: ${formatPdfDate(statement.statementDate)}  |  Elapsed Days: ${statement.summary.elapsedDays} day(s)`,
    {
      x: MARGIN_X + 10,
      y: ctx.cursorY - 24,
      size: 8,
      font: ctx.bodyRegular,
      color: COLOR_MUTED,
    }
  );
  drawRightAlignedText(
    ctx.currentPage,
    statement.isSettled ? 'FULLY PAID / SETTLED' : statement.status.toUpperCase(),
    PAGE_WIDTH - MARGIN_X - 10,
    ctx.cursorY - 16,
    ctx.bodyBold,
    9,
    statement.isSettled ? COLOR_BRAND : COLOR_AMBER_TEXT
  );
  ctx.cursorY -= 46;

  // Section 1: Borrower & Loan Details Grid
  drawSectionHeading(ctx, 'Borrower & Loan Information');
  const detailPairs: Array<[string, string, string, string]> = [
    [
      'Borrower Name',
      statement.borrowerName,
      'Phone / WhatsApp',
      statement.borrowerPhone || 'Not provided',
    ],
    [
      'Original Principal',
      formatPdfMoney(statement.originalPrincipal, cur),
      'Outstanding Principal',
      formatPdfMoney(statement.outstandingPrincipal, cur),
    ],
    [
      'Interest Rate & Basis',
      statement.interestFrequencyLabel,
      'Original Duration',
      statement.originalDurationLabel,
    ],
    [
      'Loan Start Date',
      formatPdfDate(statement.loanStartDate),
      'Original Due Date',
      formatPdfDate(statement.originalDueDate),
    ],
    [
      statement.isSettled ? 'Settled Date' : 'Current Due Date',
      statement.settledAt ? formatPdfDate(statement.settledAt) : formatPdfDate(statement.currentDueDate),
      'Extensions Recorded',
      `${statement.dueDateExtensions.length}`,
    ],
  ];

  const boxHeight = detailPairs.length * 24 + 10;
  ensureSpace(ctx, boxHeight + 12);
  ctx.currentPage.drawRectangle({
    x: MARGIN_X,
    y: ctx.cursorY - boxHeight + 8,
    width: CONTENT_WIDTH,
    height: boxHeight,
    color: COLOR_SURFACE,
    borderColor: COLOR_BORDER,
    borderWidth: 0.75,
  });

  const colLeftX = MARGIN_X + 10;
  const colRightX = MARGIN_X + CONTENT_WIDTH / 2 + 6;
  let gridY = ctx.cursorY - 8;

  for (const [k1, v1, k2, v2] of detailPairs) {
    ctx.currentPage.drawText(k1, { x: colLeftX, y: gridY, size: 7.5, font: ctx.bodyRegular, color: COLOR_MUTED });
    ctx.currentPage.drawText(v1, { x: colLeftX, y: gridY - 10, size: 8.8, font: ctx.bodyBold, color: COLOR_DARK });

    ctx.currentPage.drawText(k2, { x: colRightX, y: gridY, size: 7.5, font: ctx.bodyRegular, color: COLOR_MUTED });
    ctx.currentPage.drawText(v2, { x: colRightX, y: gridY - 10, size: 8.8, font: ctx.bodyBold, color: COLOR_DARK });
    gridY -= 24;
  }
  ctx.cursorY -= boxHeight + 14;

  // Section 2: Due-Date Extensions (if any)
  if (statement.dueDateExtensions.length > 0) {
    drawSectionHeading(ctx, `Due-Date Extensions History (${statement.dueDateExtensions.length})`);

    const drawExtHeader = () => {
      ensureSpace(ctx, 22);
      ctx.currentPage.drawRectangle({
        x: MARGIN_X,
        y: ctx.cursorY - 14,
        width: CONTENT_WIDTH,
        height: 18,
        color: COLOR_BRAND_LIGHT,
      });
      const y = ctx.cursorY - 9;
      ctx.currentPage.drawText('Extended On', { x: MARGIN_X + 6, y, size: 7.5, font: ctx.bodyBold, color: COLOR_BRAND });
      ctx.currentPage.drawText('Previous Due', { x: MARGIN_X + 90, y, size: 7.5, font: ctx.bodyBold, color: COLOR_BRAND });
      ctx.currentPage.drawText('Revised Due', { x: MARGIN_X + 175, y, size: 7.5, font: ctx.bodyBold, color: COLOR_BRAND });
      ctx.currentPage.drawText('Days Added', { x: MARGIN_X + 260, y, size: 7.5, font: ctx.bodyBold, color: COLOR_BRAND });
      ctx.currentPage.drawText('Reason / Notes', { x: MARGIN_X + 325, y, size: 7.5, font: ctx.bodyBold, color: COLOR_BRAND });
      ctx.cursorY -= 20;
    };

    ctx.onNewPage = drawExtHeader;
    drawExtHeader();

    for (let i = 0; i < statement.dueDateExtensions.length; i++) {
      const ext = statement.dueDateExtensions[i];
      const reasonLines = wrapText(ext.reason || 'Due date extended', ctx.bodyRegular, 7.8, 190);
      const rowH = Math.max(18, reasonLines.length * 10 + 6);
      ensureSpace(ctx, rowH);

      if (i % 2 === 1) {
        ctx.currentPage.drawRectangle({
          x: MARGIN_X,
          y: ctx.cursorY - rowH + 4,
          width: CONTENT_WIDTH,
          height: rowH,
          color: COLOR_SURFACE,
        });
      }
      const rowY = ctx.cursorY - 8;
      ctx.currentPage.drawText(formatPdfDate(ext.extendedAt), { x: MARGIN_X + 6, y: rowY, size: 7.8, font: ctx.bodyRegular, color: COLOR_TEXT });
      ctx.currentPage.drawText(formatPdfDate(ext.previousDueDate), { x: MARGIN_X + 90, y: rowY, size: 7.8, font: ctx.bodyRegular, color: COLOR_TEXT });
      ctx.currentPage.drawText(formatPdfDate(ext.newDueDate), { x: MARGIN_X + 175, y: rowY, size: 7.8, font: ctx.bodyBold, color: COLOR_DARK });
      ctx.currentPage.drawText(`+${ext.additionalDays}d`, { x: MARGIN_X + 260, y: rowY, size: 7.8, font: ctx.bodyBold, color: COLOR_AMBER_TEXT });
      reasonLines.forEach((line, lIdx) => {
        ctx.currentPage.drawText(line, {
          x: MARGIN_X + 325,
          y: rowY - lIdx * 10,
          size: 7.8,
          font: ctx.bodyRegular,
          color: COLOR_TEXT,
        });
      });

      ctx.currentPage.drawLine({
        start: { x: MARGIN_X, y: ctx.cursorY - rowH + 4 },
        end: { x: PAGE_WIDTH - MARGIN_X, y: ctx.cursorY - rowH + 4 },
        thickness: 0.4,
        color: COLOR_BORDER,
      });
      ctx.cursorY -= rowH;
    }

    ctx.onNewPage = undefined;
    ctx.cursorY -= 12;
  }

  // Section 3: Complete Chronological Payment & Transaction History
  drawSectionHeading(
    ctx,
    `Complete Transaction & Payment History (${statement.transactions.length} entries)`
  );

  // Column x offsets within 523.28 width (right-aligned amounts)
  const colDateX = MARGIN_X + 4;
  const colDescX = MARGIN_X + 64;
  const colTypeX = MARGIN_X + 224;
  const colAmtRight = MARGIN_X + 344;
  const colPrinRight = MARGIN_X + 404;
  const colIntRight = MARGIN_X + 463;
  const colBalRight = MARGIN_X + CONTENT_WIDTH - 4;

  const drawTxHeader = () => {
    ensureSpace(ctx, 24);
    ctx.currentPage.drawRectangle({
      x: MARGIN_X,
      y: ctx.cursorY - 16,
      width: CONTENT_WIDTH,
      height: 20,
      color: COLOR_BRAND,
    });
    const y = ctx.cursorY - 10;
    ctx.currentPage.drawText('Date', { x: colDateX, y, size: 7.2, font: ctx.bodyBold, color: COLOR_WHITE });
    ctx.currentPage.drawText('Description & Method', { x: colDescX, y, size: 7.2, font: ctx.bodyBold, color: COLOR_WHITE });
    ctx.currentPage.drawText('Type', { x: colTypeX, y, size: 7.2, font: ctx.bodyBold, color: COLOR_WHITE });
    drawRightAlignedText(ctx.currentPage, 'Amount', colAmtRight, y, ctx.bodyBold, 7.2, COLOR_WHITE);
    drawRightAlignedText(ctx.currentPage, 'Prin. After', colPrinRight, y, ctx.bodyBold, 7.2, COLOR_WHITE);
    drawRightAlignedText(ctx.currentPage, 'Int. After', colIntRight, y, ctx.bodyBold, 7.2, COLOR_WHITE);
    drawRightAlignedText(ctx.currentPage, 'Bal. After', colBalRight, y, ctx.bodyBold, 7.2, COLOR_WHITE);
    ctx.cursorY -= 22;
  };

  ctx.onNewPage = drawTxHeader;
  drawTxHeader();

  for (let i = 0; i < statement.transactions.length; i++) {
    const tx = statement.transactions[i];
    const descText = tx.isDisbursement
      ? tx.description
      : `${tx.description} (${tx.paymentMethod})`;
    const descLines = wrapText(descText, ctx.bodyRegular, 7.4, 152);
    const lineCount = Math.max(1, descLines.length + (tx.isDisbursement ? 0 : 1));
    const rowH = Math.max(22, lineCount * 9.5 + 8);

    ensureSpace(ctx, rowH);

    const rowBg = tx.isDisbursement
      ? COLOR_BRAND_LIGHT
      : tx.isSettlement
        ? COLOR_AMBER_BG
        : i % 2 === 1
          ? COLOR_SURFACE
          : COLOR_WHITE;

    ctx.currentPage.drawRectangle({
      x: MARGIN_X,
      y: ctx.cursorY - rowH + 4,
      width: CONTENT_WIDTH,
      height: rowH,
      color: rowBg,
    });

    const topY = ctx.cursorY - 8;
    ctx.currentPage.drawText(formatPdfDate(tx.transactionDate), {
      x: colDateX,
      y: topY,
      size: 7.3,
      font: ctx.bodyRegular,
      color: COLOR_DARK,
    });

    descLines.forEach((line, lIdx) => {
      ctx.currentPage.drawText(line, {
        x: colDescX,
        y: topY - lIdx * 9.5,
        size: 7.4,
        font: tx.isDisbursement ? ctx.bodyBold : ctx.bodyRegular,
        color: COLOR_DARK,
      });
    });

    if (!tx.isDisbursement) {
      const splitLine = `P: ${formatPdfMoney(tx.principalPaid, cur)} | I: ${formatPdfMoney(tx.interestPaid, cur)}`;
      ctx.currentPage.drawText(splitLine, {
        x: colDescX,
        y: topY - descLines.length * 9.5,
        size: 6.7,
        font: ctx.bodyRegular,
        color: COLOR_MUTED,
      });
    }

    ctx.currentPage.drawText(tx.paymentType, {
      x: colTypeX,
      y: topY,
      size: 7.2,
      font: ctx.bodyBold,
      color: tx.isSettlement ? COLOR_AMBER_TEXT : COLOR_TEXT,
    });

    const amtDisplay = tx.isDisbursement
      ? formatPdfMoney(tx.amountDisbursed, cur)
      : formatPdfMoney(tx.amountReceived, cur);
    drawRightAlignedText(
      ctx.currentPage,
      amtDisplay,
      colAmtRight,
      topY,
      ctx.bodyBold,
      7.4,
      tx.isDisbursement ? COLOR_DARK : COLOR_BRAND
    );
    drawRightAlignedText(
      ctx.currentPage,
      formatPdfMoney(tx.principalOutstandingAfter, cur),
      colPrinRight,
      topY,
      ctx.bodyRegular,
      7.3,
      COLOR_TEXT
    );
    drawRightAlignedText(
      ctx.currentPage,
      formatPdfMoney(tx.interestOutstandingAfter, cur),
      colIntRight,
      topY,
      ctx.bodyRegular,
      7.3,
      COLOR_TEXT
    );
    drawRightAlignedText(
      ctx.currentPage,
      formatPdfMoney(tx.totalOutstandingAfter, cur),
      colBalRight,
      topY,
      ctx.bodyBold,
      7.4,
      COLOR_DARK
    );

    ctx.currentPage.drawLine({
      start: { x: MARGIN_X, y: ctx.cursorY - rowH + 4 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: ctx.cursorY - rowH + 4 },
      thickness: 0.4,
      color: COLOR_BORDER,
    });

    ctx.cursorY -= rowH;
  }

  ctx.onNewPage = undefined;
  ctx.cursorY -= 14;

  // Section 4: Statement Summary (kept intact together on one page)
  const summaryRows: Array<{ label: string; value: string; bold?: boolean; highlight?: boolean }> = [
    { label: 'Original Principal Given', value: formatPdfMoney(statement.summary.originalPrincipalGiven, cur) },
    { label: 'Total Principal Received', value: formatPdfMoney(statement.summary.totalPrincipalReceived, cur) },
    { label: 'Total Interest Accrued (Actual Elapsed Days)', value: formatPdfMoney(statement.summary.totalInterestAccrued, cur) },
    { label: 'Total Interest Received', value: formatPdfMoney(statement.summary.totalInterestReceived, cur) },
    { label: 'Advance Interest Credit', value: formatPdfMoney(statement.summary.advanceInterestCredit, cur) },
    { label: 'Total Amount Received', value: formatPdfMoney(statement.summary.totalAmountReceived, cur), bold: true },
    { label: 'Outstanding Principal', value: formatPdfMoney(statement.summary.outstandingPrincipal, cur) },
    { label: 'Remaining Unpaid Interest', value: formatPdfMoney(statement.summary.remainingUnpaidInterest, cur) },
    { label: 'Final Outstanding Payoff Amount', value: formatPdfMoney(statement.summary.finalOutstandingPayoff, cur), bold: true, highlight: true },
    { label: 'Statement Generation Date', value: formatPdfDate(statement.summary.statementGenerationDate) },
  ];

  const summaryBlockH = 26 + summaryRows.length * 18 + 12;
  ensureSpace(ctx, summaryBlockH);

  drawSectionHeading(ctx, 'Statement Summary');

  for (let i = 0; i < summaryRows.length; i++) {
    const row = summaryRows[i];
    const rowH = row.highlight ? 22 : 17;
    ctx.currentPage.drawRectangle({
      x: MARGIN_X,
      y: ctx.cursorY - rowH + 4,
      width: CONTENT_WIDTH,
      height: rowH,
      color: row.highlight ? COLOR_BRAND_LIGHT : i % 2 === 1 ? COLOR_SURFACE : COLOR_WHITE,
      borderColor: row.highlight ? COLOR_BRAND : COLOR_BORDER,
      borderWidth: row.highlight ? 0.9 : 0.4,
    });
    const textY = ctx.cursorY - (row.highlight ? 11 : 8);
    ctx.currentPage.drawText(row.label, {
      x: MARGIN_X + 10,
      y: textY,
      size: row.highlight ? 9 : 8.2,
      font: row.bold || row.highlight ? ctx.bodyBold : ctx.bodyRegular,
      color: row.highlight ? COLOR_BRAND : COLOR_DARK,
    });
    drawRightAlignedText(
      ctx.currentPage,
      row.value,
      PAGE_WIDTH - MARGIN_X - 10,
      textY,
      row.bold || row.highlight ? ctx.bodyBold : ctx.bodyRegular,
      row.highlight ? 9.5 : 8.2,
      row.highlight ? COLOR_BRAND : COLOR_DARK
    );
    ctx.cursorY -= rowH;
  }

  applyHeaderAndFooterToAllPages(ctx);
  return ctx.doc.save();
}

/**
 * Generates an Individual Payment Receipt PDF.
 */
export async function generatePaymentReceiptPdf(
  receipt: IndividualPaymentReceiptData
): Promise<Uint8Array> {
  const ctx = await createPdfContext({
    subtitle: 'LOAN STATEMENT & PAYMENT HISTORY',
    referenceLabel: `Receipt: ${receipt.receiptId}`,
    generatedDateLabel: formatPdfDate(receipt.receiptGeneratedAt),
  });
  const cur = receipt.currency || 'INR';

  ensureSpace(ctx, 76);
  ctx.currentPage.drawRectangle({
    x: MARGIN_X,
    y: ctx.cursorY - 58,
    width: CONTENT_WIDTH,
    height: 62,
    color: COLOR_BRAND_LIGHT,
    borderColor: COLOR_BRAND,
    borderWidth: 1,
  });
  ctx.currentPage.drawText('PAYMENT RECEIPT — CONFIRMED', {
    x: MARGIN_X + 14,
    y: ctx.cursorY - 14,
    size: 11,
    font: ctx.bodyBold,
    color: COLOR_BRAND,
  });
  ctx.currentPage.drawText(receipt.confirmationText, {
    x: MARGIN_X + 14,
    y: ctx.cursorY - 29,
    size: 8.2,
    font: ctx.bodyRegular,
    color: COLOR_TEXT,
  });
  ctx.currentPage.drawText(`Amount Received: ${formatPdfMoney(receipt.amountReceived, cur)}`, {
    x: MARGIN_X + 14,
    y: ctx.cursorY - 46,
    size: 12,
    font: ctx.bodyBold,
    color: COLOR_DARK,
  });
  drawRightAlignedText(
    ctx.currentPage,
    `Loan Ref: ${receipt.loanReference}`,
    PAGE_WIDTH - MARGIN_X - 14,
    ctx.cursorY - 46,
    ctx.bodyBold,
    8.5,
    COLOR_MUTED
  );
  ctx.cursorY -= 76;

  drawSectionHeading(ctx, 'Payment Details');
  const rows: Array<[string, string, boolean?]> = [
    ['Receipt ID', receipt.receiptId, true],
    ['Loan Reference', receipt.loanReference],
    ['Borrower Name', receipt.borrowerName, true],
    ['Borrower Phone', receipt.borrowerPhone || 'Not provided'],
    ['Payment Date', formatPdfDate(receipt.paymentDate)],
    ['Amount Received', formatPdfMoney(receipt.amountReceived, cur), true],
    ['Principal Paid', formatPdfMoney(receipt.principalPaid, cur)],
    ['Interest Paid', formatPdfMoney(receipt.interestPaid, cur)],
    ['Payment Type', receipt.paymentType, true],
    ['Payment Method', receipt.paymentMethod],
    ['Outstanding Principal After Payment', formatPdfMoney(receipt.outstandingPrincipalAfter, cur), true],
    ['Remaining Interest After Payment', formatPdfMoney(receipt.remainingInterestAfter, cur)],
    ['Total Remaining Balance After Payment', formatPdfMoney(receipt.totalRemainingBalanceAfter, cur), true],
    ['Receipt Generation Date', formatPdfDate(receipt.receiptGeneratedAt)],
  ];

  for (let i = 0; i < rows.length; i++) {
    const [label, value, bold] = rows[i];
    ensureSpace(ctx, 22);
    ctx.currentPage.drawRectangle({
      x: MARGIN_X,
      y: ctx.cursorY - 17,
      width: CONTENT_WIDTH,
      height: 21,
      color: i % 2 === 0 ? COLOR_SURFACE : COLOR_WHITE,
      borderColor: COLOR_BORDER,
      borderWidth: 0.4,
    });
    ctx.currentPage.drawText(label, {
      x: MARGIN_X + 10,
      y: ctx.cursorY - 10,
      size: 8.5,
      font: bold ? ctx.bodyBold : ctx.bodyRegular,
      color: COLOR_TEXT,
    });
    drawRightAlignedText(
      ctx.currentPage,
      value,
      PAGE_WIDTH - MARGIN_X - 10,
      ctx.cursorY - 10,
      bold ? ctx.bodyBold : ctx.bodyRegular,
      8.5,
      COLOR_DARK
    );
    ctx.cursorY -= 21;
  }

  if (receipt.notes?.trim()) {
    ctx.cursorY -= 12;
    drawSectionHeading(ctx, 'Payment Notes');
    const noteLines = wrapText(receipt.notes, ctx.bodyRegular, 8.5, CONTENT_WIDTH - 16);
    ensureSpace(ctx, noteLines.length * 12 + 12);
    noteLines.forEach((line) => {
      ctx.currentPage.drawText(line, {
        x: MARGIN_X + 8,
        y: ctx.cursorY,
        size: 8.5,
        font: ctx.bodyRegular,
        color: COLOR_TEXT,
      });
      ctx.cursorY -= 12;
    });
  }

  applyHeaderAndFooterToAllPages(ctx);
  return ctx.doc.save();
}

/**
 * Generates a Final Settlement Receipt PDF for an officially settled & closed loan.
 */
export async function generateFinalSettlementReceiptPdf(
  receipt: FinalSettlementReceiptData
): Promise<Uint8Array> {
  const ctx = await createPdfContext({
    subtitle: 'LOAN STATEMENT & PAYMENT HISTORY',
    referenceLabel: `Settlement Receipt: ${receipt.receiptId}`,
    generatedDateLabel: formatPdfDate(receipt.receiptGeneratedAt),
  });
  const cur = receipt.currency || 'INR';

  ensureSpace(ctx, 76);
  ctx.currentPage.drawRectangle({
    x: MARGIN_X,
    y: ctx.cursorY - 58,
    width: CONTENT_WIDTH,
    height: 62,
    color: COLOR_BRAND_LIGHT,
    borderColor: COLOR_BRAND,
    borderWidth: 1.2,
  });
  ctx.currentPage.drawText('FINAL SETTLEMENT RECEIPT', {
    x: MARGIN_X + 14,
    y: ctx.cursorY - 15,
    size: 12,
    font: ctx.bodyBold,
    color: COLOR_BRAND,
  });
  ctx.currentPage.drawText(`Final Status: ${receipt.finalStatus}`, {
    x: MARGIN_X + 14,
    y: ctx.cursorY - 31,
    size: 9.5,
    font: ctx.bodyBold,
    color: COLOR_DARK,
  });
  ctx.currentPage.drawText(
    `Closed on ${formatPdfDate(receipt.settlementDate)} via ${receipt.paymentMethod}`,
    {
      x: MARGIN_X + 14,
      y: ctx.cursorY - 46,
      size: 8.2,
      font: ctx.bodyRegular,
      color: COLOR_MUTED,
    }
  );
  drawRightAlignedText(
    ctx.currentPage,
    `Loan Ref: ${receipt.loanReference}`,
    PAGE_WIDTH - MARGIN_X - 14,
    ctx.cursorY - 16,
    ctx.bodyBold,
    8.5,
    COLOR_MUTED
  );
  ctx.cursorY -= 76;

  drawSectionHeading(ctx, 'Final Closure Summary');
  const rows: Array<[string, string, boolean?, boolean?]> = [
    ['Receipt ID', receipt.receiptId, true],
    ['Borrower Name', receipt.borrowerName, true],
    ['Borrower Phone', receipt.borrowerPhone || 'Not provided'],
    ['Original Principal', formatPdfMoney(receipt.originalPrincipal, cur)],
    ['Total Interest Accrued', formatPdfMoney(receipt.totalInterestAccrued, cur)],
    ['Principal Repayments', formatPdfMoney(receipt.principalRepayments, cur)],
    ['Interest Payments', formatPdfMoney(receipt.interestPayments, cur)],
    ['Advance Interest Credits', formatPdfMoney(receipt.advanceInterestCredits, cur)],
    ['Total Payments Received', formatPdfMoney(receipt.totalPaymentsReceived, cur), true],
    ['Final Settlement Amount', formatPdfMoney(receipt.finalSettlementAmount, cur), true, true],
    ['Settlement Date', formatPdfDate(receipt.settlementDate)],
    ['Final Status', receipt.finalStatus, true, true],
    ['Receipt Generation Date', formatPdfDate(receipt.receiptGeneratedAt)],
  ];

  for (let i = 0; i < rows.length; i++) {
    const [label, value, bold, highlight] = rows[i];
    const rowH = highlight ? 23 : 20;
    ensureSpace(ctx, rowH + 2);
    ctx.currentPage.drawRectangle({
      x: MARGIN_X,
      y: ctx.cursorY - rowH + 4,
      width: CONTENT_WIDTH,
      height: rowH,
      color: highlight ? COLOR_BRAND_LIGHT : i % 2 === 0 ? COLOR_SURFACE : COLOR_WHITE,
      borderColor: highlight ? COLOR_BRAND : COLOR_BORDER,
      borderWidth: highlight ? 0.9 : 0.4,
    });
    const y = ctx.cursorY - (highlight ? 11 : 9);
    ctx.currentPage.drawText(label, {
      x: MARGIN_X + 10,
      y,
      size: 8.5,
      font: bold || highlight ? ctx.bodyBold : ctx.bodyRegular,
      color: highlight ? COLOR_BRAND : COLOR_TEXT,
    });
    drawRightAlignedText(
      ctx.currentPage,
      value,
      PAGE_WIDTH - MARGIN_X - 10,
      y,
      bold || highlight ? ctx.bodyBold : ctx.bodyRegular,
      highlight ? 9.2 : 8.5,
      highlight ? COLOR_BRAND : COLOR_DARK
    );
    ctx.cursorY -= rowH;
  }

  applyHeaderAndFooterToAllPages(ctx);
  return ctx.doc.save();
}
