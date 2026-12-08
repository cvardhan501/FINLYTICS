import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { buildPaymentReceiptData } from '@/lib/finance/loanStatement';
import { buildPdfHttpResponse, loadAuthorizedLoanContext } from '@/lib/finance/loanDocumentLoader';
import { generatePaymentReceiptPdf } from '@/lib/pdf/loanPdfGenerator';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; paymentId: string }> }
) {
  try {
    const { id, paymentId } = await params;
    const loaded = await loadAuthorizedLoanContext(req, id);
    if (!loaded.ok) return loaded.response;

    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
      return NextResponse.json({ error: 'Payment receipt not found' }, { status: 404 });
    }

    const { loan, payments, borrowerPhone, currency } = loaded.context;
    const exists = payments.some((p) => p._id.toString() === paymentId);
    if (!exists) {
      return NextResponse.json({ error: 'Payment receipt not found' }, { status: 404 });
    }

    let receipt;
    try {
      receipt = buildPaymentReceiptData(loan, payments, paymentId, {
        borrowerPhone,
        currency,
      });
    } catch (calcErr) {
      return NextResponse.json(
        {
          error:
            calcErr instanceof Error ? calcErr.message : 'Failed to build payment receipt.',
        },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(req.url);
    const format = (searchParams.get('format') || 'json').toLowerCase();

    if (format === 'pdf') {
      const pdfBytes = await generatePaymentReceiptPdf(receipt);
      return buildPdfHttpResponse(pdfBytes, `Finalytics-Payment-Receipt-${receipt.receiptId}.pdf`);
    }

    return NextResponse.json(
      { receipt },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Payment receipt error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to generate payment receipt' }, { status: 500 });
  }
}
