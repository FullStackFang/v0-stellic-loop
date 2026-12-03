import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { canAccessLoop, type Principal } from '../emba/access';
import { CampusError } from '../campus/errors';
import { there } from '../campus/there';
import type { HomeNumbers, Need, Want } from './home';

// Organizer Pro (openspec organizer-home, design D6, D7). Pro is shown on every group's Home and asked for with one
// press: no payment is taken yet, the press puts the person on the list. A group is on Pro when the founder marks it
// so by hand. The week's note is not part of Pro: once the operator has set LOOP_HOME_NOTE_MODEL=on it is written
// for every group, once a week, by a model from the numbers on the page alone. No member's name, email or id is
// given to the model.

type Scope = { orgId: string; loopId: string };
const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });

/** The gateway model that writes the note. On the gateway's list on 2026-12-01 at $0.10 per million tokens read. */
export const NOTE_MODEL = 'anthropic/claude-haiku-5.5';
/** The one switch for the paid run. Off until the operator sets it. */
export const noteModelOn = (env: Record<string, string | undefined> = process.env) => env.LOOP_HOME_NOTE_MODEL === 'on';
export const NOTE = { sentences: 4, characters: 600 } as const;

/** Whether the Pro migration (20261201140000) has been run. */
export const proReady = (q: Q) => there(q, 'group_pro',
  "select to_regclass('group_pro') is not null and to_regclass('group_pro_ask') is not null and to_regclass('group_week_note') is not null as ok");

async function manager(q: Q, principal: Principal, scope: Scope): Promise<boolean> {
  return principal.clientId === null && await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage');
}
/** The Monday of the week `now` is in, in UTC, as a date. One note is kept for each. */
export const weekOf = (now: Date) => { const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7); return day.toISOString().slice(0, 10); };

export type ProView = { /** The group is on Pro. */ pro: boolean; /** This person has asked for Pro for this group. */ asked: boolean; /** This week's note as a model wrote it, when there is one. */ note: string | null };
/** What Home shows of Pro, for an owner or organizer. Null for anyone else, and before the tables are there. */
export async function proFor(db: Db, principal: Principal, input: unknown, now = new Date()): Promise<ProView | null> {
  const scope = scopeSchema.parse(input);
  if (!await proReady(db)) return null;
  return db.tx(async q => {
    if (!await manager(q, principal, scope)) return null;
    const { rows: [row] } = await q.query<{ pro: boolean; asked: boolean; note: string | null }>(`select exists(select 1 from group_pro where org_id=$1 and loop_id=$2) as pro,
      exists(select 1 from group_pro_ask where org_id=$1 and loop_id=$2 and person_id=$3) as asked,
      (select note from group_week_note where org_id=$1 and loop_id=$2 and week=$4::date) as note`, [scope.orgId, scope.loopId, principal.personId, weekOf(now)]);
    return { pro: row.pro, asked: row.asked, note: row.note };
  });
}

/** "Get Pro": the person is put on the list for this group. Asking twice changes nothing. */
export async function askPro(db: Db, principal: Principal, input: unknown): Promise<void> {
  const scope = scopeSchema.parse(input);
  if (!await proReady(db)) throw new CampusError('Pro is not open yet.');
  await db.tx(async q => {
    if (!await manager(q, principal, scope)) throw new CampusError('Only an owner or organizer of this group can do that.');
    await q.query('insert into group_pro_ask(org_id,loop_id,person_id) values($1,$2,$3) on conflict do nothing', [scope.orgId, scope.loopId, principal.personId]);
  });
}

export type NoteFacts = { numbers: HomeNumbers; needs: readonly Need[]; wants: readonly Want[] };
/**
 * What the model is given: the numbers on the page and what members want, as counts and titles. A member's name
 * and id are on one kind of "needs you" row (who says they sent dues): both are left out here.
 */
export function noteInput({ numbers, needs, wants }: NoteFacts): string {
  const plain = needs.map(need => need.kind === 'confirm' ? { kind: 'confirm', count: need.count, amount: need.amount }
    : need.kind === 'ask' ? { kind: 'ask', question: need.question, answered: need.answered, expected: need.expected } : need);
  return JSON.stringify({ next_event: numbers.next, members: numbers.members, dues: numbers.dues, weeks: numbers.weeks, needs_the_organizer: plain, members_want: wants });
}
export const NOTE_INSTRUCTIONS = `You write a short weekly note for the organizer of a small student club. You are given this week's numbers as JSON. Write at most ${NOTE.sentences} short, plain sentences: what is going well, what has stalled, and one thing to try next. State only what the numbers say. Name no person. No greeting, no sign-off, no lists, no emoji.`;
/** The model's words if they are a note: a few plain sentences. Null otherwise, and the rule-written note stands. */
export function cleanNote(raw: string): string | null {
  const note = raw.replace(/\s+/g, ' ').trim();
  if (!note || note.length > NOTE.characters || (note.match(/[.!?](\s|$)/g) ?? []).length > NOTE.sentences + 1) return null;
  return note;
}

export type NoteWriter = (input: { instructions: string; prompt: string; model: string }) => Promise<string>;
/**
 * Writes this week's note for a group if it has none yet, the switch is on, and the caller runs the group. The
 * note is free to every group (the pitch of 2026-12-03: the co-organizer's suggestions are free), and its limit is
 * one note a week for each group, whoever opens Home and however often. A failure leaves no note and is tried again
 * the next time Home is opened. Answers whether a note was written.
 */
export async function writeWeekNote(db: Db, principal: Principal, input: unknown, facts: NoteFacts, write: NoteWriter, now = new Date()): Promise<boolean> {
  const scope = scopeSchema.parse(input);
  if (!noteModelOn()) return false;
  const view = await proFor(db, principal, scope, now);
  if (!view || view.note) return false;
  const note = cleanNote(await write({ instructions: NOTE_INSTRUCTIONS, prompt: noteInput(facts), model: NOTE_MODEL }));
  if (!note) return false;
  const { rows } = await db.query('insert into group_week_note(org_id,loop_id,week,note,model) values($1,$2,$3::date,$4,$5) on conflict do nothing returning 1', [scope.orgId, scope.loopId, weekOf(now), note, NOTE_MODEL]);
  return rows.length > 0;
}
