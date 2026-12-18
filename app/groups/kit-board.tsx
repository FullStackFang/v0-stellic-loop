'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { ToolIcon } from '@/components/tools/tool-icon';
import { KitCard, type Brand } from '@/components/kit/card';
import { editPost, markAs } from '@/app/groups/kit-actions';
import { allCaptions, copyChecks, FIELDS, kitState, LAYOUTS, lineOf, refusedReady, SIZES, STATES, type Post, type SizeKey } from '@/lib/kit/kit';
import type { Kit } from '@/lib/kit/store';

const THUMB = 84;
const day = (post: Post) => post.state === 'asset' ? 'For the room' : post.postDay ? [new Date(`${post.postDay}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }), post.postTime].filter(Boolean).join(', ') : 'Any day';
const linesAt = (post: Post, size: SizeKey) => Object.fromEntries(Object.keys({ ...post.lines, ...post.bySize[size] }).map(key => [key, lineOf(post, key, size)]));

/** LaunchBrief's layout check, on the shown card: no text outside the card, and no block of it over another. */
function fits(card: HTMLElement): boolean {
  const box = card.getBoundingClientRect(), range = document.createRange(), walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) if (rect.left < box.left - 1 || rect.right > box.right + 1 || rect.top < box.top - 1 || rect.bottom > box.bottom + 1) return false;
  }
  const blocks = [...card.querySelectorAll('[data-block]')].map(each => each.getBoundingClientRect());
  return !blocks.some((a, i) => blocks.some((b, j) => j > i && a.left < b.right && b.left < a.right && a.top < b.bottom - 1 && b.top < a.bottom - 1));
}

/**
 * A kit's board (openspec tool-nat, "The board and post states", "The whole kit at once"): every post in posting
 * order, the open post with its picture following its lines as they are typed, a caption per channel to copy, and
 * the schedule of the whole kit. Edits save themselves; Ready and Posted are presses; Loopd posts nothing.
 */
export function KitBoard({ scope, base, kit }: { scope: { orgId: string; loopId: string }; base: string; kit: Kit }) {
  const brand: Brand = useMemo(() => ({ name: kit.brand.name, sub: kit.brand.sub, logo: kit.brand.picture ? `/animals/group/${kit.brand.picture}` : null,
    accent: kit.brand.accent, deep: kit.brand.deep, dark: kit.brand.dark, amber: kit.brand.amber, paper: kit.brand.paper, ink: kit.brand.ink }), [kit.brand]);
  const [posts, setPosts] = useState(kit.posts), [at, setAt] = useState(0), [tab, setTab] = useState<'kit' | 'schedule'>('kit');
  const post = posts[at], [size, setSize] = useState<SizeKey>(post.sizes[0]), [channel, setChannel] = useState(post.channels[0] ?? '');
  const [ok, setOk] = useState(true), [said, setSaid] = useState(''), [flash, setFlash] = useState(''), [pending, start] = useTransition();
  const view = useRef<HTMLDivElement>(null), [box, setBox] = useState(360), dirty = useRef<string | null>(null);
  // A size with its own wording of a line, as LaunchBrief's titleBySize.
  const only = post.bySize[size] !== undefined;
  const [w, h] = SIZES[size], asset = post.state === 'asset', state = kitState(posts);

  const open = (index: number) => { const next = posts[index]; setAt(index); setSize(next.sizes[0]); setChannel(next.channels[0] ?? ''); setSaid(''); setTab('kit'); };
  const change = (edit: (old: Post) => Post) => { dirty.current = post.id; setPosts(all => all.map((each, index) => index === at ? edit(each) : each)); };
  const setLine = (key: string, text: string) => change(old => only ? { ...old, bySize: { ...old.bySize, [size]: { ...old.bySize[size], [key]: text } } } : { ...old, lines: { ...old.lines, [key]: text } });
  const wordForSize = () => change(old => ({ ...old, bySize: only ? Object.fromEntries(Object.entries(old.bySize).filter(([each]) => each !== size)) : { ...old.bySize, [size]: {} } }));
  const save = async (target: Post) => { const result = await editPost({ ...scope, postId: target.id, lines: target.lines, bySize: target.bySize, captions: target.captions });
    if (!result.ok) setSaid(result.message); else setPosts(all => all.map(each => each.id === target.id ? { ...each, state: result.state } : each)); };

  // Edits save themselves a moment after the typing stops.
  useEffect(() => { if (dirty.current !== post.id) return; const timer = setTimeout(() => { dirty.current = null; void save(post); }, 700); return () => clearTimeout(timer); }, [post]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = view.current; if (!el) return; const watch = new ResizeObserver(() => setBox(el.clientWidth)); watch.observe(el); return () => watch.disconnect(); }, [tab]);
  // The card is measured once its font is in: before that every line has the wrong width.
  useEffect(() => { let live = true; void document.fonts.ready.then(() => { const card = view.current?.firstElementChild?.firstElementChild; if (live && card instanceof HTMLElement) setOk(fits(card)); }); return () => { live = false; }; }, [post, size, box, tab]);

  const press = (next: 'draft' | 'ready' | 'posted') => start(async () => {
    if (dirty.current === post.id) { dirty.current = null; await save(post); }
    const result = await markAs({ ...scope, postId: post.id, state: next, fits: ok });
    if (!result.ok) return setSaid(result.message);
    setSaid(''); setPosts(all => all.map(each => each.id === post.id ? { ...each, state: result.state } : each));
  });
  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); setFlash(what); } catch { setFlash('Copy did not work here'); } setTimeout(() => setFlash(''), 1800); };
  const caption = post.captions[channel] ?? '', refused = refusedReady(post, ok), checks = asset ? [] : copyChecks(caption, kit.brand.avoid);
  const nextState = post.state === 'draft' ? ['ready', 'Mark it Ready'] as const : post.state === 'ready' ? ['posted', 'Mark it Posted'] as const : ['draft', 'Back to Draft'] as const;

  return <section className="hub-flow kit kit-board" aria-label={`Campaign kit: ${kit.title}`}>
    <div className="hub-fhead"><ToolIcon tool="out" size="small" /><b>{kit.title}</b>
      <span className="kit-tabs" role="tablist"><button type="button" role="tab" className="hub-mini" aria-selected={tab === 'kit'} onClick={() => setTab('kit')}>The kit</button>
        <button type="button" role="tab" className="hub-mini" aria-selected={tab === 'schedule'} onClick={() => setTab('schedule')}>The schedule</button></span>
      <Link className="hub-x" href={`${base}/tools/kit`} aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg></Link></div>
    {tab === 'kit' ? <div className="hub-fbody kit-body">
      <div className="kit-strip">{posts.map((each, index) => <button type="button" className="kit-th" key={each.id} aria-current={index === at || undefined} aria-label={`${each.title}, ${day(each)}, ${STATES[each.state]}`} onClick={() => open(index)}>
        <span className="kit-pic" aria-hidden="true"><span style={{ zoom: THUMB / 1080 }}><KitCard layout={each.layout} lines={linesAt(each, '1080x1080')} size="1080x1080" brand={brand} /></span></span>
        <b>{each.title}</b><small>{day(each)}</small><span className="kit-st" data-is={each.state}>{STATES[each.state]}</span></button>)}</div>
      <div className="kit-ed" data-asset={asset || undefined}>
        <div className="kit-stage"><div className="kit-view" ref={view}><span style={{ zoom: Math.min(box / w, box / h) }}><KitCard layout={post.layout} lines={linesAt(post, size)} size={size} brand={brand} /></span></div>
          <div className="kit-pills" role="group" aria-label="Size">{post.sizes.map(each => <button type="button" className="hub-mini" key={each} aria-pressed={each === size} onClick={() => setSize(each)}>{SIZES[each][2]}</button>)}</div>
          <div className="kit-pills"><span className="kit-chip" data-warn={!ok || undefined}>{ok ? `${w * 2} × ${h * 2} px` : `A line runs off the card at ${SIZES[size][2]}.`}</span><span className="kit-sp" />
            <a className="hub-mini" data-dark href={`/api/kit/post/${post.id}?size=${size}`} download>PNG</a></div></div>
        <div className="kit-col"><div className="kit-pills"><span className="kit-lab">{LAYOUTS[post.layout]}</span><span className="kit-st" data-is={post.state}>{STATES[post.state]}</span><span className="kit-sp" />
            {!asset && <button type="button" className="hub-mini" onClick={() => press(nextState[0])} disabled={pending || (post.state === 'draft' && refused !== null)} title={post.state === 'draft' && refused ? refused : undefined}>{nextState[1]}</button>}</div>
          {FIELDS[post.layout].map(field => <label className="kit-fld" key={field.key}><span>{field.label}{field.fact ? ' · from the event' : ''}</span>
            <input value={only ? lineOf(post, field.key, size) : post.lines[field.key] ?? ''} maxLength={field.long ? 600 : 200} onChange={event => setLine(field.key, event.target.value)} /></label>)}
          <div className="kit-pills"><span className="kit-chip" data-warn={(said || (post.state === 'draft' && refused && !asset)) ? true : undefined}>{said || (post.state === 'draft' && !asset && refused) || 'A | starts a new line. *Stars* take the accent colour.'}</span>
            {post.sizes.length > 1 && <button type="button" className="hub-mini" aria-pressed={only} onClick={wordForSize}>Word it for {SIZES[size][2]} only</button>}</div></div>
        <div className="kit-col">{asset ? <p className="kit-none">A card for the room has no caption and no posting day. Download it and put it on the screen.</p> : <>
          <div className="kit-pills" role="group" aria-label="Channel">{post.channels.map(each => <button type="button" className="hub-mini" key={each} aria-pressed={each === channel} onClick={() => setChannel(each)}>{each}</button>)}<span className="kit-sp" />
            <button type="button" className="hub-mini" data-dark onClick={() => copy(caption, 'Copied')}>{flash || 'Copy'}</button></div>
          <textarea className="kit-cap" aria-label={`${channel} caption`} spellCheck value={caption} maxLength={4000} onChange={event => change(old => ({ ...old, captions: { ...old.captions, [channel]: event.target.value } }))} />
          <div className="kit-pills"><span className="kit-chip" data-warn={checks.length ? true : undefined}>{checks.length ? `Copy check: ${checks.join('. ')}` : 'Loopd posts nothing. You copy it when it is Ready.'}</span></div>
          <div className="kit-pills"><a className="hub-mini" href={`https://wa.me/?text=${encodeURIComponent(post.captions.WhatsApp ?? caption)}`} target="_blank" rel="noopener noreferrer">Share to WhatsApp</a></div></>}</div>
      </div>
    </div> : <div className="hub-fbody"><h2>The schedule</h2><p className="hub-hint">Every post in the order it goes out. Loopd posts nothing: you copy each one when it is Ready.</p>
      <div className="kit-pills"><span className="kit-lab">{state.state === 'draft' ? `Draft · ${state.ready} of ${state.toPost} Ready` : STATES[state.state]}</span><span className="kit-sp" />
        <button type="button" className="hub-mini" onClick={() => copy(allCaptions(posts), 'Captions copied')}>{flash || 'Copy all captions'}</button>
        <a className="hub-mini" data-dark href={`/api/kit/${kit.id}/zip`} download>Download all</a></div>
      <div className="kit-rows">{posts.map((each, index) => <button type="button" className="kit-row" key={each.id} onClick={() => open(index)}>
        <span><b>{each.title}</b><small>{[day(each), LAYOUTS[each.layout], each.channels.join(', ') || 'no caption', each.sizes.length === 1 ? SIZES[each.sizes[0]][2] : `${each.sizes.length} sizes`].join(' · ')}</small></span>
        <span className="kit-st" data-is={each.state}>{STATES[each.state]}</span></button>)}</div>
    </div>}
    <div className="hub-acts"><Link className="hub-mini" href={`${base}/tools/kit`}>All campaigns</Link>
      {tab === 'kit' ? <button type="button" className="hub-start" onClick={() => setTab('schedule')}>See the schedule</button> : <button type="button" className="hub-start" onClick={() => setTab('kit')}>Back to the kit</button>}</div>
  </section>;
}
