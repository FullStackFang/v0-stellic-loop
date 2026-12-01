import { db } from '@/lib/db';
import { sheetRows, toCsv } from '@/lib/tools/sheet';

// A group's roster for a Google Sheet (openspec group-tools-shelf, design D4). The sheet fetches it with no sign-in,
// through =IMPORTDATA: the token in the address is the only key. An unknown address and a replaced one answer the
// same way, and say nothing about any group.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };
  try {
    const rows = await sheetRows(db(), (await params).token);
    return rows === null ? new Response('Not found', { status: 404, headers }) : new Response(toCsv(rows), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8' } });
  } catch {
    return new Response('Unavailable', { status: 503, headers });
  }
}
