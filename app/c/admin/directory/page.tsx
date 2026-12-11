import Link from 'next/link';
import type { ReactNode } from 'react';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { listCampuses } from '@/lib/campus/listings';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { DEALS } from '@/lib/deal/pledge';
import { animal, animalOf } from '@/lib/campus/animals';
import { COHORTS, PULL, callName, contacts, peopleReady, type Cohort, type Contact } from '@/lib/people/contacts';
import { TIE, pairsOf, type Pair } from '@/lib/people/ties';
import { allGroups, groupKey, groupsOf, parseGroupKey, roster, type Group } from '@/lib/people/roster';
import { CADENCES, CADENCE_LABEL, DECIDES, DECIDES_LABEL, FLOOR, profile, type Derived, type Stated } from '@/lib/people/group-profile';
import { doorList, researchOn } from '@/lib/people/research';
import { tieMap } from '@/lib/people/tie-map';
import { officialClubs } from '@/lib/clubs/official';
import { siteBar } from '../../site-bar';
import { TieMap } from './tie-map';
import { Circles } from './circles';
import { checkInAction, deriveNowAction, makeClubAction, markClubAction, unmarkClubAction, pasteLinkedinsAction, placeAction, saveProfileAction, sendClassLinksAction, setLinkedinAction, setNoteAction, setPullAction, setTieAction, unplaceAction } from './actions';
import './directory.css';

export const dynamic = 'force-dynamic';

const TABS = { people: 'People', map: 'Tie map', guess: 'Who’s close', groups: 'Groups', door: 'Door', research: 'Research' } as const;
type Tab = keyof typeof TABS;
const SORTS = { name: 'A–Z', pull: 'Pulls people in', ties: 'Most ties' } as const;
type Sort = keyof typeof SORTS;
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const initials = (who: string) => who.split(/[\s-]+/).filter(Boolean).map(part => part[0]).slice(0, 2).join('').toUpperCase();
/** Their directory photo, or the animal they would have until they pick one. Job and title stay in the data for agents, off the page. */
const Face = ({ person, big }: { person: Contact; big?: boolean }) =>
  // eslint-disable-next-line @next/next/no-img-element
  <img className={big ? 'dr-face big' : 'dr-face'} src={person.photo ? `/c/admin/directory/photo/${person.id}` : animal(animalOf(person.personId ?? person.id))} alt="" loading="lazy" data-animal={person.photo ? undefined : ''} />;
/** First name only, for the follow pills. */
const first = (person: Contact) => callName(person).split(' ')[0];
/** What people did or said about a pair, when it says more than the organizer's guess. Shown beside the guess, never instead of it. */
const evidence = (pair: Pair | undefined) => {
  if (!pair) return null;
  const said = [pair.out, pair.back].some(side => side?.tier === 'said');
  const seen = pair.seen ? `Out together ${pair.seen}×` : null;
  return [seen, said ? 'Said in I’m in if' : null].filter(Boolean).join(' · ') || null;
};
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const share = (value: number) => `${Math.round(value * 100)}%`;
const times = (list: { dow: number; start: string }[]) => list.map(each => `${DAY[each.dow]} ${each.start}`).join(', ');

type Search = { cohort?: string; tab?: string; c?: string; g?: string; sort?: string; q?: string; deal?: string; said?: string };

/**
 * The admin's people graph (openspec people-graph): the class, who is close to whom and how much each pulls people
 * in; groups with their roster and profile; the door of a deal; and the field-test export. Only the admin sees it.
 */
