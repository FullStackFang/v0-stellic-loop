import type { Metadata } from 'next';
import Link from 'next/link';
import { Legal, type LegalPart } from '@/components/Legal';
import { RemoveForm } from './remove-form';

export const metadata: Metadata = { title: 'Remove me · Loopd' };

// Remove me (openspec browser-agent-cross-service, design D13): for someone who never joined Loopd and was on a guest
// list a member's page showed. No sign-in.
const PARTS: LegalPart[] = [
  { id: 'what', name: 'What Loopd has', short: 'A code for your profile, never your name.',
    full: <>When a Loopd member opens a Luma event they are going to, Loopd keeps a code for each guest the page shows: a number made from the guest’s Luma profile, which names no one and cannot be turned back into the profile without Loopd’s key. It is used only to tell which members keep going to things together. Your name, picture and profile are never kept.</> },
  { id: 'remove', name: 'Remove me', short: 'Give your profile link; the code goes for good.',
    full: <><RemoveForm />Loopd deletes the code made from that profile, and everything about which events it was at, and never keeps it again. The page says the same thing whether or not there was anything to delete.</> },
  { id: 'more', name: 'More', short: 'How Loopd handles data.', full: <>See <Link href="/privacy#extension">Privacy</Link>.</> },
];

export default function RemoveMe() {
  return <Legal title="Remove me" updated="December 5, 2026" gist="For guests who never joined Loopd." parts={PARTS} />;
}
