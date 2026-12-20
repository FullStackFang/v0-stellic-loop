import Link from 'next/link';
import { notFound } from 'next/navigation';
import localFont from 'next/font/local';
import { db } from '@/lib/db';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { hubOn } from '@/lib/home/hub';
import { kitReady, kitStart, readKit } from '@/lib/kit/store';
import { KitStart } from '@/app/groups/kit-start';
import { KitBoard } from '@/app/groups/kit-board';
import { logged } from '@/lib/errors/logged';
import '@/app/groups/tool-icons.css';
import '@/app/groups/hub.css';
import '@/app/groups/kit.css';

export const dynamic = 'force-dynamic';
const NAME = 'Campaign kit';
// The cards' font (components/kit/card.tsx), fetched with the page. It keeps the name Roboto, which the cards ask for by
// name and the card pictures (lib/kit/picture.tsx) read from the same files.
// The font loader reads these at build time, so they are written out one by one.
const roboto = localFont({ src: [{ path: '../../../../../public/fonts/Roboto-400.ttf', weight: '400', style: 'normal' }, { path: '../../../../../public/fonts/Roboto-500.ttf', weight: '500', style: 'normal' },
  { path: '../../../../../public/fonts/Roboto-700.ttf', weight: '700', style: 'normal' }, { path: '../../../../../public/fonts/Roboto-900.ttf', weight: '900', style: 'normal' }], variable: '--font-roboto', display: 'swap', declarations: [{ prop: 'font-family', value: 'Roboto' }] });

/**
 * The Campaign kit (openspec tool-nat; public/demo/mockups-tool-nat.html, approved): one event becomes a dated kit of
 * on-brand graphics with captions. Without `?kit=` it asks what the campaign is for; with it, it is that kit's board.
 * For the group's owners and organizers. Until the hub's and the kit's migrations have run it says it is not open yet.
 */
export default async function KitPage({ params, searchParams }: { params: Promise<GroupRoute>; searchParams?: Promise<{ kit?: string | string[] }> }) {
  const route = await params, base = groupPath(route.namespace, route.slug), asked = (await searchParams)?.kit, id = typeof asked === 'string' ? asked : null;
  const ready = await Promise.all([hubOn(db()), kitReady(db())]).then(all => all.every(Boolean)).catch(logged('groups/[namespace]/tools/kit: ready', false));
  // The Tools page lists the kit whether or not its tables are there: until they are, say so plainly.
  if (!ready) return <section className="lt-editor"><h1>{NAME}</h1><p>The Campaign kit is not open yet.</p><Link href={`${base}/tools`}>Back to Tools</Link></section>;
  const principal = await getPortalPrincipal();
  if (!principal) return <section className="lt-editor"><h1>{NAME}</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/tools/kit`)}`}>Sign in</Link></section>;
  const opened = await openGroup(principal, route, async scope => id && /^[0-9a-f-]{36}$/.test(id) ? { kit: await readKit(db(), principal, { ...scope, id }) } : { start: await kitStart(db(), principal, scope) })
    .catch(logged('groups/[namespace]/tools/kit: openGroup', null));
  if (!opened) return <section className="lt-editor"><h1>{NAME}</h1><p role="alert">This is for the group&apos;s owners and organizers.</p></section>;
  const { data, scope } = opened;
  if ('kit' in data) { if (!data.kit) notFound(); return <div className={`gt hub hub-page ${roboto.variable}`}><KitBoard scope={scope} base={base} kit={data.kit} /></div>; }
  return <div className={`gt hub hub-page ${roboto.variable}`}><KitStart scope={scope} base={base} {...data.start} /></div>;
}
