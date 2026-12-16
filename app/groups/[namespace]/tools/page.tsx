import Link from 'next/link';
import { db } from '@/lib/db';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { groupTile } from '@/lib/emba/group-picture';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { feedAddress } from '@/lib/emba/team-calendar';
import { duesReady, runsGroup } from '@/lib/tools/core';
import { PANELS, shelfFacts, tiles, type ToolKey } from '@/lib/tools/shelf';
import { sheetAddress, sheetFormula } from '@/lib/tools/sheet';
import { eventMessage, inviteLink, inviteMessage, nextEvent } from '@/lib/tools/whatsapp';
import { Crumbs } from '@/app/groups/group-nav';
import { SuiteHead } from '@/app/groups/suite-nav';
import { isOfficial } from '@/lib/clubs/official';
import { checkRoster, confirmRoster, connectDiscordChannel, disconnectDiscordChannel, makeInvite, makeSheet, stopSheet } from '@/app/groups/tools-actions';
import { newCalendarAddress } from '@/app/groups/trip-actions';
import { CalendarPanel, CampusGroupsPanel, DiscordPanel, SheetPanel, WhatsAppPanel } from './tool-panels';
import { logged } from '@/lib/errors/logged';
import { hubOn, keyTool } from '@/lib/home/hub';
import { CATALOGUE, HEADACHES, SECTIONS, type JobKey } from '@/lib/tools/jobs';
import { ToolIcon } from '@/components/tools/tool-icon';
import { ActionForm } from '@/components/emba/portal-forms';
import { setHeadache } from '@/app/groups/hub-actions';
import '@/app/groups/tools.css';
import '@/app/groups/tool-icons.css';
import '@/app/groups/hub.css';

export const dynamic = 'force-dynamic';
// Adding a pasted roster asks the sign-in provider about each address in turn.
export const maxDuration = 120;
const unavailable = <section className="lt-editor"><h1>Tools unavailable</h1><p role="alert">This page is for the group&apos;s owners and organizers.</p></section>;

/**
 * The shelf of tools a group works with (openspec group-tools-shelf; public/demo/mockups-group-suite.html, part 4).
 * For owners and organizers. Each tile is a name, one line of what the tool does today and one pill; a tool that is
 * set up here opens its panel under the shelf, one at a time, named by `?tool=`.
 */
