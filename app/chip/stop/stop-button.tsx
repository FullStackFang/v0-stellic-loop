'use client';

import { useFormStatus } from 'react-dom';
import { SeatsWord } from '@/components/loading/seats';

/** The stop page's one button. While the stop is on its way it shows the app's small loader. */
export function StopButton() {
  const { pending } = useFormStatus();
  return <button className="ch-go" disabled={pending} aria-busy={pending}><SeatsWord on={pending} word="Stopping" plate>Stop monthly support</SeatsWord></button>;
}
