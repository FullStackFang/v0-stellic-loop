'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import type { PortalAction } from '@/components/emba/portal-types';
import { useRun } from '../use-run';

// The setup strip on a group's Home (public/demo/mockups-group-suite.html, section 1). It is the one part of Home with
// a press of its own: "Hide" puts it away in this browser (openspec organizer-home, design D5).

export type StepShown = { key: string; label: string; href: string; done: boolean };

const KEY = 'loop.home.steps.hidden';
const listeners = new Set<() => void>();
// Used when the browser refuses storage (a private window, say): the strip still hides until the page is left.
let kept = '';
const read = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return kept; } };
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => { listeners.delete(listener); window.removeEventListener('storage', listener); };
}
function hide(id: string) {
  kept = [...new Set([...read().split(' ').filter(Boolean), id])].join(' ');
  try { localStorage.setItem(KEY, kept); } catch { /* kept in memory above */ }
  for (const listener of listeners) listener();
}

/** The steps of setting a group up, each a pill that leads to its page: done ones filled, the next one dark. */
export function SetupSteps({ id, steps }: { /** The group, so hiding one group's steps leaves another's. */ id: string; steps: StepShown[] }) {
  const hidden = useSyncExternalStore(subscribe, read, () => '').split(' ').includes(id);
  if (hidden) return null;
  const next = steps.find(step => !step.done)?.key;
  return <section className="lp-mb-card gs-steps" aria-labelledby="steps-title">
    <div className="gh-top"><h2 id="steps-title">{steps.length === 5 ? 'Set up in five steps' : 'Set up your group'}</h2><button type="button" className="lp-mb-quiet" onClick={() => hide(id)}>Hide</button></div>
    <nav className="gh-steps" aria-label="Setup steps" style={{ '--n': steps.length } as React.CSSProperties}>
      {steps.map((step, at) => <Link key={step.key} href={step.href} data-is={step.done ? 'done' : step.key === next ? 'now' : undefined} aria-label={`${step.label}: ${step.done ? 'done' : 'to do'}`}><i>{at + 1}</i>{step.label}</Link>)}
    </nav>
  </section>;
}

/**
 * The line under the week's note: where the note comes from, and Pro. Pro is shown on every group: a group without it
 * is offered it with one press, which takes no payment and puts the person on the list (design D7).
 */
export function ProLine({ scope, pro, asked, written, action }: { scope: { orgId: string; loopId: string }; /** The group is on Pro. */ pro: boolean; /** This person already asked. */ asked: boolean; /** The note above was written for the group this week. */ written: boolean; action: PortalAction }) {
  const { result, pending, run } = useRun();
  const listed = asked || result.status === 'success';
  return <div className="gh-pro">
    <span role={result.status === 'error' ? 'alert' : 'status'}>{result.status !== 'idle' ? result.message
      : pro ? (written ? 'Written for you this Monday, from your group\u2019s numbers.' : 'Written from your group\u2019s numbers. Pro writes it for you each Monday.')
      : listed ? 'You\u2019re on the list. We\u2019ll tell you when Pro opens.' : 'Written from your group\u2019s numbers. Pro writes it for you each Monday.'}</span>
    {pro ? <b className="gs-pill" data-is="pro">Pro</b> : listed ? <b className="gs-pill">On the list</b>
      : <button type="button" className="lp-mb-go" disabled={pending} onClick={() => run(action, scope)}>Get Pro</button>}
  </div>;
}
