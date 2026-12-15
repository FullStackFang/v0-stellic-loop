import { cache } from 'react';
import type { Metadata } from 'next';
import { sharePreview } from '@/lib/share-preview';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { ROOT_SLUG, type GroupRoute } from '@/lib/emba/group-path';
import { addressedScope } from '@/lib/emba/groups';
import { animal, animalOf } from '@/lib/campus/animals';
import { dollars } from '@/lib/dues/dues';
import { payApi } from '@/lib/pay/api';
import { chipPage, chipThanks } from '@/lib/chip/chip';
import { ChipWindow } from '../window';
import { logged } from '@/lib/errors/logged';

// A group's open Chip in page (openspec chip-in; public/demo/mockups-chip-in.html): who the group is, one Chip in
// button, and who has given. Giving happens in a window on this page, the card form included: nobody is sent to
// another page. No sign-in. A group that is not taking support has no page: not found.

export const dynamic = 'force-dynamic';
type Props = { params: Promise<GroupRoute>; searchParams?: Promise<{ paid?: string | string[] }> };
const scopeOf = cache((namespace: string, slug: string) => addressedScope(db(), namespace, slug).catch(logged('chip/[namespace]: addressedScope', null)));
const pageOf = cache(async (namespace: string, slug: string) => { const scope = await scopeOf(namespace, slug); return scope && chipPage(db(), scope).catch(logged('chip/[namespace]: chipPage', null)); });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const route = await params, page = await pageOf(route.namespace, route.slug ?? ROOT_SLUG);
  return { title: page ? `Loopd Pay · ${page.group} · Loopd` : 'Loopd Pay · Loopd', robots: { index: false }, ...sharePreview(page?.group ?? 'Loopd Pay', 'Chip in with Loopd Pay') };
}

export default async function ChipPage({ params, searchParams }: Props) {
  const route = await params, slug = route.slug ?? ROOT_SLUG, scope = await scopeOf(route.namespace, slug);
  if (!scope) notFound();
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';
  // Back from a bank's own page with the checkout's id: Stripe is asked about it before the page is read.
  const paid = (await searchParams)?.paid, checkout = typeof paid === 'string' ? paid : null;
  const thanks = checkout ? await chipThanks(db(), scope, checkout, payApi()).catch(logged('chip/[namespace]: chipThanks', null)) : null;
  const page = await pageOf(route.namespace, slug);
  if (!page || !key) notFound();
  const path = slug === ROOT_SLUG ? `/chip/${route.namespace}` : `/chip/${route.namespace}/in/${slug}`;
  return <main className="ch">
    <header className="ch-who"><b className="ch-tile" aria-hidden="true">{page.group.trim().charAt(0).toUpperCase()}</b><h1>{page.group}</h1><p>{page.line || 'Give once, or every month.'}</p>
      <ChipWindow scope={scope} path={path} group={page.group} presets={page.presets} stripeKey={key} back={checkout ? thanks ?? 'finishing' : null} /></header>
    {page.wall.length > 0 && <section className="ch-notes" aria-label="Supporters">{page.wall.map(gift => <div className="ch-note" key={gift.id}>
      {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
      <img src={animal(animalOf(gift.id))} alt="" /><div><b>{gift.name}</b> <small>{dollars(gift.giftCents)}{gift.kind === 'monthly' ? ' a month' : ''}</small>{gift.message && <p>{gift.message}</p>}</div></div>)}</section>}
  </main>;
}
