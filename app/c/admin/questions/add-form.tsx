'use client';

import { useActionState } from 'react';
import { FIELD_LABEL, FIELDS } from '@/lib/games/fields';
import { addQuestionAction } from './actions';
import { usePressWait } from '@/components/loading/press-wait';

/** Type a This or that question: the words, two sides and the profile field it checks. */
export function AddQuestion({ club }: { club: string }) {
  const [said, add, busy] = useActionState(addQuestionAction.bind(null, club), null);
  usePressWait(busy);
  return <form action={add} className="qa-add" aria-label="Add a question">
    <span className="qa-tab">Add a question</span>
    <input name="words" required maxLength={80} placeholder="Dinner or drinks?" aria-label="Question" />
    <input name="left" required maxLength={24} placeholder="Dinner" aria-label="One side" />
    <input name="right" required maxLength={24} placeholder="Drinks" aria-label="Other side" />
    <select name="field" aria-label="What it checks" defaultValue="does">{FIELDS.map(field => <option key={field} value={field}>{FIELD_LABEL[field]}</option>)}</select>
    <button className="qa-pill qa-ink" disabled={busy}>Add</button>
    {said && <span role="alert">{said}</span>}
  </form>;
}
