import { notFound, redirect } from 'next/navigation';
import { siteBar } from '@/app/c/site-bar';
import { WaitButton } from '@/components/campus/wait-button';
import { listCampuses } from '@/lib/campus/listings';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { dayLabel, timeLabel } from '@/lib/campus/time';
import { db } from '@/lib/db';
import { BOROUGHS, findReady, findSources, KINDS, READABLE, TIERS } from '@/lib/find/sources';
import { CITIES } from '@/lib/find/cities';
import { addSourceAction, readSourceAction, setSourceOnAction } from './actions';

export const dynamic = 'force-dynamic';
const TZ = CITIES['new-york'].tz;

/** Running Loopd Find by hand (openspec loopd-find, design D12). Anyone who is not the admin is told it does not exist. */
export default async function FindAdminPage({ searchParams }: { searchParams: Promise<{ said?: string }> }) {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/find/admin'));
  if (!viewer.admin) notFound();
  const [{ said }, campuses, ready] = await Promise.all([searchParams, listCampuses(db()), findReady(db())]);
  const campus = viewer.campus ?? campuses[0];
  if (!campus) notFound();
  const [sources, { bar, foot }] = await Promise.all([ready ? findSources(db()) : [], siteBar({ campus, viewer, back: '/find/admin' })]);
  const now = new Date(), names = new Map(campuses.map(each => [each.slug, each.name]));
  const upcoming = sources.filter(each => each.on).reduce((sum, each) => sum + each.upcoming, 0);

  return <div className="cs">
    {bar}
    <main className="cs-adm">
      <aside className="cs-adm-rail">
        <nav aria-label="Sections"><a href="/find/admin" aria-current="page">Sources<small>{sources.length}</small></a></nav>
        <p>Only you see this page.</p>
      </aside>
      <div className="cs-adm-main">
        {said && <p className="cs-adm-said" role="status">{said}</p>}
        {!ready ? <p className="cs-adm-said" role="status">Sources need the migration 20261229100000_find_sources.sql. Run it, then come back.</p> : <section>
          <div className="cs-adm-top"><h1>{upcoming === 1 ? '1 event to come' : `${upcoming} events to come`}</h1>
            <details><summary>Add source</summary><form action={addSourceAction} className="cs-adm-form">
              <label>Name <small>shown on its events</small><input name="name" required maxLength={80} placeholder="LES Ecology Center" /></label>
              <label>Address <small>the published feed itself; leave empty for Luma</small><input name="url" type="text" inputMode="url" placeholder="https://" /></label>
              <label>What its site allows <small>leave empty for Luma</small><input name="terms" maxLength={1000} placeholder="A calendar file it offers to subscribe to" /></label>
              <div className="three">
                <label>Format<select name="kind">{READABLE.map(kind => <option key={kind} value={kind}>{KINDS[kind]}</option>)}</select></label>
                <label>City<select name="city">{Object.entries(CITIES).map(([id, each]) => <option key={id} value={id}>{each.name}</option>)}</select></label>
                <label>Who it is for<select name="audience"><option value="public">Everyone</option>{campuses.map(each => <option key={each.id} value={each.slug}>{each.name}</option>)}</select></label>
              </div>
              <div className="three">
                <label>Size<select name="tier" defaultValue="organization">{Object.entries(TIERS).map(([tier, label]) => <option key={tier} value={tier}>{label}</option>)}</select></label>
                <label>Home borough <small>New York only</small><select name="borough">{BOROUGHS.map(each => <option key={each}>{each}</option>)}</select></label>
              </div>
              <WaitButton word="Adding" className="cs-btn sm go">Add source</WaitButton></form></details></div>
          <ul className="cs-adm-rows">{sources.map(source => <li key={source.id} className={source.on ? '' : 'off'}><div><b>{source.name}</b>
              <span>{[CITIES[source.city].name, source.audience === 'public' ? 'Everyone' : names.get(source.audience) ?? source.audience, TIERS[source.tier], source.borough].filter(Boolean).join(' · ')}</span>
              <span className={source.lastOk === false ? 'warn' : ''}>{source.lastReadAt ? `${source.lastResult} · ${dayLabel(TZ, source.lastReadAt, now)}, ${timeLabel(TZ, source.lastReadAt)}` : 'Not read yet'}</span>
              <span>{source.terms}</span></div>
            <span style={{ flex: 'none' }}>{source.upcoming} to come, {source.pictures} with a picture</span>
            <form action={readSourceAction}><input type="hidden" name="source" value={source.id} /><WaitButton word="Reading" className="b">Read now</WaitButton></form>
            <form action={setSourceOnAction}><input type="hidden" name="source" value={source.id} /><input type="hidden" name="on" value={String(!source.on)} /><button className={`cs-adm-sw ${source.on ? 'on' : ''}`} aria-pressed={source.on} aria-label={`${source.name} is on`} /></form></li>)}
            {!sources.length && <li className="off"><span>No sources yet.</span></li>}</ul>
        </section>}
      </div>
    </main>
    {foot}
  </div>;
}
