import { DEALS } from '@/lib/deal/pledge';
import { LIVE } from '@/lib/live';
import { qrSvg } from '@/lib/qr';

// The deal's QR code, to show, download or print: it opens the deal page on the live site, marked ?via=qr so a scan
// is told from a link someone sent (the page counts it, and each I'm in that follows).
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!Object.hasOwn(DEALS, slug)) return new Response(null, { status: 404 });
  return new Response(await qrSvg(`${LIVE}/deal/${slug}?via=qr`), { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' } });
}
