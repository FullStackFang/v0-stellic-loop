'use client';

import { useState, useTransition } from 'react';
import { clearKept, findMyGroups, interestedFromFind, joinFromFind, keepFromFind, type Found } from './actions';
import { usePressWait } from '@/components/loading/press-wait';

/** What the person copies into any assistant: it asks for the list only, in the shape find_groups takes. */
export const FIND_PROMPT = 'From my calendar and email this term if you can see them, or else by asking me one question: list what I am into as up to 15 short phrases of activities and kinds of club, such as climbing, consulting club, Thursday trivia. Each at most 40 letters. No names, addresses, numbers or message text. Reply with the phrases only, separated by commas.';

const list = (names: string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');

/** Step 1, the prompt to copy; step 2, the box and Find my groups; then the list, with Join and Keep. Signed out, the press asks for a school email. */
export function FindForm({ signIn, kept: keptAtFirst }: { signIn: string | null; kept: string[] }) {
  const [text, setText] = useState(''), [found, setFound] = useState<Found | null>(null), [copied, setCopied] = useState(false), [busy, start] = useTransition();
  usePressWait(busy);
  const [said, setSaid] = useState<Record<string, { ok: boolean; message: string; href?: string }>>({}), [kept, setKept] = useState(keptAtFirst), [keepSaid, setKeepSaid] = useState<'ask' | 'kept' | 'no'>('ask');
  const [interested, setInterested] = useState(false), [asked, setAsked] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(FIND_PROMPT); setCopied(true); } catch { setCopied(false); } };
  const find = () => { if (signIn) { setAsked(true); return; } start(async () => { setSaid({}); setKeepSaid('ask'); setInterested(false); setFound(await findMyGroups(text)); }); };
  const join = (loopId: string) => start(async () => { const result = await joinFromFind(loopId); setSaid(was => ({ ...was, [loopId]: result })); });
  const keep = (phrases: string[]) => start(async () => { const result = await keepFromFind(phrases); if (result.ok) { setKept(result.kept); setKeepSaid('kept'); } });
  const clear = () => start(async () => { if ((await clearKept()).ok) setKept([]); });
  const mark = (id: string) => start(async () => { if ((await interestedFromFind(id, !interested)).ok) setInterested(!interested); });
  const ok = found?.ok ? found : null, none = ok && !ok.groups.length && !ok.event && !ok.wants.length;
  return <div className="cs-ns-two">
    <section className="cs-ns-tk"><span className="cs-ns-tab">1 · Ask your assistant</span>
      <p>Copy this and paste it into Claude, ChatGPT or any assistant. It gives you back a short list of what you are into. Loopd never sees your mail or calendar.</p>
      <div className="cs-ns-row"><button type="button" className="cs-btn go" onClick={copy}>{copied ? 'Copied' : 'Copy the prompt'}</button></div>
    </section>
    <section className="cs-ns-tk"><span className="cs-ns-tab">2 · Paste what it said</span>
      <form className="cs-ns-row" onSubmit={event => { event.preventDefault(); find(); }}>
        <input className="cs-ns-box" value={text} onChange={event => setText(event.target.value)} maxLength={2000} placeholder="climbing, running, board games" aria-label="What your assistant said" />
        <button className="cs-btn go" disabled={busy || !text.trim()}>Find my groups</button>
      </form>
      {asked && signIn && <><p role="alert">Sign in with your school email to see your groups.</p><div className="cs-ns-row"><a className="cs-btn go" href={signIn}>Sign in</a></div></>}
      {found && !found.ok && <p role="alert">{found.message}</p>}
    </section>
    {ok && <section className="cs-ns-tk cs-ns-wide"><span className="cs-ns-tab">{none ? 'Nothing fits yet' : `For you at ${ok.campus}`}</span>
      {none && <><p>Nothing at {ok.campus} fits those yet.</p><div className="cs-ns-row"><a className="cs-btn go" href={ok.campusPage}>See what is on</a></div></>}
      {ok.groups.map(group => { const result = said[group.loopId];
        return <div className="cs-ns-me" key={group.loopId}><span><b>{group.name}</b>
          <small>{group.members} {group.members === 1 ? 'member' : 'members'}{group.next ? ` · next: ${group.next.title}, ${group.next.day} ${group.next.time}${group.next.place ? `, ${group.next.place}` : ''}` : ''}{group.known.length ? ` · you know ${list(group.known)}` : ''}</small>
          {result && <small role={result.ok ? 'status' : 'alert'}>{result.message}</small>}</span>
          {group.join === 'in' ? <small>You are in</small> : result?.href ? <a className="cs-btn go" href={result.href}>Open</a> : !result?.ok && <button type="button" className="cs-btn go" disabled={busy} onClick={() => join(group.loopId)}>{group.join === 'ask' ? 'Ask to join' : 'Join'}</button>}
        </div>; })}
      {ok.event && <div className="cs-ns-me"><span><b>{ok.event.title}</b><small>This week · {ok.event.day} {ok.event.time}{ok.event.place ? `, ${ok.event.place}` : ''}{ok.event.known.length ? ` · ${list(ok.event.known)} going` : ok.event.going ? ` · ${ok.event.going} going` : ''}</small></span>
        {ok.event.mine ? <small>You are in</small> : <button type="button" className="cs-btn" aria-pressed={interested} disabled={busy} onClick={() => mark(ok.event!.id)}>Interested</button>}</div>}
      {ok.wants.map(want => <div className="cs-ns-me" key={want.title}><span><b>{want.title}</b><small>No group yet. {want.count} {want.count === 1 ? 'person wants' : 'people want'} it.</small></span><a className="cs-btn" href={ok.campusPage}>I want this</a></div>)}
      {!none && (keepSaid === 'ask' ? <><p>Keep these {ok.phrases.length} words, so Loopd suggests better things each week? Nothing about you is kept unless you press Keep.</p>
        <div className="cs-ns-row"><button type="button" className="cs-btn go" disabled={busy} onClick={() => keep(ok.phrases)}>Keep</button><button type="button" className="cs-btn" onClick={() => setKeepSaid('no')}>Not now</button></div></>
        : <p role="status">{keepSaid === 'kept' ? 'Kept. Change or clear them below.' : 'Nothing about you was kept.'}</p>)}
    </section>}
    {kept.length > 0 && <section className="cs-ns-tk cs-ns-wide"><span className="cs-ns-tab">Your kept words</span>
      <div className="cs-ns-me"><span><b>{kept.join(', ')}</b><small>Only you see these. Loopd uses them to suggest things for you.</small></span><button type="button" className="cs-btn" disabled={busy} onClick={clear}>Clear</button></div>
    </section>}
  </div>;
}
