import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { db } from '@/lib/db';
import { clerkPortalConfigured } from '@/lib/emba/clerk-identity';
import { findCampus } from '@/lib/campus/listings';
import { AT_COOKIE, FRONT_DOOR } from '@/lib/campus/schools';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { Week } from '../week';

export const dynamic = 'force-dynamic';

/**
 * The campus screen, "This week". For people signed in only: someone signed out is sent to sign in, and back here.
 * The Ink page and Doodles stay open to everyone.
 */
export default async function CampusPage({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams?: Promise<{ post?: string | string[] }> }) {
  const [{ campus: slug }, { post }] = await Promise.all([params, searchParams ?? Promise.resolve({ post: undefined })]);
  // Who is signed in is asked for now, beside the campus, and read below: one wait, not two.
  void campusViewer().catch(() => null);
  const campus = await findCampus(db(), slug);
  // The front door sends people to the campus they last looked at. If that one is gone, back to the door, which then decides without it.
  if (!campus && (await cookies()).get(AT_COOKIE)?.value === slug) redirect(FRONT_DOOR);
  if (!campus) notFound();
  // ?post= is an event page's link to start a plan from (the browser extension's "Finish in Loopd").
  const link = typeof post === 'string' && /^https:\/\/\S{1,2000}$/.test(post) ? post : undefined, back = `/c/${campus.slug}${link ? `?post=${encodeURIComponent(link)}` : ''}`;
  // Signed out: sign in, and back here. An account that is signed in but may not use Loopd (taken away, or its data deleted) has
  // nothing to sign in to: the sign-in card would send it straight back here, round and round. It goes to the door.
  if (!await campusViewer()) redirect(clerkPortalConfigured() && (await auth()).userId ? FRONT_DOOR : signInHref(back));
  return <Week campus={campus} back={back} post={link} />;
}
