import { db } from '@/lib/db';
import { campusViewer } from '@/lib/campus/session';
import { photoOf } from '@/lib/people/contacts';

// A contact's directory photo (openspec people-graph, design D16). The admin's alone until the person picks it as their face.
export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const viewer = await campusViewer();
  if (!viewer?.admin) return new Response('Not found', { status: 404 });
  const image = await photoOf(db(), (await params).id);
  if (!image) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
}
