## 1. Data

- [x] 1.1 Migration `supabase/migrations/20261217100000_club_games.sql`: `game_question`, `game_answer`, `game_day` as in design D1, with kind checks and indexes on live questions per club and answers per question
- [x] 1.2 `lib/games/store.ts`: the three tables' reads and writes (record an answer, replace on re-answer, set a day bit) with unit tests on a test database
- [x] 1.3 Pages show "Games are getting ready" when the tables are missing (the pattern other new tables use)

## 2. Streak and Today model

- [x] 2.1 `lib/games/streak.ts`: streak and best streak from `game_day` in the club's timezone; tests for a missed day, today-or-yesterday ending, and timezone edges
- [x] 2.2 `lib/games/today.ts`: per game state (new, part, done), what is left, up to four animal faces and the played count, streak, time to midnight, map %; tests

## 3. Look parts

- [x] 3.1 Move Source Serif 4 (latin, latin-ext) to `public/fonts/`, add its OFL text, load with `next/font/local` in the games pages only
- [x] 3.2 `components/campus/game-icons.tsx`: the four SVG icons from the mockup, colours as `--i-close`, `--i-tot`, `--i-go`, `--i-map`
- [x] 3.3 `app/groups/[namespace]/games/games.css` scoped under `.kg`: Front page list tokens and Puzzle box board and card tokens (design D12)

## 4. Today page and splash

- [x] 4.1 Rewrite `app/groups/[namespace]/games/page.tsx` as the Today list (keep `clubGames()` gate, Join the club pills, Groups in this club)
- [x] 4.2 A shared splash component with How to play sheet (first-time open by itself) and the date · round · club line
- [x] 4.3 Page tests: member, placed classmate not joined, not a club, part played, all done

## 5. Who's close on the board

- [x] 5.1 Restyle `app/c/close/game.css` to the board tokens; Pick the closest becomes the 2×2 board with Submit; other ways take the same tiles and pills
- [x] 5.2 Rename way C's label to "Who's closer"
- [x] 5.3 `/groups/<club>/games/close` opens on the splash; a finished round sets bit 1 of `game_day`
- [x] 5.4 Update the game's tests for Submit and the rename; saves still go through `sayAction` only

## 6. This or that

- [x] 6.1 `lib/games/this-or-that.ts`: a member's queue (three a day, oldest live first, unanswered), the split with the five-answer floor and "a few" under three; tests
- [x] 6.2 Server action to answer (side or skip), checked against the club gate
- [x] 6.3 `/groups/<club>/games/this-or-that`: splash, two rounded tiles, Submit, the split filling in, then the next or the results card

## 7. Would you go

- [x] 7.1 `lib/games/would-you-go.ts`: a member's queue (two a day; open wants in the club or its groups; never their own or one they are in); the card data without the poster; tests
- [x] 7.2 Add `'game'` to the intent join `Via`; I'm in calls `joinIntentIn(..., 'game')`; Maybe and Not for me only record; tests
- [x] 7.3 `/groups/<club>/games/would-you-go`: splash, the want card, three pills, "n in" after answering

## 8. Questions from the agent

- [x] 8.1 `lib/games/questions.ts`: unsure fields from `group_profile`, the starter field → question set, Would you go picks, the six-live cap; tests with the switch off
- [x] 8.2 The model writer behind `GAME_QUESTION_MODEL=on` (gateway, same small model as the wants reader), zod checks, drop bad questions, fall back on failure; tests with a fake model call
- [x] 8.3 Settling (70% with 12 answers, or 14 days) and `addProfileEvidence` in `lib/people/group-profile.ts` (coordinate with the people-graph session; do not edit its tasks)
- [x] 8.4 Call `writeQuestions` from `app/api/cron/daily/route.ts` after `deriveAll`
- [x] 8.5 Admin page `/c/admin/questions?club=`: list, Stop, add a question; admin-only test

## 9. Results card and Share

- [x] 9.1 Results card component: stats, the grid, the mini map, Share, time to new questions; shown on Today and at the end of each game when all three are done
- [x] 9.2 Share link with an HMAC token of person and day; `opengraph-image` drawing only that day's squares and the date; fallback to copying the link
- [x] 9.3 Tests: the token cannot be changed to another person or day; the image has no answers

## 10. Class map

- [x] 10.1 `lib/games/class-map.ts`: crowds from inner groups (under four merged into Everyone else), server layout seeded by club and day, touching for ties ≥ 2, the viewer's said ties with animal faces and names only; tests that no other ids or names are returned
- [x] 10.2 `components/campus/class-map.tsx`: port the WebGL2 dot map from `public/demo/mockups-class-map-blots.html` (gradient by angle, red runs, Replay, pan and zoom) with the still SVG fallback
- [x] 10.3 The map row on Today opens `/groups/<club>/games/map`; the mini map in the results card

## 11. Check and land

- [x] 11.1 Run the affected tests only, and `tsc --noEmit`
- [ ] 11.2 Look at every screen at 390×844 and 1280×800 signed in as a member and as the admin; compare with the approved mockup
- [ ] 11.3 One production build at the end
- [x] 11.4 Give the founder the migration SQL to run, and the model cost for approval before `GAME_QUESTION_MODEL=on`
- [x] 11.5 Commit on local main after the founder's yes; no push
