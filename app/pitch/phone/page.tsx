import type { Metadata } from 'next';
import { Kit } from '@/components/campus/kit';
import { PitchPhone } from './phone';
import '@/app/organizers/claim/claim.css';
import './phone.css';

// The phone in the pitch demo (public/demo/pitch.html shows it in a frame at phone width): the real campus screen and the
// organizer's cards, drawn from made-up data, one beat at a time. The presenter's page says which beat by a message.
export const metadata: Metadata = { title: 'Loopd', robots: { index: false } };

export default function PitchPhonePage() {
  return <><Kit own="cornell" yours={['cornell']} any={false} /><PitchPhone /></>;
}
