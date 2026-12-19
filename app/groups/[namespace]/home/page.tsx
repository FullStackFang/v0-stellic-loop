import Link from 'next/link';
import { after } from 'next/server';
import { db } from '@/lib/db';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { Crumbs } from '@/app/groups/group-nav';
import { SuiteHead } from '@/app/groups/suite-nav';
import { isOfficial } from '@/lib/clubs/official';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { groupTile } from '@/lib/emba/group-picture';
import { sendingOn } from '@/lib/emba/reach-send';
import { CUSTOM, animal, animalOf, customFace } from '@/lib/campus/animals';
import { customFaces } from '@/lib/campus/custom-face';
import { pickedFaces } from '@/lib/campus/people';
import { duesReady } from '@/lib/dues/dues';
import { conditionTotals, duesNow, homeNumbers, membersWant, needsYou, setupSteps, weekNote, type Need, type StepKey } from '@/lib/home/home';
import { noteModelOn, proFor, writeWeekNote } from '@/lib/home/pro';
import { gatewayNote } from '@/lib/home/note-writer';
import { ActionForm } from '@/components/emba/portal-forms';
import { getPro } from '@/app/groups/home-actions';
import { announceToTeam } from '@/app/groups/team-actions';
import { ProLine, SetupSteps } from '../home-panel';
import { MembersGoView } from '../members-go-view';
import { membersGo } from '@/lib/home/members-go';
import { logged } from '@/lib/errors/logged';
import { keyTool, nextJob, openNow, type OpenAsk } from '@/lib/home/hub';
import { CATALOGUE, listed, type JobKey } from '@/lib/tools/jobs';
import { ToolIcon } from '@/components/tools/tool-icon';
import { RememberHome } from '@/app/groups/remember-home';
import '@/app/groups/home.css';
import '@/app/groups/tool-icons.css';
import '@/app/groups/hub.css';

export const dynamic = 'force-dynamic';
// Drawing a group's picture, from the card on the group's tile, can take a minute.
export const maxDuration = 120;

const STEPS: Record<StepKey, { label: string; to: (base: string) => string }> = {
  claim: { label: 'Claim', to: () => '/organizers/claim' }, members: { label: 'Members', to: base => `${base}/add` }, money: { label: 'Money', to: base => `${base}/money` },
  tools: { label: 'Tools', to: base => `${base}/tools#headache` }, live: { label: 'Go live', to: base => `${base}/add` },
};
const have = (count: number) => count === 1 ? 'has' : 'have';

/** A thing that needs the organizer, in words: what it is, one line under it, and the pill that leads to where it is done. */
function said(need: Need, base: string): { title: string; sub: string; act: string; href: string; go?: true } {
  switch (need.kind) {
    case 'confirm': return { title: need.count === 1 ? `${need.name} says it is sent` : `${need.name} and ${need.count - 1} more say it is sent`, sub: `Venmo, ${need.amount}`, act: 'Confirm', href: `${base}/money`, go: true };
    case 'remind': return { title: `${need.count} ${have(need.count)} not paid`, sub: need.askedDaysAgo === null ? 'Not asked yet' : `Last asked ${need.askedDaysAgo} days ago`, act: 'See who', href: `${base}/money` };
    case 'join': return { title: `${need.count} asking to join`, sub: 'Waiting for your yes or no', act: 'Review', href: `${base}/add` };
    case 'short': return { title: `${need.day} has ${need.going} of ${need.of}`, sub: `${need.title} · ${need.of - need.going} short`, act: 'Open', href: `${base}/team?tab=plans` };
    case 'ask': return { title: need.question, sub: `${need.answered} of ${need.expected} answered · closes soon`, act: 'Open', href: need.path };
  }
}

/**
 * A group's Home (openspec organizer-home): the one page its owners and organizers open. Four numbers, what needs
 * them, what members want, the week's note and the announcement form, with the setup steps on top until they are
 * done or hidden. A member is told it is not theirs and shown nothing about the group.
 */
