import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Db } from '../db';
import type { Mail, Sender } from '../email/resend';
import { sessionSecret } from '../session';
import { appUrl } from '../url';
import { money, planWhen } from './agent-acts';
import { CampusError } from './errors';
import { answerAgain, answerPlan, askAgain, closeEventWants, lapsePlans, leaveIntent } from './intents';

// The want emails (openspec conditional-intents, design D7), in the shape of Loopd When's outbox: rows are queued as
// things happen, and this run (app/api/cron/intent-mail, every 15 minutes) claims and sends them, each once, trying
// up to four times. With INTENT_MAIL_SENDING off, or no provider, rows still queue and nothing is sent.
// No email says who posted a want or added a plan.

export const intentMailOn = (env: Record<string, string | undefined> = process.env) => env.INTENT_MAIL_SENDING === 'on';
export type Carrier = { address: (personId: string) => Promise<string | null>; email: Sender | null; from?: string };
export type MailRun = { lapsed: number; asked: number; sent: number; failed: number; retrying: number };
export type LinkAction = 'can' | 'cant' | 'leave' | 'again';

const ATTEMPTS = 4, BATCH = 50, CLAIM_MS = 120_000;

// ---- Signed links: one person, one plan, one action. No sign-in needed to press one. ----

const mac = (prefix: string, body: string) => createHmac('sha256', sessionSecret()).update(`${prefix}${body}`).digest('base64url');
/** A signed token of a few strings. The prefix keeps one kind of link from being read as another. */
export function signed(prefix: string, parts: string[]): string {
  const body = Buffer.from(JSON.stringify(parts)).toString('base64url');
  return `${body}.${mac(prefix, body)}`;
}
/** The strings a token signed under this prefix carries, or null when it is not one. */
export function readSigned(prefix: string, token: string): unknown[] | null {
  const dot = token.indexOf('.');
  if (dot < 1 || token.length > 400) return null;
  const body = token.slice(0, dot), given = Buffer.from(token.slice(dot + 1)), want = Buffer.from(mac(prefix, body));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    const parts = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as unknown;
    return Array.isArray(parts) ? parts : null;
  } catch { return null; }
}
export const linkToken = (personId: string, planId: string, action: LinkAction): string => signed('intent-link:', [personId, planId, action]);
export function readLinkToken(token: string): { personId: string; planId: string; action: LinkAction } | null {
  const [personId, planId, action] = readSigned('intent-link:', token) ?? [];
  if (typeof personId !== 'string' || typeof planId !== 'string' || !['can', 'cant', 'leave', 'again'].includes(action as string)) return null;
  return { personId, planId, action: action as LinkAction };
}
export const linkUrl = (personId: string, planId: string, action: LinkAction) => appUrl(`/api/intent-link/${linkToken(personId, planId, action)}`);

// ---- The three emails ----

