import type { Metadata } from 'next';
import { Kit } from '@/components/campus/kit';
import { PitchTwo } from './two';
import '@/app/organizers/claim/claim.css';
import '../phone/phone.css';
import './two.css';

// One of the two phones in the two-sided pitch video (public/demo/pitch-two.html): ?side=a is Priya, who goes to
// things; ?side=o is Sam, who runs the Running Club.
export const metadata: Metadata = { title: 'Loopd', robots: { index: false } };

export default async function PitchTwoPage({ searchParams }: { searchParams: Promise<{ side?: string; beat?: string }> }) {
  const { side, beat } = await searchParams;
  return <><Kit own="cornell" yours={['cornell']} any={false} /><PitchTwo side={side === 'o' ? 'o' : 'a'} start={Math.min(8, Math.max(1, Number(beat) || 1))} /></>;
}
