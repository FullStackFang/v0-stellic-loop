'use client';
import type { ReactNode } from 'react';
import { FaceDot, Tile } from '@/components/campus/screen';
import type { Ticket } from '@/lib/campus/view';

/**
 * One ticket of the campus week, drawn with the campus screen's own markup and classes (components/campus/screen.tsx,
 * `card` and `stub`), for the pitch pages that are not the campus screen: the judges' /run and Sam's club. `act` is the
 * button at the end of the stub, which on those pages is not the screen's own action.
 */
export function PitchTicket({ ticket, act }: { ticket: Ticket; act?: ReactNode }) {
  const deal = ticket.stub;
  return <article className="cs-ev" data-id={ticket.id}>
    <div className="cs-top"><Tile top={ticket.day} big={ticket.time} met={deal.kind === 'group' && deal.state === 'met'} />
      <div className="cs-body"><h3>{ticket.title}</h3><p>{ticket.tags.map(tag => <b key={tag} className="cs-at">@{tag}</b>)}{[ticket.by, ticket.place].filter(Boolean).join(' · ')}</p></div></div>
    {deal.kind === 'group'
      ? <div className={`cs-mech ${deal.state === 'met' ? 'met' : deal.state === 'near' ? 'near' : ''}`}>
          <span className="cs-seats">{deal.seats.map((seat, at) => seat.face ? <FaceDot key={at} face={seat.face} />
            : <i key={at} className={`cs-seat ${seat.taken ? 'taken' : ''} ${at === deal.seats.findIndex(each => !each.taken) ? 'next' : ''}`} role="img" aria-label={seat.taken ? 'A seat someone has taken' : 'An empty seat'} />)}</span>
          <div className="cs-what"><small>Group reward from {deal.giver}</small><b>{deal.text}</b><span>Group of {deal.need} · {deal.say}</span></div>
          {act && <span className="cs-act">{act}</span>}</div>
      : <div className="cs-mech none"><div className="cs-what"><span>{deal.say}</span></div>{act && <span className="cs-act">{act}</span>}</div>}
  </article>;
}
