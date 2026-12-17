import Link from 'next/link';
import { db } from '@/lib/db';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { CUSTOM, animal, animalOf, customFace } from '@/lib/campus/animals';
import { customFaces } from '@/lib/campus/custom-face';
import { pickedFaces } from '@/lib/campus/people';
import { runsAs, visibleFields } from '@/lib/people/grants';
import { recordViews } from '@/lib/people/my-information';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';

// A member as the owners and organizers of a group see them (openspec member-control): name and email, what the member
// granted this group, and their class-list facts when the group is in that list's community. Nothing about their
// other groups. Opening it writes a line the member sees on My information, with this group and the viewer's role.
// The look is provisional; the content follows public/demo/mockups-member-control.html, screen 7.

type Route = GroupRoute & { personId: string };
export default async function MemberPage({ params }: { params: Promise<Route> }) {
  const route = await params, base = groupPath(route.namespace, route.slug);
  const principal = await getPortalPrincipal();
  if (!principal) return <section className="lt-editor"><h1>Member unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/people/${route.personId}`)}`}>Sign in</Link></section>;
  const opened = /^[0-9a-f-]{36}$/i.test(route.personId) && route.personId !== principal.personId ? await openGroup(principal, route, async scope => {
    const role = await runsAs(db(), principal.personId, scope);
    const shown = role && (await visibleFields(db(), principal.personId, scope, [route.personId])).get(route.personId);
    if (!role || !shown) return null;
    await recordViews(db(), scope, role, 'profile', [route.personId]);
    const picks = shown.photo ? await pickedFaces(db(), [shown.personId]) : new Map<string, number>(), pick = picks.get(shown.personId);
    const made = pick === CUSTOM ? (await customFaces(db(), [shown.personId])).get(shown.personId)?.token : null;
    return { shown, face: made ? customFace(made) : animal(pick === undefined || pick < 0 ? animalOf(shown.personId) : pick) };
  }).catch(logged('groups/[namespace]/people: open', null)) : null;
  if (!opened?.data) return <section className="lt-editor"><h1>Member unavailable</h1><p role="alert">Only the owners and organizers of a group see its members, and only while they are in it.</p><Link href={base}>Back to Members</Link></section>;
  const { group, data: { shown, face } } = opened;
  const rows: [string, string, string?][] = [['Name', shown.name], ...(shown.email ? [['Email', shown.email] as [string, string]] : []),
    ...(shown.phone ? [['Phone', shown.phone] as [string, string]] : []), ...(shown.linkedin ? [['LinkedIn', shown.linkedin.replace(/^https:\/\/www\./, '')] as [string, string]] : []),
    ...(shown.directory ? ([['Employer', shown.directory.employer], ['Title', shown.directory.title]] as [string, string | null][]).filter((row): row is [string, string] => !!row[1]).map(([key, value]) => [key, value, shown.directory!.source] as [string, string, string]) : [])];
  const hidden = [!shown.phone && 'phone', !shown.linkedin && 'LinkedIn', !shown.directory && 'class-list facts'].filter(Boolean);
  return <section className="lt-editor mi-member" aria-labelledby="mi-member-title">
    <p><Link href={base}>{group.orgName} · Members</Link></p>
    {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
    <div className="mi-who"><img src={face} alt="" width={56} height={56} /><h1 id="mi-member-title">{shown.name}</h1></div>
    <dl className="mi-facts">{rows.map(([key, value, source]) => <div key={key}><dt>{key}</dt><dd>{value}{source && <small>{source}</small>}</dd></div>)}</dl>
    <p className="mi-note"><b>Not shared with {group.orgName}:</b> {hidden.length ? `${hidden.join(', ')}. ` : ''}Their other groups and conditions are never shown.</p>
    <p className="mi-note">Opening this shows on their Who looked, with this group and your role, never your name.</p>
  </section>;
}
