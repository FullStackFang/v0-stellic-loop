import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { officialClubs } from '@/lib/clubs/official';
import { adminQuestions, FIELD_LABEL, type Field } from '@/lib/games/questions';
import { gamesReady } from '@/lib/games/store';
import { siteBar } from '../../site-bar';
import { stopQuestionAction } from './actions';
import { AddQuestion } from './add-form';
import './questions.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Club questions · Loopd', robots: { index: false } };

const MADE = { model: 'Agent', starter: 'Starter set', want: 'A want', admin: 'You' } as const;
const pct = (n: number | undefined) => n === undefined ? '–' : `${Math.round(n * 100)}%`;

/**
 * The organizer's view of a club's game questions (openspec club-games-nyt D8): each question, what it checks and how sure
 * the agent was before and after, who made it, answers per side, its state, and Stop; and a This or that question typed
 * by hand. `?club=<namespace>` picks the club. The admin only.
 */
export default async function AdminQuestionsPage({ searchParams }: { searchParams: Promise<{ club?: string }> }) {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/c/admin/questions'));
  if (!viewer.admin) notFound();
  const { club: asked } = await searchParams, clubs = await officialClubs(db());
  const club = clubs.find(each => each.namespace === asked) ?? clubs.find(each => each.cohort) ?? clubs[0];
  const campus = viewer.campus ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus) notFound();
  const { bar, foot } = await siteBar({ campus, viewer, back: '/c/admin/questions' });
  const ready = await gamesReady(db()), list = club && ready ? await adminQuestions(db(), club) : [];
  return <div className="cs">{bar}<main className="qa">
    <div className="qa-hd"><h1 className="qa-tab qa-big">Club questions</h1>
      {clubs.map(each => <Link key={each.namespace} className={`qa-pill${each.namespace === club?.namespace ? ' qa-ink' : ''}`} href={`/c/admin/questions?club=${each.namespace}`}>{each.name}</Link>)}</div>
    {!club ? <p className="qa-note">No official club yet. Make the class a club on the directory first.</p>
      : !ready ? <p className="qa-note">The games’ tables are not there yet: run the club-games migration first.</p>
      : <>
        <AddQuestion club={club.namespace} />
        {!list.length && <p className="qa-note">No questions yet. The nightly step writes them; or add one above.</p>}
        <ul className="qa-list">{list.map(q => <li key={q.id} className="qa-q" data-state={q.state}>
          <div className="qa-top">
            <b>{q.kind === 'this_or_that' ? q.words : q.want ?? q.words}</b>
            <span className="qa-chip">{q.kind === 'this_or_that' ? 'This or that' : 'Would you go'}</span>
            <span className="qa-chip">{MADE[q.madeBy]}</span>
            <span className="qa-chip" data-state={q.state}>{q.state === 'live' ? 'Live' : q.state === 'settled' ? 'Settled' : 'Stopped'}</span>
            {q.state === 'live' && <form action={stopQuestionAction.bind(null, q.id)}><button className="qa-pill">Stop</button></form>}
          </div>
          <div className="qa-facts">
            {q.kind === 'this_or_that'
              ? <span>{q.left} <b>{q.answers.left ?? 0}</b> · {q.right} <b>{q.answers.right ?? 0}</b> · Skipped <b>{q.answers.skip ?? 0}</b></span>
              : <span>I’m in <b>{q.answers.in ?? 0}</b> · Maybe <b>{q.answers.maybe ?? 0}</b> · Not for me <b>{q.answers.no ?? 0}</b></span>}
            {q.checks.field && <span>Checks {FIELD_LABEL[q.checks.field as Field] ?? q.checks.field}{q.checks.guess ? ` (guess ${q.checks.guess})` : ''}</span>}
            {q.kind === 'this_or_that' && q.checks.sure !== undefined && <span>Sure {pct(q.checks.sure)} → {pct(q.checks.after)}{q.checks.value ? `, answered ${q.checks.value}` : ''}</span>}
          </div>
        </li>)}</ul>
      </>}
  </main>{foot}</div>;
}
