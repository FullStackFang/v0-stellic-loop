import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { pactReady } from '@/lib/campus/pact';
import { inviteView, openInvite, pactToken } from '@/lib/campus/pact-send';
import { answerAction } from './actions';
import { AnswerSteps } from '@/components/asks/answer-steps';
import { DEALS } from '@/lib/deal/pledge';
import { sharePreview } from '@/lib/share-preview';
import { logged } from '@/lib/errors/logged';

// What an invitation's buttons open (openspec im-in-if, design D11; public/demo/mockups-im-in-if.html "What Sam opens"):
// the nudge, the event, I'm in and Not this time. Everything on it comes from inviteView, which names a sender only for
// a close tie. Opening it records "opened" and nothing else; only a press answers. The question is the first screen a
// group's headcount opens with (openspec tool-members, components/asks/answer-steps.tsx), here with yes and no only.


type Props = { params: Promise<{ token: string }> };

/** What the invitation shows in a chat: the event, when and where, and its deal's picture. Reading it records nothing. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const view = await pactReady(db()).catch(logged('if/[token]: pactReady', false)) ? await inviteView(db(), (await params).token).catch(logged('if/[token]: inviteView', null)) : null;
  if (!view) return { title: 'Loopd', robots: { index: false } };
  const { about } = view, description = `${about.date.full}, ${about.time} · ${about.where}`;
  const deal = view.slug ? DEALS[view.slug] : null;
  return { title: `${about.title} · Loopd`, description, robots: { index: false }, ...sharePreview(about.title, description, deal?.share) };
}

export default async function IfPage({ params }: Props) {
  const { token } = await params;
  if (!await pactReady(db()).catch(logged('if/[token]: pactReady', false))) notFound();
  const view = await inviteView(db(), token);
  if (!view) notFound();
  await openInvite(db(), view.partyId);
  const { about } = view, stop = `/api/if-link/${pactToken('stop', view.partyId, view.eventKey)}`;
  const facts = `${about.title} · ${about.date.full} ${about.time} · ${about.where}`;
  const perk = !!about.offer && about.offer.at <= 0;
  const deal = about.offer ? perk ? `${about.offer.line} for everyone in. ${about.going} in.` : about.going >= about.offer.at ? `It’s on: ${about.offer.line}. ${about.going} in.` : `${about.offer.line} once ${about.offer.at} are in. ${about.going} so far.` : `${about.going} in so far.`;
  const said = view.going || view.answer === 'yes' ? 'yes' : view.answer === 'no' ? 'no' : null;

  return <main className="dl-full">
    {said === 'yes' ? <>
      <h1>You’re in.</h1>
      <p>{facts}<br />{deal}<br />{view.email ? `We’ll write to ${view.email} ${perk ? 'before it starts' : 'when it’s on'}.` : perk ? 'See you there.' : 'We’ll tell you when it’s on.'}</p>
      <a className="dl-send" href={view.page}>{view.slug ? 'See who’s in' : 'See the event'}</a>
    </> : said === 'no' ? <>
      <h1>Not this time.</h1>
      <p>{facts}<br />Thanks for saying. Change your mind any time on the event’s page.</p>
      <a className="dl-b" href={view.page}>See the event</a>
    </> : <AnswerSteps about={facts} title={`${view.who} ${view.one ? 'wants' : 'want'} you there.`} hint={deal} answer={null}
      choices={[{ label: 'I’m in', tone: 'yes', run: answerAction.bind(null, token, true) }, { label: 'Not this time', tone: 'no', run: answerAction.bind(null, token, false) }]} />}
    <div className="dl-small">
      <Link className="dl-chip" href="/privacy">Privacy</Link>
      <a className="dl-chip" href={stop}>Don’t send me these</a>
    </div>
  </main>;
}