export default async function DirectoryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/c/admin/directory'));
  if (!viewer.admin) notFound();
  const params = await searchParams;
  const cohort: Cohort = params.cohort && params.cohort in COHORTS ? params.cohort as Cohort : 'emba-nyc-2027';
  const tab: Tab = params.tab && params.tab in TABS ? params.tab as Tab : 'people';
  const campuses = await listCampuses(db()), campus = campuses.find(each => each.slug === 'cornell') ?? campuses[0];
  if (!campus) notFound();
  const { bar, foot } = await siteBar({ campus, viewer, back: '/c/admin/directory' });
  const href = (over: Partial<Search>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ cohort, tab, c: params.c, g: params.g, sort: params.sort, q: params.q, deal: params.deal, ...over })) if (value) next.set(key, value);
    return `/c/admin/directory?${next}`;
  };
  const here = href({});
  const frame = (body: ReactNode) => <div className="cs dr-page">{bar}<main className="cs-adm">
    <aside className="cs-adm-rail">
      <nav aria-label="Sections">
        <Link href="/c/admin">Admin</Link>
        {(Object.keys(TABS) as Tab[]).map(each => <Link key={each} href={href({ tab: each })} aria-current={each === tab ? 'page' : undefined}>{TABS[each]}</Link>)}
      </nav>
      <p>Only you see this. Agents read these marks to pair people and suggest groups; members never see them.</p>
    </aside>
    <div className="cs-adm-main">{params.said && <p className="cs-adm-said" role="status">{params.said}</p>}{body}</div>
  </main>{foot}</div>;

  if (!await peopleReady(db())) return frame(<p className="cs-adm-lede">Not set up yet: run migration 20261211100000_people_graph.sql, then the class list.</p>);
  const back = <input type="hidden" name="back" value={here} />;

  if (tab === 'map') return frame(await mapTab());
  if (tab === 'guess') return frame(await guessTab());
  if (tab === 'groups') return frame(await groupsTab());
  if (tab === 'door') return frame(await doorTab());
  if (tab === 'research') return frame(await researchTab());
  return frame(await peopleTab());

  async function peopleTab() {
    const sort: Sort = params.sort && params.sort in SORTS ? params.sort as Sort : 'name';
    const [everyone, groups, clubs] = await Promise.all([contacts(db(), cohort), allGroups(db()), officialClubs(db())]);
    const find = (params.q ?? '').trim().toLowerCase();
    const shown = everyone
      .filter(person => !find || [person.name, person.preferred, person.email, person.employer, person.title, person.location].some(field => field?.toLowerCase().includes(find)))
      .sort((x, y) => sort === 'pull' ? y.pull - x.pull : sort === 'ties' ? y.weight - x.weight : 0);
    const picked = everyone.find(person => person.id === params.c) ?? shown[0];
    const [ties, theirGroups] = picked ? await Promise.all([pairsOf(db(), picked.id), groupsOf(db(), picked.id)]) : [new Map<string, Pair>(), []];
    const strength = (id: string) => { const pair = ties.get(id); return pair ? pair.guess * 10 + Math.max(pair.out?.level ?? 0, pair.back?.level ?? 0) : 0; };
    const others = picked ? everyone.filter(person => person.id !== picked.id).sort((x, y) => strength(y.id) - strength(x.id) || (x.name ?? '').localeCompare(y.name ?? '')) : [];
    const club = clubs.find(each => each.cohort === cohort);
    const placedAll = everyone.length > 0;
    return <>
      <div className="cs-adm-top">
        <h1>{COHORTS[cohort]}</h1>
        <p className="dr-sum">{everyone.length} people · {everyone.filter(person => person.linkedin).length} on LinkedIn · {everyone.filter(person => person.pull).length} marked · {everyone.reduce((sum, person) => sum + person.ties, 0) / 2} ties</p>
        {placedAll && (club
          ? <form action={makeClubAction} className="dr-club">{back}<input type="hidden" name="cohort" value={cohort} />
            <Link className="b" href={`/groups/${club.namespace}/games`}>{club.name}, official club</Link><button className="b">Place anyone new</button></form>
          : <form action={makeClubAction} className="dr-club">{back}<input type="hidden" name="cohort" value={cohort} />
            <input name="name" defaultValue={COHORTS[cohort]} maxLength={200} aria-label="Club name" />
            <input name="namespace" defaultValue={cohort} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={48} aria-label="Club address" />
            <button className="b">Make it a club</button></form>)}
      </div>
      <div className="dr-tools">
        <nav className="dr-seg" aria-label="Sort">{(Object.keys(SORTS) as Sort[]).map(each => <Link key={each} href={href({ sort: each })} aria-current={each === sort ? 'true' : undefined}>{SORTS[each]}</Link>)}</nav>
        <form className="dr-find" action="/c/admin/directory">
          <input type="hidden" name="cohort" value={cohort} /><input type="hidden" name="sort" value={sort} />
          <input name="q" defaultValue={params.q} placeholder="Name, email, anything" aria-label="Find someone" />
        </form>
        {everyone.length > 0 && <details className="dr-bulk">
          <summary className="b">Paste LinkedIn links</summary>
          <form action={pasteLinkedinsAction}>{back}<input type="hidden" name="cohort" value={cohort} />
            <textarea name="pasted" rows={6} placeholder={'One person per line, their name or email and the link:\nXiao Fang  linkedin.com/in/xiaofang'} aria-label="LinkedIn links" />
            <button className="b">Save links</button>
          </form>
        </details>}
      </div>
      {everyone.length === 0 ? <p className="cs-adm-lede">Nobody in this class yet. Run the class list SQL.</p> : <div className="dr-grid">
        <ol className="dr-list">
          {shown.map(person => <li key={person.id}>
            <Link href={href({ c: person.id })} aria-current={person.id === picked?.id ? 'true' : undefined}>
              <Face person={person} />
              <span><b>{callName(person)}</b><small>{person.email}</small></span>
              <em className="dr-pull" data-pull={person.pull} title={PULL[person.pull]}><i /><i /><i /></em>
              <small className="dr-n">{person.ties || ''}</small>
            </Link>
          </li>)}
          {shown.length === 0 && <li className="cs-adm-lede">Nobody matches “{params.q}”.</li>}
        </ol>
        {picked && <section className="dr-card" aria-label={callName(picked)}>
          <h2>{callName(picked)}</h2>
          <header className="dr-head">
            <Face person={picked} big />
            <div>
              <p className="dr-links">
                <a className="b" href={`mailto:${picked.email}`}>{picked.email}</a>
                {picked.linkedin && <a className="b" href={picked.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>}
                {picked.personId && <span className="dr-tag">Has an account</span>}
              </p>
              <form action={setLinkedinAction} className="dr-li">
                {back}<input type="hidden" name="contact" value={picked.id} />
                <input name="linkedin" key={picked.id} defaultValue={picked.linkedin ?? ''} placeholder="linkedin.com/in/…" aria-label="LinkedIn address" />
                <button className="b">{picked.linkedin ? 'Change' : 'Add LinkedIn'}</button>
              </form>
            </div>
          </header>
          <form action={setPullAction} className="dr-seg dr-pulls" aria-label="How much they pull people in">
            {back}<input type="hidden" name="contact" value={picked.id} />
            {PULL.map((label, n) => <button key={label} name="pull" value={n} aria-pressed={picked.pull === n}>{label}</button>)}
          </form>
          <form action={setNoteAction} className="dr-note">
            {back}<input type="hidden" name="contact" value={picked.id} />
            <textarea name="note" defaultValue={picked.note} maxLength={1000} rows={2} placeholder="What you know: who they sit with, what they like doing" aria-label="Note" />
            <button className="b">Save note</button>
          </form>
          <h3>Groups <small>{theirGroups.length}</small></h3>
          <div className="dr-groups">
            {theirGroups.map(group => <form key={groupKey(group)} action={unplaceAction} className="dr-chip">
              {back}<input type="hidden" name="contact" value={picked.id} /><input type="hidden" name="group" value={groupKey(group)} />
              <Link href={href({ tab: 'groups', g: groupKey(group) })}>{group.name}{group.role === 'lead' ? ' · lead' : ''}{group.member ? ' · joined' : ''}</Link>
              {group.placed && <button aria-label={`Take out of ${group.name}`}>×</button>}
            </form>)}
            <form action={placeAction} className="dr-place">
              {back}<input type="hidden" name="contact" value={picked.id} />
              <select name="group" aria-label="Group" defaultValue="">{groupOptions(groups, theirGroups)}</select>
              <select name="role" aria-label="Role" defaultValue="member"><option value="member">Member</option><option value="lead">Lead</option></select>
              <button className="b">Place</button>
            </form>
          </div>
          <h3>Their people <small>{[...ties.values()].filter(pair => pair.guess).length} marked</small></h3>
          <ul className="dr-ties">
            {others.map(other => {
              const pair = ties.get(other.id), now = pair?.guess ?? 0, shown = evidence(pair), me = first(picked), them = first(other);
              return <li key={other.id} className={[now ? `on s${now}` : '', shown ? 'seen' : ''].join(' ').trim() || undefined}>
                <Link href={href({ c: other.id })} className="dr-who"><Face person={other} /><b>{callName(other)}</b></Link>
                {shown && <span className="dr-tag dr-evid">{shown}</span>}
                <form action={setTieAction} className="dr-seg" aria-label={`${callName(picked)} and ${callName(other)}`}>
                  {back}<input type="hidden" name="contact" value={picked.id} /><input type="hidden" name="other" value={other.id} />
                  {TIE.map((label, n) => <button key={label} name="strength" value={n} aria-pressed={now === n} aria-label={n ? undefined : 'No mark'}>{label}</button>)}
                </form>
                {now === 3 && <form action={setTieAction} className="dr-seg dr-follow" aria-label="Who comes for whom">
                  {back}<input type="hidden" name="contact" value={picked.id} /><input type="hidden" name="other" value={other.id} /><input type="hidden" name="strength" value={3} />
                  {([['both', 'Each other'], ['from', `${me} comes for ${them}`], ['to', `${them} comes for ${me}`]] as const).map(([value, label]) =>
                    <button key={value} name="follows" value={value} aria-pressed={pair?.follows === value}>{label}</button>)}
                </form>}
              </li>;
            })}
          </ul>
        </section>}
      </div>}
    </>;
  }

  async function mapTab() {
    const data = await tieMap(db(), cohort);
    const pairs = new Set(data.ties.map(tie => [tie.a, tie.b].sort().join())).size;
    return <>
      <div className="cs-adm-top"><h1>Tie map</h1><p className="dr-sum">{data.people.length} people · {pairs} ties · {data.ties.filter(tie => tie.l === 3).length} come for someone</p></div>
      {data.people.length === 0 ? <p className="cs-adm-lede">Nobody in this class yet. Run the class list SQL.</p>
        : <TieMap data={data} peopleHref={`${href({ tab: 'people', c: undefined, q: undefined })}&c=`} />}
    </>;
  }

  async function guessTab() {
    const everyone = await contacts(db(), cohort);
    const { rows: counts } = await db().query<{ id: string; n: number }>(
      `select c.id, count(m.to_id)::int as n from contact c left join contact_tie_mark m on m.from_id = c.id and m.source = 'organizer'
        where c.cohort = $1 group by c.id`, [cohort]);
    const marks = new Map(counts.map(row => [row.id, row.n]));
    const me = everyone.find(person => person.id === params.c) ?? [...everyone].sort((x, y) => (marks.get(x.id) ?? 0) - (marks.get(y.id) ?? 0))[0];
    if (!me) return <p className="cs-adm-lede">Nobody in this class yet. Run the class list SQL.</p>;
    const next = everyone.filter(person => person.id !== me.id).sort((x, y) => (marks.get(x.id) ?? 0) - (marks.get(y.id) ?? 0) || (x.name ?? '').localeCompare(y.name ?? ''))[0];
    const ties = await pairsOf(db(), me.id);
    const start = Object.fromEntries([...ties].filter(([, pair]) => pair.guess >= 2).map(([id, pair]) => [id, pair.guess >= 3 ? 3 : 2])) as Record<string, 2 | 3>;
    const view = (person: Contact) => ({ id: person.id, name: callName(person), first: first(person), face: person.photo ? `/c/admin/directory/photo/${person.id}` : animal(animalOf(person.personId ?? person.id)) });
    const done = everyone.filter(person => marks.get(person.id)).length;
    return <>
      <div className="cs-adm-top"><h1>Who’s close</h1>
        <p className="dr-sum">{done} of {everyone.length} people have someone marked</p>
        <form action="/c/admin/directory" className="dr-switch">
          <input type="hidden" name="cohort" value={cohort} /><input type="hidden" name="tab" value="guess" />
          <select name="c" defaultValue={me.id} aria-label="Whose people">{everyone.map(person => <option key={person.id} value={person.id}>{callName(person)}{marks.get(person.id) ? ` · ${marks.get(person.id)}` : ''}</option>)}</select>
          <button className="b">Show</button>
          {next && <Link className="b dr-next" href={href({ tab: 'guess', c: next.id })}>Next person</Link>}
        </form>
      </div>
      <Circles key={me.id} me={view(me)} people={everyone.filter(person => person.id !== me.id).map(view)} start={start} />
    </>;
  }

  async function groupsTab() {
    const [groups, everyone, clubs] = await Promise.all([allGroups(db()), contacts(db(), cohort), officialClubs(db())]);
    const key = parseGroupKey(params.g), picked = groups.find(each => key && each.orgId === key.orgId && each.loopId === key.loopId) ?? groups[0];
    if (!picked) return <p className="cs-adm-lede">No groups yet. Make the class a group from People, or start one on the groups site.</p>;
    const [people, shape] = await Promise.all([roster(db(), picked.orgId, picked.loopId), profile(db(), picked.orgId, picked.loopId)]);
    const onRoster = new Set(people.rows.map(row => row.contactId));
    const official = clubs.find(club => club.orgId === picked.orgId && club.loopId === picked.loopId);
    return <>
      <div className="cs-adm-top"><h1>Groups</h1><p className="dr-sum">{groups.length} groups</p></div>
      <div className="dr-grid">
        <ol className="dr-list">
          {groups.map(group => <li key={groupKey(group)}>
            <Link href={href({ g: groupKey(group) })} aria-current={group === picked ? 'true' : undefined} style={{ paddingLeft: 8 + group.depth * 14 }}>
              <i className="dr-ini">{initials(group.name)}</i><span><b>{group.name}</b><small>{group.handle}</small></span><em /><small className="dr-n" />
            </Link>
          </li>)}
        </ol>
        <section className="dr-card" aria-label={picked.name}>
          <h2>{picked.name}</h2>
          <p className="dr-at">{picked.handle} · {people.total} on the roster</p>
          {!picked.parentLoopId && <form action={official ? unmarkClubAction : markClubAction} className="dr-club">{back}<input type="hidden" name="group" value={groupKey(picked)} />
            {official && <Link className="b" href={`/groups/${official.namespace}/games`}>Official club</Link>}<button className="b">{official ? 'Take the mark back' : 'Mark official'}</button></form>}
          <h3>Profile <small>for agents</small></h3>
          <ProfileForm group={groupKey(picked)} stated={shape.stated} derived={shape.derived} back={here} />
          <form action={deriveNowAction} className="dr-derive">{back}<input type="hidden" name="group" value={groupKey(picked)} />
            <span>{shape.derivedAt ? `Worked out ${new Date(shape.derivedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: campus.tz })}` : 'Not worked out yet'} · needs {FLOOR} outings for a habit</span>
            <button className="b">Work it out now</button></form>
          {shape.derived && <Health derived={shape.derived} />}
          <h3>Roster <small>{people.total}{people.cut ? ', first 200' : ''}</small></h3>
          <ul className="dr-ties">
            {people.rows.map(row => <li key={row.contactId ?? row.personId}>
              <span className="dr-who"><b>{row.name}</b><small>{[row.role === 'lead' ? 'Lead' : null, row.member ? 'Joined' : null, row.placed ? 'Placed by you' : null].filter(Boolean).join(' · ')}</small></span>
              {row.placed && row.contactId && <form action={unplaceAction}>{back}<input type="hidden" name="contact" value={row.contactId} /><input type="hidden" name="group" value={groupKey(picked)} /><button className="b">Take out</button></form>}
            </li>)}
          </ul>
          <form action={placeAction} className="dr-place wide">
            {back}<input type="hidden" name="group" value={groupKey(picked)} />
            <select name="contact" aria-label="Person" defaultValue="">
              <option value="" disabled>Place someone from {COHORTS[cohort]}</option>
              {everyone.filter(person => !onRoster.has(person.id)).map(person => <option key={person.id} value={person.id}>{callName(person)}</option>)}
            </select>
            <select name="role" aria-label="Role" defaultValue="member"><option value="member">Member</option><option value="lead">Lead</option></select>
            <button className="b">Place</button>
          </form>
        </section>
      </div>
    </>;
  }

  async function doorTab() {
    const slugs = Object.keys(DEALS), slug = params.deal && DEALS[params.deal] ? params.deal : slugs[0];
    const list = await doorList(db(), slug), came = list.filter(row => row.checkedIn).length;
    return <>
      <div className="cs-adm-top"><h1>Door</h1><p className="dr-sum">{DEALS[slug].title} · {came} of {list.length} in</p></div>
      {slugs.length > 1 && <nav className="dr-seg dr-tools" aria-label="Deal">{slugs.map(each => <Link key={each} href={href({ deal: each })} aria-current={each === slug ? 'true' : undefined}>{DEALS[each].title}</Link>)}</nav>}
      {DEALS[slug].cohort && <form action={sendClassLinksAction} className="dr-tools">{back}<input type="hidden" name="deal" value={slug} />
        <button className="b">Email the class their links</button>
        <span className="cs-adm-lede">Each classmate gets their own link to {DEALS[slug].title}, once. Press before posting the deal in the class chat.</span></form>}
      <p className="cs-adm-lede">Tap each person as they come through the door. This is what the turnout tests count, so tap at the door, not after.</p>
      <ul className="dr-card dr-ties dr-door">
        {list.map(row => <li key={row.email} className={row.checkedIn ? 'on s3' : undefined}>
          <span className="dr-who"><b>{row.name ?? row.email.split('@')[0]}</b><small>{row.email}</small></span>
          <form action={checkInAction}>{back}<input type="hidden" name="deal" value={slug} /><input type="hidden" name="email" value={row.email} />
            {row.checkedIn ? <button className="b" name="undo" value="1">Here · undo</button> : <button className="b dr-tap">Came in</button>}</form>
        </li>)}
        {list.length === 0 && <li className="cs-adm-lede">Nobody has said I&apos;m in yet.</li>}
      </ul>
    </>;
  }

  async function researchTab() {
    const { rows: [n] } = await db().query<{ conditions: number; corrected: number; arms: number; forecasts: number; checkins: number }>(
      `select (select count(*)::int from stated_condition) as conditions, (select count(*)::int from stated_condition where answer = 'corrected') as corrected,
              (select count(*)::int from assignment) as arms, (select count(*)::int from turnout_forecast) as forecasts, (select count(*)::int from attendance_v) as checkins`);
    const tiles: [string, number, string][] = [
      ['Conditions said', n.conditions, `${n.corrected} corrected · test 1`], ['Random arms drawn', n.arms, 'tests 4 and 5'],
      ['Forecasts frozen', n.forecasts, 'test 3'], ['Check-ins', n.checkins, 'tests 3 to 5'],
    ];
    return <>
      <div className="cs-adm-top"><h1>Research</h1>
        <a className="b" href="/c/admin/directory/research" download>Download CSV</a></div>
      <p className="cs-adm-lede">One row per person × plan, by id only: no names or emails. Random arms are {researchOn() ? 'on' : 'off: set RESEARCH_ON=1 once the pilot is cleared (Cornell IRB, if it applies)'}.</p>
      <div className="dr-tiles">{tiles.map(([label, value, note]) => <div key={label} className="dr-card dr-tile"><h2>{label}</h2><b>{value}</b><small>{note}</small></div>)}</div>
    </>;
  }

  function groupOptions(groups: Group[], theirs: { orgId: string; loopId: string }[]) {
    const mine = new Set(theirs.map(groupKey));
    return [<option key="" value="" disabled>Place in a group</option>, ...groups.filter(group => !mine.has(groupKey(group))).map(group => <option key={groupKey(group)} value={groupKey(group)}>{'  '.repeat(group.depth)}{group.name}</option>)];
  }
}

