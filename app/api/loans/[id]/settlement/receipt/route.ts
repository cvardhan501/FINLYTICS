import { NextRequest, NextResponse } from 'next/server';
import { buildFinalSettlementReceiptData } from '@/lib/finance/loanStatement';
import { buildPdfHttpResponse, loadAuthorizedLoanContext } from '@/lib/finance/loanDocumentLoader';
import { generateFinalSettlementReceiptPdf } from '@/lib/pdf/loanPdfGenerator';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const loaded = await loadAuthorizedLoanContext(req, id);
    if (!loaded.ok) return loaded.response;

    const { loan, payments, borrowerPhone, currency } = loaded.context;

    if (loan.status !== 'paid' || !loan.settledAt) {
      return NextResponse.json(
        {
          error:
            'Final Settlement Receipt is only available after the loan has been officially settled and closed.',
        },
        { status: 400 }
      );
    }

    let receipt;
    try {
      receipt = buildFinalSettlementReceiptData(loan, payments, {
        borrowerPhone,
        currency,
      });
    } catch (calcErr) {
      return NextResponse.json(
        {
          error:
            calcErr instanceof Error
              ? calcErr.message
              : 'Failed to build final settlement receipt.',
        },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(req.url);
    const format = (searchParams.get('format') || 'json').toLowerCase();

    if (format === 'pdf') {
      const pdfBytes = await generateFinalSettlementReceiptPdf(receipt);
      return buildPdfHttpResponse(
        pdfBytes,
        `Finalytics-Final-Settlement-Receipt-${receipt.receiptId}.pdf`
      );
    }

    return NextResponse.json(
      { receipt },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Final settlement receipt error:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'Failed to generate final settlement receipt' },
      { status: 500 }
    );
  }
}
