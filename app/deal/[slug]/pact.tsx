'use client';

import { useEffect, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent } from 'react';
import type { DeckCard, Mine } from '@/lib/campus/pact';
import { cantAction, forgetAction, goAction, inAction, picksAction, promptAction, type Said } from './actions';

// I'm in, Maybe and Can't on a deal (openspec im-in-if; public/demo/mockups-im-in-if.html look A and
// public/demo/mockups-im-in-invite.html). The card holds three pills; a press opens one sheet over the page that shows
// one thing at a time. Maybe: people one at a time ("I'd go with…"), a tab for each one added, the dots for search, a
// link and your own words, then one field and Send. I'm in: one field, then "Who should come with you?" (Bring someone).

export type PactProps = {
  slug: string;
  state: 'new' | 'in' | 'maybe' | 'cant';
  me: { email: string | null; name: string | null; face: number | null };
  place: number | null;
  deck: DeckCard[];
  /** A classmate on their own link (openspec deal-people-from-the-class): known without typing, shown the class. */
  classmate: boolean;
  /** Their people who have not answered, at most three: "Lydia isn't in yet" right after I'm in. */
  first: DeckCard[];
  picks: Mine['picks'];
  words: string | null;
  with: string[];
  proven: boolean;
  /** The shared link that opened this page, when its sender is in. */
  from: { token: string; name: string; face: number } | null;
  /** This person's own link, once they are in: it names them. */
  share: { text: string; url: string } | null;
  /** The page's plain link, for someone not here yet. */
  invite: { text: string; url: string };
  photo: string | null;
  /** The signed-in account's email, to start the email field with; it says nothing about who is in. */
  hint: string | null;
  /** How the visit came (the QR code's ?via=qr), kept with the I'm in. */
  via: string | null;
  /** The deal takes any email, not only a Cornell one. */
  anyone: boolean;
  /** In, on a deal with a bar code: the code card above says who they are, so the "You're in" line is left out. */
  compact: boolean;
  title: string;
  count: number;
  fine: string;
  inLine: string;
};

type Step = null | 'in' | 'bring' | 'maybe' | 'send' | 'cant';
const animal = (n: number) => `/animals/${String(n).padStart(2, '0')}.webp`;
const list = (names: string[], or = 'and') => names.length > 1 ? `${names.slice(0, -1).join(', ')} ${or} ${names[names.length - 1]}` : names[0] ?? '';
const nth = (n: number) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
const MOST = 3;

