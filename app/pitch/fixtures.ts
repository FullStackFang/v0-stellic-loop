import type { Face, Screen, Seat, Ticket, Viewer } from '@/lib/campus/view';
import type { PitchRun } from '@/lib/campus/pitch-run';

// The pitch demo's made-up campus week (public/demo/pitch.html): what the real campus screen is drawn from, for Priya,
// a first-year grad student at Cornell, and Sam, who runs the Running Club. No one here is a real person.

const pet = (n: string, first: string, more: Partial<Face> = {}): Face => ({ first, photo: `/animals/${n}.png`, plan: 'free', school: { slug: 'cornell', name: 'Cornell' }, ...more });
export const PRIYA = pet('31', 'Priya', { me: true });
export const SAM = pet('22', 'Sam', { me: true });
/** The four who asked for a 6am run before Priya: the faces on the deck's Product slide. */
const ASKED = [pet('01', 'Ana'), pet('07', 'Dev'), pet('12', 'Jo'), pet('04', 'Lena')];

const viewer = (who: Face, name: string, face: number): Viewer => ({
  first: who.first, name, photo: who.photo, face, ownPhoto: null, own: null, owns: [], personal: [], picks: { core: [], premium: [], school: [] },
  schools: { profile: null, home: 'cornell', added: [], all: [{ slug: 'cornell', name: 'Cornell' }] }, asked: false, makesLeft: null, plan: 'free', anyKit: false,
  level: 1, outings: 4, admin: false, groups: [],
});

const seats = (faces: (Face | null)[], need: number, yours = false): Seat[] => Array.from({ length: Math.max(need, faces.length) }, (_, at) =>
  at < faces.length ? { taken: true, face: faces[at], here: false, yours: false } : { taken: false, face: null, here: false, yours: yours && at === faces.length });

function ticket(id: string, title: string, day: string, time: string, more: Partial<Ticket>): Ticket {
  return { id, title, day, time, ends: null, when: `${day} ${time}`, mapDate: '2027-03-02', mapDay: day, source: null, by: null, place: null, about: null, link: null, tags: [], map: null,
    words: [], pull: 0, going: 0, stub: { kind: 'none', say: '', faces: [] }, how: null, known: [], mine: null, member: true, byFace: null, timeOpen: null, setBy: null, deal: null,
    action: 'in', status: null, joinToken: null, ...more };
}

/** The room's presses: counted seats, with no face, since nobody in the room is shown. */
// Everyone after Priya: the room's presses, each with its own animal.
const others = (live: PitchRun) => Array.from({ length: Math.max(0, live.count - ASKED.length - 1) }, (_, k) => { const n = live.faces[ASKED.length + 1 + k]; return n ? pet(n, 'Someone') : null; });

/** The 6am run. Before Priya says I'm in it has the four who asked; after, it follows the live count from the room. */
export function sixAm(live: PitchRun | null): Ticket {
  const priyaIn = !!live, on = !!live?.on, need = live?.need ?? 6;
  const faces: (Face | null)[] = priyaIn ? [...ASKED, PRIYA, ...others(live!)] : ASKED;
  const left = Math.max(0, need - faces.length);
  return ticket('run', '6am run, Arts Quad', 'Tue', '6:00 AM', {
    tags: ['running'], by: 'Running Club', place: 'Arts Quad', words: ['running', 'run', 'exercise', 'morning', '6am', 'jog'], pull: 3, going: faces.length,
    about: 'An easy 5K loop from the Arts Quad, before class. Four people asked the Running Club for a 6am run.',
    how: `It is on once ${need} are in. Nobody counts as going until then.`,
    known: [{ ...ASKED[1], why: 'In your program' }, { ...ASKED[3], why: 'In your program' }],
    stub: { kind: 'group', giver: 'Gimme! Coffee', text: 'Coffee for everyone after the run', need, seats: seats(faces, need, !priyaIn), say: on ? 'It’s on' : `${left} more and it’s on`, state: on ? 'met' : left === 1 ? 'near' : 'open' },
    action: priyaIn ? null : 'in', status: priyaIn ? (on ? 'It’s on' : 'You’re in') : null, mine: null,
  });
}

/** Priya's week: the 6am run is not here until she types for it. */
export function priyaScreen(live: PitchRun | null, withRun: boolean): Screen {
  const week: Ticket[] = [
    ticket('games', 'Board game night', 'Thu', '7:00 PM', { place: 'Willard Straight Hall', by: 'Posted by Maya', tags: ['games'], words: ['games', 'board games', 'evening'], pull: 2, going: 5,
      known: [{ ...pet('09', 'Maya'), why: 'In your program' }, { ...pet('03', 'Raj'), why: 'In your program' }],
      stub: { kind: 'group', giver: 'Collegetown Bagels', text: 'Snacks for the table', need: 6, seats: seats([pet('09', 'Maya'), pet('03', 'Raj'), null, null, null], 6, true), say: '1 more and it unlocks', state: 'near' } }),
    ticket('dj', 'Learn to DJ', 'Sat', '11:00 AM', { place: 'Willard Straight Hall', source: 'CampusGroups', by: 'Cornell Music Club', words: ['music', 'dj'], pull: 1, going: 2,
      stub: { kind: 'none', say: '2 going', faces: [pet('11', 'Kai'), pet('06', 'Noa')] } }),
    ticket('soccer', 'Pickup soccer', 'Sun', '2:00 PM', { place: 'Schoellkopf Field', by: 'Posted by Theo', tags: ['soccer'], words: ['soccer', 'sports', 'exercise'], pull: 1, going: 3,
      stub: { kind: 'group', giver: 'Big Red Sports', text: 'Free water bottles', need: 6, seats: seats([null, null, null], 6, true), say: '3 more and it unlocks', state: 'open' } }),
  ];
  return { campus: { slug: 'cornell', name: 'Cornell', tz: 'America/New_York', listSource: 'CampusGroups' }, viewer: viewer(PRIYA, 'Priya Shah', 31),
    tickets: withRun ? [sixAm(live), ...week] : week, earning: [], live: null, places: [], spots: [] };
}

/** Sam's top bar only: the organizer screens are the claim page's cards, under the same bar. */
export const samScreen = (): Screen => ({ campus: { slug: 'cornell', name: 'Cornell', tz: 'America/New_York', listSource: 'CampusGroups' }, viewer: viewer(SAM, 'Sam Ortiz', 22),
  tickets: [], earning: [], live: null, places: [], spots: [] });

export const FACES = { ASKED, pet };
