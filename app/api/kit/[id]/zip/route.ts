import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { kitZip } from '@/lib/kit/files';
import { fileStem } from '@/lib/kit/kit';
import { readKitById } from '@/lib/kit/store';
import { report } from '@/lib/errors/logged';

// "Download all" (openspec tool-nat): the whole kit as one zip of every picture and caption.
export const dynamic = 'force-dynamic';
// Every card is drawn at every one of its sizes.
export const maxDuration = 120;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const principal = await getPortalPrincipal();
  if (!principal) return new Response(null, { status: 401 });
  try {
    const kit = await readKitById(db(), principal, (await params).id);
    if (!kit) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(await kitZip(db(), kit)), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${fileStem(kit.title)}-kit.zip"`, 'cache-control': 'private, no-store' } });
  } catch (error) { report('api/kit/zip', error); return new Response(null, { status: 500 }); }
}
