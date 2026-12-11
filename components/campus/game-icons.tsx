// The club games' four marks (openspec club-games-nyt D11), drawn as in public/demo/mockups-know-your-class-nyt.html: flat
// geometry on a rounded tile in each game's colour (--i-close, --i-tot, --i-go, --i-map, set under .kg in games.css).

const P = 'rgb(255 251 247)', K = 'rgb(26 22 21)', R = 'rgb(168 30 34)';
export type GameIcon = 'close' | 'tot' | 'go' | 'map';

export function GameIcon({ game, className }: { game: GameIcon; className?: string }) {
  return <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="11" fill={`var(--i-${game})`} />
    {game === 'close' && <>
      {/* The board you play on: four tiles, the one you picked gone dark. */}
      <rect x="8" y="8" width="15" height="15" rx="3.5" fill={P} /><rect x="25" y="8" width="15" height="15" rx="3.5" fill={K} />
      <rect x="8" y="25" width="15" height="15" rx="3.5" fill={P} /><rect x="25" y="25" width="15" height="15" rx="3.5" fill={P} />
      <circle cx="15.5" cy="15.5" r="3.6" fill={K} /><circle cx="32.5" cy="15.5" r="3.6" fill={P} /><circle cx="15.5" cy="32.5" r="3.6" fill={K} /><circle cx="32.5" cy="32.5" r="3.6" fill={K} />
    </>}
    {game === 'tot' && <>
      {/* Two cards, the one you picked leaning in. */}
      <rect x="25" y="11" width="14" height="24" rx="3" fill={P} stroke={K} strokeWidth="2" transform="rotate(8 32 23)" />
      <rect x="9" y="12" width="15" height="25" rx="3" fill={K} transform="rotate(-7 16.5 24.5)" />
      <circle cx="16.3" cy="24.5" r="3.4" fill={P} transform="rotate(-7 16.5 24.5)" />
    </>}
    {game === 'go' && <>
      {/* A ticket with its stub, ticked. */}
      <path d="M9 15a2 2 0 0 1 2-2h17.5a2.5 2.5 0 0 0 5 0H37a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2h-3.5a2.5 2.5 0 0 0-5 0H11a2 2 0 0 1-2-2z" fill={K} />
      <path d="M31 17v14" stroke="var(--i-go)" strokeWidth="1.6" />
      <path d="M14.5 24.5l3.5 3.5 6.5-7.5" fill="none" stroke={P} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>}
    {game === 'map' && <>
      {/* Dots, two that touch, and your red one. */}
      <circle cx="14" cy="15" r="4.5" fill={K} /><circle cx="19.5" cy="18.5" r="3.6" fill={K} /><circle cx="34" cy="13" r="3.2" fill={K} />
      <circle cx="35" cy="32" r="4.2" fill={K} /><circle cx="13" cy="34" r="3" fill={K} />
      <path d="M24 26L33 31" stroke={R} strokeWidth="2.6" strokeLinecap="round" /><circle cx="24" cy="26" r="5" fill={R} />
    </>}
  </svg>;
}
