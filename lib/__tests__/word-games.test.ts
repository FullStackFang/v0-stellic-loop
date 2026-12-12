// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { areaOf, teamOf, type Classmate } from '@/lib/games/class-facts';
import { beeOf, boardPath, foursOf, strandsOf, teamRoundsOf, wordGamesOf } from '@/lib/games/word-games';
import { seeded } from '@/lib/games/crossword';

// The word games (public/demo/mockups-games-ideas.html): Class Bee, Class Strands, Fours, Team guesser, from the class list.

const LIST: [string, string, string, string][] = [
  ['Tamir', 'Product lead', 'Halo Health', 'Brooklyn, NY'], ['Marco', 'Founder', 'Forno Group', 'Brooklyn, NY'], ['June', 'Architect', 'SOM', 'Brooklyn, NY'],
  ['Ella', 'Editor', 'Vogue', 'Brooklyn, NY'], ['Noah', 'Associate', 'Cravath law firm', 'New York, NY'], ['Omar', 'CEO', 'Ledger Co', 'Queens, NY'],
  ['Nora', 'VP', 'JP Morgan', 'Hoboken, NJ'], ['Liam', 'Software engineer', 'Google', 'New York, NY'], ['Amir', 'Investor', 'Lux Capital', 'New York, NY'],
  ['Nina', 'Co-founder', 'Glow Skin', 'Brooklyn, NY'], ['Mona', 'Physician', 'NYU Langone', 'New York, NY'], ['Milan', 'Trader', 'Citadel', 'Jersey City, NJ'],
  ['Roman', 'Consultant', 'McKinsey', 'Hoboken, NJ'], ['Dan', 'Owner', 'Ruiz Freight', 'Queens, NY'], ['Leo', 'Founder', 'Pitch App', 'New York, NY'],
  ['Priya', 'Strategy', 'Goldman Sachs', 'Jersey City, NJ'], ['Raj', 'Banker', 'Morgan Stanley', 'New York, NY'], ['Sam', 'Credit analyst', 'Citi', 'Hoboken, NJ'],
  ['Kofi', 'Private banking', 'UBS', 'Hoboken, NJ'], ['Bhavani', 'Operations', 'Mount Sinai Hospital', 'New York, NY'], ['Yuki', 'Data scientist', 'Netflix', 'New York, NY'],
  ['Lena', 'Nurse practitioner', 'NYC Health', 'Queens, NY'], ['Eve', 'Marketing', 'Pfizer', 'Jersey City, NJ'], ['Anna', 'Brand manager', 'Coach', 'Philadelphia, PA'],
  ['Maria', 'Product manager', 'Meta', 'New York, NY'], ['Ivan', 'Engineer', 'Datadog', 'New York, NY'], ['Sara', 'Data analyst', 'Spotify', 'Brooklyn, NY'],
];
const CLASS: Classmate[] = LIST.map(([name, title, employer, location], i) => ({ id: `c${i}`, word: name.toUpperCase(), name, face: `/animals/${String(i + 1).padStart(2, '0')}.webp`, role: `${title} at ${employer}`, team: teamOf(title, employer), area: areaOf(location) }));

describe('teams and areas from the class list', () => {
  it('puts work on a team by word lists, running a company first', () => {
    expect(teamOf('Founder', 'Goldman Sachs')).toBe('Founders');
    expect(teamOf('Vice President', 'JP Morgan')).toBe('Money');
    expect(teamOf('Nurse practitioner', null)).toBe('Health');
    expect(teamOf('Operations Project Manager', 'Github')).toBe('Builders');
    expect(teamOf('Consultant', 'Deloitte')).toBe('Advisers');
    expect(teamOf('Editor', 'Vogue')).toBe('Makers');
    expect(teamOf(null, null)).toBeNull();
    expect(teamOf('Associate', 'Unknown Co')).toBeNull();
  });
  it('places people by town and state', () => {
    expect(['New York, NY', 'Brooklyn, NY', 'Kew Gardens, NY', 'Short Hills, NJ', 'Ardmore, PA', 'Troy, MI', ''].map(areaOf))
      .toEqual(['Manhattan', 'Brooklyn', 'Queens', 'New Jersey', 'Pennsylvania', null, null]);
  });
});

