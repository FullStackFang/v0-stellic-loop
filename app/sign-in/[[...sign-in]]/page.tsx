import type { Metadata } from 'next';
import { CampusShell } from '@/components/campus/shell';
import { SignInDoor } from '@/components/SignInDoor';
import { db } from '@/lib/db';
import { clerkPortalConfigured } from '@/lib/emba/clerk-identity';
import { listCampuses } from '@/lib/campus/listings';
import { schoolOf } from '@/lib/campus/schools';
import { START } from '@/lib/home/landing';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sign in · Loopd' };

/**
 * Sign-in, for organizers first (openspec after-sign-in): "Start your group" when the person came to start one
 * (`?then=start`), "Welcome back" otherwise. A link's own destination (?redirect_url) still wins; else /groups/start
 * decides where they land.
 */
export default async function CampusSignInPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const then = (await searchParams)?.then;
  const campuses = await listCampuses(db()).catch(logged('sign-in: listCampuses', []));
  const schools = campuses.filter(campus => schoolOf(campus.slug) === campus.slug).map(({ slug, name, domains }) => ({ slug, name, domains }));
  return <CampusShell><SignInDoor schools={schools} configured={clerkPortalConfigured()} start={then === START} /></CampusShell>;
}