type About = { title: string; when: string; place: string | null; cost: string; going: number; nextWhen: string };
export function renderIntentMail(kind: 'asked' | 'on' | 'again', about: About, links: Record<LinkAction, string>): { subject: string; text: string; html: string } {
  const where = about.place ? ` at ${about.place}` : '', esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const lines: string[] = [], buttons: [string, string][] = [];
  let subject: string;
  if (kind === 'asked') {
    subject = `${about.title}: ${about.when}?`;
    lines.push(`A plan was added to a want you're in: ${about.title}, ${about.when}${where}, ${about.cost}.`, 'Can you? You only go if enough people can at your terms.');
    buttons.push(['I can', links.can], ['Can\'t', links.cant]);
  } else if (kind === 'on') {
    subject = `It's on: ${about.title}, ${about.when}`;
    lines.push(`It's on. ${about.title}, ${about.when}${where}, ${about.cost}. ${about.going} going, you included.`);
    buttons.push(['Can\'t make it', links.cant]);
  } else {
    subject = `Same time next week? ${about.title}`;
    lines.push(`Same time next week? ${about.title}, ${about.nextWhen}${where}, ${about.cost}. Your terms stay as they are.`);
    buttons.push(['I\'m in again', links.again]);
  }
  buttons.push(['Leave this want', links.leave]);
  const text = [...lines, '', ...buttons.map(([label, url]) => `${label}: ${url}`)].join('\n');
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.45;color:#1b2340">${lines.map(line => `<p>${esc(line)}</p>`).join('')}
    <p>${buttons.map(([label, url]) => `<a href="${esc(url)}" style="display:inline-block;margin:0 8px 8px 0;padding:8px 16px;border-radius:99px;border:1.5px solid #1b2340;color:#1b2340;text-decoration:none;font-weight:700">${esc(label)}</a>`).join('')}</p></div>`;
  return { subject, text, html };
}

export const LINK_ASK: Record<LinkAction, { ask: string; press: string; done: string }> = {
  can: { ask: 'Say I can for this plan?', press: 'I can', done: 'Thanks. You’ll be going once enough people can at your terms.' },
  cant: { ask: 'Say you can’t make this plan?', press: 'Can’t', done: 'Done. You’re not going to this one, and still in the want.' },
  leave: { ask: 'Leave this want?', press: 'Leave', done: 'You’ve left. No more emails about it.' },
  again: { ask: 'In for the same time next week?', press: 'I’m in again', done: 'You’re in. It goes on once enough people can at their terms.' },
};
/** Does what a pressed email link says, for its person. Returns the words to show, or null for a link that names nothing. */
export async function pressLink(db: Db, token: string, now: Date = new Date()): Promise<{ done: string } | { refused: string } | null> {
  const link = readLinkToken(token);
  if (!link) return null;
  const { rows: [plan] } = await db.query<{ intentId: string }>('select intent_id as "intentId" from campus_intent_plan where id=$1', [link.planId]);
  if (!plan) return null;
  try {
    if (link.action === 'leave') await leaveIntent(db, link.personId, plan.intentId, now);
    else if (link.action === 'again') await answerAgain(db, link.personId, link.planId, true, now);
    else await answerPlan(db, link.personId, link.planId, link.action, now);
    return { done: LINK_ASK[link.action].done };
  } catch (error) {
    if (error instanceof CampusError) return { refused: error.message };
    throw error;
  }
}

/** Lapses plans that started without being on, closes the wants of events that ended, asks "Same time next week?", and sends what is queued. */
export async function drainIntentMail(db: Db, carrier: Carrier, o: { now?: Date; budgetMs?: number } = {}): Promise<MailRun> {
  const now = o.now ?? new Date(), at = now.toISOString(), stopAt = Date.now() + (o.budgetMs ?? 45_000);
  const run: MailRun = { lapsed: await lapsePlans(db, now), asked: await db.tx(q => askAgain(q, now)), sent: 0, failed: 0, retrying: 0 };
  // An event's want closes when its event ends (openspec events-across-cornell, design D5).
  await closeEventWants(db, now);
  const from = carrier.from ?? process.env.INTENT_MAIL_FROM ?? process.env.WHEN_FROM;
  // Without the site's address every link in an email would lead nowhere.
  if (!carrier.email || !from || !appUrl('/').startsWith('https://')) return run;
  const stale = new Date(now.getTime() - CLAIM_MS).toISOString();
  const { rows: waiting } = await db.query<{ id: string }>(`select id from campus_intent_mail where sent_at is null and attempts<$1 and (claimed_at is null or claimed_at<$2) order by created_at,id limit $3`, [ATTEMPTS, stale, BATCH]);
  const set = (id: string, sql: string, values: unknown[] = []) => db.query(`update campus_intent_mail set ${sql} where id=$1`, [id, ...values]);
  for (const { id } of waiting) {
    if (Date.now() > stopAt) break;
    const { rows: [row] } = await db.query<{ personId: string; planId: string; kind: 'asked' | 'on' | 'again'; attempts: number }>(`update campus_intent_mail set claimed_at=$2,attempts=attempts+1
      where id=$1 and sent_at is null and attempts<$4 and (claimed_at is null or claimed_at<$3) returning person_id as "personId",plan_id as "planId",kind,attempts`, [id, at, stale, ATTEMPTS]);
    if (!row) continue;
    const { rows: [plan] } = await db.query<{ title: string; startsAt: string; place: string | null; cost: number; tz: string; cancelled: boolean; inWant: boolean; answer: string | null; going: number }>(
      `select i.title,l.starts_at as "startsAt",coalesce(p.name,l.place_text) as place,ip.cost_cents as cost,c.tz,l.cancelled_at is not null as cancelled,
         exists(select 1 from campus_intent_member m where m.intent_id=i.id and m.person_id=$2 and m.left_at is null) as "inWant",
         (select a.answer from campus_plan_answer a where a.plan_id=ip.id and a.person_id=$2) as answer,
         (select count(*)::int from campus_outing_member om where om.outing_id=ip.outing_id) as going
       from campus_intent_plan ip join campus_intent i on i.id=ip.intent_id join campus_listing l on l.id=ip.listing_id join campus c on c.id=l.campus_id
       left join campus_place p on p.id=l.place_id where ip.id=$1`, [row.planId, row.personId]);
    // What it was about is over: the plan is cancelled, they left, it started (for an ask), or they already answered.
    const over = !plan || plan.cancelled || !plan.inWant || (row.kind !== 'again' && Date.parse(plan.startsAt) <= now.getTime()) || (row.kind === 'asked' && plan.answer !== null);
    if (over) { await set(id, `attempts=$2,claimed_at=null,last_error='over'`, [ATTEMPTS]); continue; }
    const again = async (error: string) => { await set(id, 'claimed_at=null,last_error=$2', [error]); if (row.attempts >= ATTEMPTS) run.failed++; else run.retrying++; };
    let to: string | null;
    try { to = await carrier.address(row.personId); } catch { await again('no answer from sign-in'); continue; }
    if (!to) { await set(id, `attempts=$2,claimed_at=null,last_error='no address'`, [ATTEMPTS]); run.failed++; continue; }
    const links = Object.fromEntries((['can', 'cant', 'leave', 'again'] as const).map(action => [action, linkUrl(row.personId, row.planId, action)])) as Record<LinkAction, string>;
    const email = renderIntentMail(row.kind, { title: plan.title, when: planWhen(plan.startsAt, plan.tz), nextWhen: planWhen(new Date(Date.parse(plan.startsAt) + 7 * 86400000).toISOString(), plan.tz), place: plan.place, cost: money(plan.cost), going: plan.going }, links);
    const address = from.replace(/^.*<([^>]+)>\s*$/, '$1').trim();
    const mail: Mail = { id, from: `"Loopd" <${address}>`, to, subject: email.subject, text: email.text, html: email.html, unsubscribeUrl: links.leave };
    const sent = await carrier.email(mail).catch(() => ({ ok: false as const, retry: true }));
    if (sent.ok) { await set(id, 'sent_at=$2,claimed_at=null', [at]); run.sent++; }
    else if (sent.retry) await again('provider');
    else { await set(id, `attempts=$2,claimed_at=null,last_error='refused'`, [ATTEMPTS]); run.failed++; }
  }
  return run;
}
