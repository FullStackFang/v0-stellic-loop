import 'server-only';
import type { Db } from '../db';
import { knownTo, timesOut } from './knows';
import { LEVELS, levelOf, textFor } from './levels';
import { addedSchools } from './linkedin';
import { ownPath } from '../url';
import { DEALS } from '../deal/pledge';

import { ensureDealDays } from './deals';
import { findListings, listCampuses, weekListings, type Campus, type Listing } from './listings';
import { schoolOf } from './schools';
import { choicesFrom, outingsOn, pickOuting, type Outing } from './outings';
import { animal, animalOf, CUSTOM, customFace, PHOTO } from './animals';
import { picks as offered, schoolOfPerson, schoolsAt } from './animal-tiers';
import { customFaces, type CustomFace } from './custom-face';
import { plansOf, type Plan } from './ink';
import { accountPhotos, firstNames, pickedFaces, type Photos } from './people';
import { campusRewards, countedOutings, countsToward, groupRewardFor, progress, unitOf, type Counted, type Reward } from './rewards';
import { nearTags } from './tags';
import { clockLabel, offeredTimes } from './line';
import { campusPlaces, placeTag, PLACES_REQUIRED } from './places';
import { checkInOpen, dayLabel, endOf, localParts, timeLabel } from './time';
import type { Coupon, Face, Live, Screen, Seat, Spot, Stub, Ticket, Viewer } from './view';
import { wantPlanListings } from './want-plans';
import { extReady } from './ext-page';
import { familyReady } from './family';
import { starredAt } from './star';
import { goStates } from './intents';

/** The picture of the deal page a plan links to, if it is one. */
const coverOf = (home: string | null) => { const slug = home?.match(/^\/deal\/([a-z0-9-]+)$/)?.[1]; return slug && Object.hasOwn(DEALS, slug) ? DEALS[slug].cover ?? DEALS[slug].photo ?? null : null; };

// Everything the campus screen shows one viewer (design D16, D19). What a person may see of others is decided here and
// nowhere else: first names and photos of people they know and of the people in their own outing, a count for the rest,
// and nothing but counts for a signed-out visitor.

