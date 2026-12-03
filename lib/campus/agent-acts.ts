import 'server-only';
import type { Q } from '../db';

// Everything Loopd does for a person without that person pressing a button at that moment (openspec conditional-intents,
// design D6): it is checked against that person's limits first and written to a log with the limits it was checked
// against. An act outside the limits does nothing and is logged as refused. The person sees their own rows.

export const ACT_KINDS = ['confirm', 'tell_on', 'ask', 'ask_again', 'offer_spot'] as const;
export type ActKind = typeof ACT_KINDS[number];

/** A person's limits on a want, as they were when the act was checked. */
export type Limits = { in: boolean; minPeople: number; maxCents: number | null; arm: 'threshold' | 'open' };
export type Facts = {
  /** Their answer to the plan; null when they have not answered or there is no plan. */
  answer: 'can' | 'cant' | null;
  /** The plan's cost in cents. */
  cost: number;
  /** How many would be going once this act is done. */
  count: number;
  /** Whether this message was already sent to them for this plan. */
  sent: boolean;
};

/** Whether an act is inside the person's limits, and if not, why, in words they can read. */
export function allowed(kind: ActKind, limits: Limits, facts: Facts): { ok: true } | { ok: false; reason: string } {
  if (!limits.in) return { ok: false, reason: 'you are not in this want' };
  if (kind === 'confirm' || kind === 'offer_spot') {
    if (facts.answer !== 'can') return { ok: false, reason: 'you had not said I can' };
    if (limits.maxCents !== null && facts.cost > limits.maxCents) return { ok: false, reason: `it costs ${money(facts.cost)}, you said up to ${money(limits.maxCents)}` };
    if (kind === 'confirm' && limits.arm === 'threshold' && facts.count < limits.minPeople) return { ok: false, reason: `${facts.count} could go, you said at least ${limits.minPeople}` };
    return { ok: true };
  }
  if (facts.sent) return { ok: false, reason: 'you were already told' };
  return { ok: true };
}

export const money = (cents: number) => cents === 0 ? 'free' : `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;

/** The person's limits on a want, read now. Someone who left, or was never in, is not in. */
export async function limitsOf(q: Q, personId: string, intentId: string): Promise<Limits> {
  const { rows: [row] } = await q.query<{ in: boolean; minPeople: number; maxCents: number | null; arm: Limits['arm'] }>(
    `select m.left_at is null as in,m.min_people as "minPeople",m.max_cents as "maxCents",i.arm
     from campus_intent i left join campus_intent_member m on m.intent_id=i.id and m.person_id=$2 where i.id=$1`, [intentId, personId]);
  return row && row.minPeople !== null ? row : { in: false, minPeople: 2, maxCents: null, arm: row?.arm ?? 'threshold' };
}

/**
 * Does one act for a person if it is inside their limits, and logs it either way. Returns whether it was done.
 * `effect` runs only when allowed, in the same transaction as the log row.
 */
export async function act(q: Q, who: { personId: string; intentId: string; planId: string | null; kind: ActKind }, facts: Facts, effect: () => Promise<void>, now: Date = new Date()): Promise<boolean> {
  const limits = await limitsOf(q, who.personId, who.intentId), verdict = allowed(who.kind, limits, facts);
  if (verdict.ok) await effect();
  await q.query(`insert into campus_agent_act(person_id,intent_id,plan_id,kind,outcome,limits,reason,at) values($1,$2,$3,$4,$5,$6,$7,$8)`,
    [who.personId, who.intentId, who.planId, who.kind, verdict.ok ? 'done' : 'refused', JSON.stringify({ ...limits, ...facts }), verdict.ok ? null : verdict.reason, now.toISOString()]);
  return verdict.ok;
}

export type MyAct = { at: string; done: boolean; words: string; lead: string };
/** A person's own log on a want, newest first, in plain words (the want page's "What Loopd did for you"). */
export async function myActs(q: Q, intentId: string, personId: string, limit = 30): Promise<MyAct[]> {
  const { rows } = await q.query<{ at: string; kind: ActKind; outcome: 'done' | 'refused'; reason: string | null; limits: Limits & Facts; startsAt: string | null; place: string | null; tz: string | null }>(
    `select a.at,a.kind,a.outcome,a.reason,a.limits,l.starts_at as "startsAt",coalesce(p.name,l.place_text) as place,c.tz
     from campus_agent_act a left join campus_intent_plan ip on ip.id=a.plan_id left join campus_listing l on l.id=ip.listing_id
       left join campus_place p on p.id=l.place_id left join campus c on c.id=l.campus_id
     where a.intent_id=$1 and a.person_id=$2 order by a.at desc limit $3`, [intentId, personId, limit]);
  return rows.map(row => {
    const when = row.startsAt && row.tz ? planWhen(row.startsAt, row.tz) : 'a plan', where = row.place ? ` at ${row.place}` : '';
    if (row.outcome === 'refused') return { at: row.at, done: false, lead: row.kind === 'confirm' || row.kind === 'offer_spot' ? 'Did not put you on' : 'Did not message you about', words: `${when}${where}: ${row.reason}.` };
    const l = row.limits;
    switch (row.kind) {
      case 'confirm': return { at: row.at, done: true, lead: 'Put you as going', words: `on ${when}${where}: ${l.count} could go${l.arm === 'threshold' ? `, you said at least ${l.minPeople}` : ''}, ${money(l.cost)}.` };
      case 'offer_spot': return { at: row.at, done: true, lead: 'Gave you a freed spot', words: `on ${when}${where}.` };
      case 'tell_on': return { at: row.at, done: true, lead: 'Told you it’s on', words: `for ${when}${where}.` };
      case 'ask': return { at: row.at, done: true, lead: 'Asked you', words: `about ${when}${where}.` };
      case 'ask_again': return { at: row.at, done: true, lead: 'Asked you', words: `about the same time next week, after ${when}.` };
    }
  });
}

/** "Tue 6:00 AM" on the campus's clock. */
export function planWhen(startsAt: string, tz: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(startsAt)).replace(',', '');
}
