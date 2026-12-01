import 'server-only';
import type { Q } from '../db';
import { duesReady, toolsReady, type Scope } from './core';
import { discordState, type DiscordState } from './discord';
import { sheetAddress } from './sheet';

// The shelf (openspec group-tools-shelf, design D2): the tools a group works with, in the order they are shown. Each
// tile is a name, one line of what the tool does today, and one pill. Adding a tool is adding an entry here. A tile
// never says more than its tool does.

export type ToolKey = 'pay' | 'venmo' | 'calendar' | 'campusgroups' | 'discord' | 'sheet' | 'whatsapp' | 'assistant';
/** on: it is working. go: the next step is to set it up. copy: something to copy. fix: it needs attention. soon: not here yet, and not pressable. */
export type Pill = { label: string; is: 'on' | 'go' | 'copy' | 'fix' | 'soon'; href: string | null };
export type Tile = { key: ToolKey; name: string; letter: string; line: string; pill: Pill };
/** What the tiles read their state from. */
export type ShelfFacts = {
  /** Whether the tools table is there (D9). */
  ready: boolean;
  /** The live round's ways to pay; both off when there is no round; null when the dues tables are absent. */
  dues: { pay: boolean; venmo: boolean } | null;
  campusGroups: boolean; discord: DiscordState; sheet: boolean };

type Entry = Omit<Tile, 'pill'> & { shown?: (facts: ShelfFacts) => boolean; pill: (facts: ShelfFacts, base: string) => Pill };
/** A tool set up on this page opens its panel under the shelf. */
const here = (base: string, key: ToolKey) => `${base}/tools?tool=${key}#tool`;
const soon: Pill = { label: 'Coming soon', is: 'soon', href: null };
const money = (on: boolean, base: string): Pill => ({ label: on ? 'On' : 'Set up', is: on ? 'on' : 'go', href: `${base}/money` });

export const SHELF: readonly Entry[] = [
  { key: 'pay', name: 'Loopd Pay', letter: 'L', line: 'Dues by card and Apple Pay, marked paid by itself.', shown: facts => facts.dues !== null, /* Not pressable until card payments are built (openspec group-dues, Part B): the Money page says the same. */ pill: (facts, base) => facts.dues?.pay ? money(true, base) : soon },
  { key: 'venmo', name: 'Venmo', letter: 'V', line: 'A pay link with the amount filled in. You confirm what lands.', shown: facts => facts.dues !== null, pill: (facts, base) => money(Boolean(facts.dues?.venmo), base) },
  { key: 'calendar', name: 'Calendar', letter: 'C', line: 'Every dated event and plan, in a Google or Apple calendar.', pill: (_facts, base) => ({ label: 'On', is: 'on', href: here(base, 'calendar') }) },
  { key: 'campusgroups', name: 'CampusGroups', letter: 'G', line: 'Paste your club\'s roster to bring its members in.', pill: (facts, base) => ({ label: facts.campusGroups ? 'On' : 'Connect', is: facts.campusGroups ? 'on' : 'go', href: here(base, 'campusgroups') }) },
  { key: 'discord', name: 'Discord', letter: 'D', line: 'Posts new events and "It\'s on" to a channel you choose.',
    pill: (facts, base) => !facts.ready ? soon : facts.discord === 'on' ? { label: 'On', is: 'on', href: here(base, 'discord') }
      : facts.discord === 'attention' ? { label: 'Reconnect', is: 'fix', href: here(base, 'discord') } : { label: 'Connect', is: 'go', href: here(base, 'discord') } },
  { key: 'sheet', name: 'Google Sheets', letter: 'S', line: 'A live roster and dues sheet. One address to paste into your sheet.',
    pill: (facts, base) => !facts.ready ? soon : { label: facts.sheet ? 'On' : 'Connect', is: facts.sheet ? 'on' : 'go', href: here(base, 'sheet') } },
  { key: 'whatsapp', name: 'WhatsApp', letter: 'W', line: 'A ready message and link to drop in your group chat.', pill: (_facts, base) => ({ label: 'Copy message', is: 'copy', href: here(base, 'whatsapp') }) },
  { key: 'assistant', name: 'Your assistant', letter: 'A', line: 'Ask Claude or ChatGPT what is on, or to draft Sunday\'s plan.', pill: () => ({ label: 'Connect', is: 'go', href: '/groups/connections' }) },
];
/** The tiles for one group, in order. `base` is the group's address on the site. */
export const tiles = (facts: ShelfFacts, base: string): Tile[] => SHELF.filter(entry => entry.shown?.(facts) ?? true).map(({ shown: _shown, pill, ...entry }) => { void _shown; return { ...entry, pill: pill(facts, base) }; });
/** The tools that open a panel on the Tools page. */
export const PANELS: readonly ToolKey[] = ['calendar', 'campusgroups', 'discord', 'sheet', 'whatsapp'];

/**
 * CampusGroups counts as on when the group reads a CampusGroups feed, or when one of its owners or organizers holds
 * an approved claim to a club there. A claim belongs to a person, not to a group, so that is the nearest true answer.
 */
async function campusGroupsOn(q: Q, scope: Scope): Promise<boolean> {
  try {
    return (await q.query<{ ok: boolean }>(`select exists(select 1 from emba_team_feed f where f.org_id=$1 and f.loop_id=$2 and f.is_on and f.url ~ '^https://[a-z0-9-]+[.]campusgroups[.]com(/|$)')
      or exists(select 1 from campus_club_claim c join emba_role r on r.person_id=c.person_id and r.org_id=$1 and r.loop_id=$2 and r.revoked_at is null and r.role in ('owner','organizer') where c.state='approved') as ok`,
    [scope.orgId, scope.loopId])).rows[0]?.ok ?? false;
  } catch { return false; }
}
/** Reads every tile's state for one group. The caller has checked that the person runs the group. */
export async function shelfFacts(q: Q, scope: Scope): Promise<ShelfFacts> {
  const [ready, hasDues, campusGroups] = await Promise.all([toolsReady(q), duesReady(q), campusGroupsOn(q, scope)]);
  const [discord, sheet, round] = await Promise.all([discordState(q, scope), sheetAddress(q, scope),
    hasDues ? q.query<{ pay: boolean; venmo: boolean }>('select pay,venmo is not null as venmo from group_dues where org_id=$1 and loop_id=$2 and ended_at is null', [scope.orgId, scope.loopId]).then(found => found.rows[0] ?? { pay: false, venmo: false }) : null]);
  return { ready, dues: round, campusGroups, discord, sheet: sheet !== null };
}
