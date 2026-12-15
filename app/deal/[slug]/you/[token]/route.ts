import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { DEALS } from '@/lib/deal/pledge';
import { classmateOf, openedLink, youCookie } from '@/lib/deal/classmates';
import { logged } from '@/lib/errors/logged';

// A classmate's own link to a deal (openspec deal-people-from-the-class, design D2). Opening it keeps the token in a
// cookie, so the page knows them, and lands on the plain deal address. Opening proves nothing and answers nothing: a
// mail program that follows the link changes no one's answer. A bad token lands on the plain page, as anyone.
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  if (!DEALS[slug]) return NextResponse.redirect(new URL('/', req.nextUrl.origin), 303);
  const res = NextResponse.redirect(new URL(`/deal/${slug}`, req.nextUrl.origin), 303);
  res.headers.set('Cache-Control', 'no-store');
  const me = await classmateOf(db(), slug, token).catch(logged('deal/[slug]/you/[token]: classmateOf', null));
  if (!me) return res;
  await openedLink(db(), slug, me.contactId).catch(error => console.error('deal link', error));
  res.cookies.set(youCookie(slug), token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 86400 });
  return res;
}
