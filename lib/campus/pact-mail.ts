// The emails of "I'd go with…" (openspec/changes/im-in-if, design D0b, D6, D7). Only the wording and the look are here:
// who is sent what, and when, is the queue's business. Nothing in this file reads the database.
//
// Written for mail programs: tables and inline styles only, no web font. The look follows the event emails people
// already trust (Luma's invitation, Partiful's page; founder's references, 2026-12-10): a white page with no card and
// no coloured slab, a grey lead-in over the event's name, the event's own picture, two rows of facts each led by a
// small tile, two answers. Type and space carry it. One spot of lime, on the tile that counts who is in.
// It fits one phone screen under the mail program's own subject and sender rows, which already say "Loopd": no logo.
// A button is a link to a page that asks once more before it acts, because mail scanners open every link.

/**
 * Who asked for this reader, over the hours the invitation waited. `names` holds only the senders this reader may
 * see by name (a "close" tie, contact_tie.strength 3); everyone else is counted in `others` and never named.
 */
export type PactFrom = { names: string[]; others: number;
  /** One named sender who is in and asked from their personal link: "Nat is in and wants you there". */
  in?: boolean };

export type PactAbout = {
  title: string;
  /** The event's own picture, already cut square (at least 152px), or null. The email reads the same without it. */
  photo: string | null;
  /** The day for the date tile and its line: { month: 'Dec', day: '12', full: 'Saturday, December 12' } */
  date: { month: string; day: string; full: string };
  /** "5:45 PM" */
  time: string;
  /** The place by its short name: "Granny Annie's". The address is on the event's page. */
  where: string;
  /** The deal: what everyone gets once `at` people are in (at 0: everyone in, from the first). Null for an event with no deal. */
  offer: { line: string; at: number } | null;
  /** How many are in so far. */
  going: number;
};
export type PactLinks = { yes: string; no: string; page: string; stop: string; privacy: string };
export type PactMail = { subject: string; text: string; html: string };

const INK = '#10254a', ACTION = '#0b5ea8', FIELD = '#ecff57', SOFT = '#f3f5f7', RULE = '#e6e9ed', MUTE = '#6b7280', FAINT = '#8b919b';
const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const list = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
/** Who the line is about, and whether that is one person. The one place a sender's name can enter an invitation. */
export function pactSender(from: PactFrom): { who: string; one: boolean } {
  const { names, others } = from, n = names.length + others;
  if (!names.length) return n > 1 ? { who: `${n} people`, one: false } : { who: 'Someone', one: true };
  if (!others) return { who: list(names), one: n === 1 };
  return { who: `${names.join(', ')} and ${others} ${others > 1 ? 'others' : 'other'}`, one: false };
}

type Parts = { preview: string; lead: string; about: PactAbout; buttons: [string, string][]; links: PactLinks };

