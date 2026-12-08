import { NextRequest, NextResponse } from 'next/server';
import { buildLoanStatementData } from '@/lib/finance/loanStatement';
import { buildPdfHttpResponse, loadAuthorizedLoanContext } from '@/lib/finance/loanDocumentLoader';
import { generateLoanStatementPdf } from '@/lib/pdf/loanPdfGenerator';

export const dynamic = 'force-dynamic';

function parseStatementDateParam(dateParam: string | null, fallback?: Date | string): Date | undefined {
  if (!dateParam) {
    return fallback ? new Date(fallback) : undefined;
  }
  const normalized =
    /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? `${dateParam}T00:00:00.000Z` : dateParam;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid statement date format.');
  }
  return parsed;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const loaded = await loadAuthorizedLoanContext(req, id);
    if (!loaded.ok) return loaded.response;

    const { loan, payments, borrowerPhone, currency } = loaded.context;
    const { searchParams } = new URL(req.url);
    const format = (searchParams.get('format') || 'json').toLowerCase();

    let statementDate: Date | undefined;
    try {
      statementDate = parseStatementDateParam(searchParams.get('date'));
    } catch (dateErr) {
      return NextResponse.json(
        { error: dateErr instanceof Error ? dateErr.message : 'Invalid statement date.' },
        { status: 400 }
      );
    }

    let statement;
    try {
      statement = buildLoanStatementData(loan, payments, {
        statementDate,
        borrowerPhone,
        currency,
      });
    } catch (calcErr) {
      return NextResponse.json(
        {
          error:
            calcErr instanceof Error ? calcErr.message : 'Failed to build loan statement.',
        },
        { status: 400 }
      );
    }

    if (format === 'pdf') {
      const pdfBytes = await generateLoanStatementPdf(statement);
      const filename = `Finalytics-Loan-Statement-${statement.loanReference}.pdf`;
      return buildPdfHttpResponse(pdfBytes, filename);
    }

    return NextResponse.json(
      { statement },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Loan statement error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to generate loan statement' }, { status: 500 });
  }
}
