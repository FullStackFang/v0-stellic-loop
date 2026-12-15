import Link from 'next/link';
import type { ReactNode } from 'react';
import { groupPath } from '@/lib/emba/group-path';
import { GAMES_FEWEST, GAME_PATH, type ClubShelf } from '@/lib/games/shelf';
import { GameIcon } from './game-icons';

/** A shelf of the Games page: a block with its name on a tab (public/demo/mockups-games-one-place.html, A). */
export function Shelf({ name, note, count, shut = false, children }: { name: string; note?: string; count?: string; shut?: boolean; children: ReactNode }) {
  return <section className={`cs-gs${shut ? ' shut' : ''}`} aria-label={name}>
    <h2 className="cs-gs-tab">{name}{note && <small> {note}</small>}</h2>
    {count && <span className="cs-gs-count">{count}</span>}
    {children}
  </section>;
}

/**
 * A club's games: a card each, one line, one press. A club with too few people has them greyed under a plate that says
 * what opens them; a member gets the way to add people from it.
 */
export function ClubGamesShelf({ shelf }: { shelf: ClubShelf }) {
  const base = groupPath(shelf.namespace), short = GAMES_FEWEST - shelf.placed;
  return <Shelf name={shelf.name} note="today’s games" count={`${shelf.placed} ${shelf.placed === 1 ? 'person' : 'people'}`} shut={!shelf.open}>
    {!shelf.open && (short > 0
      ? <div className="cs-gs-need"><h3>Opens at {GAMES_FEWEST} people</h3>
          <span className="cs-gs-dots" aria-hidden="true">{Array.from({ length: GAMES_FEWEST }, (_, at) => <i key={at} className={at < shelf.placed ? 'on' : undefined} />)}</span>
          {shelf.member && <Link className="cs-gs-go add" href={`${base}/add`}>Add {short} more</Link>}</div>
      : <div className="cs-gs-need"><h3>Games are getting ready</h3></div>)}
    <ul className="cs-gs-cards">{shelf.games.map(({ game, name, state }) => <li key={game} className="cs-gs-card" data-done={state === 'done' || undefined}>
      <GameIcon game={game} />
      <b>{name}</b>
      {state === 'done' ? <span className="cs-gs-done">Done</span>
        : state === 'new' || state === 'part' ? <Link className="cs-gs-go" href={`${base}/games/${GAME_PATH[game] ?? game}`} aria-label={`${state === 'part' ? 'Finish' : 'Play'} ${name}`}>{state === 'part' ? 'Finish' : 'Play'}</Link>
        : state === 'empty' ? <span className="cs-gs-done">None today</span> : null}
    </li>)}</ul>
  </Shelf>;
}
