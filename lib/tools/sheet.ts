import 'server-only';
import type { Db, Q } from '../db';
import type { Principal } from '../emba/access';
import { clerkEmailsOf } from '../emba/clerk-identity';
import { magicToken } from '../tokens';
import { appUrl } from '../url';
import { duesReady, peopleIn, runsGroup, scopeSchema, ToolError, toolsReady, type Scope } from './core';
import { recordViews } from '../people/my-information';
import { logged } from '../errors/logged';

// Google Sheets (openspec group-tools-shelf, design D4, D5). Loopd makes one private address per group that answers
// with the roster as a table. The organizer pastes it into a sheet once, inside =IMPORTDATA("..."), and Google reads
// it again about every hour. Whoever holds the address can read the roster, so only an owner or organizer can make
// it, it can be replaced, and it answers with that one group's rows and nothing else.

type EmailsOf = (db: Db, personIds: string[]) => Promise<Record<string, string>>;
const sheetUrl = (token: string) => appUrl(`/api/sheet/${token}`);
/** What the organizer pastes into a cell. */
export const sheetFormula = (address: string) => `=IMPORTDATA("${address}")`;

/** The group's sheet address, or null when none has been made. For the Tools page, which has checked who is asking. */
export async function sheetAddress(q: Q, scope: Scope): Promise<string | null> {
  if (!await toolsReady(q)) return null;
  const { rows: [row] } = await q.query<{ token: string }>("select secret as token from group_tool where org_id=$1 and loop_id=$2 and tool='sheet'", [scope.orgId, scope.loopId]);
  return row ? sheetUrl(row.token) : null;
}
/** Makes the group's sheet address, or replaces it. The address it replaces answers nothing from then on. */
export async function makeSheetAddress(db: Db, principal: Principal, input: unknown): Promise<string> {
  const scope = scopeSchema.parse(input);
  await runsGroup(db, principal, scope);
  if (!await toolsReady(db)) throw new ToolError('Google Sheets is coming soon.');
  const token = magicToken();
  await db.query(`insert into group_tool(org_id,loop_id,tool,secret,connected_by) values($1,$2,'sheet',$3,$4)
    on conflict(org_id,loop_id,tool) do update set secret=excluded.secret,connected_by=excluded.connected_by,connected_at=now()`, [scope.orgId, scope.loopId, token, principal.personId]);
  return sheetUrl(token);
}
/** Turns the sheet off: the address answers nothing until a new one is made. */
export async function stopSheetAddress(db: Db, principal: Principal, input: unknown): Promise<void> {
  const scope = scopeSchema.parse(input);
  await runsGroup(db, principal, scope);
  if (await toolsReady(db)) await db.query("delete from group_tool where org_id=$1 and loop_id=$2 and tool='sheet'", [scope.orgId, scope.loopId]);
}

const ROLE = { owner: 'Owner', organizer: 'Organizer', member: 'Member', follower: 'Follower' } as const;
const WAY: Record<string, string> = { pay: 'Loopd Pay', venmo: 'Venmo', manual: 'Zelle or cash' };
/**
 * The table behind a sheet address, heading first, or null when the address is unknown or was replaced. One row per
 * current member: name, email, role and the day they joined. When the group has dues, also whether they have paid
 * this round, how and when; only a payment an organizer or Stripe has confirmed counts as paid. Followers and people
 * who have left are not in it. Emails come from the sign-in provider, as on the Members page; `emailsOf` is for tests.
 */
export async function sheetRows(db: Db, token: string, emailsOf: EmailsOf = clerkEmailsOf): Promise<string[][] | null> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(token) || !await toolsReady(db)) return null;
  const { rows: [scope] } = await db.query<Scope>(`select t.org_id as "orgId",t.loop_id as "loopId" from group_tool t
    join emba_group_address a on a.org_id=t.org_id and a.loop_id=t.loop_id and a.retired_at is null where t.tool='sheet' and t.secret=$1`, [token]);
  if (!scope) return null;
  const people = (await peopleIn(db, scope)).filter(person => person.role !== 'follower'), emails = await emailsOf(db, people.map(person => person.personId));
  // Each member sees on My information that the group's roster went to a sheet (openspec member-control D6), once a day.
  await recordViews(db, scope, 'organizer', 'sheet', people.map(person => person.personId)).catch(logged('tools/sheet: recordViews', undefined));
  const { rows: [round] } = await duesReady(db) ? await db.query<{ id: string }>('select id from group_dues where org_id=$1 and loop_id=$2 and ended_at is null', [scope.orgId, scope.loopId]) : { rows: [] };
  const paid = new Map((round ? (await db.query<{ personId: string; way: string; on: string }>(
    "select person_id as \"personId\",way,to_char(paid_at,'YYYY-MM-DD') as \"on\" from group_dues_payment where dues_id=$1 and state='paid'", [round.id])).rows : []).map(row => [row.personId, row]));
  return [['Name', 'Email', 'Role', 'Joined', ...(round ? ['Paid', 'Way', 'Paid on'] : [])],
    ...people.map(person => {
      const payment = paid.get(person.personId);
      return [person.name, emails[person.personId] ?? '', ROLE[person.role], person.joined, ...(round ? payment ? ['Yes', WAY[payment.way] ?? payment.way, payment.on] : ['No', '', ''] : [])];
    })];
}

/** One cell: quoted, its quotes doubled. A cell a sheet would run as a formula (a name starting with =, +, - or @) is given a leading quote mark, so it is read as text. */
export const csvCell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
export const toCsv = (rows: string[][]) => rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
