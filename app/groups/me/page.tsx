import Link from 'next/link';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { listGrants } from '@/lib/emba/consent';
import { assistantName } from '@/lib/emba/team-text';
import { ActionForm } from '@/components/emba/portal-forms';
import { myInformation, type Look } from '@/lib/people/my-information';
import { logged } from '@/lib/errors/logged';
import { disconnectAssistant } from '../connection-actions';
import { Delete, Download, GrantSwitch } from './controls';
import './me.css';

export const dynamic = 'force-dynamic';

// My information (openspec member-control): everything Loopd holds about the signed-in person, by where it came from;
// which group sees what; assistants and standing conditions; who looked; download and delete. Only they see it.
// Layout and words follow public/demo/mockups-member-control.html (approved 2026-12-17); the look is provisional.

const TABS = [['all', 'Everything'], ['groups', 'Groups'], ['assistants', 'Assistants'], ['looked', 'Who looked'], ['data', 'Download, delete']] as const;
type Tab = typeof TABS[number][0];
const day = (at: string) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const WHAT: Record<Look['kind'], string> = { profile: 'Opened your profile', roster_export: 'Exported the roster', sheet: 'Sent the roster to a sheet' };
const ROLE = { owner: 'Owner', organizer: 'Organizer' } as const;
const FIELDS = [['photo', 'Picture'], ['phone', 'Phone'], ['linkedin', 'LinkedIn']] as const;