export function PactAnswer(p: PactProps) {
  const [step, setStep] = useState<Step>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const close = () => { setStep(null); setError(null); };
  const act = (work: () => Promise<Said>, next: Step) => start(async () => {
    setError(null);
    const said = await work();
    if (said?.error) setError(said.error); else setStep(next);
  });

  useEffect(() => {
    if (!step) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [step]);

  const sayIn = () => p.classmate ? act(() => inAction(p.slug, { name: '', email: '' }), 'bring') : setStep('in');
  const notYou = p.classmate && p.me.name && <p className="dl-fine">On your own link as {p.me.name}. <button type="button" className="dl-pill" onClick={() => start(() => forgetAction(p.slug))}>Not you?</button></p>;
  const pills = (n: 2 | 3, ...b: { label: string; kind?: 'go' | 'may'; onClick: () => void }[]) =>
    <div className={`dl-seg${n === 2 ? ' two' : ''}`}>{b.map(x => <button key={x.label} type="button" className={`dl-b${x.kind ? ` ${x.kind}` : ''}`} onClick={x.onClick} disabled={busy}>{x.label}</button>)}</div>;
  const faces = (ids: { face: number; wait?: boolean }[]) => <span className="dl-faces">{ids.map((f, i) =>
    // eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals
    <img key={i} className={f.wait ? 'wait' : ''} src={animal(f.face)} alt="" />)}</span>;

  let card;
  if (p.state === 'in') {
    const asked = p.picks.map(k => k.name).filter((n): n is string => !!n);
    const line = p.with.length ? `It’s on with ${list(p.with)}.` : asked.length ? `Asked ${list(asked)}.` : 'Bring someone: your link counts toward the deal.';
    card = <>
      {/* Under the bar code card, which already says who they are: only who they asked or are going with, if anyone. */}
      {p.compact ? (p.with.length > 0 || asked.length > 0) && <div className="dl-may in">
        {faces(p.picks.map(k => ({ face: k.face, wait: k.status === 'pending' })))}
        <span>{line}</span>
      </div> : <div className="dl-may in">
        {faces([...(p.me.face ? [{ face: p.me.face }] : []), ...p.picks.map(k => ({ face: k.face, wait: k.status === 'pending' }))])}
        <span><b>You&apos;re in · #{p.place}</b> {line}</span>
      </div>}
      {pills(2, { label: 'Bring someone', kind: 'go', onClick: () => setStep('bring') }, { label: 'Can’t', onClick: () => setStep('cant') })}
      <p className="dl-fine">{p.inLine} <button type="button" className="dl-pill" onClick={() => start(() => forgetAction(p.slug))}>Not you?</button></p>
    </>;
  } else if (p.state === 'maybe') {
    const names = p.picks.map(k => k.name).filter((n): n is string => !!n);
    const said = names.length ? `You’d go with ${list(names, 'or')}.` : p.words ? `“${p.words}”` : 'Maybe.';
    const how = !names.length ? '' : !p.proven ? ` Press the link we sent ${p.me.email} to send.` : p.picks.some(k => k.asked) ? ' Asked.' : ' They hear in a couple of hours.';
    card = <>
      <div className="dl-may">
        {p.picks.length > 0 && faces(p.picks.map(k => ({ face: k.face, wait: k.status === 'pending' })))}
        <span>Maybe · {said}{how}</span>
        <button type="button" className="dl-pill" onClick={() => setStep('maybe')}>Change</button>
      </div>
      {pills(2, { label: 'Go anyway', kind: 'go', onClick: () => act(() => goAction(p.slug), null) }, { label: 'Can’t', onClick: () => setStep('cant') })}
      <p className="dl-fine">The first yes makes it on. Nobody sees this unless they say yes.</p>
      {notYou}
    </>;
  } else {
    card = <>
      {p.from && <div className="dl-from">
        {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
        <img src={animal(p.from.face)} alt="" /><span><b>{p.from.name} is in</b> and wants you there</span>
      </div>}
      {p.state === 'cant' && <div className="dl-may"><span>You can’t make it. Changed your mind?</span></div>}
      {p.state === 'cant'
        ? pills(2, { label: 'I’m in', kind: 'go', onClick: sayIn }, { label: 'Maybe', kind: 'may', onClick: () => setStep('maybe') })
        : pills(3, { label: 'I’m in', kind: 'go', onClick: sayIn }, { label: 'Maybe', kind: 'may', onClick: () => setStep('maybe') }, { label: 'Can’t', onClick: () => setStep('cant') })}
      <p className="dl-fine">{p.fine}</p>
      {notYou}
    </>;
  }

  return <>
    {card}
    {error && !step && <p className="wn-note bad bk-said" role="alert">{error}</p>}
    {step && <Sheet {...p} step={step} setStep={setStep} close={close} act={act} busy={busy} error={error} />}
  </>;
}

type SheetProps = PactProps & { step: Exclude<Step, null>; setStep: (s: Step) => void; close: () => void; act: (work: () => Promise<Said>, next: Step) => void; busy: boolean; error: string | null };

function Sheet(p: SheetProps) {
  const [name, setName] = useState(p.me.name ?? '');
  const [email, setEmail] = useState(p.me.email ?? p.hint ?? '');
  const [picked, setPicked] = useState<string[]>(() => p.picks.map(k => k.id));
  const [words, setWords] = useState(p.words ?? '');
  // Your people first: one at a time, until each is asked or let go (deal-people-from-the-class D5).
  const [letGo, setLetGo] = useState<string[]>([]);
  const prompt = p.step === 'bring' ? p.first.find(c => !letGo.includes(c.id) && !picked.includes(c.id)) ?? null : null;
  const people = new Map([...p.deck, ...p.picks.map(k => ({ id: k.id, name: k.name ?? 'Someone', face: k.face, in: k.status === 'accepted' }))].map(d => [d.id, d]));
  const nameOf = (id: string) => people.get(id)?.name ?? 'Someone';
  const toggle = (id: string) => setPicked(now => now.includes(id) ? now.filter(x => x !== id) : now.length >= MOST ? now : [...now, id]);

  const fields = (ask: 'name+email' | 'email') => <>
    {ask === 'name+email' && <label className="dl-f"><span>Your first name</span>
      <input className="dl-input" value={name} onChange={e => setName(e.target.value)} placeholder="Your first name" autoComplete="given-name" maxLength={40} required /></label>}
    <label className="dl-f"><span>{p.anyone ? 'Your email' : 'Your Cornell email'}</span>
      <input className="dl-input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={p.anyone ? 'Your email · Cornell if you have one' : 'netid@cornell.edu'} autoComplete="email" inputMode="email" maxLength={120} required /></label>
  </>;
  const said = p.error && <p className="wn-note bad bk-said" role="alert">{p.error}</p>;
  const closeBtn = <button type="button" className="dl-x" onClick={p.close}>Close</button>;

  let tab: string, right = closeBtn, inner;
  if (p.step === 'in') {
    tab = 'I’m in';
    inner = <form className="dl-pane-form" onSubmit={e => { e.preventDefault(); p.act(() => inAction(p.slug, { name, email, from: p.from?.token, via: p.via }), 'bring'); }}>
      <p className="dl-big">You’re in. Where should we write to you?</p>
      {fields('name+email')}
      <button className="dl-send" disabled={p.busy}>{p.busy ? 'Saving' : 'I’m in'}</button>
      {said}
    </form>;
  } else if (p.step === 'bring') {
    const before = p.picks.map(k => k.id).sort().join(), now = [...picked].sort().join();
    tab = p.place ? `You’re in · ${nth(p.place)}` : 'You’re in';
    right = <button type="button" className="dl-x go" disabled={p.busy} onClick={() => before === now ? p.close() : p.act(() => picksAction(p.slug, { answer: 'in', ids: picked }), null)}>{p.busy ? 'Saving' : 'Done'}</button>;
    const maybes = p.deck.filter(d => !d.in);
    const ask = (id: string) => { const next = picked.includes(id) ? picked : [...picked, id].slice(0, MOST); setPicked(next); p.act(() => picksAction(p.slug, { answer: 'in', ids: next }), 'bring'); };
    inner = prompt && picked.length < MOST ? <YourPeople key={prompt.id} slug={p.slug} card={prompt} busy={p.busy} ask={() => { void promptAction(p.slug, prompt.id, 'ask'); ask(prompt.id); setLetGo(l => [...l, prompt.id]); }}
        notNow={() => { void promptAction(p.slug, prompt.id, 'not_now'); setLetGo(l => [...l, prompt.id]); }} /> : <>
      <p className="dl-big">Who should come with you?</p>
      {p.share ? <Share {...p} link={p.share} label="Your link · for friends not here yet" card={`${p.me.name ?? 'You'} ${p.me.name ? 'is' : 'are'} in · ${p.title}`} /> : <div className="dl-group"><p className="dl-note">Making your link…</p></div>}
      {p.classmate
        ? <div className="dl-group"><span className="dl-gtab">The class · they’ll see it’s from you</span>
            {maybes.length ? <Pick people={maybes} picked={picked} toggle={toggle} /> : <p className="dl-note">Everyone in the class is in.</p>}
          </div>
        : <div className="dl-group"><span className="dl-gtab">Said Maybe · tell them you’re in</span>
            {maybes.length ? <Pick people={maybes} picked={picked} toggle={toggle} /> : <p className="dl-note">Nobody has said Maybe yet. When someone does, they show here.</p>}
          </div>}
      {said}
    </>;
  } else if (p.step === 'maybe') {
    tab = 'I’d go with…';
    right = <button type="button" className="dl-x go" disabled={!picked.length && !words.trim()} onClick={() => p.setStep('send')}>Done{picked.length ? ` · ${picked.length}` : ''}</button>;
    inner = <Deck {...p} picked={picked} toggle={toggle} nameOf={nameOf} people={people} words={words} setWords={setWords} />;
  } else if (p.step === 'send') {
    const names = picked.map(nameOf);
    tab = 'Almost done';
    right = <button type="button" className="dl-x" onClick={() => p.setStep('maybe')}>Back</button>;
    inner = <form className="dl-pane-form" onSubmit={e => { e.preventDefault(); p.act(() => picksAction(p.slug, { answer: 'maybe', ids: picked, words, name, email }), null); }}>
      <p className="dl-big">{names.length ? `You’d go with ${list(names, 'or')}.` : `“${words.trim()}”`}</p>
      {!p.classmate && fields('name+email')}
      <button className="dl-send" disabled={p.busy}>{p.busy ? 'Saving' : names.length === 3 ? 'Send to all three' : names.length === 2 ? 'Send to both' : 'Send'}</button>
      <p className="dl-note">{!names.length ? 'Only you and the organizer see this.' : p.classmate ? 'They hear in a couple of hours. Nobody sees this unless they say yes.' : 'We email you once to check it’s you. Nobody sees this unless they say yes.'}</p>
      {said}
    </form>;
  } else {
    tab = 'Can’t';
    const knownMe = !!p.me.email;
    inner = <form className="dl-pane-form" onSubmit={e => { e.preventDefault(); p.act(() => cantAction(p.slug, knownMe ? {} : { email }), null); }}>
      <p className="dl-big">{p.state === 'in' ? 'Can’t make it after all? You’ll leave the count.' : 'Can’t make it? Thanks for saying.'}</p>
      {!knownMe && fields('email')}
      <button className="dl-send" disabled={p.busy}>{p.busy ? 'Saving' : 'Can’t make it'}</button>
      {said}
    </form>;
  }

  return <>
    <div className="dl-dim" onClick={p.close} />
    <section className="dl-pane" role="dialog" aria-modal="true" aria-label={tab}>
      <span className="dl-tab">{tab}</span>{right}
      {inner}
    </section>
  </>;
}

/** One of your people who is not in yet: Ask makes the pick, as any pick; Not now lets them go. Nothing says why. */
function YourPeople({ slug, card, busy, ask, notNow }: { slug: string; card: DeckCard; busy: boolean; ask: () => void; notNow: () => void }) {
  useEffect(() => { void promptAction(slug, card.id, 'shown'); }, [slug, card.id]);
  return <>
    <p className="dl-big">Who should come with you?</p>
    <div className="dl-deck">
      {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
      <img src={animal(card.face)} alt="" draggable={false} /><b>{card.name} isn’t in yet</b>
      <span>{card.name} will see it’s from you, within half an hour.</span>
    </div>
    <div className="dl-two"><button type="button" className="dl-b" onClick={notNow} disabled={busy}>Not now</button><button type="button" className="dl-send" onClick={ask} disabled={busy}>Ask {card.name}</button></div>
  </>;
}

/** The link, shown as the text it sends, with the three ways to send it. */
function Share({ link, label, card, photo, count }: PactProps & { link: { text: string; url: string }; label: string; card: string }) {
  const [copied, setCopied] = useState(false);
  // The server's address may be unset on localhost: the link is then made whole from this page's own. (The sheet
  // opens only after a press, so this never runs on the server.)
  const url = typeof location === 'undefined' ? link.url : new URL(link.url, location.href).href;
  const host = /^https?:\/\/([^/]+)/.exec(url)?.[1] ?? 'getloopdin.social', body = `${link.text} ${url}`;
  return <div className="dl-group"><span className="dl-gtab">{label}</span>
    <div className="dl-bubble">{link.text}
      <span className="dl-card">
        {/* eslint-disable-next-line @next/next/no-img-element -- the deal's own picture */}
        {photo && <img src={photo} alt="" />}
        <b>{card}</b><small>{host} · {count} in</small>
      </span>
    </div>
    <div className="dl-share">
      <a className="dl-chip go" href={`sms:?&body=${encodeURIComponent(body)}`}>Messages</a>
      <a className="dl-chip" href={`https://wa.me/?text=${encodeURIComponent(body)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <button type="button" className="dl-chip" onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy link'}</button>
    </div>
  </div>;
}

/** Faces to tap, with the dots for search when there are many. */
function Pick({ people, picked, toggle }: { people: DeckCard[]; picked: string[]; toggle: (id: string) => void }) {
  const [q, setQ] = useState<string | null>(null);
  const shown = people.filter(d => q === null ? true : d.name.toLowerCase().includes(q.toLowerCase())).slice(0, q === null ? 6 : 12);
  return <>
    {q !== null && <input className="dl-input" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name" aria-label="Search by name" />}
    <div className="dl-small">
      {shown.map(d => <button key={d.id} type="button" className={`dl-chip${picked.includes(d.id) ? ' on' : ''}`} aria-pressed={picked.includes(d.id)} onClick={() => toggle(d.id)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
        <img src={animal(d.face)} alt="" />{d.name}</button>)}
      {people.length > 6 && q === null && <button type="button" className="dl-chip more" aria-label="Search" onClick={() => setQ('')}>···</button>}
    </div>
  </>;
}

/** Maybe: one person at a time. Skip or "[Name] too"; a swipe does the same. Tabs along the top; the dots for the rest. */
function Deck(p: SheetProps & { picked: string[]; toggle: (id: string) => void; nameOf: (id: string) => string; people: Map<string, DeckCard>; words: string; setWords: (w: string) => void }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [view, setView] = useState<'deck' | 'more' | string>('deck');
  const [q, setQ] = useState('');
  const [link, setLink] = useState(false);
  const [dx, setDx] = useState(0);
  const down = useRef<number | null>(null);
  const left = p.deck.filter(d => !p.picked.includes(d.id) && !skipped.includes(d.id));
  const tabbed = view !== 'deck' && view !== 'more' ? p.people.get(view) : null;
  const now = tabbed ?? left[0] ?? null;
  const full = p.picked.length >= MOST;
  const add = (id: string) => { p.toggle(id); setView('deck'); };
  const skip = (id: string) => setSkipped(s => [...s, id]);

  const tabs = <div className="dl-tabs">
    {p.picked.map(id => <button key={id} type="button" className={`dl-chip on${view === id ? ' now' : ''}`} onClick={() => setView(view === id ? 'deck' : id)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
      <img src={animal(p.people.get(id)?.face ?? 1)} alt="" />{p.nameOf(id)}</button>)}
    {!tabbed && now && view === 'deck' && <span className="dl-chip now" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
      <img src={animal(now.face)} alt="" />{now.name}</span>}
    <button type="button" className={`dl-chip more${view === 'more' ? ' on' : ''}`} aria-label="Search and more" onClick={() => setView(view === 'more' ? 'deck' : 'more')}>···</button>
  </div>;

  if (view === 'more') {
    const found = p.deck.filter(d => !p.picked.includes(d.id) && (!q || d.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 4);
    return <>
      {tabs}
      <input className="dl-input big" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name" aria-label="Search by name" />
      <div className="dl-opts">
        {found.map(d => <button key={d.id} type="button" className="dl-opt" disabled={full} onClick={() => add(d.id)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
          <span className="dl-row"><img src={animal(d.face)} alt="" />{d.name}</span><small>{d.in ? 'in already' : 'add'}</small></button>)}
        <button type="button" className="dl-opt type" onClick={() => setLink(!link)}>Someone not here yet<small>send them a link</small></button>
        {link && <Share {...p} link={p.invite} label="The page’s link" card={p.title} />}
        <label className="dl-opt type say"><span>Say it your way</span>
          <input value={p.words} onChange={e => p.setWords(e.target.value)} placeholder="“if it’s on”" maxLength={200} aria-label="Say it your way" /></label>
      </div>
    </>;
  }

  if (!now) return <>
    {tabs}
    <div className="dl-deck empty"><b>{p.deck.length ? 'That’s everyone so far' : 'Nobody here yet'}</b><span>{p.deck.length ? 'Press the dots to search, send a link, or say it your way.' : 'Send a link to someone, or say it your way.'}</span></div>
    <div className="dl-two"><button type="button" className="dl-b" onClick={() => setSkipped([])} disabled={!skipped.length}>Start over</button><button type="button" className="dl-send" onClick={() => setView('more')}>More ways</button></div>
  </>;

  const swipe = {
    onPointerDown: (e: ReactPointerEvent) => { down.current = e.clientX; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); },
    onPointerMove: (e: ReactPointerEvent) => { if (down.current !== null) setDx(e.clientX - down.current); },
    onPointerUp: () => {
      if (dx > 80 && !full && !tabbed) add(now.id); else if (dx < -80 && !tabbed) skip(now.id);
      down.current = null; setDx(0);
    },
    onPointerCancel: () => { down.current = null; setDx(0); },
  };
  return <>
    {tabs}
    <div className="dl-deck" {...swipe} style={dx ? { translate: `${dx}px 0`, rotate: `${-1.5 + dx / 24}deg`, transition: 'none' } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
      <img src={animal(now.face)} alt="" draggable={false} /><b>{now.name}</b>
      {now.in ? <span className="dl-badge">In already · pick {now.name} and you’re in now</span> : <span>{now.said === null ? 'not in yet' : 'said Maybe'}</span>}
    </div>
    {tabbed
      ? <div className="dl-two"><button type="button" className="dl-b" onClick={() => { p.toggle(tabbed.id); setView('deck'); }}>Take off</button><button type="button" className="dl-send" onClick={() => setView('deck')}>Keep</button></div>
      : <div className="dl-two"><button type="button" className="dl-b" onClick={() => skip(now.id)}>Skip</button><button type="button" className="dl-send" disabled={full} onClick={() => add(now.id)}>{full ? 'Three is the most' : `${now.name} too`}</button></div>}
  </>;
}
