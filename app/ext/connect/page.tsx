import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { extConnected, extReady } from '@/lib/campus/ext';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, lookingAt, signInHref } from '@/lib/campus/session';
import { siteBar } from '../../c/site-bar';
import { ConnectButton } from './connect-button';
import { ConsentButton } from './consent-button';
import { agentReady, consented, CONSENT_WORDS } from '@/lib/campus/agent';
import '../../c/no-school.css';

export const dynamic = 'force-dynamic';

/** What the extension sends, in one line (design, "Students worry it tracks their browsing"). */
/** openspec events-across-cornell, design D14. */
const SENDS = 'It sends Loopd only the address of event pages you open, the room and picture of events open to everyone, what you press (I’m in, Maybe, Can’t, Go with, Not for me), the people you pick under Maybe when you press Send (a friend not on Loopd as a first name and email) and which events match your rules. Never your calendar, your rules, members-only events or anything from other pages.';
/** With the consent below (openspec browser-agent-cross-service, design D4): what it sends besides. */
const SENDS_MORE = 'If you let it read your events: the events you’re going to on Luma, and a code for each guest that names no one. Never a guest’s name, picture or profile.';

/**
 * Connecting the Loopd extension in this browser (openspec loopd-browser-extension, design D4): the person, signed in,
 * presses Connect and the extension is given a token of its own. Disconnect refuses every token they were given.
 */
export default async function ExtConnectPage() {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/ext/connect'));
  const ready = await extReady(db()), connected = ready && await extConnected(db(), viewer.personId);
  const agent = connected && await agentReady(db()), agreed = agent && await consented(db(), viewer.personId);
  // The bar, as on Doodles and Ink: from the campus last looked at, else their own, else the default one.
  const campus = await lookingAt() ?? viewer.campus ?? await findCampus(db(), DEFAULT_CAMPUS), { bar, foot } = campus ? await siteBar({ campus, viewer, back: '/ext/connect' }) : { bar: null, foot: null };
  return <>
    <div className="cs">{bar}
      <div className="cs-ns"><div className="cs-ns-two cs-tap">
        <section className="cs-ns-tk cs-ns-wide">
          <span className="cs-ns-tab">Browser extension</span>
          <div className="cs-ns-me"><span><b>See who you know on event pages</b><small>On Luma, Posh, Eventbrite and CampusGroups</small></span></div>
          <p>{SENDS}</p>
          {ready ? <ConnectButton connected={connected} /> : <p role="status">The browser extension is not set up yet.</p>}
        </section>
        {agent && <section className="cs-ns-tk cs-ns-wide">
          <span className="cs-ns-tab">Your events</span>
          <div className="cs-ns-me"><span><b>Your events from Luma, without typing them again</b><small>And who you know that’s going</small></span></div>
          <ConsentButton words={CONSENT_WORDS} agreed={agreed} />
          <p>{SENDS_MORE}</p>
        </section>}
      </div></div>
    </div>
    {foot}
  </>;
}
