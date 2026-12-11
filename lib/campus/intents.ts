import 'server-only';
import { randomBytes } from 'node:crypto';
import type { Db, Q } from '../db';
import { act, money, planWhen } from './agent-acts';
import { CampusError } from './errors';
import { familyOf, familyReady } from './family';
import { MOST_TAGS } from './line';
import { insertListing } from './manage';
import { logStep } from './plan-steps';
import { MOST_PLANS, placeOfPlan, times } from './plans';
import { settle, short, type Arm, type Person } from './settle';
import { tagFor, tagSlug } from './tags';
import { intentsReady } from './want-plans';
import { activityKeys, goodFor } from './words';

// Wants with each person's own conditions (openspec conditional-intents). A want is one line of what people want to do,
// with no owner shown. Everyone in it keeps two conditions of their own. A plan on a want is a listing with one outing;
// the people going are exactly that outing's members, put there only by `resettle`, and only while their conditions hold.
// `created_by` and `added_by` are kept for limits and abuse and never leave this file.

export const MOST_WANTS = 10, MOST_PEOPLE = 50;
export type Conditions = { minPeople?: number | null; maxCents?: number | null };
/** How a person came in: typed, through their assistant, or from Would you go in a club's games (openspec club-games-nyt D6). */
export type Via = 'typed' | 'assistant' | 'game';
type Campus = { id: string; tz: string; slug?: string };
type Who = { personId: string; admin?: boolean };

export { intentsReady };

/** The arm a new want goes in (design D4): at random with `INTENT_ARMS=on`, else always the threshold. */
export const pickArm = (random: () => number = Math.random): Arm => process.env.INTENT_ARMS === 'on' && random() < 0.5 ? 'open' : 'threshold';

function conditions(input: Conditions): { minPeople: number; maxCents: number | null } {
  const minPeople = input.minPeople ?? 2, maxCents = input.maxCents ?? null;
  if (!Number.isInteger(minPeople) || minPeople < 2 || minPeople > MOST_PEOPLE) throw new CampusError(`Say a number of people from 2 to ${MOST_PEOPLE}.`);
  if (maxCents !== null && (!Number.isInteger(maxCents) || maxCents < 0 || maxCents > 1000000)) throw new CampusError('Say what you would pay, like $20.');
  return { minPeople, maxCents };
}
/** Who took a step, for the plan step log. */
const by = (via: Via | undefined) => via === 'assistant' ? 'assistant' as const : 'person' as const;

/** Whether the person may see a want: anyone for a campus want, its members for a group's want. */
const SEES = `(i.org_id is null or exists(select 1 from emba_role r where r.org_id=i.org_id and r.loop_id=i.loop_id and r.person_id=$VIEWER and r.revoked_at is null))`;
const sees = (viewer: string) => SEES.replace('$VIEWER', viewer);

async function intentRow(q: Q, intentId: string, lock = false) {
  const { rows: [row] } = await q.query<{ id: string; campusId: string; tz: string; slug: string; arm: Arm; closed: boolean; orgId: string | null; loopId: string | null }>(
    `select i.id,i.campus_id as "campusId",c.tz,c.slug,i.arm,i.closed_at is not null as closed,i.org_id as "orgId",i.loop_id as "loopId"
     from campus_intent i join campus c on c.id=i.campus_id where i.id=$1${lock ? ' for update of i' : ''}`, [intentId]);
  if (!row) throw new CampusError('That want is not there any more.');
  return row;
}
async function canSee(q: Q, intentId: string, personId: string): Promise<boolean> {
  const { rows } = await q.query(`select 1 from campus_intent i where i.id=$1 and ${sees('$2')}`, [intentId, personId]);
  return rows.length > 0;
}
async function isIn(q: Q, intentId: string, personId: string): Promise<boolean> {
  return (await q.query('select 1 from campus_intent_member where intent_id=$1 and person_id=$2 and left_at is null', [intentId, personId])).rows.length > 0;
}

// ---- Wants ----

export type PlanFields = { starts: string; place?: string | null; costCents?: number | null; placeTags?: string[] };
export type WantInput = {
  title: string; tags?: string[]; conditions?: Conditions; via?: Via;
  /** A want inside a group (design D11): only its members see it. */
  group?: { orgId: string; loopId: string } | null;
  /** The line said a day, a time and a place too: the want and its first plan are made together. */
  plan?: PlanFields | null;
  /** The reading this post confirms (lib/campus/intent-reader.ts); its `confirmed` is written with the want. */
  reading?: { id: string; confirmed: unknown } | null;
};

