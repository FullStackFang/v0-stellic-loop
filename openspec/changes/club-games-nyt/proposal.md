## Why

A club's Games page today holds one ticket, Who's close, in its own look. The founder wants "know your group" games that people come back to daily, laid out like NYT Games. He also wants the questions to come from the coordination agent: it should ask about what it is unsure of ("does this class prefer dinner or drinks?") and put classmates' wants in front of people likely to say yes. The look is approved in `public/demo/mockups-know-your-class-nyt.html`:
- Today list and splash: look C, Front page.
- Playing and results screens: look A, Puzzle box, with its rounded board and cards.
- The new game icons.

The class map is approved in `public/demo/mockups-class-map-blots.html`.

## What Changes

- **The club's Games page becomes "Today"**, laid out like the NYT Games home: the date and your streak, then one row per game. Each row has its icon, name, one serif line, faces of classmates who played today and one pill: Play, Finish, Done or Open. Next come the class map row and "New questions in 7h 12m". "Groups in this club" stays below.
- **A splash before each game**, NYT style: the game's mark, a big serif title, one line on how to play, How to play and Play, and the date and round.
- **Who's close redrawn** on the rounded Puzzle box board: soft rounded tiles, the picked tile dark, a dots row for questions left, and Not sure beside Submit. Its four ways of asking, its saves and its privacy rules do not change. The "This or that" way inside Who's close is renamed **Who's closer**, so it never clashes with the new game.
- **This or that (new):** a preference question with two sides, such as "Dinner or drinks?". After you pick, the class split shows as totals only, once enough classmates have answered. Answers feed the club's group profile as evidence for agents.
- **Would you go (new):** a classmate's posted want, shown in their words without their name, answered I'm in, Maybe or Not for me. I'm in joins the want, exactly as I'm in does on the campus page.
- **Questions written by the coordination agent.** Each night it reads:
  - the club profile's unsure guesses (thin derived fields, and stated against derived disagreements);
  - the club's open wants.

  It writes a few This or that questions and picks wants for Would you go. Limits: at most three questions a person a day, and a question stops once its answer is settled.
  - The model step runs behind a flag and costs money, so it is off until the founder approves the cost.
  - Without the model, a starter set of preference questions and the club's open wants still fill the games.
- **An organizer view** for the admin: each question, the guess it checks, how sure that guess was before and after, answers so far, and Stop.
- **A daily streak and a results card.** "Today's done" shows:
  - Played, day streak, best streak and map filled;
  - a grid of coloured squares for what you played, without the answers;
  - the small class map;
  - one Share with the class button. The shared link unfurls as the grid picture, with no answers in it.
- **The class map**, as the approved tiny ink dots:
  - Each placed classmate is a small unnamed dot, coloured on one gradient round you by crowd (the club's inner groups). Dots that know each other touch.
  - Your own said ties run out from you in red to those classmates, with their faces and names.
  - Replay drops the class in again.
  - "Map n%" is the share of your possible pairs you have answered, as today.
- **The look ships with its parts:** Source Serif 4 is self-hosted, and the four game icons are SVG.

## Capabilities

### New Capabilities
- `club-daily-games`: the Today page, the splash, the Puzzle box board and cards, the streak, Today's done and sharing, and the look's fonts and icons.
- `game-questions`: This or that and Would you go, how their questions are made (agent and starter set), daily limits, settling, class totals, and the organizer view.
- `class-map`: the dot map of a club, what a classmate may see on it, and Replay.

### Modified Capabilities
- `club-games`: the Games page shows the Today list of three games and the map, not one Who's close ticket. Who's close's This-or-that way is renamed Who's closer.

## Impact

- **Database:** one additive migration:
  - `game_question` (kind, the club, words, sides or the want, why it was asked, state);
  - `game_answer` (who, the question, which side or reply, when);
  - `game_day` (who, club, date, games played), for streaks.
  - Profile evidence is written through `lib/people/group-profile.ts`.
- **Code:**
  - `app/groups/[namespace]/games/` (Today, splash, the two new games, done);
  - `app/c/close/game.tsx` and `game.css` (board restyle, rename);
  - new `lib/games/` (questions, answers, streak, nightly writer);
  - `components/campus/class-map.tsx` (WebGL dot map);
  - the daily cron;
  - an admin page for questions.
- **Money:** the nightly question writer uses the same small gateway model as the wants reader, behind `GAME_QUESTION_MODEL=on`. It is off by default, and the founder approves the cost before it is turned on.
- **Privacy:**
  - Classmates see only their own answers and class totals, and totals show only from five answers up.
  - Would you go never shows who posted a want.
  - The map shows nobody's name except the ties you said yourself.
  - Stated ties and the admin's guesses stay admin-only.
- **Coordination:** `people-graph` is in progress in another session and owns `group_profile` and the tie views. This change only reads them and adds evidence through their functions.
- **Founder steps:** run the migration SQL. Approve the model cost before setting the flag.
