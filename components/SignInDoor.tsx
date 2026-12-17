import Link from 'next/link';
import { Rings } from '@/components/LoopGlyphs';
import { DoorSignIn, type School } from '@/components/campus/door-sign-in';
import './Landing.css';

/**
 * Sign-in for organizers (openspec after-sign-in, campus-sign-in; public/demo/mockups-after-sign-in.html), in the
 * landing page's look. Someone who pressed "Start your group" is met with that, and after signing up lands on the start
 * page; everyone else is welcomed back and lands where the after-sign-in order says.
 */
export function SignInDoor({ schools, configured, start }: { schools: School[]; configured: boolean; start: boolean }) {
  return <div className="ld sid">
    <header className="ld-bar"><div className="wrap">
      <Link className="brand" href="/"><i><Rings inline /></i>Loopd</Link>
      <div className="end">{start
        ? <Link className="pill sm" href="/sign-in">Log in</Link>
        : <Link className="pill sm" href="/sign-in?then=start">Start your group</Link>}</div>
    </div></header>
    <main className="sid-main">
      <section className="sid-card">
        <span className="sid-mark"><Rings inline /></span>
        <h1>{start ? 'Start your group' : 'Welcome back'}</h1>
        <p>{start ? 'Sign up with any email. Your members never need an account to answer you.' : 'Pick up where your group left off.'}</p>
        <div className="cs sid-in"><DoorSignIn schools={schools} routing="path" configured={configured} start={start} plain /></div>
        {start && <div className="sid-free"><small>Free for organizers and members</small><b>Every tool, your group’s assistant, and Home with every open ask.</b></div>}
      </section>
    </main>
  </div>;
}