export default async function MyInformationPage({ searchParams }: { searchParams?: Promise<{ tab?: string }> }) {
  const principal = await getPortalPrincipal();
  if (!principal) return <section className="lt-editor"><h1>My information</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent('/groups/me')}`}>Sign in</Link></section>;
  const asked = (await searchParams)?.tab, tab: Tab = TABS.some(([key]) => key === asked) ? asked as Tab : 'all';
  const [me, grants] = await Promise.all([myInformation(db(), principal).catch(logged('groups/me: myInformation', null)),
    tab === 'assistants' ? listGrants(db(), principal).catch(logged('groups/me: listGrants', null)) : null]);
  if (!me) return <section className="lt-editor"><h1>My information</h1><p role="alert">It could not be read just now. Reload to try again.</p></section>;
  const { given, listed, did, groups, standing, looks } = me;
  return <div className="mi">
    <header className="mi-head"><div><h1>My information</h1><p>Only you see this page</p></div>
      <nav aria-label="My information">{TABS.map(([key, label]) => <Link key={key} href={`/groups/me?tab=${key}`} aria-current={key === tab ? 'page' : undefined}>{label}</Link>)}</nav></header>

    {tab === 'all' && <>
      <div className="mi-lede"><h2>Everything Loopd holds about you</h2><p>Grouped by where it came from. Groups see only what you let them, and what your class list already shows your class.</p></div>
      <div className="mi-src">
        <section className="mi-card"><span className="mi-chip green">You gave</span>
          <dl className="mi-facts">
            <div><dt>Name</dt><dd>{given.name}</dd></div>
            <div><dt>Email</dt><dd>{given.email ?? 'Not known'}</dd></div>
            <div><dt>Picture</dt><dd>{given.picked ? 'The animal you picked' : 'The animal Loopd gave you'}</dd></div>
            <div><dt>Phone</dt><dd>{given.phone ?? 'Not given'}</dd></div>
            <div><dt>LinkedIn</dt><dd>{given.linkedin?.replace(/^https:\/\/www\./, '') ?? 'Not given'}</dd></div>
            <div><dt>Standing conditions</dt><dd>{standing.length}, only you see them</dd></div>
            <div><dt>Answers to asks</dt><dd>{did.answers}</dd></div>
          </dl></section>
        <section className="mi-card"><span className="mi-chip teal">Your class list</span>
          {listed.length ? listed.map(entry => <div key={entry.source}><p className="mi-source"><b>{entry.source}</b> Published by the school. Public inside its community.</p>
            <dl className="mi-facts">{([['Name on the list', entry.name], ['Employer', entry.employer], ['Title', entry.title], ['Location', entry.location]] as const).filter(([, value]) => value).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></div>)
            : <p className="mi-note">You are on no class list Loopd holds.</p>}
          <p className="mi-note">Something wrong? Tell us and we correct it. The school&apos;s listing itself stays, even if you leave Loopd.</p></section>
        <section className="mi-card"><span className="mi-chip plum">From what you did</span>
          <dl className="mi-stats">
            <div><dt>{did.groups}</dt><dd><b>Groups</b>Each sees only itself</dd></div>
            <div><dt>{did.checkIns}</dt><dd><b>Check-ins</b>Plans you checked in at</dd></div>
            <div><dt>{did.wentWith}</dt><dd><b>People you went with</b>From plans you both went to</dd></div>
            <div><dt>{did.assistants}</dt><dd><b>Assistants connected</b>Each removable</dd></div>
          </dl></section>
      </div>
      {looks[0] && <p className="mi-bar"><span><b>Who looked:</b> {looks[0].group} · {ROLE[looks[0].role].toLowerCase()} · {WHAT[looks[0].kind].toLowerCase()} on {day(looks[0].at)}.</span><Link className="mi-pill ghost" href="/groups/me?tab=looked">Who looked</Link></p>}
    </>}

    {tab === 'groups' && <>
      <div className="mi-lede"><h2>Which group sees what</h2><p>Turn a field off and that group stops seeing it at once. A group never sees your other groups.</p></div>
      {groups.length ? <section className="mi-card mi-grid" style={{ ['--groups' as string]: groups.length }}>
        <div className="mi-gr mi-gh"><span />{groups.map(group => <div key={group.loopId}><b>{group.name}</b><small>{group.community ? listedName(group.community, listed) : 'No class list'}</small></div>)}</div>
        <div className="mi-gr"><span><b>Name</b><small>{given.name}</small></span>{groups.map(group => <span key={group.loopId} className="mi-lock">Needed</span>)}</div>
        <div className="mi-gr"><span><b>Email</b><small>{given.email ?? ''}</small></span>{groups.map(group => <span key={group.loopId} className="mi-lock">Needed</span>)}</div>
        {FIELDS.map(([field, label]) => <div className="mi-gr" key={field}><span><b>{label}</b><small>{field === 'photo' ? 'Your animal' : field === 'phone' ? given.phone ?? 'Not given' : given.linkedin?.replace(/^https:\/\/www\./, '') ?? 'Not given'}</small></span>
          {groups.map(group => <GrantSwitch key={group.loopId} orgId={group.orgId} loopId={group.loopId} field={field} on={group.granted.includes(field)} label={`${label} for ${group.name}`} />)}</div>)}
        {listed.length > 0 && <div className="mi-gr"><span><b>Employer, title, cohort</b><small>From your class list</small></span>
          {groups.map(group => listed.some(entry => entry.cohort === group.community) ? <span key={group.loopId} className="mi-lock dir">Class list</span>
            : <GrantSwitch key={group.loopId} orgId={group.orgId} loopId={group.loopId} field="directory" on={group.granted.includes('directory')} label={`Class list for ${group.name}`} />)}</div>}
      </section> : <p className="mi-note">You are in no group yet.</p>}
    </>}

    {tab === 'assistants' && <>
      <div className="mi-lede"><h2>Assistants and conditions</h2><p>What each assistant may do for you, and the conditions you keep for every ask.</p></div>
      <div className="mi-two">
        <section className="mi-card"><span className="mi-chip">Assistants</span>
          {grants ? assistants(grants.leases).map(([clientId, actions]) => <div className="mi-ast" key={clientId}><div><b>{assistantName(clientId)}</b><div className="mi-may">{actions.map(action => <span key={action}>{action}</span>)}</div></div>
            <ActionForm action={disconnectAssistant} label="Remove"><input type="hidden" name="clientId" value={clientId} /></ActionForm></div>) : null}
          {grants && !assistants(grants.leases).length && <p className="mi-note">No assistant is connected. <Link href="/groups/connections">Connect one</Link></p>}</section>
        <section className="mi-card"><span className="mi-chip plum">Standing conditions</span>
          {standing.length ? standing.map((said, index) => <p className="mi-cond" key={index}><q>{said.words ?? 'Words erased'}</q><small>Said {day(said.at)}</small></p>) : <p className="mi-note">None yet. Say one when you answer an ask.</p>}
          <p className="mi-only"><b>Only you see these words.</b> A group sees a count, and only once 3 or more members share it: “3 people need at least 5”. The words you type for one ask are deleted 90 days after it closes.</p></section>
      </div>
    </>}

    {tab === 'looked' && <>
      <div className="mi-lede"><h2>Who looked</h2><p>Each time someone running a group opens your profile or exports a roster with you in it. You see the group and their role; nobody&apos;s name.</p></div>
      {looks.length ? <section className="mi-card mi-looks">{looks.map((look, index) => <div className="mi-lk" key={index}><span><b>{look.group}</b><small>{ROLE[look.role]}</small></span><span className={`mi-what ${look.kind}`}>{WHAT[look.kind]}</span><time dateTime={look.at}>{day(look.at)}</time></div>)}</section>
        : <p className="mi-note">Nobody has, in the last 12 months.</p>}
    </>}

    {tab === 'data' && <>
      <div className="mi-lede"><h2>Download or delete</h2><p>A copy of everything is yours to keep. Other people&apos;s details are not in it.</p></div>
      <div className="mi-two">
        <section className="mi-card"><span className="mi-chip green">Download</span><h3>Everything, in one file.</h3>
          <p className="mi-note">Your details, your class list entry, your groups and what each may see, your answers and conditions, your check-ins and who looked. People you went with appear as a count, never by name.</p>
          <Download /><p className="mi-note">You sign in again first.</p></section>
        <section className="mi-card mi-del"><span className="mi-chip">Delete</span><h3>Leave Loopd, with 30 days to change your mind.</h3>
          <div className="mi-tl"><div><b>At once</b><p>Hidden from all {groups.length} groups</p><p>Every assistant disconnected</p><p>Signed out on every device</p></div>
            <div><b>After 30 days</b><p>Your details and words are erased</p><p>Groups keep counts like “12 went”</p><p>The class list keeps its own entry, linked to nothing</p></div></div>
          <Delete /><p className="mi-note">Signing in before the 30 days are up keeps your account. Both ask you to sign in again first.</p></section>
      </div>
    </>}
  </div>;
}

/** The assistants with a live grant, each once, with everything it may do across your groups. */
function assistants(leases: Record<string, unknown>[]): [string, string[]][] {
  const by = new Map<string, Set<string>>();
  for (const lease of leases) if (!lease.revoked_at && new Date(lease.expires_at as string) > new Date()) for (const action of lease.actions as string[]) (by.get(lease.client_id as string) ?? by.set(lease.client_id as string, new Set()).get(lease.client_id as string)!).add(action);
  return [...by].map(([clientId, actions]) => [clientId, [...actions].sort()]);
}
const listedName = (community: string, listed: { cohort: string | null; source: string }[]) => listed.find(entry => entry.cohort === community)?.source ?? 'Has a class list';
