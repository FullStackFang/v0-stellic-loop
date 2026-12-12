import { ImageResponse } from 'next/og';
import { GAMES } from '@/lib/games/store';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { db } from '@/lib/db';
import { sharedDay } from '@/lib/games/share';

export const alt = 'A day of a club’s games: coloured squares, no answers';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const dynamic = 'force-dynamic';

// Copies of the games' tokens (app/groups/[namespace]/games/games.css): the picture is drawn outside the page.
const INK = '#1a1615', MUTE = '#605854', PAPER = '#fbfbf9', CARD = '#f4f3ee';
const COLOUR = { close: '#ffa286', xw: '#f4d062', bee: '#96d6ac', strands: '#c4b6f0', fours: '#a0caf2', team: '#f2b0cc' } as const;
const ROWS = GAMES;
const font = readFile(join(process.cwd(), 'public/fonts/Archivo-Black.ttf'));

/**
 * The preview a chat app shows under a shared day (openspec club-games-nyt D9): the club, the date and the squares, in
 * each game's colour. Only that day's squares: no answer, side, name or face. A token that does not match draws the
 * games' name alone.
 */
export default async function Image({ params }: { params: Promise<{ club: string; token: string }> }) {
  const { club, token } = await params;
  const shared = await sharedDay(db(), club, token).catch(() => null);
  const date = shared ? new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${shared.day}T12:00:00Z`)) : '';
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 90px', background: PAPER, color: INK, fontFamily: 'Archivo' }}>
      <div style={{ display: 'flex', fontSize: 72, letterSpacing: '-0.03em' }}>Know your class</div>
      <div style={{ display: 'flex', marginTop: 10, fontSize: 34, color: MUTE }}>{shared ? `${date} · ${shared.name}` : 'Today’s games'}</div>
      {shared && <div style={{ display: 'flex', flexDirection: 'column', alignSelf: 'flex-start', gap: 14, marginTop: 44, padding: '28px 34px', borderRadius: 28, background: CARD }}>
        {ROWS.filter(([game]) => shared.grid[game].length > 0).map(([game, name]) =>
          <div key={game} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', width: 250, fontSize: 28, color: MUTE }}>{name}</div>
            {shared.grid[game].map((full, i) => <div key={i} style={{ display: 'flex', width: 56, height: 56, borderRadius: 10, background: COLOUR[game], opacity: full ? 1 : 0.45 }} />)}
          </div>)}
      </div>}
    </div>,
    { ...size, fonts: [{ name: 'Archivo', data: await font, weight: 800 }] },
  );
}
