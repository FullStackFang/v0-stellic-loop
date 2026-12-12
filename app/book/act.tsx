'use client';

import { useActionState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { Said } from './actions';
import { usePressWait } from '@/components/loading/press-wait';

// The browser pieces of a group booking: a form that says what went wrong under its button, the button that waits
// while it saves, and the receipt's print button.

/** A press: the form's fields go to `action`, and a refusal comes back as words under it. */
export function Act({ action, children, className }: { action: (state: Said, data: FormData) => Promise<Said>; children: ReactNode; className?: string }) {
  const [state, submit] = useActionState(action, null);
  return <form action={submit} className={className}>
    {children}
    {state?.error && <p className="wn-note bad bk-said" role="alert">{state.error}</p>}
  </form>;
}

/** The form's button: it says it is saving until the page comes back. */
export function Press({ children, className = 'cs-btn', name, value }: { children: ReactNode; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  usePressWait(pending);
  return <button type="submit" className={className} disabled={pending} name={name} value={value} aria-busy={pending}>{children}</button>;
}

/** Opens the browser's print box, where "Save as PDF" makes the file. */
export function Print() {
  return <button type="button" className="cs-btn go" onClick={() => window.print()}>Save as PDF</button>;
}
