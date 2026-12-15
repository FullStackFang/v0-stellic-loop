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
import '@/app/groups/tools.css';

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
    return { facts, money, tile, feed, sheet, link, next };
  }).catch(logged('groups/[namespace]/tools: openGroup', null));
  if (!opened) return unavailable;
  const { group, scope, data: { facts, money, tile, feed, sheet, link, next } } = opened;
  const shelf = tiles(facts, base);
  // A panel opens only for a tool that is on the shelf and can be set up here: not one that is still coming.
  const open = shelf.find(item => item.key === asked && PANELS.includes(item.key) && item.pill.href !== null)?.key as ToolKey | undefined;
  return <div className="gt gt-people">
    {group.trail.length > 1 && <Crumbs trail={group.trail} here="Tools" />}
    <SuiteHead official={await isOfficial(db(), scope).catch(logged('groups/[namespace]/tools: isOfficial', false))} group={group} base={base} here="tools" manager money={money} tile={tile} />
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
