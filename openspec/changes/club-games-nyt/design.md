## Context

`/groups/<club>/games` is served by `app/groups/[namespace]/games/page.tsx` behind `clubGames()`:
- It is for members, and for placed classmates who have not joined.
- It is not found for any group that is not a top-level official club.
- Today it draws one Who's close ticket and "Groups in this club".

Who's close itself lives in `app/c/close/game.tsx`. It has four ways of asking, picked at random each round, and saves through `sayAction`, from the player toward the other person only. It is played at `/groups/<club>/games/close`.

The approved looks:
- `public/demo/mockups-know-your-class-nyt.html`, look C:
  - The Today list and the splash use look C's own styling: Source Serif 4 titles, Archivo for the interface, thin black rules between rows, black pill buttons.
  - The Playing and Today's done screens use look A's rounded parts: tiles in `rgb(239 239 230)`, the picked tile in `rgb(90 89 78)`, filled cards with 14px corners.
- `public/demo/mockups-class-map-blots.html` (WebGL2) for the map.
- `public/demo/mockups-know-your-class.html` for game behaviour only, not its look: This or that shows the class split after you pick; Would you go uses a want's words, not its name.

`people-graph`, in progress in another session, owns:
- `group_profile` (stated and derived, `deriveAll` in the daily cron);
- `tie_level_v` and `contact_tie_mark`;
- `placedContacts`.

Wants are `campus_intent` / `campus_intent_member`. `joinIntentIn` is the I'm-in path. `lib/campus/intent-reader.ts` sets the pattern for a paid model behind an env switch, with rules as the fallback.

## Goals / Non-Goals

**Goals:**
- A daily habit for a club: one page, three short games, a streak and a results card to share.
- Every answer is useful to an agent:
  - This or that settles a profile guess.
  - Would you go fills a want.
  - Who's close fills ties.
- The agent picks what to ask. With the model switched off the games still run, on a starter set of questions and the club's open wants.
- The approved look, built from parts the app keeps: fonts self-hosted, icons as SVG components.

**Non-Goals:**
- No "Guess the class", which the founder rejected.
- No leaderboards, and no showing who answered what.
- No change to how wants settle, how ties resolve, or who may open a club.
- No Games page for groups that are not official clubs.
- No push notifications. The "new questions" line is shown only on the page.
- No image generation for icons. The four SVG icons are kept until the founder asks for others.

## Decisions

### D1. Three tables, one migration
- `game_question`:
  - Columns: `id`, `org_id`, `loop_id` (the club), `kind` (`this_or_that` | `would_you_go`), `words` (the question, ≤ 80 chars), `left` / `right` (two sides, ≤ 24 chars each, This or that only), `intent_id` (Would you go only), `checks` (jsonb: the profile field and the guess it tests, e.g. `{field:"when", guess:"Thu 19:00", sure:0.4}`), `made_by` (`model` | `starter` | `want`), `state` (`live` | `settled` | `stopped`), `made_at`, `settled_at`.
  - A check on `kind` makes sure each kind has its own columns.
- `game_answer`:
  - Columns: `question_id`, `person_id`, `side` (`left` | `right` | `in` | `maybe` | `no` | `skip`), `at`.
  - Primary key `(question_id, person_id)`. Answering again replaces the earlier answer.
- `game_day`:
  - Columns: `person_id`, `org_id`, `loop_id`, `day` (date in the club's campus timezone), `played` (smallint bits: 1 Who's close, 2 This or that, 4 Would you go).
  - Primary key `(person_id, org_id, loop_id, day)`.
  - A streak is the run of consecutive days ending today or yesterday. Best streak is the longest run.

*Alternative:* store answers in `group_profile.stated`. Rejected: answers belong to people and need counts per side, while the profile keeps one value per field.