export default async function ToolsPage({ params, searchParams }: { params: Promise<GroupRoute>; searchParams?: Promise<{ tool?: string | string[] }> }) {
  const principal = await getPortalPrincipal();
  const route = await params, base = groupPath(route.namespace, route.slug), asked = (await searchParams)?.tool;
  if (!principal) return <section className="lt-editor"><h1>Tools unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/tools`)}`}>Sign in</Link></section>;
  const opened = await openGroup(principal, route, async scope => {
    // Refused to anyone who does not run the group, and so is this page.
    await runsGroup(db(), principal, scope);
    const [facts, money, tile, feed, sheet, link, next] = await Promise.all([shelfFacts(db(), scope), duesReady(db()), groupTile(db(), principal, scope),
      feedAddress(db(), principal, scope).catch(logged('groups/[namespace]/tools: feedAddress', null)), sheetAddress(db(), scope), inviteLink(db(), scope), nextEvent(db(), scope)]);
    const key = await hubOn(db()) ? await keyTool(db(), principal, scope) : null;
    return { facts, money, tile, feed, sheet, link, next, key };
  }).catch(logged('groups/[namespace]/tools: openGroup', null));
  if (!opened) return unavailable;
  const { group, scope, data: { facts, money, tile, feed, sheet, link, next, key } } = opened;
  const shelf = tiles(facts, base);
  // A panel opens only for a tool that is on the shelf and can be set up here: not one that is still coming.
  const open = shelf.find(item => item.key === asked && PANELS.includes(item.key) && item.pill.href !== null)?.key as ToolKey | undefined;
  return <div className="gt gt-people">
    {group.trail.length > 1 && <Crumbs trail={group.trail} here="Tools" />}
    <SuiteHead official={await isOfficial(db(), scope).catch(logged('groups/[namespace]/tools: isOfficial', false))} group={group} base={base} here="tools" manager money={money} tile={tile} />
    {key && <Jobs base={base} scope={scope} keyJob={key.job.key} headache={key.headache} />}
    <section className="tl-shelf" aria-label="Tools">
      {shelf.map(item => <article className="tl-tile" key={item.key} data-tool={item.key} data-open={item.key === open || undefined} aria-label={item.name}>
        <div className="tl-top"><span className="tl-logo" aria-hidden="true">{item.letter}</span><h2>{item.name}</h2></div>
        <p>{item.line}</p>
        {item.pill.href ? <Link className="tl-pill" data-is={item.pill.is} href={item.pill.href} aria-label={`${item.name}: ${item.pill.label}`} aria-current={item.key === open ? 'true' : undefined}>{item.pill.label}</Link>
          : <span className="gs-pill" data-is="soon">{item.pill.label}</span>}
      </article>)}
    </section>
    {open && <section className="lp-mb-card tl-panel" id="tool" aria-labelledby="tool-title">
      <h2 className="tl-tab" id="tool-title">{shelf.find(item => item.key === open)!.name}</h2>
      {open === 'discord' && <DiscordPanel scope={scope} state={facts.discord} actions={{ connect: connectDiscordChannel, disconnect: disconnectDiscordChannel }} />}
      {open === 'sheet' && <SheetPanel scope={scope} formula={sheet && sheetFormula(sheet)} actions={{ make: makeSheet, stop: stopSheet }} />}
      {open === 'whatsapp' && <WhatsAppPanel scope={scope} link={link.state} invite={link.state === 'ready' ? inviteMessage(group.orgName, link.link) : null} event={next && eventMessage({ group: group.orgName, ...next })} actions={{ makeInvite }} />}
      {open === 'calendar' && <CalendarPanel scope={scope} address={feed} actions={{ make: newCalendarAddress }} />}
      {open === 'campusgroups' && <CampusGroupsPanel scope={scope} on={facts.campusGroups} actions={{ check: checkRoster, confirm: confirmRoster }} />}
    </section>}
  </div>;
}

/**
 * The jobs row above the connector tiles (openspec organizer-hub, D1, D5): the headache question that pins the key
 * tool, then every job by section. A job not built yet is shown as Soon and is not pressable.
 */
function Jobs({ base, scope, keyJob, headache }: { base: string; scope: { orgId: string; loopId: string }; keyJob: JobKey; headache: string | null }) {
  return <div className="hub">
    <section className="hub-block hub-ask" id="headache" aria-labelledby="headache-title"><h2 className="hub-lab" id="headache-title"><span>Your key tool</span></h2>
      <ActionForm action={setHeadache} label={headache ? 'Change key tool' : 'Pin it on Home'}><input type="hidden" name="orgId" value={scope.orgId} /><input type="hidden" name="loopId" value={scope.loopId} /><input type="hidden" name="back" value={base} />
        <fieldset className="hub-pick"><legend>What is your biggest headache?</legend>
          {HEADACHES.map(each => <label key={each.key}><input type="radio" name="headache" value={each.key} required defaultChecked={each.key === headache} />{each.label}</label>)}</fieldset>
      </ActionForm></section>
    {(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).map(section => <section className="hub-block" key={section} aria-labelledby={`jobs-${section}`}>
      <h2 className="hub-lab" id={`jobs-${section}`}><span>{SECTIONS[section]}</span></h2>
      <div className="hub-tools">{CATALOGUE.filter(entry => entry.section === section).map(entry => entry.href
        ? <Link className="hub-tl" href={entry.href(base)} key={entry.key}>{entry.key === keyJob && <span className="hub-badge">Your key tool</span>}<ToolIcon tool={entry.picture} /><h3>{entry.name}</h3><p>{entry.line}</p></Link>
        : <article className="hub-tl" data-soon key={entry.key} aria-label={`${entry.name}, coming soon`}><span className="hub-badge" data-quiet>Soon</span><ToolIcon tool={entry.picture} /><h3>{entry.name}</h3><p>{entry.line}</p></article>)}</div>
    </section>)}
  </div>;
}
