import 'server-only';
import { z } from 'zod';
import type { Db } from '../db';
import type { Principal } from '../emba/access';
import { addMemberNow } from '../emba/add-member';
import { clerkAccountFor, clerkEmailsOf } from '../emba/clerk-identity';
import { peopleIn, runsGroup, scopeSchema } from './core';

// A pasted roster (openspec group-tools-shelf, design D7). CampusGroups has no way in for an app, so the organizer
// exports the roster there and pastes it here: a CSV, or any lines with email addresses in them. Loopd shows who
// would be added, and adds nobody until the organizer confirms.

export const ROSTER = { most: 200, text: 200_000 } as const;
export type RosterRow = { email: string; name: string | null };

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const NAME = /^\p{L}[\p{L} .'’-]{0,59}$/u;
/** The name on a line that holds one address: a "First, Last" pair of cells or one "First Last" cell, before the address if there is one, else after it. */
function nameBeside(line: string, email: string): string | null {
  const [before, after = ''] = line.split(email);
  const cells = (part: string) => part.split(/[,;\t|<>]/).map(cell => cell.replace(/["()]/g, '').trim()).filter(cell => NAME.test(cell));
  const found = cells(before).length ? cells(before) : cells(after);
  if (!found.length) return null;
  // Two single words side by side are a first and a last name. A cell that is already a full name stands alone.
  return (found[0].includes(' ') || !found[1] || found[1].includes(' ') ? found[0] : `${found[0]} ${found[1]}`).slice(0, 80);
}
/** Every email address in the pasted text, each once and in the order found, with the name beside it when there is one. */
export function readRoster(text: string): RosterRow[] {
  const seen = new Map<string, RosterRow>();
  for (const line of text.slice(0, ROSTER.text).split(/\r?\n/)) {
    const found = line.match(EMAIL) ?? [];
    for (const raw of found) {
      const email = raw.toLowerCase();
      if (!seen.has(email)) seen.set(email, { email, name: found.length === 1 ? nameBeside(line, raw) : null });
    }
  }
  return [...seen.values()];
}

type Deps = { emailsOf?: typeof clerkEmailsOf; accountFor?: typeof clerkAccountFor };
const pasteSchema = scopeSchema.extend({ text: z.string().max(ROSTER.text) });
export type RosterPreview = {
  /** How many addresses the text holds. */
  found: number;
  /** Who would be added: at most 200. */
  add: RosterRow[];
  /** How many are in the group already, and how many are past the 200 this paste can add. */
  already: number; over: number };

/** Who a pasted roster would add. It adds nobody. */
export async function rosterPreview(db: Db, principal: Principal, input: unknown, deps: Deps = {}): Promise<RosterPreview> {
  const { text, ...scope } = pasteSchema.parse(input);
  await runsGroup(db, principal, scope);
  const found = readRoster(text);
  if (!found.length) return { found: 0, add: [], already: 0, over: 0 };
  const here = new Set(Object.values(await (deps.emailsOf ?? clerkEmailsOf)(db, (await peopleIn(db, scope)).map(person => person.personId))));
  const fresh = found.filter(row => !here.has(row.email));
  return { found: found.length, add: fresh.slice(0, ROSTER.most), already: found.length - fresh.length, over: Math.max(0, fresh.length - ROSTER.most) };
}
/**
 * The organizer confirmed: each person the preview named is added as a member, the way Add people adds one. An
 * address that cannot be added (held unverified by some account, say) is counted and the rest go on.
 */
export async function addRoster(db: Db, principal: Principal, input: unknown, deps: Deps = {}): Promise<{ added: number; failed: number; over: number }> {
  const { text, ...scope } = pasteSchema.parse(input);
  const { add, over } = await rosterPreview(db, principal, { ...scope, text }, deps);
  let added = 0;
  for (const row of add) {
    try { await addMemberNow(db, principal, { ...scope, email: row.email, name: row.name, role: 'member' }, deps.accountFor); added++; } catch { /* counted below */ }
  }
  return { added, failed: add.length - added, over };
}
