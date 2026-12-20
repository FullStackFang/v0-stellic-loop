import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { runsGroup } from '@/lib/tools/core';
import { hubOn } from '@/lib/home/hub';
import { jobOf, listed, type JobKey } from '@/lib/tools/jobs';
import { groupVoters, voteReady } from '@/lib/tools/vote';
import { CUSTOM, animal, animalOf, customFace } from '@/lib/campus/animals';
import { customFaces } from '@/lib/campus/custom-face';
import { pickedFaces } from '@/lib/campus/people';
import { GuidedFlow } from '@/app/groups/guided-flow';
import { VoteFlow } from '@/app/groups/vote-flow';
import { logged } from '@/lib/errors/logged';
import '@/app/groups/tool-icons.css';
import '@/app/groups/hub.css';
import '@/app/groups/vote.css';

export const dynamic = 'force-dynamic';

/** A job's guided flow (openspec organizer-hub, design D1), for the group's owners and organizers. A job not built yet, or any job before the hub's migration has run, is not found. */
export default async function JobPage({ params }: { params: Promise<GroupRoute & { job: string }> }) {
  const route = await params, base = groupPath(route.namespace, route.slug), job = jobOf(route.job);
  if (!job || !await hubOn(db()).catch(logged('groups/[namespace]/tools/[job]: hubOn', false))) notFound();
  const principal = await getPortalPrincipal();
  if (!principal) return <section className="lt-editor"><h1>{job.name}</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/tools/${job.key}`)}`}>Sign in</Link></section>;
  const opened = await openGroup(principal, route, async scope => { await runsGroup(db(), principal, scope); return true; }).catch(logged('groups/[namespace]/tools/[job]: openGroup', null));
  if (!opened) return <section className="lt-editor"><h1>{job.name}</h1><p role="alert">This is for the group&apos;s owners and organizers.</p></section>;
  if (job.key === 'vote') {
    // Get a vote (openspec tool-gladys) has its own screens, and opens once tool-gladys's migration has run.
    if (!await voteReady(db()).catch(logged('groups/[namespace]/tools/[job]: voteReady', false))) return <section className="lt-editor"><h1>{job.name}</h1><p>Get a vote is not open yet.</p><Link href={`${base}/tools`}>Back to Tools</Link></section>;
    const people = await groupVoters(db(), opened.scope).catch(logged('groups/[namespace]/tools/[job]: groupVoters', []));
    const ids = people.map(person => person.personId);
    const picks = await pickedFaces(db(), ids).catch(logged('groups/[namespace]/tools/[job]: pickedFaces', new Map<string, number>()));
    const made = await customFaces(db(), [...picks].filter(([, pick]) => pick === CUSTOM).map(([id]) => id)).catch(logged('groups/[namespace]/tools/[job]: customFaces', new Map<string, { token: string | null }>()));
    const faceOf = (id: string) => { const pick = picks.get(id), own = made.get(id)?.token; return pick === CUSTOM && own ? customFace(own) : animal(pick === undefined || pick < 0 ? animalOf(id) : pick); };
    return <div className="gt hub hub-page"><VoteFlow voters={people.map(person => ({ ...person, face: faceOf(person.personId) }))} scope={opened.scope} back={base} /></div>;
  }
  return <div className="gt hub hub-page">
    <GuidedFlow job={job.key} name={job.name} picture={listed(job.key as JobKey).picture} questions={job.questions} scope={opened.scope} back={base} />
  </div>;
}
