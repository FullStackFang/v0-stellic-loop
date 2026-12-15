import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { dollars } from '@/lib/dues/dues';
import { stopPage } from '@/lib/chip/chip';
import { stopGift } from '../../actions';
import { StopButton } from '../stop-button';
import { logged } from '@/lib/errors/logged';

// Where a monthly supporter stops their own gift (openspec chip-in, design D6): the address itself is the key.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Monthly support · Loopd', robots: { index: false } };

export default async function StopPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, found = await stopPage(db(), token).catch(logged('chip/stop/[token]: stopPage', null));
  return <main className="ch"><section className="ch-stop">
    {!found ? <div><h1>Nothing here</h1><p>This address does not match a monthly gift.</p></div>
      : found.ended ? <div><h1>Stopped</h1><p>Your {dollars(found.giftCents)} a month to {found.group} has ended. Nothing more is taken.</p></div>
      : <><div><h1>{dollars(found.giftCents)} a month to {found.group}</h1><p>Stop it here at any time. Nothing more is taken after.</p></div>
          <form action={stopGift.bind(null, token)}><StopButton /></form></>}
  </section></main>;
}
