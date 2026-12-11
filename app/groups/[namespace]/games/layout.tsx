import localFont from 'next/font/local';
import './games.css';

// Source Serif 4 (OFL, public/fonts/OFL.txt) is served from the app's own files and loaded on a club's games pages only
// (openspec club-games-nyt D11). Its latin file covers the games' words; the font is exposed as --font-serif4 for games.css.
const serif = localFont({ src: '../../../../public/fonts/SourceSerif4.woff2', variable: '--font-serif4', weight: '200 900', display: 'swap' });

export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return <div className={serif.variable} style={{ display: 'contents' }}>{children}</div>;
}
