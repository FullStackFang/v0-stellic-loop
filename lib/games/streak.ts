import { addDays, daysBetween } from './clock';

// A member's streak in a club (openspec club-games-nyt, D1): the run of consecutive days, on the club's clock, on which
// they finished at least one game, ending today or yesterday. Best is the longest run there has been.

/** `days` are 'YYYY-MM-DD' dates with something played, in any order; `today` is the club's date now. Pure, for tests. */
export function streaks(days: readonly string[], today: string): { streak: number; best: number } {
  const sorted = [...new Set(days)].filter(day => day <= today).sort();
  let best = 0, run = 0;
  sorted.forEach((day, i) => { run = i && daysBetween(sorted[i - 1], day) === 1 ? run + 1 : 1; best = Math.max(best, run); });
  const last = sorted.at(-1);
  const streak = last && (last === today || last === addDays(today, -1)) ? run : 0;
  return { streak, best };
}
