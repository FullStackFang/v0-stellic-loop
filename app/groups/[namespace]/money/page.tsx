import Link from 'next/link';
import { db } from '@/lib/db';
import { appUrl } from '@/lib/url';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { Crumbs } from '@/app/groups/group-nav';
import { SuiteHead } from '@/app/groups/suite-nav';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { groupTile } from '@/lib/emba/group-picture';
import { CUSTOM, animal, animalOf, customFace } from '@/lib/campus/animals';
import { customFaces } from '@/lib/campus/custom-face';
import { pickedFaces } from '@/lib/campus/people';
import { dollars, duesFor, duesList, duesReady, type DuesView } from '@/lib/dues/dues';
import { remindReady } from '@/lib/dues/remind';
import { endDuesRound, markDuesPaid, remindDues, saveDues, sentOnVenmo, undoDuesPaid } from '../../dues-actions';
import { DuesCard, PaidList, SetDues, type DuesShown, type Paying } from '../money-panel';

export const dynamic = 'force-dynamic';
// Drawing a group's picture, from the card on the group's tile, can take a minute.
export const maxDuration = 120;

const shown = (dues: DuesView): DuesShown => ({ round: dues.round, amount: dollars(dues.cents), covers: dues.covers, feeOn: dues.feeOn, venmo: dues.venmo, manual: dues.manual, pay: dues.pay });

/**
 * A group's dues (openspec group-dues). A member sees what is owed, how to pay and their own state. An owner or
 * organizer also sets the dues and sees who has paid. A follower, and anyone before the tables exist, sees neither.
 */
export default async function MoneyPage({ params }: { params: Promise<GroupRoute> }) {
  const principal = await getPortalPrincipal(), route = await params, base = groupPath(route.namespace, route.slug);
  if (!principal) return <section className="lt-editor"><h1>Group unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/money`)}`}>Sign in</Link></section>;
  const opened = await openGroup(principal, route, async scope => {
    if (!await duesReady(db())) return { ready: false as const };
    const [mine, list, tile] = await Promise.all([duesFor(db(), principal, scope), duesList(db(), principal, scope), groupTile(db(), principal, scope)]);
    // Each person's face is the animal they picked on the campus screen, or the one their id gives them, as on Members.
    const ids = list?.people.map(person => person.personId) ?? [];
    const picks = await pickedFaces(db(), ids).catch(() => new Map<string, number>());
    const made = await customFaces(db(), [...picks].filter(([, pick]) => pick === CUSTOM).map(([id]) => id)).catch(() => new Map<string, { token: string | null }>());
    return { ready: true as const, mine, list, tile, picks, made, canRemind: await remindReady(db()).catch(() => false) };
  }).catch(() => null);
  if (!opened) return <section className="lt-editor"><h1>Group unavailable</h1><p role="alert">This private group is unavailable or your access changed.</p></section>;
  const { group, scope, data } = opened;
  if (!data.ready) return <section className="lt-editor"><h1>Money</h1><p>Dues are not set up yet.</p><Link href={`${base}/team`}>Back to the group</Link></section>;
  const { mine, list, tile, picks, made, canRemind } = data;
  if (!mine) return <section className="lt-editor"><h1>Money</h1><p role="alert">Dues are for the members of this group.</p><Link href={`${base}/team`}>Back to the group</Link></section>;
  const faceOf = (id: string) => { const pick = picks.get(id), own = made.get(id)?.token; return pick === CUSTOM && own ? customFace(own) : animal(pick === undefined || pick < 0 ? animalOf(id) : pick); };
  const people: Paying[] = (list?.people ?? []).map(person => ({ personId: person.personId, name: person.name, face: faceOf(person.personId), state: person.state, way: person.way, isYou: person.personId === principal.personId }));
  return <div className="gt gt-people">
    {group.trail.length > 1 && <Crumbs trail={group.trail} here="Money" />}
    <SuiteHead group={group} base={base} here="money" manager={mine.manager} money tile={tile} />
    <div className="gs-grid">
      <DuesCard scope={scope} group={group.orgName} dues={mine.dues && shown(mine.dues)} mine={mine.mine} venmoLink={mine.venmoLink} actions={{ sent: sentOnVenmo }} />
      {list && <SetDues key={list.dues?.round ?? 'none'} scope={scope} dues={list.dues && shown(list.dues)} venmoHandle={list.dues?.venmoHandle ?? null} locked={people.some(person => person.state !== 'none')} actions={{ save: saveDues, end: endDuesRound }} />}
      {list?.dues && <PaidList scope={scope} round={list.dues.round} people={people} paid={list.paid} total={dollars(list.totalCents)} reminder={`${group.orgName} dues for ${list.dues.round} are ${dollars(list.dues.cents)}. Pay here: ${appUrl(`${base}/money`)}`} actions={{ mark: markDuesPaid, undo: undoDuesPaid, ...(canRemind ? { remind: remindDues } : {}) }} />}
    </div>
  </div>;
}
