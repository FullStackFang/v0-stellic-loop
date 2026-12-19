// What the campus screen is drawn from. Built on the server for one viewer (lib/campus/screen.ts) and handed to the
// screen's client parts, so it holds only what that viewer may see: a stranger's name is never in it.

import type { Plan } from './ink';
import type { NearTag } from './tags';

/** `plan` is the person's plan: an Ink face sits on a blot, an Ink+ face on a blot with sparks (openspec loop-ink-tiers).
 * `school` is the school they are at, named when the face is pointed at (components/campus/face-tag.tsx). */
export type Face = { first: string; photo: string | null; plan: Plan; here?: boolean; me?: boolean; school?: { slug: string; name: string } | null };
/** One seat of a group reward. A seat taken by someone the viewer does not know has no face. */
export type Seat = { taken: boolean; face: Face | null; here: boolean; yours: boolean };

export type Stub =
  | { kind: 'group'; giver: string; text: string; need: number; seats: Seat[]; say: string; state: 'open' | 'near' | 'met' }
  | { kind: 'building'; giver: string; text: string; need: number; done: number; say: string; faces: Face[] }
  | { kind: 'none'; say: string; faces: Face[] };

export type Choice = { personId: string; first: string; photo: string | null; plan: Plan; why: string; invited: boolean };

export type Ticket = {
  id: string; title: string; day: string; time: string; ends: string | null; when: string;
  /** The day the map shows it under: the local date, and its name. Something already running is under today. */
  mapDate: string; mapDay: string;
  source: string | null; by: string | null; place: string | null; about: string | null;
  /** The event page a posted plan was filled from. */
  link: string | null;
  /** The plan's own Loopd page, when its link is one (a deal page): the card opens it, as Luma's and Partiful's cards do. */
  home?: string | null;
  /** That page's picture, drawn across the top of the card. */
  cover?: string | null;
  /** The tags of a posted plan, in the order typed, without the @. */
  tags: string[];
  map: { name: string; lat: number; lon: number } | null;
  /** For search: "good for" words plus what the day and hour add. */
  words: string[]; pull: number; going: number;
  stub: Stub; how: string | null;
  /** People the viewer knows who are going, for the panel. */
  known: (Face & { why: string })[];
  mine: null | { token: string; registered: boolean; here: boolean; members: Face[]; choices: Choice[]; canLeave: boolean; canEdit: boolean; /** Its poster may take it back until it ends. */ canCancel: boolean };
  /** Whether a person posted it (People in the source bar), and their face for its map stamp; null for a signed-out visitor. */
  member: boolean; byFace: Face | null;
  /** A plan whose time is not set: the times offered on its day, who marked each, and whether the viewer is its poster. */
  timeOpen: null | { day: string; poster: boolean; times: { at: string; label: string; count: number; mine: boolean; faces: Face[] }[]; answered: number; of: number };
  /** For the people in it, after the poster sent the time: "<poster> set it: Tue at 7am." */
  setBy: string | null;
  /**
   * A deal's day (openspec campus-deals, design D6): the line students see, the group size, and when it ends. Its place
   * is `map`. The week list shows it only to someone standing in that place's section; the note never reaches here.
   */
  deal: { line: string; need: number; until: string | null } | null;
  /** One of the admin's starred plans at this campus (lib/campus/star.ts): first in Best for you and People, with a star. */
  starred?: boolean;
  /** The one next step. `join` is the share link's. `register` opens the panel, where "Register me" is. */
  action: 'in' | 'register' | 'join' | 'go' | 'checkin' | 'use' | null;
  status: string | null;
  /** The share link's token, when the screen was opened from one and the viewer is not in that outing. */
  joinToken: string | null;
  /**
   * Go with people on a feed event (openspec events-across-cornell, design D5): how many would go, the viewer's own number
   * when they pressed (no one else's), and whether they are going. Null for everything else.
   */
  go?: null | { would: number; mine: number | null; going: boolean };
  /** A feed event's own page at its source, to register there (design D10). */
  page?: string | null;
};

/** One animal in the picker. `face` is its number, or null for an animal a person had made, which is picked by its address (`src`). */
/** `words` is what the picker's search finds it by, besides its name. */
export type Tile = { face: number | null; src: string; name: string; words: string };
export type Coupon = { id: string; giver: string; text: string; done: number; need: number; earned: boolean; usedAt: string | null; progress: string };
export type Live = { listingId: string; giver: string; text: string; usedAt: string | null };
/**
 * `face` is the animal's number, PHOTO or CUSTOM; `ownPhoto` is the sign-in account's photo, offered as a pick when there is one.
 * `own` is the animal they had made from a photo and are using, `owns` every one they made, `picks` what the picker offers (the admin decides which animals are core and which premium), `asked` whether they have asked to subscribe, `makesLeft` how many more Ink lets them make (null: no limit, on Ink+ and for the admin), `plan` their plan.
 */
/** The school a person is at (`home`), the ones their LinkedIn `profile` unlocked (`added`), and every school Loopd is at (`all`). */
export type Schools = { profile: string | null; home: string | null; added: string[]; all: { slug: string; name: string }[] };
export type Viewer = { first: string; name: string; photo: string | null; face: number; ownPhoto: string | null; own: string | null; owns: string[]; /** Of `owns`, the ones still theirs alone (no tier), which "Start from another pet" may use. */ personal: string[]; picks: { core: Tile[]; premium: Tile[]; school: Tile[] }; schools: Schools; asked: boolean; makesLeft: number | null; plan: Plan; /** Whether they may wear every school's colours: an Ink+ perk, and the admin's. Without it, Loopd's and their schools' (`schools`). */ anyKit: boolean; level: number; outings: number; admin: boolean; groups: { name: string; href: string }[] };

export type Screen = {
  campus: { slug: string; name: string; tz: string; listSource: string };
  viewer: Viewer | null; tickets: Ticket[]; earning: Coupon[]; live: Live | null;
  /** The tags people on this campus are using, by group, the busiest first: what posting is guided by. Empty for a signed-out visitor. */
  places: NearTag[];
  /** Where a plan may meet, on a campus that requires places (openspec campus-plan-place-and-time): every place, with its @name and how many plans used it. Empty elsewhere. */
  spots: Spot[];
  /** How many events the campus's week holds for anyone (`weekListings`), counted by the screen that read them; not set where no week was read. */
  week?: number;
};
export type Spot = { name: string; tag: string; kind: 'food' | 'park' | 'sport' | 'building'; lat: number; lon: number; used: number };
