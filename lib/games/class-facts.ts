import { animal, animalOf } from '@/lib/campus/animals';
import { callName, type Contact } from '@/lib/people/contacts';
import { answerOf } from './crossword';

// What the word games know about a classmate, all from the class list (public/demo/mockups-games-ideas.html): their first
// name as letters, a short line of who they are, the team their work puts them on and the area they live in. Teams and
// areas come from word lists, never a model, so the same list always gives the same answers.

export const TEAMS = ['Money', 'Health', 'Builders', 'Advisers', 'Makers', 'Founders', 'Public'] as const;
export type Team = typeof TEAMS[number];
export type Area = 'Manhattan' | 'Brooklyn' | 'Queens' | 'The Bronx' | 'New Jersey' | 'Pennsylvania' | 'Connecticut';

/** One classmate as the games use them. `word` is the first name in capitals; `role` is "Title at Employer". */
export type Classmate = { id: string; word: string; name: string; face: string; role: string | null; team: Team | null; area: Area | null };

// Run in this order: the first that matches is the team. Running a company comes first: a bank's founder is a founder.
const WORDS: [Team, RegExp][] = [
  ['Founders', /\b(founder|co-?founder|owner|entrepreneur|ceo)\b|(?<!vice[ -])\bpresident\b/i],
  ['Money', /bank|capital|invest|financ|credit|trad(er|ing)|\bfund|asset|equity|wealth|insur(ance|er)|account|\bcfo\b|treasur|lend|payment|fintech|j\.?p\.? ?morgan|goldman|morgan stanley|citi|blackrock|\bbny\b|\bubs\b|deutsche|stock exchange|\btax/i],
  ['Health', /health|hospital|medic|pharma|clinic|doctor|nurse|\bbio|patient|\bcare\b|therap|life sciences|pfizer|merck|langone|sinai|novartis|centene/i],
  ['Builders', /engineer|software|developer|product|\bdata\b|tech|cloud|\bai\b|machine learning|platform|google|amazon|microsoft|\bmeta\b|apple|\bibm\b|\bcto\b|github|workday|hris|yext|system analyst|analytics/i],
  ['Advisers', /consult|advis|deloitte|mckinsey|\bbain\b|\bbcg\b|pwc|kpmg|\bey\b|accenture|lawyer|attorney|legal|counsel|\blaw\b/i],
  ['Makers', /brand|market|media|design|creative|content|editor|fashion|retail|consumer|sales|advertis|communicat|producer|skechers|sketchers/i],
  ['Public', /government|public|city of|\bstate\b|nonprofit|foundation|education|school|university|military|army|navy|policy/i],
];

/** The team someone's work puts them on, from their title and employer; null when no word says. */
export function teamOf(title: string | null | undefined, employer: string | null | undefined): Team | null {
  const said = `${title ?? ''} ${employer ?? ''}`.trim();
  if (!said) return null;
  return WORDS.find(([, words]) => words.test(said))?.[0] ?? null;
}

const QUEENS = /^(queens|kew gardens|long island city|flushing|astoria|forest hills|jackson heights|jamaica|sunnyside|woodside|ridgewood|bayside)$/i;
/** The area someone lives in, from "City, ST" on the class list; null for anywhere the games do not name. */
export function areaOf(location: string | null | undefined): Area | null {
  const [town = '', state = ''] = (location ?? '').split(',').map(part => part.trim());
  if (/^(new york|manhattan|new york city|nyc)$/i.test(town)) return 'Manhattan';
  if (/^brooklyn$/i.test(town)) return 'Brooklyn';
  if (QUEENS.test(town)) return 'Queens';
  if (/^(the )?bronx$/i.test(town)) return 'The Bronx';
  if (/^nj$|new jersey/i.test(state)) return 'New Jersey';
  if (/^pa$|pennsylvania/i.test(state)) return 'Pennsylvania';
  if (/^ct$|connecticut/i.test(state)) return 'Connecticut';
  return null;
}

/** "Title at Employer", or whichever the list has. */
export function roleOf(contact: Pick<Contact, 'title' | 'employer'>): string | null {
  const title = contact.title?.trim(), employer = contact.employer?.trim();
  if (title && employer) return title.toLowerCase().includes(employer.toLowerCase()) ? title : `${title} at ${employer}`;
  return title || employer || null;
}

/** The class list as the word games use it: everyone with a first name that can be played. */
export function classmatesOf(contacts: Contact[]): Classmate[] {
  return contacts.flatMap(contact => {
    const name = callName(contact).split(' ')[0], word = answerOf(name);
    if (!word) return [];
    return [{ id: contact.id, word, name, face: animal(animalOf(contact.personId ?? contact.id)), role: roleOf(contact), team: teamOf(contact.title, contact.employer), area: areaOf(contact.location) }];
  });
}

/** A seeded shuffle: the same club and day give the same order. */
export function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
