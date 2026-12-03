import { db } from '@/lib/db';
import { LINK_ASK, pressLink, readLinkToken } from '@/lib/campus/intent-mail';

// The links in want emails (openspec conditional-intents, design D7): "I can", "Can't", "Leave", "I'm in again". Opening
// one shows one button, so a mail program that follows links to check them changes nothing. Pressing it, or the mail
// program's own "unsubscribe" (RFC 8058, a POST with no sign-in) for the Leave link, does it for that person only.
const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'text/html; charset=utf-8' };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const page = (body: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Loopd</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#f1f3f5;color:#1b2340;font:16px/1.45 system-ui,sans-serif"><main style="max-width:360px;margin:24px;padding:22px;background:#fdfdf8;border:1.5px solid #1b2340;border-radius:22px 22px 22px 6px">${body}</main></body></html>`;
const button = 'font:inherit;font-weight:700;color:#fdfdf8;background:#1f4f8a;border:1.5px solid #1b2340;border-radius:99px;padding:12px 20px;cursor:pointer';
const notFound = () => new Response(page('<h1 style="margin:0 0 8px;font-size:22px">This link has expired.</h1><p style="margin:0">Open Loopd to see the plan.</p>'), { status: 404, headers });

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const link = readLinkToken((await params).token);
  if (!link) return notFound();
  const ask = LINK_ASK[link.action];
  return new Response(page(`<h1 style="margin:0 0 16px;font-size:22px">${esc(ask.ask)}</h1><form method="post"><button style="${button}">${esc(ask.press)}</button></form>`), { headers });
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const got = await pressLink(db(), (await params).token), wantsPage = (request.headers.get('accept') ?? '').includes('text/html');
    if (!got) return notFound();
    if (!wantsPage) return new Response(null, { status: 'done' in got ? 204 : 409, headers: { 'Cache-Control': 'no-store' } });
    return new Response(page(`<h1 style="margin:0 0 8px;font-size:22px">${'done' in got ? 'Done.' : 'That didn’t go through.'}</h1><p style="margin:0">${esc('done' in got ? got.done : got.refused)}</p>`), { headers });
  } catch {
    return new Response('Unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