const rule = (top: number, bottom: number) => `<tr><td style="padding:${top}px 0 ${bottom}px"><div style="height:1px;background:${RULE};font-size:0;line-height:0">&nbsp;</div></td></tr>`;
/** A fact: a 44px tile, then a line and a quieter line under it. */
const row = (tile: string, first: string, second: string) => `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td width="44" valign="top" style="width:44px">${tile}</td>
<td valign="middle" style="padding-left:14px"><div style="font:600 16px/1.3 ${FONT};color:${INK}">${esc(first)}</div><div style="font:400 14.5px/1.35 ${FONT};color:${MUTE}">${esc(second)}</div></td></tr></table>`;
const dateTile = (about: PactAbout) => `<table role="presentation" width="44" cellpadding="0" cellspacing="0" style="width:44px;border:1px solid ${RULE};border-radius:9px;border-collapse:separate;overflow:hidden">
<tr><td align="center" style="background:${SOFT};padding:3px 0 2px;font:600 9.5px/1 ${FONT};color:${MUTE};letter-spacing:.06em">${esc(about.date.month.toUpperCase())}</td></tr>
<tr><td align="center" style="padding:5px 0 6px;font:500 17px/1 ${FONT};color:${INK}">${esc(about.date.day)}</td></tr></table>`;
/** The one lime thing: how many are in, of how many it takes. */
const countTile = (going: number, at: number | null) => `<table role="presentation" width="44" cellpadding="0" cellspacing="0" style="width:44px;border-radius:9px;border-collapse:separate;overflow:hidden;background:${FIELD}">
<tr><td align="center" style="padding:7px 0 1px;font:700 17px/1 ${FONT};color:${INK}">${going}</td></tr>
<tr><td align="center" style="padding:0 0 7px;font:600 9.5px/1 ${FONT};color:${INK};letter-spacing:.02em">${at === null ? 'in' : `of ${at}`}</td></tr></table>`;
function dealRow(about: PactAbout): string {
  if (!about.offer) return '';
  const left = about.offer.at - about.going;
  if (about.offer.at <= 0) return `<div style="height:14px;font-size:0;line-height:0">&nbsp;</div>${row(countTile(about.going, null), about.offer.line, 'For everyone who says they’re in')}`;
  return `<div style="height:14px;font-size:0;line-height:0">&nbsp;</div>${row(countTile(about.going, about.offer.at), about.offer.line, left > 0 ? `${left} more and it’s on` : 'It’s on')}`;
}
/** Two answers side by side. The first is the main one. */
const answers = (buttons: [string, string][]) => `<table role="presentation" cellpadding="0" cellspacing="0"><tr>${buttons.map(([label, url], i) =>
  `<td style="padding-right:10px"><a href="${esc(url)}" style="display:inline-block;padding:13px 22px;border-radius:10px;font:600 16px/1 ${FONT};text-decoration:none;${i ? `background:${SOFT};color:${INK}` : `background:${ACTION};color:#ffffff`}">${esc(label)}</a></td>`).join('')}</tr></table>`;
/** A small link in the foot: quiet, but still a filled shape and never bare text. */
const small = (label: string, url: string) => `<a href="${esc(url)}" style="display:inline-block;margin-right:6px;padding:6px 10px;border-radius:7px;background:${SOFT};color:${MUTE};font:500 12px/1 ${FONT};text-decoration:none">${esc(label)}</a>`;

