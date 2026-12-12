// The club games' marks (openspec club-games-nyt D11), drawn as in public/demo/mockups-know-your-class-nyt.html: flat
// geometry on a rounded tile in each game's colour (--i-<game>, set under .kg in games.css).

const P = 'rgb(255 251 247)', K = 'rgb(26 22 21)', R = 'rgb(168 30 34)';
export type GameIcon = 'close' | 'xw' | 'bee' | 'strands' | 'fours' | 'team';
/** A flat-topped hexagon's points. */
const hex = (x: number, y: number, r: number) => [0, 60, 120, 180, 240, 300].map(a => `${(x + r * Math.cos(a * Math.PI / 180)).toFixed(2)},${(y + r * Math.sin(a * Math.PI / 180)).toFixed(2)}`).join(' ');

export function GameIcon({ game, className }: { game: GameIcon; className?: string }) {
  return <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="11" fill={`var(--i-${game})`} />
    {game === 'close' && <>
      {/* The board you play on: four tiles, the one you picked gone dark. */}
      <rect x="8" y="8" width="15" height="15" rx="3.5" fill={P} /><rect x="25" y="8" width="15" height="15" rx="3.5" fill={K} />
      <rect x="8" y="25" width="15" height="15" rx="3.5" fill={P} /><rect x="25" y="25" width="15" height="15" rx="3.5" fill={P} />
      <circle cx="15.5" cy="15.5" r="3.6" fill={K} /><circle cx="32.5" cy="15.5" r="3.6" fill={P} /><circle cx="15.5" cy="32.5" r="3.6" fill={K} /><circle cx="32.5" cy="32.5" r="3.6" fill={K} />
    </>}
    {game === 'xw' && <>
      {/* A crossword: three by three, two black squares, the name you are on lit red. */}
      <rect x="8.5" y="8.5" width="9.25" height="9.25" rx="2" fill={R} /><rect x="19.25" y="8.5" width="9.25" height="9.25" rx="2" fill={R} /><rect x="30" y="8.5" width="9.25" height="9.25" rx="2" fill={R} />
      <rect x="8.5" y="19.25" width="9.25" height="9.25" rx="2" fill={K} /><rect x="19.25" y="19.25" width="9.25" height="9.25" rx="2" fill={P} /><rect x="30" y="19.25" width="9.25" height="9.25" rx="2" fill={P} />
      <rect x="8.5" y="30" width="9.25" height="9.25" rx="2" fill={P} /><rect x="19.25" y="30" width="9.25" height="9.25" rx="2" fill={P} /><rect x="30" y="30" width="9.25" height="9.25" rx="2" fill={K} />
    </>}
    {game === 'bee' && <>
      {/* Class Bee: the middle letter's hexagon dark red, six around it. */}
      {[[24, 24], [24, 13.6], [24, 34.4], [15, 18.8], [33, 18.8], [15, 29.2], [33, 29.2]].map(([x, y], i) => <polygon key={i} points={hex(x, y, 5.6)} fill={i ? P : R} />)}
    </>}
    {game === 'strands' && <>
      {/* Class Strands: a board of letters, one name traced through it. */}
      {[11, 24, 37].flatMap(y => [11, 24, 37].map(x => <circle key={`${x},${y}`} cx={x} cy={y} r="5" fill={P} />))}
      <polyline points="11,11 24,11 24,24 37,24 37,37" fill="none" stroke={K} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {[[11, 11], [24, 11], [24, 24], [37, 24], [37, 37]].map(([x, y]) => <circle key={`k${x},${y}`} cx={x} cy={y} r="5" fill={K} />)}
    </>}
    {game === 'fours' && <>
      {/* Fours: sixteen tiles, one row of four found. */}
      {[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => <rect key={`${r},${c}`} x={8 + c * 8.25} y={8 + r * 8.25} width="7" height="7" rx="1.8" fill={r ? P : K} />))}
    </>}
    {game === 'team' && <>
      {/* Team guesser: one classmate in front of their team. */}
      <circle cx="14" cy="19" r="4.5" fill={P} /><path d="M6.5 35a7.5 7.5 0 0 1 15 0z" fill={P} />
      <circle cx="34" cy="19" r="4.5" fill={P} /><path d="M26.5 35a7.5 7.5 0 0 1 15 0z" fill={P} />
      <circle cx="24" cy="17" r="6" fill={K} /><path d="M14 38a10 10 0 0 1 20 0z" fill={K} />
    </>}
  </svg>;
}
