'use client';

import { useState } from 'react';
import type { PortalAction } from '@/components/emba/portal-types';
import { useRun } from '../use-run';
import { Said, Switch, type PayShown } from './money-panel';

// Chip in on a group's Money page, for its owners and organizers (openspec chip-in): switch it on, say what it is
// for and which three amounts are offered, copy the link, and see who gave: hide a gift, refund it, stop a monthly one.

type Scope = { orgId: string; loopId: string };
export type ChipShown = { on: boolean; line: string; presets: string[] };
export type GiftShown = { id: string; name: string; message: string; gave: string; refunded: boolean; private: boolean; hidden: boolean; /** A monthly gift still running: its id, to stop it. */ subId: string | null; late: boolean };

export function ChipCard({ scope, pay, link, chip, gifts, once, monthly, actions }: { scope: Scope; pay: PayShown; /** The open page's full address. */ link: string; chip: ChipShown; gifts: GiftShown[]; once: number; monthly: number;
  actions: { save: PortalAction; hide: PortalAction; refund: PortalAction; stop: PortalAction } }) {
  const { result, pending, run } = useRun();
  const [line, setLine] = useState(chip.line), [presets, setPresets] = useState(chip.presets), [copied, setCopied] = useState(false);
  // A refund sends money back and a stop ends a gift, so each pill is pressed twice.
  const [armed, setArmed] = useState<string | null>(null);
  const save = (on: boolean) => run(actions.save, { ...scope, on: String(on), line, presets: presets.join(','), goalCount: '', goalLine: '' }, on === chip.on ? 'Saved.' : undefined);
  const twice = (key: string, word: string, sure: string, go: () => void) => armed === key
    ? <button type="button" className="lp-mb-quiet" data-armed disabled={pending} onBlur={() => setArmed(null)} onClick={() => { setArmed(null); go(); }}>{sure}</button>
    : <button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => setArmed(key)}>{word}</button>;
  return <section className="lp-mb-card" aria-labelledby="chip-title"><h2 id="chip-title">Giving page {once + monthly > 0 && <span>{once} once · {monthly} monthly</span>}</h2>
    <form onSubmit={event => { event.preventDefault(); save(chip.on); }}>
      <div className="gs-way" data-on={(pay === 'ready' && chip.on) || undefined}><div><b>A page anyone can give on</b><small>Once or monthly, by card. Giving once is free. Loopd takes 3% of monthly.</small></div>
        {pay === 'soon' ? <b className="gs-pill" data-is="soon">Coming soon</b>
          : pay !== 'ready' ? <b className="gs-pill" data-is="wait">Set up Loopd Pay first</b>
          : <Switch on={chip.on} set={save} label="Giving page" disabled={pending} />}</div>
      {pay === 'ready' && <>
        <div className="gs-row"><span>What it is for</span><input className="lp-mb-field" maxLength={120} value={line} onChange={event => setLine(event.target.value)} placeholder="A second shell for the spring" aria-label="What it is for" disabled={pending} /></div>
        <div className="gs-row"><span>Amounts, in dollars</span>{presets.map((amount, at) => <input key={at} className="gs-amount" inputMode="decimal" required value={amount} aria-label={`Amount ${at + 1} in dollars`} disabled={pending}
          onChange={event => setPresets(presets.map((each, k) => k === at ? event.target.value : each))} />)}
          <button className="lp-mb-go" disabled={pending}>Save</button></div>
        {chip.on && <div className="gs-row"><span>{copied ? 'Copied. Send it to anyone.' : link.replace(/^https?:\/\//, '')}</span>
          <button type="button" className="lp-mb-quiet" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copy again' : 'Copy the link'}</button>
          <a className="lp-mb-quiet" href={link} target="_blank" rel="noreferrer">Open</a></div>}
      </>}
    </form>
    {gifts.length > 0 && <div>{gifts.map(gift => <div className="lp-mb-mini" key={gift.id}><div><b>{gift.name || 'Someone'} · {gift.gave}</b>
      <span>{gift.refunded ? 'Refunded' : [gift.late && 'This month failed', gift.private && 'Private', gift.hidden && 'Hidden', gift.message].filter(Boolean).join(' · ') || 'No message'}</span></div>
      {!gift.refunded && !gift.private && <button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => run(actions.hide, { ...scope, chipId: gift.id, hidden: String(!gift.hidden) })}>{gift.hidden ? 'Show' : 'Hide'}</button>}
      {gift.subId && twice(`stop-${gift.id}`, 'Stop', 'Stop it for good', () => run(actions.stop, { ...scope, subId: gift.subId! }))}
      {!gift.refunded && twice(`refund-${gift.id}`, 'Refund', 'Refund it all', () => run(actions.refund, { ...scope, chipId: gift.id }))}
    </div>)}</div>}
    <Said result={result} />
  </section>;
}
