'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { SchoolAsk } from './no-school';
import '@/app/c/no-school.css';

/** The cookie "Got it" leaves, so the page is drawn without the card from then on. */
export const THANKED = 'loopd-thanked';
export type Standing = { school: string; place: number; left: number };

/**
 * On the Doodles page, for someone signed in with an email at no school (public/demo/mockups-wrong-email.html, A): the
 * card an Ink sign-up gets, beside the page's name. It names the email they are signed in with, since a student who
 * meant their school account and landed on a personal one cannot otherwise tell, and `change` ("Use school email")
 * signs them out to sign in again. "Not listed" opens the school box in the card, for a school Loopd is not at; the
 * bar's "This week" card leads here with #school for that.
 * Once a school is signed up the card says where it stands in line. "Got it" puts the card away for good.
 */
export function ThanksCard({ asked, email, standing, change }: { asked: string | null; email: string | null; standing: Standing | null; /** The way to another account, where sign-in is set up. */ change?: ReactNode }) {
  const [school, setSchool] = useState(false), [gone, setGone] = useState(false);
  useEffect(() => {
    const look = () => { if (location.hash === '#school') setSchool(true); };
    look(); addEventListener('hashchange', look); return () => removeEventListener('hashchange', look);
  }, []);
  if (gone) return null;
  const away = () => { document.cookie = `${THANKED}=1; path=/; max-age=31536000; samesite=lax`; setGone(true); };
  return <div className="cs-ft-ask cs-ink-ask cs-dd-thanks" role="region" aria-label="Not a school email">
    <span className="cs-ft-ask-tab">Not a school email</span>
    {email ? <h3><small>You’re signed in as</small>{email}</h3> : <h3>Thanks for your interest.</h3>}
    {school
      ? <div className="cs-ns cs-dd-school"><SchoolAsk asked={asked} email={email} /></div>
      : <p>{standing ? `${standing.school} is #${standing.place} in line. ${standing.left > 0 ? `${standing.left} more and Loopd opens there.` : 'Enough have signed up: Loopd opens there soon.'}` : 'Your campus and your class open with your school email. The games are open to everyone.'}</p>}
    <div className="cs-ink-ask-acts">
      {school ? <button type="button" className="cs-btn sm" onClick={() => { setSchool(false); if (location.hash) history.replaceState(null, '', location.pathname + location.search); }}>Back</button>
        : <>{change}<button type="button" className="cs-btn sm cs-dd-listed" onClick={() => setSchool(true)}>{asked ? 'Change school' : 'Not listed'}</button></>}
      <button type="button" className="cs-btn sm cs-ink-not" onClick={away}>Got it</button>
    </div>
  </div>;
}
