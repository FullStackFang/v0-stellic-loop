'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';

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
