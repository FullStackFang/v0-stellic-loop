'use client';

import { useActionState, useEffect, useState, useSyncExternalStore } from 'react';
import { DURATIONS, START_MINUTES, lengthText, spanText } from '@/lib/when/slots';
import { openedAction, sendPollAction } from '../actions';
import { Panel, Stack, Tile, type Shown } from '../parts';
import { usePressWait } from '@/components/loading/press-wait';

export type Choice = { at: string; dow: string; date: string; time: string; /** The hour it starts in, on the poll's clock, and how far into it the square starts. */ hour: number; minute?: number; line: string; people: Shown[] };

/**
 * The organizer's part: the times that work best, one chosen; when in that hour it starts and how long it runs; a line
 * of their own; and send. Nothing leaves until they press.
 */
export function Pick({ pollId, choices, goesTo, as, minutes = 60, step = 60 }: { pollId: string; choices: Choice[]; /** The minutes in one square: under an hour, the square already says when it starts. */ step?: number; /** How long the poll said it runs. */ minutes?: number; /** How many people the invite goes to. */ goesTo: number; /** The name it is sent under. */ as: string }) {
  const [state, submit, pending] = useActionState(sendPollAction, null);
  usePressWait(pending);
  const [slot, setSlot] = useState(choices[0]?.at), [minute, setMinute] = useState(0), [duration, setDuration] = useState(minutes), chosen = choices.find(choice => choice.at === slot) ?? choices[0];
  return <form action={submit}>
    <input type="hidden" name="pollId" value={pollId} />
    <Panel tab="The times that work best"><div className="wn-picks" role="radiogroup" aria-label="The times that work best">
      {choices.map(choice => <label key={choice.at}>
        <input type="radio" name="slot" value={choice.at} checked={choice.at === chosen.at} onChange={() => setSlot(choice.at)} />
        <Tile top={choice.dow} big={choice.date} /><span><b>{choice.time}</b><small>{choice.line}</small></span><Stack people={choice.people} />
      </label>)}
    </div></Panel>
    <Panel tab={<>The meeting <b>{chosen.dow} {chosen.date}, {spanText(chosen.hour * 60 + (chosen.minute ?? 0) + minute, duration)}</b></>}><div className="wn-fields">
      {step === 60 && <div className="wn-f wide" role="radiogroup" aria-label="Starts at"><span>Starts at</span><div className="wn-three" style={{ '--n': START_MINUTES.length } as React.CSSProperties}>
        {START_MINUTES.map(each => <label key={each}><input type="radio" name="minute" value={each} checked={each === minute} onChange={() => setMinute(each)} />{chosen.hour % 12 || 12}:{String(each).padStart(2, '0')}</label>)}
      </div></div>}
      <div className="wn-f wide" role="radiogroup" aria-label="Runs for"><span>Runs for</span><div className="wn-three" style={{ '--n': DURATIONS.length } as React.CSSProperties}>
        {DURATIONS.map(each => <label key={each}><input type="radio" name="duration" value={each} checked={each === duration} onChange={() => setDuration(each)} />{lengthText(each)}</label>)}
      </div></div>
      <label className="wn-f wide"><span>Add a line, if you like</span><input name="note" maxLength={200} placeholder="Olin Library, room 301." /></label>
    </div></Panel>
    {state?.error && <p className="wn-note bad" role="alert">{state.error}</p>}
    <button className="cs-btn go wn-big" type="submit" disabled={pending}>Send it to everyone</button>
    <p className="wn-note">Goes to the {goesTo} who answered, as &quot;{as} via Loopd&quot;, with a calendar invite.</p>
  </form>;
}

/** Notes, once the page is really on a screen, that this browser opened the poll. */
export function Opened({ pollId }: { pollId: string }) {
  useEffect(() => { void openedAction(pollId); }, [pollId]);
  return null;
}

const still = () => () => {};
/** The poll's link, for anyone to pass on: the page's one big button, with the address it copies beside the words. */
export function CopyLink() {
  const [copied, setCopied] = useState(false);
  // The address is the browser's, so the server draws the button without it.
  const shown = useSyncExternalStore(still, () => location.host + location.pathname, () => '');
  const copy = async () => {
    const url = location.origin + location.pathname;
    const done = await navigator.clipboard.writeText(url).then(() => true, () => false);
    // A browser that refuses the clipboard still gets the link, in a box to copy from.
    if (done) { setCopied(true); setTimeout(() => setCopied(false), 2500); } else window.prompt('Copy this link', url);
  };
  return <button type="button" className="cs-btn go wn-copy" onClick={copy}><span>{copied ? 'Link copied' : 'Copy link'}</span>{shown && <small aria-hidden="true">{shown}</small>}</button>;
}

/** Copies the words to pass on. */
export function Copy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return <button type="button" className="cs-btn go" onClick={() => { navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false)); }}>{copied ? 'Copied' : 'Copy the message'}</button>;
}