### D2. Today page replaces the single ticket
`page.tsx` keeps `clubGames()` as its gate. It reads a `today(personId, club)` model from `lib/games/today.ts`:
- per game: state (`new` | `part` | `done`), what is left, up to four played faces (animals only), and the played count;
- the streak;
- the time until next questions (midnight in the club's campus timezone);
- the map percentage.

Rows link to `/groups/<club>/games/<game>`, which opens on the splash. Play moves into the game on the same page without loading it again (client state), so How to play and the splash never cost a round trip. A placed classmate who has not joined sees each row's pill as "Join the club" (the current rule).

### D3. The splash and How to play
Each game page opens on its splash. "How to play" is a sheet of three lines. The first time a person opens a game, the sheet opens over the splash; `game_day.played = 0` and no earlier days mean first time. After that it opens only when pressed. The splash's meta line reads "<weekday, month day> · Round <n> · <club name>", where n is the number of days the club has had live questions.

### D4. Who's close restyle and rename
- `game.css` adopts the board tokens:
  - tile `rgb(239 239 230)`, 10px corners, no outline;
  - picked tile `rgb(90 89 78)` with white text;
  - Source Serif 4 for the question line;
  - a row of dots for questions left;
  - Not sure and Submit as pills.
- Pick-the-closest becomes the 2×2 board with a Submit step. Today it saves on tap; a pick followed by Submit lets the player change their mind. Swipe, Who's closer and Sort the crowd keep their mechanics and take the same tiles and pills.
- Way C's label changes from "This or that" to "Who's closer".
- Saving is unchanged: `sayAction`, from the player only.
- Finishing a round sets bit 1 of `game_day`.

### D5. This or that
- Two big rounded tiles, left and right, under the question. Pick, then Submit.
- After Submit both tiles fill from the bottom to the class split ("62% · 31%"), with your side marked.
- Fewer than five answers shows "Too few answers yet". Skips are not counted in the split.
- Up to three questions a day; each person gets the live questions they have not answered, oldest first.
- When a question settles (D7), it leaves the queue for everyone who has not answered it.

### D6. Would you go
- The want's title, in its own words, on a rounded card, with its first tags, place and time if the want has them, and "n in". No name or face of the person who posted it.
- I'm in calls `joinIntentIn(personId, intentId, {}, 'game')` and records the answer. Maybe records `maybe` and joins nothing; Not for me records `no`.
- The want is only offered if it is open, belongs to the club or to a group inside it, and the player is not already in it or its poster.
- Two a day.
- `Via` gains `'game'`, so the trial can count joins that came from the game.

### D7. Where questions come from: `lib/games/questions.ts`, run nightly
The daily cron calls `writeQuestions(q, now)` after `deriveAll`. For each official club:
1. **Candidates from the profile.**
   - Fields come from `group_profile` derived and stated.
   - A field is unsure when its derived value has `n < FLOOR`, or when stated and derived disagree.
   - Each unsure field maps to one This or that question:
     - `when` → "Weeknight or weekend?" then "Early or late?";
     - `budget_cents` → "Under $25 or treat yourself?";
     - `does` → "Dinner or drinks?";
     - `size` → "A few of us or a big table?".
   - This starter set of field → question is fixed in code.
2. **With `GAME_QUESTION_MODEL=on`**:
   - The same small gateway model as the wants reader writes up to three questions from the club's unsure fields and open wants' words: two sides, each ≤ 24 chars, and which field each tests.
   - Output is checked by zod. Anything over length, off-field or duplicate is dropped.
   - With the switch off, or on a failed call, the starter set is used.
3. **Would you go** takes up to five of the club's open wants with the fewest people in, newest first, that are not already live in the game.
4. At most six live This or that questions per club.

**Settling:**
- A This or that question settles when one side leads by 70% or more with at least 12 answers, or after 14 days.
- On settling, its result is written as evidence through a new `people-graph`-owned function, `addProfileEvidence(q, club, field, value, n, 'answered')`. This change adds that function to `lib/people/group-profile.ts` and coordinates it with that session's tasks.
- `sure` before and after is kept in `checks`.

*Alternative:* the model writes questions on every page view. Rejected: cost per view, and everyone in a club should see the same questions on the same day.

### D8. Organizer view `/c/admin/questions?club=<namespace>`
- Admin only. For each club, a list of every question: its words, sides or want, what it checks, made by, answers per side, state, and sure before and after.
- Stop moves a question to `stopped`.
- A starter question can be typed in by the admin (two sides), with the field picked from a list.

### D9. Today's done and Share
- When all three bits are set for today, the Today page shows the results card above the list, and each game ends on it.
- The card shows:
  - stats: played days, current and best streak, map %;
  - the grid: Who's close squares (one per answer, lighter for Not sure), This or that squares, Would you go squares, in the icon colours, with no sides or names;
  - the mini map, static;
  - "Share with the class".
- Share uses `navigator.share` with a link to `/groups/<club>/games?d=<date>&p=<token>`, falling back to copying the link.
- The link's unfurl is an `opengraph-image` drawing the grid for that person and day. The token is an HMAC of `(personId, day)`, so a link shows that day's squares only and never the answers. Anyone opening the link who is not a member gets the usual "not yours" page; the unfurl image alone is public.

### D10. The class map: `components/campus/class-map.tsx`
- A client component ported from the blots mockup: WebGL2 fragment shader, a float texture for the dots, a 2D overlay for faces and tags, pan and zoom, Replay.
- Without WebGL2 it falls back to a static SVG of the same dots.
- Data comes from `classMap(q, club, viewerContact)` in `lib/games/class-map.ts`.
- **Crowds** are the club's inner groups, from `group_contact` in loops inside the club. A person in several crowds is drawn in the first by size. People in no inner group sit in an "Everyone else" crowd with no tag.
- **Layout runs on the server:**
  - Crowd seeds sit on a ring round the viewer, ordered by size.
  - Members grow from each seed by attachment, as in the mockup.
  - A person who knows another (`tie_level_v`, level ≥ 2, either direction, any tier) is placed touching them when the layout allows.
  - The seed is the club and the day, so the map is stable all day and positions say nothing about who a dot is.
- **What a classmate gets:**
  - dot positions, radii, crowd index;
  - their own contact;
  - their said ties (source `member`, from them), with each other person's animal face and call name.

  No ids, names or ties for any other dot ever leave the server.
- **Colour:** one gradient by angle round the viewer (amber → gold → olive → green → teal → blue → violet → plum). Red is reserved for the viewer's ties.
- **Map %:** answered pairs ÷ possible pairs, as `gameDeck` counts it.
- The admin sees the same map at `/c/admin/directory`'s map only if the founder asks. Not in this change.

### D11. Fonts and icons
- Source Serif 4 (variable, latin and latin-ext WOFF2) moves from `public/demo/fonts/` to `public/fonts/`, with its OFL licence added to `public/fonts/OFL.txt`. It is loaded with `next/font/local` in the games layout only.
- Zilla Slab is not used by the approved look and stays out.
- The four icons become `components/campus/game-icons.tsx` (SVG, colours as CSS variables `--i-close`, `--i-tot`, `--i-go`, `--i-map`), drawn as in the mockup.

### D12. Where the CSS lives
`app/groups/[namespace]/games/games.css` holds both looks' tokens:
- the Front page list (rules, serif titles, black pills);
- the Puzzle box parts (rounded tiles and cards).

It is scoped under `.kg` so nothing else in the groups suite changes. The four game colours are the only multi-colour use in the app. They stay inside `.kg` and are icon and grid colours, never text or buttons.

## Risks / Trade-offs

- [The streak needs a club timezone] → Use the club's campus timezone (`campus.tz` via the club's org). New York for EMBA NYC 2027.
- [This or that totals could expose a small club] → Splits show from five answers up. A side with fewer than three answers is shown as "a few".
- [Touching dots could reveal a pair in a tiny crowd] → Positions are seeded per club and day, and dots carry no identity. Crowds under four people are merged into "Everyone else".
- [Model cost] → Off by default. Starter questions and wants keep the games running. Cost goes to the founder before the switch is set.
- [`people-graph` is moving under another session] → This change only calls its exported functions. `addProfileEvidence` is added in the same style. Conflicts are surfaced, not resolved by editing its tasks.
- [WebGL on old phones] → A static SVG fallback of the same dots. The map is decoration on Today and the main view on its own row.
- [Who's close Submit step slows the fastest way] → Only Pick-the-closest gains Submit, matching the approved board. Swipe stays one gesture.

## Migration Plan

1. Migration `20261217100000_club_games.sql`, adding `game_question`, `game_answer` and `game_day`, plus RLS off (server-only tables, as `contact_tie_mark`). The founder runs it by hand. Pages show "Games are getting ready" until the tables exist.
2. Ship pages with the starter set, and `GAME_QUESTION_MODEL` unset.
3. After the founder approves the model cost, set `GAME_QUESTION_MODEL=on` in Vercel.

Rollback: unset the flag; the old single-ticket page is the previous commit. The tables are additive.

## Open Questions

- Should Would you go also take wants from the campus (not only the club) posted by club members? Start with club and its groups only.
- Does a Who's close round count for the day after one round (8 questions) or after any answer? Start with one finished round.
