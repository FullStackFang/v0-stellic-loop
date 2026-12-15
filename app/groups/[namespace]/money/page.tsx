import Link from 'next/link';
import { db } from '@/lib/db';
import { appUrl } from '@/lib/url';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { Crumbs } from '@/app/groups/group-nav';
import { SuiteHead } from '@/app/groups/suite-nav';
import { clubDoor } from '@/app/groups/club-door';
import { isOfficial } from '@/lib/clubs/official';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { groupTile } from '@/lib/emba/group-picture';
import { CUSTOM, animal, animalOf, customFace } from '@/lib/campus/animals';
import { customFaces } from '@/lib/campus/custom-face';
import { pickedFaces } from '@/lib/campus/people';
import { dollars, duesFor, duesList, duesReady, type DuesView } from '@/lib/dues/dues';
import { remindReady } from '@/lib/dues/remind';
import { payApi } from '@/lib/pay/api';
import { cardWords, payReady, payState, settleReturn, type PayState } from '@/lib/pay/pay';
import { endDuesRound, markDuesPaid, remindDues, saveDues, sentOnVenmo, undoDuesPaid } from '../../dues-actions';
import { connectLoopdPay, payByCard, refundLoopdPay, setLoopdPay } from '../../pay-actions';
import { DuesCard, PaidList, SetDues, type DuesShown, type Paying } from '../money-panel';
import { chipAdmin } from '@/lib/chip/chip';
import { hideChipGift, refundChipGift, saveChipIn, stopChipGift } from '../../chip-actions';
import { ChipCard } from '../chip-panel';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';
// Drawing a group's picture, from the card on the group's tile, can take a minute.
export const maxDuration = 120;

const shown = (dues: DuesView): DuesShown => ({ round: dues.round, amount: dollars(dues.cents), covers: dues.covers, feeOn: dues.feeOn, venmo: dues.venmo, manual: dues.manual, pay: dues.pay });

/**
 * A group's dues (openspec group-dues). A member sees what is owed, how to pay and their own state. An owner or
 * organizer also sets the dues and sees who has paid. A follower, and anyone before the tables exist, sees neither.
 */