/** Posts a want with the poster in it. Returns its id, and its first plan's when the line had one. */
export const postIntent = (db: Db, personId: string, campus: Campus, input: WantInput, now: Date = new Date()) => db.tx(q => postIntentIn(q, personId, campus, input, now));
/** postIntent inside the caller's transaction (the assistant's tap uses it). */
export async function postIntentIn(q: Q, personId: string, campus: Campus, input: WantInput, now: Date = new Date()): Promise<{ id: string; planId: string | null }> {
  const title = input.title.replace(/\s+/g, ' ').trim();
  if (!title) throw new CampusError('Say what you want to do.');
  if (title.length > 200) throw new CampusError('Keep it under 200 letters.');
  const tags = [...new Set((input.tags ?? []).map(tagSlug))];
  if (tags.length > MOST_TAGS) throw new CampusError('A want carries up to four tags.');
  const terms = conditions(input.conditions ?? {});
  if (input.group) {
    const { rows } = await q.query('select 1 from emba_role where org_id=$1 and loop_id=$2 and person_id=$3 and revoked_at is null', [input.group.orgId, input.group.loopId, personId]);
    if (!rows.length) throw new CampusError('Only members of the group can post a want in it.');
  }
  // Held so two wants posted at once are counted one after the other.
  await q.query('select id from person where id=$1 for update', [personId]);
  const { rows: [{ count }] } = await q.query<{ count: number }>('select count(*)::int as count from campus_intent where created_by=$1 and closed_at is null', [personId]);
  if (count >= MOST_WANTS) throw new CampusError('You have ten wants open. Leave one first.');
  const words = [...new Set([...goodFor(title, null, null), ...activityKeys(title, tags)])].slice(0, 12);
  const { rows: [want] } = await q.query<{ id: string }>(`insert into campus_intent(campus_id,org_id,loop_id,title,words,arm,created_by,created_at) values($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [campus.id, input.group?.orgId ?? null, input.group?.loopId ?? null, title, words, pickArm(), personId, now.toISOString()]);
  for (const [position, slug] of tags.entries())
    await q.query('insert into campus_intent_tag(intent_id,tag_id,position) values($1,$2,$3)', [want.id, await tagFor(q, campus.id, slug, personId), position]);
  await logStep(q, { intentId: want.id, ahead: [], personId, kind: 'joined', by: by(input.via) }, now);
  await q.query('insert into campus_intent_member(intent_id,person_id,min_people,max_cents,via,joined_at) values($1,$2,$3,$4,$5,$6)',
    [want.id, personId, terms.minPeople, terms.maxCents, input.via ?? 'typed', now.toISOString()]);
  if (input.reading) await q.query('update campus_intent_reading set intent_id=$2,confirmed=$3 where id=$1 and person_id=$4 and intent_id is null', [input.reading.id, want.id, JSON.stringify(input.reading.confirmed), personId]);
  const planId = input.plan ? await addPlanIn(q, personId, want.id, input.plan, now) : null;
  return { id: want.id, planId };
}

/** Puts a person in a want with their conditions (2 and no limit when they say nothing). Joining again after leaving is allowed. */
export const joinIntent = (db: Db, personId: string, intentId: string, input: Conditions = {}, via: Via = 'typed', now: Date = new Date()) => db.tx(q => joinIntentIn(q, personId, intentId, input, via, now));
/** joinIntent inside the caller's transaction. */
export async function joinIntentIn(q: Q, personId: string, intentId: string, input: Conditions = {}, via: Via = 'typed', now: Date = new Date()): Promise<void> {
  const terms = conditions(input);
  const want = await intentRow(q, intentId, true);
  if (want.closed || !await canSee(q, intentId, personId)) throw new CampusError('That want is not there any more.');
  const ahead = await plansAhead(q, intentId, now);
  // Joining a want one is already in only changes one's terms.
  await logStep(q, { intentId, ahead, personId, kind: await isIn(q, intentId, personId) ? 'terms' : 'joined', by: by(via) }, now);
  await q.query(`insert into campus_intent_member(intent_id,person_id,min_people,max_cents,via,joined_at) values($1,$2,$3,$4,$5,$6)
    on conflict(intent_id,person_id) do update set min_people=excluded.min_people,max_cents=excluded.max_cents,via=excluded.via,left_at=null,joined_at=case when campus_intent_member.left_at is null then campus_intent_member.joined_at else excluded.joined_at end`,
    [intentId, personId, terms.minPeople, terms.maxCents, via, now.toISOString()]);
  for (const plan of ahead) await resettle(q, plan, now);
}

/** Changes a person's own conditions, and settles every plan ahead on the want again. */
export async function setConditions(db: Db, personId: string, intentId: string, input: Conditions, via: Via = 'typed', now: Date = new Date()): Promise<void> {
  const terms = conditions(input);
  await db.tx(async q => {
    await intentRow(q, intentId, true);
    const ahead = await plansAhead(q, intentId, now);
    // Logged first, so it holds the old terms; a refusal below rolls it back with the rest.
    await logStep(q, { intentId, ahead, personId, kind: 'terms', by: by(via) }, now);
    const { rows } = await q.query('update campus_intent_member set min_people=$3,max_cents=$4,via=$5 where intent_id=$1 and person_id=$2 and left_at is null returning 1', [intentId, personId, terms.minPeople, terms.maxCents, via]);
    if (!rows.length) throw new CampusError('You are not in that want.');
    for (const plan of ahead) await resettle(q, plan, now);
  });
}

/** Takes a person out of a want and every plan ahead on it. The last one out closes the want. */
export async function leaveIntent(db: Db, personId: string, intentId: string, now: Date = new Date()): Promise<void> {
  await db.tx(async q => {
    await intentRow(q, intentId, true);
    if (!await isIn(q, intentId, personId)) return;
    const ahead = await plansAhead(q, intentId, now);
    await logStep(q, { intentId, ahead, personId, kind: 'left', by: 'person' }, now);
    await q.query('update campus_intent_member set left_at=$3 where intent_id=$1 and person_id=$2 and left_at is null', [intentId, personId, now.toISOString()]);
    for (const plan of ahead) {
      const { rows: [going] } = await q.query('select 1 from campus_outing_member where listing_id=(select listing_id from campus_intent_plan where id=$1) and person_id=$2', [plan, personId]);
      if (!going) continue;
      await logStep(q, { planId: plan, personId, kind: 'dropped', by: 'person' }, now);
      await q.query('delete from campus_outing_member where listing_id=(select listing_id from campus_intent_plan where id=$1) and person_id=$2', [plan, personId]);
    }
    const { rows: [{ left }] } = await q.query<{ left: number }>('select count(*)::int as left from campus_intent_member where intent_id=$1 and left_at is null', [intentId]);
    if (!left) await q.query('update campus_intent set closed_at=$2 where id=$1 and closed_at is null', [intentId, now.toISOString()]);
    else for (const plan of ahead) await resettle(q, plan, now);
  });
}

/**
 * The one open want, among those this person can see and is not in, that shares an activity with what they are typing,
 * the one with the most people in first. Null when none does. Nothing is merged: they still choose.
 */
export async function closeIntentFor(q: Q, campusId: string, personId: string | null, line: string, tags: readonly string[] = []): Promise<IntentRow | null> {
  const keys = activityKeys(line, tags);
  if (!keys.length || !await intentsReady(q)) return null;
  const rows = await intentsOn(q, campusId, personId);
  return rows.filter(row => !row.mine && activityKeys(row.title, row.tags).some(key => keys.includes(key)))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))[0] ?? null;
}

// ---- Plans ----

/** The want's plans that have not started, oldest first. */
async function plansAhead(q: Q, intentId: string, now: Date): Promise<string[]> {
  return (await q.query<{ id: string }>(`select ip.id from campus_intent_plan ip join campus_listing l on l.id=ip.listing_id
    where ip.intent_id=$1 and l.cancelled_at is null and l.starts_at>$2 order by l.starts_at,ip.id`, [intentId, now.toISOString()])).rows.map(row => row.id);
}

/** Adds a plan to a want the person is in. They count as "I can"; everyone else in the want is asked once. */
export async function addPlan(db: Db, personId: string, intentId: string, input: PlanFields, now: Date = new Date()): Promise<{ id: string }> {
  return { id: await db.tx(q => addPlanIn(q, personId, intentId, input, now)) };
}

async function addPlanIn(q: Q, personId: string, intentId: string, input: PlanFields, now: Date): Promise<string> {
  const want = await intentRow(q, intentId, true);
  if (want.closed || !await isIn(q, intentId, personId)) throw new CampusError('Only people in the want can add a plan to it.');
  if (!input.starts?.trim()) throw new CampusError('Say a day and a time.');
  const cost = input.costCents ?? 0;
  if (!Number.isInteger(cost) || cost < 0 || cost > 1000000) throw new CampusError('Say what it costs, like $10.');
  const when = times(want.tz, { title: '', starts: input.starts }, now);
  const placeText = input.place?.trim() || null;
  const at = await placeOfPlan(q, { id: want.campusId, slug: want.slug }, (input.placeTags ?? []).map(tagSlug), placeText);
  if (!at && !placeText) throw new CampusError('Say where you meet.');
  // Held so two plans added at once are counted one after the other. Plans on wants and posted plans share one limit.
  await q.query('select id from person where id=$1 for update', [personId]);
  const { rows: [{ count }] } = await q.query<{ count: number }>(`select (select count(*)::int from campus_listing where posted_by=$1 and origin='member' and cancelled_at is null and hidden_at is null and (case when time_open then ends_at else starts_at end)>$2)
    + (select count(*)::int from campus_intent_plan ip join campus_listing l on l.id=ip.listing_id where ip.added_by=$1 and l.cancelled_at is null and l.starts_at>$2) as count`, [personId, now.toISOString()]);
  if (count >= MOST_PLANS) throw new CampusError('You have three plans coming up. Cancel one, or wait until one has passed.');
  const { rows: [{ title }] } = await q.query<{ title: string }>('select title from campus_intent where id=$1', [intentId]);
  // posted_by stays empty: nothing on the list says who added a plan to a want.
  const listing = await insertListing(q, 'member', { campusId: want.campusId, title, startsAt: when.startsAt, endsAt: when.endsAt, place: at?.place.name ?? placeText }, null);
  if (at) await q.query('update campus_listing set place_id=$2 where id=$1', [listing.id, at.place.id]);
  const { rows: [outing] } = await q.query<{ id: string }>('insert into campus_outing(listing_id,token,started_by,open_to_anyone) values($1,$2,null,false) returning id', [listing.id, randomBytes(12).toString('base64url')]);
  const { rows: [plan] } = await q.query<{ id: string }>('insert into campus_intent_plan(intent_id,listing_id,outing_id,cost_cents,added_by,created_at) values($1,$2,$3,$4,$5,$6) returning id',
    [intentId, listing.id, outing.id, cost, personId, now.toISOString()]);
  await logStep(q, { planId: plan.id, personId, kind: 'can', by: 'person' }, now);
  await q.query('insert into campus_plan_answer(plan_id,person_id,answer,at) values($1,$2,$3,$4)', [plan.id, personId, 'can', now.toISOString()]);
  // Everyone else in the want is asked once, by the card and, when sending is on, by email.
  const { rows: others } = await q.query<{ id: string }>('select person_id as id from campus_intent_member where intent_id=$1 and left_at is null and person_id<>$2', [intentId, personId]);
  for (const other of others) await act(q, { personId: other.id, intentId, planId: plan.id, kind: 'ask' }, { answer: null, cost, count: 0, sent: false },
    async () => { await q.query("insert into campus_intent_mail(person_id,plan_id,kind,created_at) values($1,$2,'asked',$3) on conflict do nothing", [other.id, plan.id, now.toISOString()]); }, now);
  await resettle(q, plan.id, now);
  return plan.id;
}

/** Cancels a plan on a want: by the person who added it, or the admin, until it starts. */
export async function cancelIntentPlan(db: Db, who: Who, planId: string, now: Date = new Date()): Promise<void> {
  await db.tx(async q => {
    const { rows: [plan] } = await q.query<{ listingId: string; addedBy: string | null; startsAt: string }>(`select ip.listing_id as "listingId",ip.added_by as "addedBy",l.starts_at as "startsAt"
      from campus_intent_plan ip join campus_listing l on l.id=ip.listing_id where ip.id=$1 and l.cancelled_at is null for update of ip`, [planId]);
    if (!plan || (plan.addedBy !== who.personId && !who.admin)) throw new CampusError('Only the person who added this plan can cancel it.');
    if (!who.admin && Date.parse(plan.startsAt) <= now.getTime()) throw new CampusError('This plan has started.');
    await q.query('update campus_listing set cancelled_at=$2 where id=$1', [plan.listingId, now.toISOString()]);
  });
}

type PlanState = { id: string; intentId: string; listingId: string; outingId: string; cost: number; arm: Arm; startsAt: string; cancelled: boolean; onAt: string | null };
async function planRow(q: Q, planId: string, lock: boolean): Promise<PlanState> {
  const { rows: [plan] } = await q.query<PlanState>(`select ip.id,ip.intent_id as "intentId",ip.listing_id as "listingId",ip.outing_id as "outingId",ip.cost_cents as cost,i.arm,l.starts_at as "startsAt",l.cancelled_at is not null as cancelled,ip.on_at as "onAt"
    from campus_intent_plan ip join campus_intent i on i.id=ip.intent_id join campus_listing l on l.id=ip.listing_id where ip.id=$1${lock ? ' for update of ip' : ''}`, [planId]);
  if (!plan) throw new CampusError('That plan is not there any more.');
  return plan;
}

/**
 * Makes the plan's outing hold everyone the rule says is going, adding people only (design D3): someone already going
 * stays going when another drops. Each person added goes through `act`, so the rule and the limits check must agree.
 * Returns who was added. Runs inside the caller's transaction with the plan row locked.
 * Someone who also picked people under Maybe on the event (openspec im-in-if, design D5) is left out here: both their
 * conditions are checked together by the pick engine, which this calls after adding anyone (`picks` off when it is the
 * caller).
 */
export async function resettle(q: Q, planId: string, now: Date = new Date(), picks = true): Promise<string[]> {
  const plan = await planRow(q, planId, true);
  if (plan.cancelled || Date.parse(plan.startsAt) <= now.getTime()) return [];
  const pickReady = (await q.query<{ ok: boolean }>("select to_regclass('public.campus_pact') is not null as ok")).rows[0].ok;
  const { rows: can } = await q.query<Person>(`select m.person_id as id,m.min_people as "minPeople",m.max_cents as "maxCents" from campus_plan_answer a
    join campus_intent_member m on m.intent_id=$2 and m.person_id=a.person_id and m.left_at is null where a.plan_id=$1 and a.answer='can'
    ${pickReady ? `and not exists(select 1 from campus_pact_party p join campus_pact k on k.sender=p.id and k.status in ('pending','accepted')
      where p.event_key='listing:'||$3::text and p.person_id=a.person_id
        and (select c.type from campus_pact_commit c where c.party=p.id order by c.at desc,c.id desc limit 1)='maybe')` : 'and $3::text is not null'}
    order by a.at,a.person_id`, [planId, plan.intentId, plan.listingId]);
  const going = new Set((await q.query<{ id: string }>('select person_id as id from campus_outing_member where outing_id=$1', [plan.outingId])).rows.map(row => row.id));
  const settled = settle(can, plan.cost, plan.arm), count = new Set([...going, ...settled.map(each => each.id)]).size;
  const added: string[] = [];
  for (const person of settled) {
    if (going.has(person.id)) continue;
    const done = await act(q, { personId: person.id, intentId: plan.intentId, planId, kind: 'confirm' }, { answer: 'can', cost: plan.cost, count, sent: false }, async () => {
      await logStep(q, { planId, personId: person.id, kind: 'going', by: 'rule' }, now);
      // A person is in one outing per listing; a plan's listing has only this one.
      await q.query('insert into campus_outing_member(outing_id,listing_id,person_id,joined_at) values($1,$2,$3,$4) on conflict do nothing', [plan.outingId, plan.listingId, person.id, now.toISOString()]);
    }, now);
    if (done) { added.push(person.id); going.add(person.id); }
  }
  if (going.size >= 2 && !plan.onAt) await q.query('update campus_intent_plan set on_at=$2 where id=$1', [planId, now.toISOString()]);
  // Those just made going on a plan that is on are told, once each, when sending is on (lib/campus/intent-mail.ts).
  if (going.size >= 2) for (const id of plan.onAt ? added : [...going])
    await act(q, { personId: id, intentId: plan.intentId, planId, kind: 'tell_on' }, { answer: 'can', cost: plan.cost, count: going.size, sent: await mailed(q, id, planId, 'on') },
      async () => { await q.query("insert into campus_intent_mail(person_id,plan_id,kind,created_at) values($1,$2,'on',$3) on conflict do nothing", [id, planId, now.toISOString()]); }, now);
  // More going may make a pick's number hold, or a pick itself (someone picked is now in).
  if (picks && pickReady && added.length) {
    const pact = await import('./pact');
    await pact.lock(q, `listing:${plan.listingId}`);
    await pact.settlePacts(q, `listing:${plan.listingId}`, now);
  }
  return added;
}
async function mailed(q: Q, personId: string, planId: string, kind: 'asked' | 'on' | 'again'): Promise<boolean> {
  return (await q.query('select 1 from campus_intent_mail where person_id=$1 and plan_id=$2 and kind=$3', [personId, planId, kind])).rows.length > 0;
}

/** "I can" or "Can't" on a plan of a want the person is in, until it starts. "Can't" takes them off the plan. */
export const answerPlan = (db: Db, personId: string, planId: string, answer: 'can' | 'cant', now: Date = new Date()) => db.tx(q => answerPlanIn(q, personId, planId, answer, now));
async function answerPlanIn(q: Q, personId: string, planId: string, answer: 'can' | 'cant', now: Date): Promise<void> {
  const plan = await planRow(q, planId, true);
  if (plan.cancelled || Date.parse(plan.startsAt) <= now.getTime()) throw new CampusError('This plan has started.');
  if (!await isIn(q, plan.intentId, personId)) throw new CampusError('You are not in that want.');
  await logStep(q, { planId, personId, kind: answer, by: 'person' }, now);
  await q.query(`insert into campus_plan_answer(plan_id,person_id,answer,at) values($1,$2,$3,$4)
    on conflict(plan_id,person_id) do update set answer=excluded.answer,at=excluded.at,stayed_at=null`, [planId, personId, answer, now.toISOString()]);
  if (answer === 'cant' && (await q.query('select 1 from campus_outing_member where outing_id=$1 and person_id=$2', [plan.outingId, personId])).rows.length) {
    await logStep(q, { planId, personId, kind: 'dropped', by: 'person' }, now);
    await q.query('delete from campus_outing_member where outing_id=$1 and person_id=$2', [plan.outingId, personId]);
  }
  await resettle(q, planId, now);
}

/** "Stay": the person keeps going although fewer are going than they said. Asked once; this answers it. */
export async function stayOnPlan(db: Db, personId: string, planId: string, now: Date = new Date()): Promise<void> {
  await db.tx(async q => {
    const { rows } = await q.query("select 1 from campus_plan_answer where plan_id=$1 and person_id=$2 and answer='can' for update", [planId, personId]);
    if (!rows.length) return;
    await logStep(q, { planId, personId, kind: 'stay', by: 'person' }, now);
    await q.query('update campus_plan_answer set stayed_at=$3 where plan_id=$1 and person_id=$2', [planId, personId, now.toISOString()]);
  });
}

// ---- Same time next week (design D8) ----

/** Plans that happened between 6 and 30 hours ago and were on: whom to ask "Same time next week?". */
async function happened(q: Q, now: Date): Promise<{ planId: string; intentId: string; cost: number; people: string[] }[]> {
  // An event's want is never asked "Same time next week?" (openspec events-across-cornell, go-with-people).
  const events = await familyReady(q) ? ' and i.from_listing is null' : '';
  const { rows } = await q.query<{ planId: string; intentId: string; cost: number; going: string[]; here: string[] }>(`select ip.id as "planId",ip.intent_id as "intentId",ip.cost_cents as cost,
      coalesce(array_agg(m.person_id) filter (where m.person_id is not null),'{}') as going,
      coalesce(array_agg(m.person_id) filter (where m.checked_in_at is not null),'{}') as here
    from campus_intent_plan ip join campus_listing l on l.id=ip.listing_id join campus_intent i on i.id=ip.intent_id and i.closed_at is null${events}
    left join campus_outing_member m on m.outing_id=ip.outing_id
    where ip.on_at is not null and l.cancelled_at is null and l.starts_at<=$1::timestamptz-interval '6 hours' and l.starts_at>$1::timestamptz-interval '30 hours'
      and not exists(select 1 from campus_intent_plan n where n.repeat_of=ip.id)
    group by ip.id`, [now.toISOString()]);
  // Those who checked in; where nobody did (the plan had no check-in), those who were going.
  return rows.map(row => ({ planId: row.planId, intentId: row.intentId, cost: row.cost, people: row.here.length ? row.here : row.going }));
}

/** Asks, once each, the people of each plan that just happened whether they are in for the same time next week. */
export async function askAgain(q: Q, now: Date = new Date()): Promise<number> {
  let asked = 0;
  for (const plan of await happened(q, now))
    for (const personId of plan.people)
      if (await act(q, { personId, intentId: plan.intentId, planId: plan.planId, kind: 'ask_again' }, { answer: 'can', cost: plan.cost, count: plan.people.length, sent: await mailed(q, personId, plan.planId, 'again') },
        async () => { await q.query("insert into campus_intent_mail(person_id,plan_id,kind,created_at) values($1,$2,'again',$3) on conflict do nothing", [personId, plan.planId, now.toISOString()]); }, now)) asked++;
  return asked;
}

/**
 * "I'm in again" or "Not this time" on a plan that happened. The first "I'm in again" makes next week's plan, once: the
 * same place and cost seven days on. Every yes is "I can" on it; everyone else in the want is asked as for any plan.
 * Conditions carry over, since they belong to the person on the want. Returns next week's plan, if there is one.
 */
export async function answerAgain(db: Db, personId: string, planId: string, yes: boolean, now: Date = new Date()): Promise<string | null> {
  return db.tx(async q => {
    const plan = await planRow(q, planId, true);
    const { rows: [went] } = await q.query('select 1 from campus_outing_member where outing_id=$1 and person_id=$2', [plan.outingId, personId]);
    if (!went || !await isIn(q, plan.intentId, personId)) throw new CampusError('Only people who went can answer this.');
    await logStep(q, { planId, personId, kind: yes ? 'again_yes' : 'again_no', by: 'person' }, now);
    await q.query(`insert into campus_plan_answer(plan_id,person_id,answer,at,again) values($1,$2,'can',$3,$4) on conflict(plan_id,person_id) do update set again=excluded.again`, [planId, personId, now.toISOString(), yes]);
    if (!yes) return (await q.query<{ id: string }>('select id from campus_intent_plan where repeat_of=$1', [planId])).rows[0]?.id ?? null;
    let next = (await q.query<{ id: string }>('select id from campus_intent_plan where repeat_of=$1', [planId])).rows[0]?.id;
    if (!next) {
      const { rows: [old] } = await q.query<{ campusId: string; title: string; about: string | null; placeText: string | null; placeId: string | null; startsAt: string; endsAt: string | null }>(
        'select campus_id as "campusId",title,about,place_text as "placeText",place_id as "placeId",starts_at as "startsAt",ends_at as "endsAt" from campus_listing where id=$1', [plan.listingId]);
      const week = (at: string | null) => at && new Date(Date.parse(at) + 7 * 86400000).toISOString();
      const listing = await insertListing(q, 'member', { campusId: old.campusId, title: old.title, about: old.about, place: old.placeText, startsAt: week(old.startsAt)!, endsAt: week(old.endsAt) }, null);
      if (old.placeId) await q.query('update campus_listing set place_id=$2 where id=$1', [listing.id, old.placeId]);
      const { rows: [outing] } = await q.query<{ id: string }>('insert into campus_outing(listing_id,token,started_by,open_to_anyone) values($1,$2,null,false) returning id', [listing.id, randomBytes(12).toString('base64url')]);
      next = (await q.query<{ id: string }>('insert into campus_intent_plan(intent_id,listing_id,outing_id,cost_cents,repeat_of,added_by,created_at) values($1,$2,$3,$4,$5,null,$6) returning id',
        [plan.intentId, listing.id, outing.id, plan.cost, planId, now.toISOString()])).rows[0].id;
      const { rows: others } = await q.query<{ id: string }>('select person_id as id from campus_intent_member where intent_id=$1 and left_at is null and person_id<>$2', [plan.intentId, personId]);
      for (const other of others) await act(q, { personId: other.id, intentId: plan.intentId, planId: next, kind: 'ask' }, { answer: null, cost: plan.cost, count: 0, sent: false },
        async () => { await q.query("insert into campus_intent_mail(person_id,plan_id,kind,created_at) values($1,$2,'asked',$3) on conflict do nothing", [other.id, next, now.toISOString()]); }, now);
    }
    await logStep(q, { planId: next, personId, kind: 'can', by: 'person' }, now);
    await q.query(`insert into campus_plan_answer(plan_id,person_id,answer,at) values($1,$2,'can',$3) on conflict(plan_id,person_id) do update set answer='can',at=excluded.at,stayed_at=null`, [next, personId, now.toISOString()]);
    await resettle(q, next, now);
    return next;
  });
}

/** Whether a want met again (design D8): a second plan on it, a repeat or not, was on and had two or more check in. */
export async function metAgain(q: Q, intentId: string): Promise<boolean> {
  const { rows } = await q.query(`select 1 from campus_intent_plan ip join campus_listing l on l.id=ip.listing_id where ip.intent_id=$1 and ip.on_at is not null
    and (ip.repeat_of is not null or exists(select 1 from campus_intent_plan f join campus_listing fl on fl.id=f.listing_id where f.intent_id=ip.intent_id and f.id<>ip.id and fl.starts_at<l.starts_at))
    and (select count(*) from campus_outing_member m where m.outing_id=ip.outing_id and m.checked_in_at is not null)>=2 limit 1`, [intentId]);
  return rows.length > 0;
}

/** Marks plans that started without being on (design D3). No email is sent for it. */
export async function lapsePlans(q: Q, now: Date = new Date()): Promise<number> {
  const { rows } = await q.query(`update campus_intent_plan ip set lapsed_at=$1 from campus_listing l
    where l.id=ip.listing_id and ip.on_at is null and ip.lapsed_at is null and l.starts_at<=$1 returning ip.id`, [now.toISOString()]);
  return rows.length;
}

// ---- What a page sees ----

/** Where the viewer stands on a plan (spec: "Where you stand is said plainly"). */
export type Standing =
  | { kind: 'going' }
  /** Going, but fewer are going than they said, and they have not pressed Stay. */
  | { kind: 'fewer'; going: number; said: number }
  | { kind: 'waiting'; more: number }
  | { kind: 'too_dear'; said: number | null }
  | { kind: 'cant' }
  | { kind: 'unanswered' }
  /** Signed out, or not in the want. */
  | { kind: 'outside' };
export type PlanView = { id: string; listingId: string; startsAt: string; when: string; place: string | null; cost: string; costCents: number;
  going: number; on: boolean; lapsed: boolean; standing: Standing };
export type IntentRow = { id: string; title: string; tags: string[]; count: number; mine: boolean; plansAhead: number; group: boolean };
export type IntentPage = IntentRow & { terms: { minPeople: number; maxCents: number | null } | null; plans: PlanView[];
  /** Whether the want shows a fewest-people number at all: not in the open arm (design D4). The arm itself is never sent. */
  asksFewest: boolean };

const ROW = `i.id,i.title,i.org_id is not null as "group",
  coalesce((select array_agg(t.slug order by it.position) from campus_intent_tag it join campus_tag t on t.id=it.tag_id where it.intent_id=i.id),'{}') as tags,
  (select count(*)::int from campus_intent_member m where m.intent_id=i.id and m.left_at is null) as count,
  coalesce((select m.left_at is null from campus_intent_member m where m.intent_id=i.id and m.person_id=$2),false) as mine,
  (select count(*)::int from campus_intent_plan ip join campus_listing l on l.id=ip.listing_id where ip.intent_id=i.id and l.cancelled_at is null and l.starts_at>$3) as "plansAhead"`;

/** The open wants on a campus that the viewer can see, the busiest first. A group's want shows only to its members. */
export async function intentsOn(q: Q, campusId: string, viewer: string | null, now: Date = new Date(), group?: { orgId: string; loopId: string }): Promise<IntentRow[]> {
  if (!await intentsReady(q)) return [];
  // An event's want lives with its event, not on the Wants list (openspec events-across-cornell).
  const scope = `${group ? 'and i.org_id=$4 and i.loop_id=$5' : ''}${await familyReady(q) ? ' and i.from_listing is null' : ''}`;
  const { rows } = await q.query<IntentRow>(`select ${ROW} from campus_intent i where i.campus_id=$1 and i.closed_at is null and ${viewer ? sees('$2') : 'i.org_id is null'} ${scope}
    order by "count" desc,i.created_at desc,i.id`, [campusId, viewer ?? '00000000-0000-0000-0000-000000000000', now.toISOString(), ...group ? [group.orgId, group.loopId] : []]);
  return rows;
}

/** One want as its page shows it to this viewer, or null when they may not see it. Signed out sees the title and the count. */
export async function intentPage(q: Q, intentId: string, viewer: string | null, now: Date = new Date()): Promise<IntentPage | null> {
  if (!await intentsReady(q)) return null;
  const { rows: [row] } = await q.query<IntentRow & { arm: Arm; tz: string }>(`select ${ROW},i.arm,c.tz from campus_intent i join campus c on c.id=i.campus_id
    where i.id=$1 and ${viewer ? sees('$2') : 'i.org_id is null'}`, [intentId, viewer ?? '00000000-0000-0000-0000-000000000000', now.toISOString()]);
  if (!row) return null;
  const { arm, tz, ...intent } = row;
  const { rows: [me] } = viewer && intent.mine ? await q.query<{ minPeople: number; maxCents: number | null }>('select min_people as "minPeople",max_cents as "maxCents" from campus_intent_member where intent_id=$1 and person_id=$2', [intentId, viewer]) : { rows: [] };
  const plans = await planViews(q, intentId, arm, tz, viewer && intent.mine ? { id: viewer, ...me } : null, now);
  return { ...intent, terms: me ? { minPeople: me.minPeople, maxCents: me.maxCents } : null, plans, asksFewest: arm === 'threshold' };
}

/** What the viewer is asked on their campus: "Can you?" on each plan ahead they have not answered, and "Same time next week?". */
export type Ask = { kind: 'ask' | 'again'; intentId: string; title: string; plan: PlanView };
export async function asksFor(q: Q, campusId: string, viewer: string, now: Date = new Date()): Promise<Ask[]> {
  if (!await intentsReady(q)) return [];
  const asks: Ask[] = [];
  const { rows: again } = await q.query<{ planId: string }>(`select ip.id as "planId" from campus_agent_act x join campus_intent_plan ip on ip.id=x.plan_id join campus_intent i on i.id=ip.intent_id
    left join campus_plan_answer a on a.plan_id=ip.id and a.person_id=x.person_id
    where x.person_id=$1 and x.kind='ask_again' and x.outcome='done' and i.campus_id=$2 and i.closed_at is null and a.again is null and x.at>$3::timestamptz-interval '2 days'`, [viewer, campusId, now.toISOString()]);
  const askedAgain = new Set(again.map(row => row.planId));
  for (const row of (await intentsOn(q, campusId, viewer, now)).filter(each => each.mine)) {
    const page = await intentPage(q, row.id, viewer, now);
    for (const plan of page?.plans ?? []) {
      if (askedAgain.has(plan.id)) asks.push({ kind: 'again', intentId: row.id, title: row.title, plan });
      else if (plan.standing.kind === 'unanswered' && Date.parse(plan.startsAt) > now.getTime()) asks.push({ kind: 'ask', intentId: row.id, title: row.title, plan });
    }
  }
  return asks.sort((a, b) => Number(b.kind === 'again') - Number(a.kind === 'again') || a.plan.startsAt.localeCompare(b.plan.startsAt));
}

/** The want's plans from two days ago on (so "Same time next week?" can show the one that happened), each with where the viewer stands. */
async function planViews(q: Q, intentId: string, arm: Arm, tz: string, viewer: Person | null, now: Date): Promise<PlanView[]> {
  const { rows } = await q.query<{ id: string; listingId: string; outingId: string; startsAt: string; place: string | null; cost: number; onAt: string | null }>(
    `select ip.id,ip.listing_id as "listingId",ip.outing_id as "outingId",l.starts_at as "startsAt",coalesce(p.name,l.place_text) as place,ip.cost_cents as cost,ip.on_at as "onAt"
     from campus_intent_plan ip join campus_listing l on l.id=ip.listing_id left join campus_place p on p.id=l.place_id
     where ip.intent_id=$1 and l.cancelled_at is null and l.starts_at>$2::timestamptz-interval '2 days' order by l.starts_at,ip.id`, [intentId, now.toISOString()]);
  const views: PlanView[] = [];
  for (const plan of rows) {
    const going = (await q.query<{ id: string }>('select person_id as id from campus_outing_member where outing_id=$1', [plan.outingId])).rows.map(each => each.id);
    const started = Date.parse(plan.startsAt) <= now.getTime();
    views.push({ id: plan.id, listingId: plan.listingId, startsAt: plan.startsAt, when: planWhen(plan.startsAt, tz), place: plan.place, cost: money(plan.cost), costCents: plan.cost,
      going: going.length, on: going.length >= 2, lapsed: started && !plan.onAt, standing: viewer ? await standing(q, plan, arm, viewer, going) : { kind: 'outside' } });
  }
  return views;
}

async function standing(q: Q, plan: { id: string; cost: number }, arm: Arm, viewer: Person, going: string[]): Promise<Standing> {
  const { rows: [mine] } = await q.query<{ answer: 'can' | 'cant'; stayed: boolean }>('select answer,stayed_at is not null as stayed from campus_plan_answer where plan_id=$1 and person_id=$2', [plan.id, viewer.id]);
  if (going.includes(viewer.id)) return arm === 'threshold' && going.length < viewer.minPeople && !mine?.stayed ? { kind: 'fewer', going: going.length, said: viewer.minPeople } : { kind: 'going' };
  if (!mine) return { kind: 'unanswered' };
  if (mine.answer === 'cant') return { kind: 'cant' };
  const { rows: can } = await q.query<Person>(`select m.person_id as id,m.min_people as "minPeople",m.max_cents as "maxCents" from campus_plan_answer a
    join campus_intent_plan ip on ip.id=a.plan_id join campus_intent_member m on m.intent_id=ip.intent_id and m.person_id=a.person_id and m.left_at is null
    where a.plan_id=$1 and a.answer='can'`, [plan.id]);
  const more = short(viewer, can, plan.cost, arm);
  return more === null ? { kind: 'too_dear', said: viewer.maxCents } : { kind: 'waiting', more };
}

// ---- Go with people (openspec events-across-cornell, design D5, D6) ----

/** The feed event a person may go with: live, not started, on a campus of their family. Locked for the caller. */
async function eventFor(q: Q, personId: string, listingId: string, now: Date): Promise<{ id: string; campusId: string; title: string; words: string[] }> {
  const family = await familyOf(q, personId);
  if (!family) throw new CampusError('Going with people needs a school email.');
  const { rows: [event] } = await q.query<{ id: string; campusId: string; title: string; words: string[]; startsAt: string }>(`select id,campus_id as "campusId",title,words,starts_at as "startsAt" from campus_listing
    where id=$1 and origin='feed' and hidden_at is null and cancelled_at is null and left_feed_at is null for update`, [listingId]);
  if (!event || !family.campuses.some(campus => campus.id === event.campusId)) throw new CampusError('That event is not there any more.');
  if (Date.parse(event.startsAt) <= now.getTime()) throw new CampusError('This event has started.');
  return event;
}

/** The event's want and its one plan, or null before anyone pressed Go with on it. */
async function eventWant(q: Q, listingId: string, lock = false): Promise<{ intentId: string; planId: string; closed: boolean } | null> {
  const { rows: [row] } = await q.query<{ intentId: string; planId: string; closed: boolean }>(`select i.id as "intentId",ip.id as "planId",i.closed_at is not null as closed
    from campus_intent i join campus_intent_plan ip on ip.intent_id=i.id and ip.listing_id=i.from_listing where i.from_listing=$1${lock ? ' for update of i' : ''}`, [listingId]);
  return row ?? null;
}

/**
 * Go with people (design D5): the person is in the event's want with their own fewest number (2 unless they say), and
 * says "I can" on its plan, in one step. The first press makes the want and its plan on the event's own listing: the
 * want takes the event's title and tags, its arm is drawn as for any want, and it is nobody's, so it counts against no
 * one's limit. Someone in an older outing on the event is moved out of it (design D6); the rule puts them in the plan's.
 */
export async function goWith(db: Db, personId: string, listingId: string, minPeople: number | null = null, now: Date = new Date()): Promise<{ intentId: string; planId: string }> {
  if (!await familyReady(db) || !await intentsReady(db)) throw new CampusError('Going with people is not open yet.');
  const terms = conditions({ minPeople });
  return db.tx(async q => {
    const event = await eventFor(q, personId, listingId, now);
    let held = await eventWant(q, listingId, true);
    if (!held) {
      const { rows: tagRows } = await q.query<{ slug: string }>(`select slug from (
          select t.slug,lt.position as at from campus_listing_tag lt join campus_tag t on t.id=lt.tag_id where lt.listing_id=$1
          union all select unnest(r.tags),100 from campus_listing_reading r where r.listing_id=$1) x group by slug order by min(at),slug`, [listingId]);
      const tags = tagRows.map(row => row.slug).slice(0, MOST_TAGS);
      const words = [...new Set([...event.words, ...activityKeys(event.title, tags)])].slice(0, 12);
      const { rows: [want] } = await q.query<{ id: string }>('insert into campus_intent(campus_id,title,words,arm,created_by,from_listing,created_at) values($1,$2,$3,$4,null,$5,$6) returning id',
        [event.campusId, event.title.slice(0, 200), words, pickArm(), listingId, now.toISOString()]);
      for (const [position, slug] of tags.entries())
        await q.query('insert into campus_intent_tag(intent_id,tag_id,position) values($1,$2,$3)', [want.id, await tagFor(q, event.campusId, slug, personId), position]);
      const { rows: [outing] } = await q.query<{ id: string }>('insert into campus_outing(listing_id,token,started_by,open_to_anyone) values($1,$2,null,false) returning id', [listingId, randomBytes(12).toString('base64url')]);
      const { rows: [plan] } = await q.query<{ id: string }>('insert into campus_intent_plan(intent_id,listing_id,outing_id,cost_cents,added_by,created_at) values($1,$2,$3,0,null,$4) returning id',
        [want.id, listingId, outing.id, now.toISOString()]);
      held = { intentId: want.id, planId: plan.id, closed: false };
    } else if (held.closed) await q.query('update campus_intent set closed_at=null where id=$1', [held.intentId]);
    await q.query('delete from campus_outing_member where listing_id=$1 and person_id=$2 and outing_id<>(select outing_id from campus_intent_plan where id=$3) and checked_in_at is null', [listingId, personId, held.planId]);
    await joinIntentIn(q, personId, held.intentId, { minPeople: terms.minPeople }, 'typed', now);
    await answerPlanIn(q, personId, held.planId, 'can', now);
    return { intentId: held.intentId, planId: held.planId };
  });
}

/** "Can't" on an event the person pressed Go with on: off its plan, still in its want, as for any plan. */
export async function cantGoWith(db: Db, personId: string, listingId: string, now: Date = new Date()): Promise<void> {
  const held = await familyReady(db) ? await eventWant(db, listingId) : null;
  if (!held) throw new CampusError('You have not said you would go to that event.');
  await answerPlan(db, personId, held.planId, 'cant', now);
}

/** Closes the want of each event that has ended (design D5). Run by the daily job. */
export async function closeEventWants(q: Q, now: Date = new Date()): Promise<number> {
  if (!await familyReady(q)) return 0;
  const { rows } = await q.query(`update campus_intent i set closed_at=$1 from campus_listing l where l.id=i.from_listing and i.closed_at is null
    and coalesce(l.ends_at,l.starts_at+interval '2 hours')<=$1::timestamptz returning i.id`, [now.toISOString()]);
  return rows.length;
}

/**
 * Who would go with people to each of these events, as the viewer may see it: how many said "I can", the people who
 * did (for faces, never shown with a number), and the viewer's own fewest number when they pressed. Nobody's number
 * but the viewer's own is read out.
 */
export type GoState = { would: string[]; mine: number | null; going: boolean };
export async function goStates(q: Q, viewer: string | null, listingIds: readonly string[]): Promise<Map<string, GoState>> {
  if (!listingIds.length || !await familyReady(q) || !await intentsReady(q)) return new Map();
  const { rows } = await q.query<{ listingId: string; would: string[]; mine: number | null; going: boolean }>(`select i.from_listing as "listingId",
      coalesce((select array_agg(a.person_id order by a.at) from campus_plan_answer a join campus_intent_member m on m.intent_id=i.id and m.person_id=a.person_id and m.left_at is null
        where a.plan_id=ip.id and a.answer='can'),'{}') as would,
      (select m.min_people from campus_intent_member m join campus_plan_answer a on a.plan_id=ip.id and a.person_id=m.person_id and a.answer='can' where m.intent_id=i.id and m.person_id=$2 and m.left_at is null) as mine,
      exists(select 1 from campus_outing_member o where o.outing_id=ip.outing_id and o.person_id=$2) as going
    from campus_intent i join campus_intent_plan ip on ip.intent_id=i.id and ip.listing_id=i.from_listing where i.from_listing=any($1::uuid[])`,
    [listingIds, viewer ?? '00000000-0000-0000-0000-000000000000']);
  return new Map(rows.map(({ listingId, ...state }) => [listingId, state]));
}
