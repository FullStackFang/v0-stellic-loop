import type { Metadata } from 'next';
import { Kit } from '@/components/campus/kit';
import { RunCount } from './run';
import './run.css';

// The page the pitch's QR code opens on the judges' phones: the 6am run, and one I'm in. No sign-in.
export const metadata: Metadata = { title: '6am run, Arts Quad · Loopd', robots: { index: false } };

export default function RunPage() {
  return <><Kit own="cornell" yours={['cornell']} any={false} /><RunCount /></>;
}