export default async function MoneyPage({ params, searchParams }: { params: Promise<GroupRoute>; searchParams?: Promise<{ paid?: string | string[] }> }) {
  const principal = await getPortalPrincipal(), route = await params, base = groupPath(route.namespace, route.slug);
  if (!principal) return <section className="lt-editor"><h1>Group unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/money`)}`}>Sign in</Link></section>;
  // Back from Stripe's checkout with its id: Stripe is asked about it before the page is read (design D9).
  const back = (await searchParams)?.paid, checkout = typeof back === 'string' ? back : null;
  const opened = await openGroup(principal, route, async scope => {
    if (!await duesReady(db())) return { ready: false as const };
    const api = payApi(), cards = api !== null && await payReady(db()).catch(logged('groups/[namespace]/money: payReady', false));
    if (checkout && cards) await settleReturn(db(), principal, scope, checkout, api).catch(logged('groups/[namespace]/money: settleReturn', false));
    const [mine, list, tile] = await Promise.all([duesFor(db(), principal, scope), duesList(db(), principal, scope), groupTile(db(), principal, scope)]);
    // Each person's face is the animal they picked on the campus screen, or the one their id gives them, as on Members.
    const ids = list?.people.map(person => person.personId) ?? [];
    const picks = await pickedFaces(db(), ids).catch(logged('groups/[namespace]/money: pickedFaces', new Map<string, number>()));
    const made = await customFaces(db(), [...picks].filter(([, pick]) => pick === CUSTOM).map(([id]) => id)).catch(logged('groups/[namespace]/money: customFaces', new Map<string, { token: string | null }>()));
    // Where the group's Stripe account stands, for those who run it; a member is offered the card only when it is on and Stripe is set up here.
    const pay: PayState = list ? await payState(db(), principal, scope, api).catch(() => 'soon' as const) : 'soon';
    // Chip in is run from here by the same people: its settings and who gave (openspec chip-in).
    const chip = list ? await chipAdmin(db(), principal, scope, api).catch(logged('groups/[namespace]/money: chipAdmin', null)) : null;
    return { ready: true as const, mine, list, tile, picks, made, cards, pay, chip, canRemind: await remindReady(db()).catch(logged('groups/[namespace]/money: remindReady', false)) };
  }).catch(logged('groups/[namespace]/money: openGroup', null));
  if (!opened) return await clubDoor(principal, route, 'money') ?? <section className="lt-editor"><h1>Group unavailable</h1><p role="alert">This private group is unavailable or your access changed.</p></section>;
  const { group, scope, data } = opened;
  if (!data.ready) return <section className="lt-editor"><h1>Money</h1><p>Dues are not set up yet.</p><Link href={`${base}/team`}>Back to the group</Link></section>;
  const { mine, list, tile, picks, made, canRemind, cards, pay, chip } = data;
  if (!mine) return <section className="lt-editor"><h1>Money</h1><p role="alert">Dues are for the members of this group.</p><Link href={`${base}/team`}>Back to the group</Link></section>;
  const faceOf = (id: string) => { const pick = picks.get(id), own = made.get(id)?.token; return pick === CUSTOM && own ? customFace(own) : animal(pick === undefined || pick < 0 ? animalOf(id) : pick); };
  const people: Paying[] = (list?.people ?? []).map(person => ({ personId: person.personId, name: person.name, face: faceOf(person.personId), state: person.state, way: person.way, isYou: person.personId === principal.personId }));
  return <div className="gt gt-people">
    {group.trail.length > 1 && <Crumbs trail={group.trail} here="Money" />}
    <SuiteHead official={await isOfficial(db(), scope).catch(logged('groups/[namespace]/money: isOfficial', false))} group={group} base={base} here="money" manager={mine.manager} money tile={tile} />
    <div className="gs-grid">
      <DuesCard scope={scope} base={base} group={group.orgName} dues={mine.dues && shown(mine.dues)} mine={mine.mine} venmoLink={mine.venmoLink}
        card={mine.dues?.pay && cards ? cardWords(mine.dues.cents, mine.dues.feeOn) : null} finishing={checkout !== null && cards} actions={{ sent: sentOnVenmo, card: payByCard }} />
      {list && <SetDues key={`${list.dues?.round ?? 'none'}-${list.dues?.pay ?? false}`} scope={scope} base={base} pay={pay} dues={list.dues && shown(list.dues)} venmoHandle={list.dues?.venmoHandle ?? null} locked={people.some(person => person.state !== 'none')} actions={{ save: saveDues, end: endDuesRound, connect: connectLoopdPay, setPay: setLoopdPay }} />}
      {list?.dues && <PaidList scope={scope} round={list.dues.round} people={people} paid={list.paid} total={dollars(list.totalCents)} reminder={`${group.orgName} dues for ${list.dues.round} are ${dollars(list.dues.cents)}. Pay here: ${appUrl(`${base}/money`)}`} actions={{ mark: markDuesPaid, undo: undoDuesPaid, refund: refundLoopdPay, ...(canRemind ? { remind: remindDues } : {}) }} />}
      {chip && <ChipCard key={`${chip.settings.on}-${chip.settings.line}-${chip.settings.presets.join()}`} scope={scope} pay={chip.state} link={appUrl(base.replace(/^\/groups/, '/chip'))} once={chip.once} monthly={chip.monthly}
        chip={{ on: chip.settings.on, line: chip.settings.line, presets: chip.settings.presets.map(cents => dollars(cents).slice(1)) }}
        gifts={chip.gifts.map(gift => ({ id: gift.id, name: gift.name, message: gift.message, gave: `${dollars(gift.giftCents)}${gift.kind === 'monthly' ? ' a month' : ''}`, refunded: gift.state === 'refunded', private: gift.private, hidden: gift.hidden,
          subId: gift.subState && gift.subState !== 'ended' ? gift.subId : null, late: gift.subState === 'late' }))}
        actions={{ save: saveChipIn, hide: hideChipGift, refund: refundChipGift, stop: stopChipGift }} />}
    </div>
  </div>;
}