/** The stated half as a form, each field with the derived value beside it when there is one. */
function ProfileForm({ group, stated, derived, back }: { group: string; stated: Stated; derived: Derived | null; back: string }) {
  const seen = (value: string | null, n?: number) => value ? <small className="dr-seen">Seen: {value}{n ? ` · ${n} outings` : ''}</small> : null;
  return <form action={saveProfileAction} className="dr-prof">
    <input type="hidden" name="back" value={back} /><input type="hidden" name="group" value={group} />
    <label className="span">Job to be done<input name="job" defaultValue={stated.job} maxLength={160} placeholder="Decompress after Friday class" /></label>
    <label className="span">What they do<input name="does" defaultValue={stated.does?.join(', ')} placeholder="drinks, dinner, run" /></label>
    <label>How often<select name="cadence" defaultValue={stated.cadence ?? ''}><option value="">Not said</option>{CADENCES.map(each => <option key={each} value={each}>{CADENCE_LABEL[each]}</option>)}</select>
      {seen(derived?.cadence ? CADENCE_LABEL[derived.cadence.value] : null, derived?.cadence?.n)}</label>
    <label>How they decide<select name="decides" defaultValue={stated.decides ?? ''}><option value="">Not said</option>{DECIDES.map(each => <option key={each} value={each}>{DECIDES_LABEL[each]}</option>)}</select></label>
    <label>Usual size<span className="dr-pair"><input name="low" type="number" min={1} max={500} defaultValue={stated.size?.low} aria-label="Fewest" /><input name="high" type="number" min={1} max={500} defaultValue={stated.size?.high} aria-label="Most" /></span>
      {seen(derived?.size ? `${derived.size.value.low}–${derived.size.value.high}` : null, derived?.size?.n)}</label>
    <label>On when it reaches<input name="threshold" type="number" min={2} max={500} defaultValue={stated.threshold} />
      {seen(derived?.threshold ? `${derived.threshold.value} people` : null)}</label>
    <label>Usual times<input name="when" defaultValue={stated.when ? times(stated.when) : ''} placeholder="Thu 19:00, Sat 11:00" />
      {seen(derived?.when?.value.length ? times(derived.when.value) : null, derived?.when?.n)}</label>
    <label>Budget per person<input name="budget" defaultValue={stated.budget_cents !== undefined ? (stated.budget_cents / 100).toString() : ''} placeholder="$20" />
      {seen(derived?.budget_cents ? money(derived.budget_cents.value) : null, derived?.budget_cents?.n)}</label>
    <button className="b">Save profile</button>
  </form>;
}

/** The field-test measures for a group, each with what it rests on. */
function Health({ derived }: { derived: Derived }) {
  const { formation, attendancePerInterested, secondMeeting, lastOn } = derived.health;
  const tiles: [string, string, string][] = [
    ['Plans that happened', formation ? share(formation.value) : '—', formation ? `of ${formation.n} decided` : 'none decided'],
    ['Came, per interested', attendancePerInterested ? share(attendancePerInterested.value) : '—', attendancePerInterested ? `${attendancePerInterested.n} interested` : 'no interest yet'],
    ['Met again within 30 days', secondMeeting ? share(secondMeeting.value) : '—', secondMeeting ? `of ${secondMeeting.n} meetings` : 'no meetings yet'],
    ['Last met', lastOn ? new Date(lastOn).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—', ''],
  ];
  return <div className="dr-tiles small">{tiles.map(([label, value, note]) => <div key={label} className="dr-tile"><h4>{label}</h4><b>{value}</b><small>{note}</small></div>)}</div>;
}