export default async function HomePage({ params, searchParams }: { params: Promise<GroupRoute>; searchParams?: Promise<{ tab?: string | string[] }> }) {
  const principal = await getPortalPrincipal(), route = await params, base = groupPath(route.namespace, route.slug);
  // Two tabs: the week (what needs the organizer) and where the members go (public/demo/mockups-organizer-optics.html, A).
  const going = (await searchParams)?.tab === 'go';
  if (!principal) return <section className="lt-editor"><h1>Home unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/home`)}`}>Sign in</Link></section>;
  const opened = await openGroup(principal, route, async scope => {
    const go = going ? await membersGo(db(), principal, scope).catch(logged('groups/[namespace]/home: membersGo', null)) : null;
    // The dues are read once for the numbers and for what needs the organizer. Every read checks the person's access itself, so they all start together.
    const dues = duesNow(db(), principal, scope);
    const [numbers, needs, wants, steps, tile, money, pro, open, key, after1, totals, official] = await Promise.all([homeNumbers(db(), principal, scope, dues), needsYou(db(), principal, scope, dues), membersWant(db(), principal, scope), setupSteps(db(), principal, scope),
      groupTile(db(), principal, scope), duesReady(db()), proFor(db(), principal, scope).catch(logged('groups/[namespace]/home: proFor', null)),
      // The organizer hub (openspec organizer-hub). Null until its migration has run, and then Home is as it was.
      openNow(db(), principal, scope).catch(logged('groups/[namespace]/home: openNow', null)), keyTool(db(), principal, scope).catch(logged('groups/[namespace]/home: keyTool', null)), nextJob(db(), principal, scope).catch(logged('groups/[namespace]/home: nextJob', null)),
      // Conditions members share, only where three or more share one (openspec member-control D5).
      conditionTotals(db(), principal, scope).catch(logged('groups/[namespace]/home: conditionTotals', null)), isOfficial(db(), scope).catch(logged('groups/[namespace]/home: isOfficial', false))]);
    if (!numbers || !needs || !wants || !steps) return null;
    // The face beside a payment to confirm is the animal that person picked on the campus screen, or the one their id gives them, as on Money.
    const ids = needs.flatMap(need => need.kind === 'confirm' ? [need.personId] : []);
    const picks = await pickedFaces(db(), ids).catch(logged('groups/[namespace]/home: pickedFaces', new Map<string, number>()));
    const made = await customFaces(db(), [...picks].filter(([, pick]) => pick === CUSTOM).map(([id]) => id)).catch(logged('groups/[namespace]/home: customFaces', new Map<string, { token: string | null }>()));
    // No note yet this week, and the operator's switch on: the model writes it once the page is sent, for the next visit.
    if (pro && !pro.note && noteModelOn()) after(() => writeWeekNote(db(), principal, scope, { numbers, needs, wants }, gatewayNote).catch(logged('groups/[namespace]/home: writeWeekNote', false)));
    return { numbers, needs, wants, steps, tile, money, picks, made, pro, go, open, key, next: after1, shared: totals ?? [], official };
  }).catch(logged('groups/[namespace]/home: openGroup', null));
  if (!opened) return <section className="lt-editor"><h1>Group unavailable</h1><p role="alert">This private group is unavailable or your access changed.</p></section>;
  const { group, scope, data } = opened;
  if (!data) return <><section className="lt-editor"><h1>Home</h1><p role="alert">Home is for this group&apos;s owners and organizers.</p></section><p><Link href={`${base}/team`}>Back to the group</Link></p></>;
  const { numbers, wants, steps, tile, money, picks, made, pro, go, open, key, next: offered, shared, official } = data, { next, members, dues, weeks } = numbers;
  // With Open now on the page, an ask is shown there and not again under Needs you (design D2).
  const needs = open ? data.needs.filter(need => need.kind !== 'ask') : data.needs;
  const hub = open && key;
  const faceOf = (id: string) => { const pick = picks.get(id), own = made.get(id)?.token; return pick === CUSTOM && own ? customFace(own) : animal(pick === undefined || pick < 0 ? animalOf(id) : pick); };
  const note = weekNote({ numbers, needs, wants });
  return <div className="gt gt-people gh">
    <RememberHome address={base} />
    {group.trail.length > 1 && <Crumbs trail={group.trail} here="Home" />}
    <SuiteHead official={official} group={group} base={base} here="home" manager money={money} tile={tile} />
    <nav className="gt-bar" aria-label="Home sections"><Link href={`${base}/home`} scroll={false} aria-current={going ? undefined : 'page'}>This week</Link><Link href={`${base}/home?tab=go`} scroll={false} aria-current={going ? 'page' : undefined}>Where members go</Link></nav>
    {going ? <MembersGoView go={go} /> : <>
    {steps.some(step => !step.done) && <SetupSteps id={scope.loopId} steps={steps.map(step => ({ key: step.key, label: STEPS[step.key].label, href: STEPS[step.key].to(base), done: step.done }))} />}
    <div className="gs-nums">
      <section className="gh-num" data-lead aria-label="Next event">{next
        ? <><b className="gs-big">{next.going}</b><span>going {next.day}</span><small>{next.title} · {next.time}</small></>
        : <><b className="gs-big">None</b><span>No event planned</span><small>Plan one from Team</small></>}</section>
      <section className="gh-num" aria-label="Members"><b className="gs-big">{members.count}</b><span>{members.count === 1 ? 'member' : 'members'}</span><small>{members.joined ? `${members.joined} new this month` : 'None new this month'}</small></section>
      {dues && <section className="gh-num" aria-label="Dues"><b className="gs-big">{dues.total}</b><span>dues in</span><small>{dues.paid} of {dues.of} paid</small></section>}
      <section className="gh-num" aria-label="Weeks running"><b className="gs-big">{weeks.running}</b><span>{weeks.running === 1 ? 'week running' : 'weeks running'}</span><small>{weeks.lastWeek ? `${weeks.cameBack} came back last week` : 'No meeting last week'}</small></section>
    </div>
    {hub && <OpenNow open={open} base={base} keyJob={key.job.key} />}
    {hub && offered && <p className="hub-next"><span><b>{offered.question}</b> is settled. Next: {offered.line}.</span>{listed(offered.job).href
      ? <Link className="hub-mini" href={listed(offered.job).href!(base)}>Start</Link> : <span className="hub-mini" data-is="soon">Coming soon</span>}</p>}
    <div className="gs-grid" data-cols="3">
      <section className="lp-mb-card" aria-labelledby="needs-title"><h2 id="needs-title">Needs you</h2>
        {needs.length ? <div>{needs.map(need => { const line = said(need, base);
          return <div className="lp-mb-mini" key={need.kind}>{need.kind === 'confirm' && /* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */
            <img className="lp-mb-av pet" src={faceOf(need.personId)} alt="" />}<div><b>{line.title}</b><span>{line.sub}</span></div>
            <Link className={line.go ? 'lp-mb-go' : 'lp-mb-quiet'} href={line.href}>{line.act}</Link></div>; })}</div>
          : <p className="lp-mb-note">Nothing needs you.</p>}
      </section>
      <section className="lp-mb-card" aria-labelledby="wants-title"><h2 id="wants-title">What members want</h2>
        {wants.length ? <div>{wants.map(want => <div className="lp-mb-mini" key={want.title}><div><b>{want.title}</b><span>{want.count === 1 ? '1 wants it' : `${want.count} want it`}</span></div>
          <Link className="lp-mb-quiet gh-plan" href={`${base}/team?tab=plans&name=${encodeURIComponent(want.title)}#new-event`} aria-label={`Plan it: ${want.title}`}>Plan it</Link></div>)}</div>
          : <p className="lp-mb-note">Nothing yet. Ideas members propose, and what three or more of them keep in Loopd, show here.</p>}
        {shared.length > 0 && <div className="gh-shared">{shared.map(total => <div className="lp-mb-mini" key={total.line}><div><b>{total.people} people</b><span>{total.line}</span></div></div>)}</div>}
      </section>
      <section className="lp-mb-card" aria-labelledby="note-title"><h2 id="note-title">This week&apos;s note</h2>
        <p className="gh-note">{pro?.note ?? note.join(' ')}</p>
        {pro ? <ProLine scope={scope} pro={pro.pro} asked={pro.asked} written={pro.note !== null} action={getPro} /> : <p className="lp-mb-note">Written from your group&apos;s numbers.</p>}
      </section>
    </div>
    {hub && <HubTools base={base} keyJob={key.job.key} chosen={key.headache !== null} />}
    <div className="gs-grid">
      <section className="lp-mb-card gs-wide" aria-labelledby="announce-title"><h2 id="announce-title">Announce</h2>
        <ActionForm action={announceToTeam} label="Post announcement"><input type="hidden" name="orgId" value={scope.orgId} /><input type="hidden" name="loopId" value={scope.loopId} />
          <label>Announcement (at most 600 characters)<textarea name="text" required maxLength={600} /></label>
          {sendingOn() ? <><label className="lt-check"><input type="checkbox" name="send" value="true" />Send to members</label><p>Ticked, it also goes to each member the way they chose, and to nobody who chose not to be messaged.</p></> : <p>It appears in the brief and in what is new. No message is sent to anyone.</p>}
        </ActionForm>
      </section>
    </div>
    </>}
  </div>;
}