function frame(m: Parts): string {
  const { about, links } = m;
  const title = `<div style="font:400 18px/1.3 ${FONT};color:${FAINT}">${esc(m.lead).replace(/ (\S+)$/, '&nbsp;$1')}</div><h1 style="margin:2px 0 0;font:700 25px/1.18 ${FONT};color:${INK};letter-spacing:-.02em">${esc(about.title)}</h1>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(`${m.lead} ${about.title}`)}</title></head>
<body style="margin:0;padding:0;background:#ffffff">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:22px 22px 24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:460px">
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="middle">${title}</td>
${about.photo ? `<td width="76" valign="middle" align="right" style="width:76px;padding-left:14px"><img src="${esc(about.photo)}" width="76" height="76" alt="" style="display:block;width:76px;height:76px;border:0;border-radius:12px;object-fit:cover"></td>` : ''}
</tr></table></td></tr>
${rule(18, 18)}
<tr><td>${row(dateTile(about), about.date.full, `${about.time} · ${about.where}`)}${dealRow(about)}</td></tr>
${rule(18, 18)}
<tr><td>${answers(m.buttons)}</td></tr>
<tr><td style="padding-top:22px">${small('Privacy', links.privacy)}${small('Don’t send me these', links.stop)}</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

const when = (about: PactAbout) => `${about.date.full} · ${about.time} · ${about.where}`;
const told = (about: PactAbout) => [about.title, when(about), ...(about.offer ? [about.offer.at <= 0 ? `${about.offer.line} for everyone in. ${about.going} so far.` : `${about.offer.line} once ${about.offer.at} are in. ${about.going} so far.`] : [])];
const plain = (lines: string[], buttons: [string, string][], links: PactLinks) =>
  [...lines, '', ...buttons.map(([label, url]) => `${label}: ${url}`), '', `See the event: ${links.page}`, `Privacy: ${links.privacy}`, `Don’t send me these: ${links.stop}`].join('\n');

/**
 * The invitation, a nudge and not a condition: it says someone wants the reader there, never "if you do".
 * One per reader per event, sent after the wait, so several people asking in that time arrive as one email.
 */
export function pactInviteMail(from: PactFrom, about: PactAbout, links: PactLinks): PactMail {
  const { who, one } = pactSender(from), verb = from.in && one ? 'is in and wants' : one ? 'wants' : 'want';
  const buttons: [string, string][] = [['I’m in', links.yes], ['Not this time', links.no]];
  return {
    // The subject is the sentence alone. The event is the line a phone shows under it, and the name in the email.
    subject: `${who} ${verb} you there`,
    text: plain([`${who} ${verb} you at ${about.title}.`, '', ...told(about).slice(1)], buttons, links),
    html: frame({ preview: `${about.title} · ${when(about)}`, lead: `${who} ${verb} you at`, about, buttons, links }),
  };
}

/**
 * To the sender, once, after Maybe: nothing goes to the people they picked until they press this, so nobody can send
 * invitations in someone else's name by typing their address.
 */
export function pactProveMail(about: PactAbout, links: PactLinks & { send: string }): PactMail {
  const buttons: [string, string][] = [['Send my invitations', links.send]];
  return {
    subject: 'Send your invitations',
    text: plain(['Send your invitations for', ...told(about), '', 'Nothing goes to the people you picked until you press this. If you did not say Maybe, ignore this email.'], buttons, links),
    html: frame({ preview: `Nothing goes out until you press it · ${about.title}`, lead: 'Send your invitations for', about, buttons, links }),
  };
}

/** To a sender, once per no: gentle, with Go anyway and Pick someone else. `who` is the person they picked, if named. */
export function pactDeclinedMail(who: string | null, about: PactAbout, links: PactLinks & { go: string }): PactMail {
  const line = `${who ?? 'One of your people'} can’t make it to`;
  const buttons: [string, string][] = [['Go anyway', links.go], ['Pick someone else', links.page]];
  return {
    subject: `${who ?? 'One of your people'} can’t make it`,
    text: plain([`${line} ${about.title}.`, '', ...told(about).slice(1)], buttons, links),
    html: frame({ preview: `${about.title} · ${when(about)}`, lead: line, about, buttons, links }),
  };
}

/** To a sender, once, when the deadline passes with picks unanswered. `names` are those picks, as the sender named them. */
export function pactExpiredMail(names: string[], about: PactAbout, links: PactLinks & { go: string }): PactMail {
  const who = names.length ? list(names) : 'your people';
  const buttons: [string, string][] = [['Go anyway', links.go]];
  return {
    subject: `No answer from ${who}`,
    text: plain([`No answer from ${who} for ${about.title}.`, '', ...told(about).slice(1)], buttons, links),
    html: frame({ preview: `${about.title} · ${when(about)}`, lead: `No answer from ${who} for`, about, buttons, links }),
  };
}

/**
 * A classmate's own link to a deal (openspec deal-people-from-the-class, design D2): one button that opens the page as
 * them, nothing to type. Sent once per classmate per deal.
 */
export function classLinkMail(name: string, about: PactAbout, links: { open: string; page: string; stop: string; privacy: string }): PactMail {
  const buttons: [string, string][] = [['Open my link', links.open]];
  const all: PactLinks = { yes: links.open, no: links.page, page: links.page, stop: links.stop, privacy: links.privacy };
  return {
    subject: `${name}, your link for ${about.title}`,
    text: plain([`${name}, your own link for ${about.title}.`, '', ...told(about).slice(1), '', 'It opens the page as you: say I’m in or Maybe with nothing to type, and see who’s coming. It’s yours alone, so keep it to yourself.'], buttons, all),
    html: frame({ preview: `Yours alone: opens the page as you · ${when(about)}`, lead: `${name}, your own link for`, about, buttons, links: all }),
  };
}

/** "It's on": sent once to each person confirmed together. `withNames` are the others, as they may be named to this reader. */
export function pactOnMail(withNames: string[], about: PactAbout, links: PactLinks): PactMail {
  const others = list(withNames), say = others ? `You and ${others} are in.` : 'You’re in.';
  const buttons: [string, string][] = [['See who’s in', links.page], ['Can’t make it', links.no]];
  return {
    subject: `It’s on: ${about.title}`,
    text: plain([`It’s on. ${say}`, '', ...told(about)], buttons, links),
    html: frame({ preview: `${say} ${when(about)}`, lead: `It’s on. ${say}`, about, buttons, links }),
  };
}
