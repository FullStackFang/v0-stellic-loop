'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { ToolIcon } from '@/components/tools/tool-icon';
import { SeatsWord } from '@/components/loading/seats';
import { bringIn, makeKit, previewPosts } from '@/app/groups/kit-actions';
import type { BrandKit, EventChoice, KitRow } from '@/lib/kit/store';
import type { Draft } from '@/lib/kit/recipes';

type Listed = Pick<Draft, 'key' | 'title' | 'postDay' | 'postTime' | 'optional' | 'state'>;
const day = (value: string | null) => value ? new Date(`${value}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }) : null;
const kitLine = (kit: KitRow) => [`${kit.posts} ${kit.posts === 1 ? 'post' : 'posts'}`, kit.room ? `${kit.room} for the room` : null].filter(Boolean).join(' · ');
const kitIs = (kit: KitRow) => !kit.posts || kit.ready < kit.posts ? ['draft', `${kit.ready} of ${kit.posts} Ready`] : kit.posted === kit.posts ? ['posted', 'Posted'] : ['ready', 'Ready'];

/**
 * The Campaign kit's first two screens (openspec tool-nat, "Campaign kit job"): what the campaign is for, beside the
 * group's earlier kits, then which posts go in it. Making the kit saves Drafts only: nothing is sent or posted.
 */
export function KitStart({ scope, base, events, kits, brand }: { scope: { orgId: string; loopId: string }; base: string; events: EventChoice[]; kits: KitRow[]; brand: BrandKit }) {
  const router = useRouter(), [pending, start] = useTransition();
  const [step, setStep] = useState(0), [eventId, setEventId] = useState(events[0]?.id ?? ''), [speakerEvent, setSpeakerEvent] = useState(false);
  const [title, setTitle] = useState(''), [speaker, setSpeaker] = useState(''), [link, setLink] = useState('');
  const [posts, setPosts] = useState<Listed[]>([]), [off, setOff] = useState<Set<string>>(new Set()), [message, setMessage] = useState('');
  const files = useRef<HTMLInputElement>(null);
  const input = () => ({ ...scope, kind: !eventId ? 'nodate' : speakerEvent ? 'speaker' : 'event', ...(eventId ? { eventId } : {}), title, speaker, link });
  const kitHref = (id: string) => `${base}/tools/kit?kit=${id}`;
  const next = () => start(async () => { const result = await previewPosts(input()); if (!result.ok) return setMessage(result.message); setMessage(''); setPosts(result.posts); setOff(new Set()); setStep(1); });
  // A post is in unless pressed off; an optional one is out unless pressed on.
  const isIn = (post: Listed) => post.optional ? off.has(`on:${post.key}`) : !off.has(post.key);
  const toggle = (post: Listed) => setOff(old => { const key = post.optional ? `on:${post.key}` : post.key, set = new Set(old); if (set.has(key)) set.delete(key); else set.add(key); return set; });
  const make = () => start(async () => { const result = await makeKit({ ...input(), off: [...off] }); if (!result.ok) return setMessage(result.message); router.push(kitHref(result.id)); });
  const bring = (list: FileList | null) => { if (!list?.length) return; start(async () => {
    const read = await Promise.all([...list].map(async file => ({ name: file.name, text: await file.text() }))), result = await bringIn(scope, read);
    if (!result.ok) return setMessage(result.message); router.push(kitHref(result.id)); }); };
  const count = posts.filter(isIn).length;
  return <section className="hub-flow kit" aria-label="Campaign kit">
    <div className="hub-fhead"><ToolIcon tool="out" size="small" /><b>Campaign kit</b>
      <span className="kit-chip">Voice: {brand.voice || 'not set'}</span>
      <span className="hub-steps" aria-label={`Step ${step + 1} of 2`}><i data-on /><i data-on={step > 0 || undefined} /></span>
      <Link className="hub-x" href={`${base}/home`} aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg></Link></div>
    {step === 0 ? <div className="hub-fbody kit-two">
      <div className="kit-col"><h2>What is this campaign for?</h2><p className="hub-hint">Pick an event and its date, time, place and link come with it.</p>
        <div className="kit-opts" role="radiogroup" aria-label="What it is for">
          {events.map(event => <button type="button" role="radio" aria-checked={eventId === event.id} className="kit-opt kit-ev" key={event.id} onClick={() => setEventId(event.id)}>
            <span className="kit-date"><span>{event.month}</span><strong>{event.dayOfMonth}</strong></span><span><b>{event.title}</b><small>{event.line}</small></span></button>)}
          <button type="button" role="radio" aria-checked={!eventId} className="kit-opt" onClick={() => setEventId('')}><span><b>Something without a date</b><small>Recruiting for roles, an interest form, a thank-you</small></span></button>
        </div>
        {/* One row of fields at a fixed height, whichever is picked: nothing below it moves. */}
        <div className="kit-facts">{eventId ? <>
            <button type="button" className="hub-mini" aria-pressed={speakerEvent} onClick={() => setSpeakerEvent(!speakerEvent)}>It has a speaker</button>
            <input className="kit-field" aria-label="Speaker's name" placeholder="Speaker's name" maxLength={120} value={speaker} onChange={event => setSpeaker(event.target.value)} disabled={!speakerEvent} />
            <input className="kit-field" aria-label="Registration link" placeholder="Registration link, if not Loopd's" type="url" maxLength={500} value={link} onChange={event => setLink(event.target.value)} /></>
          : <><input className="kit-field" aria-label="What it is for" placeholder="Recruiting for next year's roles" maxLength={200} value={title} onChange={event => setTitle(event.target.value)} autoFocus />
            <input className="kit-field" aria-label="Link" placeholder="Link people should follow" type="url" maxLength={500} value={link} onChange={event => setLink(event.target.value)} /></>}</div>
      </div>
      <aside className="kit-last" aria-labelledby="kit-earlier"><h3 className="kit-lab" id="kit-earlier">Earlier campaigns</h3>
        {kits.length ? kits.slice(0, 4).map(kit => { const [is, words] = kitIs(kit); return <Link className="kit-row" href={kitHref(kit.id)} key={kit.id}><span><b>{kit.title}</b><small>{kitLine(kit)}</small></span><span className="kit-st" data-is={is}>{words}</span></Link>; })
          : <p className="kit-none">None yet. Your first kit will be listed here.</p>}
        <input ref={files} type="file" accept=".json,application/json" multiple hidden onChange={event => bring(event.target.files)} />
        <button type="button" className="hub-mini" onClick={() => files.current?.click()} disabled={pending} title="Choose campaign.json and its card files together">Bring in a LaunchBrief campaign</button>
      </aside>
    </div> : <div className="hub-fbody"><h2>Which posts go in the kit?</h2><p className="hub-hint">In the order they go out. Press one to leave it out or put it in. Every post starts as a Draft.</p>
      <div className="kit-posts">{posts.map(post => <button type="button" className="kit-opt kit-post" key={post.key} aria-pressed={isIn(post)} onClick={() => toggle(post)}>
        <span><b>{post.title}</b><small>{post.state === 'asset' ? 'For the room' : [day(post.postDay), post.postTime].filter(Boolean).join(', ') || 'Any day'}</small></span></button>)}</div>
    </div>}
    <div className="hub-acts">{step === 0 ? <Link className="hub-mini" href={`${base}/tools`}>Back</Link> : <button type="button" className="hub-mini" onClick={() => setStep(0)}>Back</button>}
      <span className="kit-end">{message && <span className="hub-err" role="alert">{message}</span>}
        {step === 0 ? <button type="button" className="hub-start" onClick={next} disabled={pending || (!eventId && !title.trim())}><SeatsWord on={pending} word="Reading">Next</SeatsWord></button>
          : <button type="button" className="hub-start" onClick={make} disabled={pending || !count}><SeatsWord on={pending} word="Making">Make the kit · {count} {count === 1 ? 'post' : 'posts'}</SeatsWord></button>}</span></div>
  </section>;
}