/** Open now (openspec organizer-hub, design D2, D3): every open ask as a ticket, its progress and its one bottleneck. Counts only. */
function OpenNow({ open, base, keyJob }: { open: OpenAsk[]; base: string; keyJob: JobKey }) {
  const start = listed(keyJob);
  return <section className="hub-block" aria-labelledby="open-title"><h2 className="hub-lab" id="open-title"><span>Open now <i>{open.length}</i></span></h2>
    {open.length ? <div className="hub-asks">{open.map(ask => <Link className="hub-tk" data-is={ask.bottleneck.kind} href={ask.path} key={ask.number}>
        <div className="hub-face"><span className="hub-kind">Closes {ask.closes}</span><b>{ask.question}</b>
          <span className="hub-n"><strong>{ask.count}</strong>of {ask.of}</span><span className="hub-meter"><i style={{ width: `${ask.of ? Math.min(100, Math.round(ask.count / ask.of * 100)) : 0}%` }} /></span></div>
        <span className="hub-stub">{ask.bottleneck.line}</span></Link>)}</div>
      : <p className="hub-empty"><span>Nothing is open. Start with your key tool.</span><Link className="hub-mini" href={start.href!(base)}>{start.name}</Link></p>}
  </section>;
}

/** The key tool, pinned large and changeable with one pill, then two more jobs and the way to all of them (design D5). */
function HubTools({ base, keyJob, chosen }: { base: string; keyJob: JobKey; chosen: boolean }) {
  const pinned = listed(keyJob), more = CATALOGUE.filter(entry => entry.key !== keyJob && entry.section === 'answers').slice(0, 2);
  return <section className="hub-block" aria-labelledby="tools-title"><h2 className="hub-lab" id="tools-title"><span>Tools</span></h2>
    <div className="hub-tools" data-row>
      <article className="hub-tl" data-key aria-label={pinned.name}><span className="hub-badge">Your key tool</span><ToolIcon tool={pinned.picture} size="key" />
        <h3>{pinned.name}</h3><p>{pinned.line}</p>
        <div className="hub-acts"><Link className="hub-start" href={pinned.href!(base)}>Start<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg></Link>
          <Link className="hub-change" href={`${base}/tools#headache`}>{chosen ? 'Change key tool' : 'Choose your key tool'}</Link></div></article>
      {more.map(entry => entry.href
        ? <Link className="hub-tl" href={entry.href(base)} key={entry.key}><ToolIcon tool={entry.picture} /><h3>{entry.name}</h3><p>{entry.line}</p></Link>
        : <article className="hub-tl" data-soon key={entry.key} aria-label={`${entry.name}, coming soon`}><span className="hub-badge" data-quiet>Soon</span><ToolIcon tool={entry.picture} /><h3>{entry.name}</h3><p>{entry.line}</p></article>)}
    </div>
    <p className="hub-more"><Link className="hub-change" href={`${base}/tools`}>All tools</Link></p>
  </section>;
}
