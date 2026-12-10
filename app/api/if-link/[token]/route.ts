import { db } from '@/lib/db';
import { goAnyway, optOut, prove } from '@/lib/campus/pact';
import { readPactToken, type PactAction } from '@/lib/campus/pact-send';
import { appUrl } from '@/lib/url';

// The links in "I'd go with…" emails (openspec im-in-if, design D8): Send my invitations, Go anyway, Don't send me these.
// Opening one shows one button, so a mail program that follows links to check them changes nothing. Pressing it, or the
// mail program's own one-click unsubscribe (RFC 8058, a POST with no sign-in) for the stop link, does it for that party.
// The invitation's own answers (I'm in, Not this time) are a page: app/if/[token].
type Act = Exclude<PactAction, 'if'>;
const ASK: Record<Act, { ask: string; press: string; done: string }> = {
  prove: { ask: 'Send your invitations?', press: 'Send my invitations', done: 'Sent on their way. They go out in a couple of hours, and you’ll hear when one says yes.' },
  go: { ask: 'Go anyway?', press: 'Go anyway', done: 'You’re in.' },
  stop: { ask: 'Stop these emails?', press: 'Don’t send me these', done: 'Done. Nobody can invite you this way again.' },
};
const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'text/html; charset=utf-8' };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const page = (body: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Loopd</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#ffffff;color:#10254a;font:16px/1.45 -apple-system,'Segoe UI',Roboto,sans-serif"><main style="max-width:360px;margin:24px">${body}</main></body></html>`;
const button = 'font:inherit;font-weight:600;color:#ffffff;background:#0b5ea8;border:0;border-radius:10px;padding:13px 22px;cursor:pointer';
const pill = 'display:inline-block;margin-top:16px;padding:10px 16px;border-radius:10px;background:#f3f5f7;color:#10254a;font-weight:600;text-decoration:none';
const notFound = () => new Response(page('<h1 style="margin:0 0 8px;font-size:22px">This link has expired.</h1>'), { status: 404, headers });
const acting = (token: string) => { const link = readPactToken(token); return link && link.action !== 'if' ? link as { action: Act; partyId: string; eventKey: string } : null; };

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const link = acting((await params).token);
  if (!link) return notFound();
  const ask = ASK[link.action];
  return new Response(page(`<h1 style="margin:0 0 16px;font-size:22px">${esc(ask.ask)}</h1><form method="post"><button style="${button}">${esc(ask.press)}</button></form>`), { headers });
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const link = acting((await params).token);
  if (!link) return notFound();
  try {
    const done = link.action === 'prove' ? await prove(db(), link.partyId) : link.action === 'go' ? await goAnyway(db(), link.partyId) : await optOut(db(), link.partyId);
    if (!done) return notFound();
    if (!(request.headers.get('accept') ?? '').includes('text/html')) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    const slug = /^deal:(.+)$/.exec(link.eventKey)?.[1];
    const back = slug && link.action !== 'stop' ? `<a style="${pill}" href="${esc(appUrl(`/deal/${slug}`))}">See the event</a>` : '';
    return new Response(page(`<h1 style="margin:0 0 8px;font-size:22px">Done.</h1><p style="margin:0">${esc(ASK[link.action].done)}</p>${back}`), { headers });
  } catch {
    return new Response('Unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