export type ScreenViewer = { personId: string; admin: boolean; groups?: { name: string; href: string }[] };
export type ShareLink = { token: string; outingId: string; listingId: string };

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const list = (names: string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');

/** Words a search can use that come from when the event is, not what it is. */
function timeWords(tz: string, startsAt: string, now: Date): string[] {
  const at = localParts(tz, new Date(startsAt)), today = at.date === localParts(tz, now).date;
  const day = { Mon: 'monday', Tue: 'tuesday', Wed: 'wednesday', Thu: 'thursday', Fri: 'friday', Sat: 'saturday', Sun: 'sunday' }[at.weekday] ?? '';
  return [day, ...(day === 'saturday' || day === 'sunday' ? ['weekend'] : []), ...(today ? ['today'] : []), ...(today && at.hour >= 17 ? ['tonight'] : []),
    at.hour < 12 ? 'morning' : at.hour < 17 ? 'afternoon' : 'evening', ...(at.hour >= 17 ? ['night'] : [])];
}

export async function campusScreen(db: Db, campus: Campus, viewer: ScreenViewer | null, options: { now?: Date; photos?: Photos; link?: ShareLink } = {}): Promise<Screen> {
  const now = options.now ?? new Date(), tz = campus.tz, me = viewer?.personId ?? null, link = options.link;
  // What is read of the viewer alone and of the campus's places waits on nothing else here, so it is asked for now and
  // read further down: each is one trip to the database that then runs beside the week's, not after it.
  const beside = <T,>(read: Promise<T>) => { read.catch(() => {}); return read; };
  const early = {
    counted: beside(me ? countedOutings(db, me) : Promise.resolve([])),
    known: beside(me ? knownTo(db, me) : Promise.resolve(new Map<string, string>())),
    // How many times the viewer has been out with each person: it orders things and is never shown (openspec campus-going-together).
    times: beside(me ? timesOut(db, me) : Promise.resolve(new Map<string, number>())),
    used: beside(me ? db.query<{ id: string; usedAt: string }>('select reward_id as id,used_at as "usedAt" from campus_reward_use where person_id=$1 and outing_id is null', [me]).then(result => new Map(result.rows.map(row => [row.id, row.usedAt]))) : Promise.resolve(new Map<string, string>())),
    spots: beside(PLACES_REQUIRED.has(campus.slug) ? spotsOf(db, campus.id) : Promise.resolve([] as Spot[])),
  };
  // Today's activity of each deal is made by the first read of the day (openspec campus-deals, design D2).
  const [deals, starred] = await Promise.all([ensureDealDays(db, campus, now), starredAt(db, campus.id)]);
  // What the account card reads of the viewer alone, and the tags in use near the people they know, wait on nothing
  // of the week: asked for now, beside it, and read at the end.
  const schools = viewer ? beside(accountSchools(db, viewer)) : undefined;
  const near = beside(me ? early.known.then(people => nearTags(db, campus.id, people, now)) : Promise.resolve<Screen['places']>([]));
  // The week, the rewards (read after the deals' days, which make theirs) and the viewer's own events outside the week, together.
  // Two kinds of event outside the week are still the viewer's own business. What they posted or are in for further
  // ahead, so a plan ten days out can be seen and changed by its poster. And what they checked in on that ended in
  // the last day, while it carries a group reward: a reward unlocked at the end of an event must still be usable.
  // Not a deal's day: it is gone from the page at its end (openspec campus-deals, design D3).
  const [inWeek, counted, allRewards, own] = await Promise.all([weekListings(db, campus, now), early.counted, campusRewards(db, campus.id, true),
    me ? db.query<{ id: string; past: boolean }>(`select l.id,coalesce(l.ends_at,l.starts_at+interval '2 hours')<=$3::timestamptz as past from campus_listing l
      where l.campus_id=$1 ${deals ? 'and l.deal_id is null' : ''} and ((l.hidden_at is null and l.cancelled_at is null and l.left_feed_at is null
          and l.starts_at>=((($3::timestamptz at time zone $4)::date+7)::timestamp at time zone $4)
          and (l.posted_by=$2 or exists(select 1 from campus_outing_member m where m.listing_id=l.id and m.person_id=$2)))
        or (coalesce(l.ends_at,l.starts_at+interval '2 hours')<=$3::timestamptz and coalesce(l.ends_at,l.starts_at+interval '2 hours')>$3::timestamptz-interval '24 hours'
          and exists(select 1 from campus_outing_member m where m.listing_id=l.id and m.person_id=$2 and m.checked_in_at is not null)))`, [campus.id, me, now.toISOString(), tz]).then(result => result.rows) : [] as { id: string; past: boolean }[]]);
  // How many events the week holds for anyone, before the viewer's own are added to it: the count on the map's swap.
  let listings: Listing[] = inWeek;
  const week = inWeek.length, level = levelOf(counted.length), rewards = allRewards.filter(reward => !reward.hidden);
  // What is outside the week is read in one go, by id: the share link's plan and the viewer's own.
  const outside = link && !listings.some(listing => listing.id === link.listingId) ? link.listingId : null;
  const extras = await findListings(db, [...new Set([...(outside ? [outside] : []), ...own.filter(row => !listings.some(listing => listing.id === row.id)).map(row => row.id)])]);
  // A share link can point at a plan beyond this week; it is shown with the week. A deal's day is shown only while it runs, so never this way.
  if (outside) {
    const extra = extras.get(outside);
    if (extra?.live && !extra.dealId && extra.campusId === campus.id && endOf(extra.startsAt, extra.endsAt) > now.getTime()) listings = [...listings, extra].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }
  if (me) {
    const more = own.filter(row => !listings.some(listing => listing.id === row.id));
    more.forEach(row => { const extra = extras.get(row.id); if (extra && (!row.past || groupRewardFor(rewards, extra, level))) listings.push(extra); });
    listings.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }
  // Everything read by the events' ids is read together. Which events are a want's plan is one of those reads, so the
  // ids are the list's before those are taken out: what is read of an event that is then left out is never looked up.
  const ids = listings.map(listing => listing.id), feedIds = listings.filter(listing => listing.origin === 'feed').map(listing => listing.id);
  const openIds = listings.filter(listing => listing.timeOpen).map(listing => listing.id);
  const [outings, wantPlans, pages, goes, goReady, known, times, invites, groupUses, used, timePicks] = await Promise.all([
    outingsOn(db, ids), wantPlanListings(db, ids),
    // Feed events: their own page to link out to (design D10), and Go with (design D5) once that migration is in.
    feedIds.length ? extReady(db).then(ready => ready ? db.query<{ id: string; url: string }>('select id,source_url as url from campus_listing where id=any($1::uuid[]) and source_url is not null', [feedIds]).then(result => new Map(result.rows.map(row => [row.id, row.url]))) : new Map<string, string>()) : new Map<string, string>(),
    goStates(db, me, feedIds), familyReady(db),
    early.known, early.times,
    // The invites to the viewer and the viewer's own, on these events' outings.
    me && ids.length ? db.query<{ outingId: string; inviterId: string; inviteeId: string }>('select i.outing_id as "outingId",i.inviter_id as "inviterId",i.invitee_id as "inviteeId" from campus_invite i join campus_outing o on o.id=i.outing_id where o.listing_id=any($2::uuid[]) and (i.invitee_id=$1 or i.inviter_id=$1)', [me, ids]).then(result => result.rows) : [] as { outingId: string; inviterId: string; inviteeId: string }[],
    ids.length ? db.query<{ rewardId: string; outingId: string; usedAt: string }>('select u.reward_id as "rewardId",u.outing_id as "outingId",u.used_at as "usedAt" from campus_reward_use u join campus_outing o on o.id=u.outing_id where o.listing_id=any($1::uuid[])', [ids]).then(result => result.rows) : [],
    early.used,
    // "When works?" marks, on plans whose time is not set (openspec campus-plan-place-and-time, design D6).
    openIds.length ? db.query<{ listingId: string; personId: string; at: string }>(`select listing_id as "listingId",person_id as "personId",to_char(at,'HH24:MI') as at from campus_time_pick where listing_id=any($1::uuid[]) order by at`, [openIds]).then(result => result.rows) : [],
  ]);
  const on = new Map<string, Outing[]>();
  for (const outing of outings) on.set(outing.listingId, [...(on.get(outing.listingId) ?? []), outing]);
  // A plan on a want shows here only to the people going; everyone else sees it on its want (openspec conditional-intents, D11).
  if (wantPlans.size) {
    const going = new Set(me ? outings.filter(outing => outing.members.some(member => member.personId === me)).map(outing => outing.listingId) : []);
    listings = listings.filter(listing => !wantPlans.has(listing.id) || going.has(listing.id));
  }
  const invited = new Set(invites.filter(row => row.inviteeId === me).map(row => row.outingId));

  const mineOn = new Map<string, Outing>();
  if (me) for (const outing of outings) if (outing.members.some(member => member.personId === me)) mineOn.set(outing.listingId, outing);
  const choices = new Map<string, ReturnType<typeof choicesFrom>>();
  for (const outing of mineOn.values()) choices.set(outing.id, choicesFrom(new Set(invites.filter(row => row.inviterId === me && row.outingId === outing.id).map(row => row.inviteeId)), outing, known, times));

  // The only people whose names are read: the viewer, people they know, the people in their own outings, and who posted a plan.
  const shown = new Set<string>();
  if (me) {
    shown.add(me);
    for (const outing of outings) for (const member of outing.members) if (known.has(member.personId) || mineOn.get(outing.listingId) === outing) shown.add(member.personId);
    for (const listing of listings) if (listing.origin === 'member' && listing.postedBy) shown.add(listing.postedBy);
    for (const some of choices.values()) for (const choice of some) shown.add(choice.personId);
  }
  // Who marked a time is seen as the people going are: those the viewer knows, and those in the viewer's own outing.
  const seesMark = (listingId: string, personId: string) => personId === me || known.has(personId) || !!mineOn.get(listingId)?.members.some(member => member.personId === personId);
  // The animal a person had made is used for those who picked it, and for the viewer, who is offered theirs in the account card.
  // The same rows say who has Ink, which every face shows, so they are read for everyone shown.
  const [names, picks, schoolAt, made, plans] = await Promise.all([firstNames(db, [...shown]), pickedFaces(db, [...shown]), schoolsAt(db, [...shown]),
    customFaces(db, [...shown]), plansOf(db, [...new Set([...shown, ...(viewer ? [viewer.personId] : [])])])]);
  // Everyone has an animal: the one they picked, else the one their id works out to. A photo is read only for a person
  // who picked theirs, and for the viewer, who is offered it in the account card.
  const wanted = [...shown].filter(id => id === me || picks.get(id) === PHOTO);
  const photos = wanted.length ? await (options.photos ?? accountPhotos)(db, wanted) : {};
  const planOf = (id: string) => plans.get(id) ?? 'free';
  const { picture } = facesOf({ picks, photos, made });
  const face = (id: string, more: Partial<Face> = {}): Face => ({ first: names.get(id)?.first ?? 'Someone', photo: picture(id), plan: planOf(id), school: schoolAt.get(id) ?? null, ...more });

  let live: Live | null = null;
  const tickets = listings.map((listing): Ticket => {
    const here = on.get(listing.id) ?? [], feed = listing.origin === 'feed', open = !listing.timeOpen && checkInOpen(listing.startsAt, listing.endsAt, now);
    const picked = pickOuting(here, me, known, invited, times), mine = picked.mine ? picked.outing! : null;
    const linked = link?.listingId === listing.id ? here.find(outing => outing.id === link.outingId) : undefined;
    const joinToken = linked && linked !== mine ? link!.token : null;
    // The outing whose seats the ticket shows: the viewer's, else the link's, else the one "I'm in" would join.
    // A signed-out visitor is shown the plan's own outing, or the fullest one, as taken seats with no faces.
    const target = mine ?? linked ?? picked.outing ?? (me ? null : here.find(outing => outing.open) ?? [...here].sort((a, b) => b.members.length - a.members.length)[0] ?? null);
    const inMine = !!mine && target === mine, self = mine?.members.find(member => member.personId === me), iAmHere = !!self?.here;
    const knownGoing = [...new Map(here.flatMap(outing => outing.members).filter(member => member.personId !== me && known.has(member.personId)).map(member => [member.personId, member])).values()]
      .sort((a, b) => (times.get(b.personId) ?? 0) - (times.get(a.personId) ?? 0));
    const regular = knownGoing.some(member => (times.get(member.personId) ?? 0) >= 2);
    const faces = (inMine ? mine!.members.filter(member => member.personId !== me) : knownGoing).map(member => face(member.personId, { here: member.here }));

    let found: { reward: Reward; text: string } | null = groupRewardFor(rewards, listing, level);
    // A reward that was used and then hidden still shows, to the outing that used it, what it used: in the words of
    // the viewer's own level, and not at all when it has none for them.
    const usedHere = mine ? groupUses.find(use => use.outingId === mine.id) : undefined;
    if (usedHere && !found) {
      const reward = allRewards.find(candidate => candidate.id === usedHere.rewardId), text = reward && textFor(reward.texts, level);
      if (reward && text) found = { reward, text };
    }
    // An outing uses its reward once, whichever member marked it.
    const usedAt = found && target ? groupUses.find(use => use.outingId === target.id)?.usedAt ?? null : null;

    let stub: Stub, how: string | null = null, got = false;
    if (found) {
      const need = found.reward.headCount!, members = target?.members ?? [], row = members.slice(0, need);
      if (inMine && !row.some(member => member.personId === me)) row[need - 1] = self!;
      const seats: Seat[] = row.map(member => ({ taken: true, here: member.here, yours: false,
        face: member.personId === me ? face(member.personId, { me: true, here: member.here }) : inMine || known.has(member.personId) ? face(member.personId, { here: member.here }) : null }));
      for (let empty = 0; seats.length < need; empty++) seats.push({ taken: false, face: null, here: false, yours: empty === 0 && !inMine });
      const checkedIn = members.filter(member => member.here).length, left = Math.max(0, need - members.length), unlocked = checkedIn >= need;
      got = unlocked && iAmHere && inMine;
      const say = usedAt ? `Used at ${timeLabel(tz, usedAt)}` : got ? 'Unlocked for your group' : unlocked && inMine ? 'Unlocked. Check in to get it'
        : left === 0 ? (open ? `${checkedIn} of ${need} checked in` : `Enough are in. Unlocks when ${need} check in`)
        : left === 1 ? (inMine ? 'One more unlocks it' : 'You would unlock it') : `${left} more to unlock`;
      stub = { kind: 'group', giver: found.reward.giver, text: found.text, need, seats, say, state: got || usedAt ? 'met' : left === 1 ? 'near' : 'open' };
      how = `Once ${need} of you check in together, the whole group gets it.${level > 0 && textFor(found.reward.texts, 0) && found.text !== textFor(found.reward.texts, 0) ? ` Your ${LEVELS[level].name} level makes it better than the standard reward.` : ''}`;
      // The bar holds one: a reward still to be used before one already used.
      if (got && (!live || (live.usedAt && !usedAt))) live = { listingId: listing.id, giver: found.reward.giver, text: found.text, usedAt };
    } else {
      const event = { words: listing.words, host: listing.host, placeText: listing.placeText, placeName: listing.place?.name };
      // "Any outings" rewards count everywhere, so they live on the shelf and not on every ticket.
      const building = rewards.map(reward => ({ reward, text: textFor(reward.texts, level), made: progress(reward, counted, tz, now) }))
        .find(({ reward, text, made }) => reward.kind === 'building' && reward.rule !== 'outings' && !!text && !made.earned && !used.has(reward.id) && countsToward(reward, event));
      if (building) {
        const { need, done } = building.made, unit = unitOf(building.reward);
        stub = { kind: 'building', giver: building.reward.giver, text: building.text!, need, done, faces,
          say: me ? `${mine ? 'Counts as' : 'Would be'} your ${ordinal(done + 1)} of ${need} ${unit}` : `For ${need} ${unit}` };
        how = me ? `After ${need} ${unit}. This one would be your ${ordinal(done + 1)}.` : `After ${need} ${unit}.`;
      } else {
        const others = faces.map(each => each.first);
        stub = { kind: 'none', faces, say: !me ? (listing.going ? `${listing.going} going` : 'Nobody is in yet')
          : others.length ? `${list(others)} ${others.length > 1 ? 'are' : 'is'} going`
          : `${mine ? 'You are in. ' : listing.going ? `${listing.going} going. ` : ''}Nobody you know is going yet` };
      }
    }

    // A feed event is gone with, at each person's own number (openspec events-across-cornell, design D6).
    const held = goes.get(listing.id), going = !!held?.going, go: NonNullable<Ticket['go']> | null = feed && goReady ? { would: held?.would.length ?? 0, mine: held?.mine ?? null, going } : null;
    let action: Ticket['action'] = null, status: string | null = null;
    if (!mine) action = joinToken ? 'join' : go ? 'go' : feed ? 'register' : 'in';
    else if (go && !going) action = 'go';
    else if (usedAt) status = `Used ${timeLabel(tz, usedAt)}`;
    else if (open && !iAmHere) action = 'checkin';
    else if (got) action = 'use';
    else status = iAmHere ? 'Checked in' : go ? 'Going' : feed ? 'Registered' : "You're in";

    const at = localParts(tz, new Date(listing.startsAt)), today = at.date === localParts(tz, now).date;
    const short = stub.kind === 'group' && stub.state === 'near';
    const later = new Date(Math.max(Date.parse(listing.startsAt), now.getTime())), mapAt = localParts(tz, later);
    const beyond = Date.parse(`${mapAt.date}T00:00:00Z`) - Date.parse(`${localParts(tz, now).date}T00:00:00Z`) > 6 * 86400000;
    const member = listing.origin === 'member', poster = member && !!me && listing.postedBy === me;
    let timeOpen: Ticket['timeOpen'] = null;
    if (listing.timeOpen) {
      const marks = timePicks.filter(pick => pick.listingId === listing.id), people = new Set(here.flatMap(outing => outing.members.map(each => each.personId)));
      people.delete(listing.postedBy ?? '');
      timeOpen = { day: at.date, poster, answered: new Set(marks.map(mark => mark.personId)).size, of: people.size,
        times: offeredTimes(at.date, tz, now).map(time => {
          const by = marks.filter(mark => mark.at === time);
          return { at: time, label: clockLabel(time), count: by.length, mine: by.some(mark => mark.personId === me),
            faces: me ? by.filter(mark => seesMark(listing.id, mark.personId)).map(mark => face(mark.personId, { me: mark.personId === me })) : [] };
        }) };
    }
    const setBy = listing.timeSetAt && mine && !poster && Date.parse(listing.startsAt) > now.getTime()
      ? `${names.get(listing.postedBy ?? '')?.first ?? 'Someone'} set it: ${dayLabel(tz, listing.startsAt, now)} at ${timeLabel(tz, listing.startsAt)}.` : null;
    return {
      id: listing.id, title: listing.title, day: dayLabel(tz, listing.startsAt, now), time: listing.timeOpen ? '?' : timeLabel(tz, listing.startsAt), when: listing.startsAt,
      mapDate: mapAt.date, mapDay: beyond ? `${mapAt.weekday} ${Number(mapAt.date.slice(8))}` : dayLabel(tz, later, now),
      ends: listing.endsAt && !listing.timeOpen ? `until ${timeLabel(tz, listing.endsAt)}` : null, source: listing.source,
      // Who posted a plan is for signed-in people only.
      by: listing.origin === 'member' ? (me && listing.postedBy ? `Posted by ${names.get(listing.postedBy)?.first ?? 'Someone'}` : null) : listing.host,
      place: listing.placeText ?? listing.place?.name ?? null, about: listing.about, link: listing.link, home: ownPath(listing.link), cover: coverOf(ownPath(listing.link)), tags: listing.tags, map: listing.place,
      words: [...listing.words, ...(listing.timeOpen ? [] : timeWords(tz, listing.startsAt, now)), ...listing.tags],
      pull: (mine || picked.outing && invited.has(picked.outing.id) ? 4 : 0) + Math.min(knownGoing.length, 2) + (regular ? 1 : 0) + (stub.kind === 'none' ? 0 : 2) + (short ? 2 : 0) + (today ? 1 : 0),
      going: listing.going, stub, how,
      known: knownGoing.map(member => ({ ...face(member.personId, { here: member.here }), why: known.get(member.personId)! })),
      mine: mine && self ? {
        // Off an event's plan is "Can't", not Leave: the rule would put them back.
        token: mine.token, registered: self.registered, here: iAmHere, canLeave: !iAmHere && !go,
        canEdit: listing.origin === 'member' && listing.postedBy === me && Date.parse(listing.timeOpen ? listing.endsAt ?? listing.startsAt : listing.startsAt) > now.getTime(),
        canCancel: listing.origin === 'member' && listing.postedBy === me && endOf(listing.startsAt, listing.endsAt) > now.getTime(),
        members: mine.members.map(member => face(member.personId, { here: member.here, me: member.personId === me })),
        choices: (choices.get(mine.id) ?? []).map(choice => ({ ...choice, first: names.get(choice.personId)?.first ?? 'Someone', photo: picture(choice.personId), plan: planOf(choice.personId), school: schoolAt.get(choice.personId) ?? null })),
      } : null,
      // Only the line, the size and the end: what the deal really is stays on the admin page.
      deal: listing.dealId && found ? { line: found.text, need: found.reward.headCount!, until: listing.endsAt ? `until ${timeLabel(tz, listing.endsAt)}` : null } : null,
      starred: starred.includes(listing.id), action, status, joinToken, go, page: pages.get(listing.id) ?? null,
      member, byFace: member && me && listing.postedBy ? face(listing.postedBy) : null, timeOpen, setBy,
    };
  });

  // Rewards the person is earning or has earned (design D16, "Under the row"). One they used stays for a week, saying when.
  const earning: Coupon[] = !me ? [] : rewards.filter(reward => reward.kind === 'building').flatMap(reward => {
    const text = textFor(reward.texts, level), made = progress(reward, counted, tz, now), usedAt = used.get(reward.id) ?? null;
    if (!text || (usedAt && Date.parse(usedAt) < now.getTime() - 7 * 86400000)) return [];
    if (usedAt) return [{ id: reward.id, giver: reward.giver, text, ...made, usedAt, progress: `Used ${dayLabel(tz, usedAt, now)}, ${timeLabel(tz, usedAt)}` }];
    return made.done > 0 || made.earned ? [{ id: reward.id, giver: reward.giver, text, ...made, usedAt, progress: made.earned ? 'Earned' : `${made.done} of ${made.need} ${unitOf(reward)}` }] : [];
  });

  const [account, places, spots] = await Promise.all([viewer && accountViewer(db, viewer, { read: { names, picks, photos, made, plans, counted }, schools }), near, early.spots]);
  return { campus: { slug: campus.slug, name: campus.name, tz, listSource: campus.listSource }, viewer: account, tickets, earning, live, places, spots, week };
}

/** Where a plan may meet, with how many plans have met there: the posting panel's place picker. */
async function spotsOf(db: Db, campusId: string): Promise<Spot[]> {
  const [places, { rows }] = await Promise.all([campusPlaces(db, campusId),
    db.query<{ id: string; used: number }>("select place_id as id,count(*)::int as used from campus_listing where campus_id=$1 and origin='member' and place_id is not null and cancelled_at is null group by place_id", [campusId])]);
  const used = new Map(rows.map(row => [row.id, row.used]));
  return places.map(place => ({ name: place.name, tag: placeTag(place), kind: place.kind ?? 'building', lat: place.lat, lon: place.lon, used: used.get(place.id) ?? 0 }));
}

/** What is read of people to draw their faces: names, picked animals, photos, made animals and plans, by person. */
type People = { names: Map<string, { first: string; name: string }>; picks: Map<string, number>; photos: Record<string, string>; made: Map<string, CustomFace>; plans: Map<string, Plan> };
/** A person's face: the animal they picked, their photo or the animal they had made, else the animal their id works out to. */
export function facesOf({ picks, photos, made }: Pick<People, 'picks' | 'photos' | 'made'>) {
  const faceOf = (id: string) => { const pick = picks.get(id); return pick === PHOTO && photos[id] ? PHOTO : pick === CUSTOM && made.get(id)?.token ? CUSTOM : pick === undefined || pick < 0 ? animalOf(id) : pick; };
  const picture = (id: string) => { const pick = faceOf(id); return pick === PHOTO ? photos[id] : pick === CUSTOM ? customFace(made.get(id)!.token!) : animal(pick); };
  return { faceOf, picture };
}

/** What the account card reads that waits on the viewer alone: their school, the schools they added, every campus, and then the animals their picker offers. */
function accountSchools(db: Db, viewer: ScreenViewer) {
  const me = viewer.personId, home = schoolOfPerson(db, me), linked = addedSchools(db, me);
  return Promise.all([home, linked, listCampuses(db), Promise.all([home, linked]).then(([at, more]) => offered(db, viewer.admin ? 'all' : [...(at ? [at] : []), ...more.added]))]);
}

/**
 * What the account card shows (components/campus/screen.tsx, Account): face, picks, schools, plan, level, colours and
 * links. The campus screen passes what it has already read of people (`read`); a bar that draws no week reads only this,
 * in two waves, and none of the week's events, places or other people's pictures.
 */
export async function accountViewer(db: Db, viewer: ScreenViewer, options: { photos?: Photos; read?: People & { counted: Counted[] }; /** The same, of `accountSchools`, when it has been asked for already. */ schools?: ReturnType<typeof accountSchools> } = {}): Promise<Viewer> {
  const me = viewer.personId;
  const [read, [home, linked, campuses, shown]] = await Promise.all([
    options.read ?? Promise.all([firstNames(db, [me]), pickedFaces(db, [me]), (options.photos ?? accountPhotos)(db, [me]), customFaces(db, [me]), plansOf(db, [me]), countedOutings(db, me)])
      .then(([names, picks, photos, made, plans, counted]) => ({ names, picks, photos, made, plans, counted })),
    options.schools ?? accountSchools(db, viewer)]);
  const { faceOf, picture } = facesOf(read), self = read.names.get(me), mine = read.made.get(me), plan = read.plans.get(me) ?? 'free';
  return { first: self?.first ?? 'You', name: self?.name ?? 'You', photo: picture(me), face: faceOf(me), ownPhoto: read.photos[me] ?? null,
    own: mine?.token ? customFace(mine.token) : null, owns: (mine?.all ?? []).map(customFace), personal: (mine?.personal ?? []).map(customFace), picks: shown,
    schools: { profile: linked.profile, added: linked.added, home, all: campuses.filter(each => schoolOf(each.slug) === each.slug).map(each => ({ slug: each.slug, name: each.name })) },
    asked: plan !== 'free', makesLeft: viewer.admin || plan === 'plus' ? null : mine?.left ?? 0, plan, anyKit: viewer.admin || plan !== 'free',
    level: levelOf(read.counted.length), outings: read.counted.length, admin: viewer.admin, groups: viewer.groups ?? [] };
}

/** The screen a bar that draws no week is given: its campus and the account card, with the week's lists left empty. */
export async function barScreen(db: Db, campus: Campus, viewer: ScreenViewer | null): Promise<Screen> {
  return { campus: { slug: campus.slug, name: campus.name, tz: campus.tz, listSource: campus.listSource },
    viewer: viewer && await accountViewer(db, viewer), tickets: [], earning: [], live: null, places: [], spots: [] };
}