describe('Class Bee', () => {
  it('gives seven letters; every name uses the middle one and only those letters; the same all day', () => {
    const bee = beeOf(CLASS, 'club:2026-12-12:bee')!;
    expect(new Set([bee.mid, ...bee.ring]).size).toBe(7);
    expect(bee.names.length).toBeGreaterThanOrEqual(4);
    for (const { word, people } of bee.names) {
      expect(word).toContain(bee.mid);
      expect([...word].every(ch => ch === bee.mid || bee.ring.includes(ch))).toBe(true);
      expect(people[0].name.toUpperCase()).toBe(word);
    }
    expect(beeOf(CLASS, 'club:2026-12-12:bee')).toEqual(bee);
  });
  it('gives none when too few names share letters', () => expect(beeOf(CLASS.slice(0, 3), 's')).toBeNull());
});

describe('Class Strands', () => {
  it('walks every square of the board once, a side step at a time', () => {
    const path = boardPath(6, 7, seeded('p'));
    expect(new Set(path.map(([r, c]) => `${r},${c}`)).size).toBe(42);
    for (let i = 1; i < path.length; i++) expect(Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1])).toBe(1);
  });
  it('fills the board with the theme and three or more classmates who share it, every letter used once', () => {
    for (const day of ['1', '2', '3', '4', '5']) {
      const s = strandsOf(CLASS, `club:${day}:strands`)!;
      expect(s.letters.flat().every(ch => /^[A-Z]$/.test(ch))).toBe(true);
      const cells = s.strands.flatMap(each => each.cells.map(([r, c]) => `${r},${c}`));
      expect(cells.length).toBe(s.cols * s.rows);
      expect(new Set(cells).size).toBe(cells.length);
      expect(s.strands.filter(each => each.theme).map(each => each.word)).toEqual([s.theme]);
      const names = s.strands.filter(each => !each.theme);
      expect(names.length).toBeGreaterThanOrEqual(3);
      for (const each of s.strands) expect(each.cells.map(([r, c]) => s.letters[r][c]).join('')).toBe(each.word);
      // The names share the theme: all on one team, or all in one area.
      const people = names.map(n => CLASS.find(c => c.word === n.word)!);
      expect(people.every(p => p.team === people[0].team) || people.every(p => p.area === people[0].area)).toBe(true);
    }
  });
});

describe('Fours', () => {
  it('makes four groups of four different classmates, each fitting its own group and no other of the day', () => {
    const fours = foursOf(CLASS, 'club:2026-12-12:fours')!;
    expect(fours).toHaveLength(4);
    const words = fours.flatMap(g => g.people.map(p => p.word));
    expect(new Set(words).size).toBe(16);
    for (const g of fours) for (const p of g.people) {
      const c = CLASS.find(x => x.word === p.word)!;
      expect(fours.filter(other => other.key === c.team || other.key === c.area)).toEqual([g]);
    }
  });
});

describe('Team guesser', () => {
  it('asks five different classmates, each with four teams to choose from, theirs among them', () => {
    const rounds = teamRoundsOf(CLASS, 'club:2026-12-12:team')!;
    expect(rounds).toHaveLength(5);
    expect(new Set(rounds.map(r => r.who.name)).size).toBe(5);
    for (const r of rounds) {
      expect(new Set(r.options).size).toBe(4);
      expect(r.options).toContain(r.team);
      expect(CLASS.find(c => c.name === r.who.name)!.team).toBe(r.team);
      for (const m of r.mates) expect(CLASS.find(c => c.name === m.name)!.team).toBe(r.team);
    }
  });
});

it('gives the day the same four games all day, and other ones the next day', () => {
  expect(wordGamesOf(CLASS, 'club:2026-12-12')).toEqual(wordGamesOf(CLASS, 'club:2026-12-12'));
  expect(wordGamesOf(CLASS, 'club:2026-12-13')).not.toEqual(wordGamesOf(CLASS, 'club:2026-12-12'));
});
