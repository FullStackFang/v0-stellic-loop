import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { brandForFile, postPng } from '@/lib/kit/files';
import { fileStem, isSize } from '@/lib/kit/kit';
import { readPost } from '@/lib/kit/store';
import { report } from '@/lib/errors/logged';

// One card of a Campaign kit as a PNG (openspec tool-nat): the board's own component at twice its pixels.
// For the group's owners and organizers; anyone else is told there is nothing here.
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const principal = await getPortalPrincipal(), size = new URL(request.url).searchParams.get('size') ?? '';
  if (!principal) return new Response(null, { status: 401 });
  try {
    const found = await readPost(db(), principal, (await params).id);
    if (!found || !isSize(size) || !found.post.sizes.includes(size)) return new Response(null, { status: 404 });
    const png = await postPng(found.post, size, await brandForFile(db(), found.brand));
    return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'content-disposition': `attachment; filename="${fileStem(found.post.title)}-${size}.png"`, 'cache-control': 'private, no-store' } });
  } catch (error) { report('api/kit/post', error); return new Response(null, { status: 500 }); }
}
