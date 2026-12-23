## Why

People with a free evening do not search; they ask a friend, and the asking stalls. Search engines and event sites show long lists, mostly planned far ahead. The founder's own case: a man in his mid-thirties who wants something fun in his own city tonight, or in a city he is visiting.

Loopd Find gives three things to do tonight or tomorrow, and one link to send a friend. The friend says in or not. One yes and it is on.

This rewrites the change on the founder's direction of 2026-12-22 and 23. The first version asked four questions and kept lists, wants and a weekly email. Those are cut or moved to Later.

## What Changes

- **`/find` opens on three things for tonight or tomorrow.** Nothing further ahead is shown. Real events come first when they are good; ideas written by Loopd fill the rest ("Board games, 8:00 pm, Tata Innovation Center, someone brings a game").
- **An idea never looks like an event.** It says whose idea it is and what someone brings, and names only a place checked by hand.
- **One link.** The person sends one of the three. Friends open it with no app and no account, type a first name, and press "I'm in" or "Not tonight". One yes and it is on. With nobody in by the start, it is gone.
- **"I'm here".** One press on the same link, with a selfie if they like. One person can check in the whole table. The photo proves presence to the people there and is used for nothing else.
- **Any city.** A person says which city they are in. Each source belongs to a city, so a trip works as home does.
- **More than parks.** Sources, each used only in the way its owner allows:

| Source | How it is used |
|---|---|
| Luma | The feed Luma offers for each city, read daily |
| CampusGroups | A school's published feed, read daily, shown only to people of that school |
| Cornell calendar | Its published New York feed, read daily |
| Newsletters | Sent to Loopd's own inbox; events are read out and link back |
| Eventbrite | An organizer connects their own account; anyone can add an event by hand or by forwarding their ticket email. Never collected: its terms forbid it |
| Partiful | Added by hand or by forwarding the invitation. Never collected: its terms forbid it |
| Parks, museums | Published feeds, as filler |

- **The questions become the second step.** "None of these" opens the interview and falling wall the founder approved.
- **Admin:** sources, events, ideas and places, and four numbers.

### Later, not in this change

- The shared album, the photo as something to share, and streaks. The founder keeps the album in his back pocket.
- Your list, following hosts, "Not on yet" wants, the private calendar address, faces of people you know, what Loopd has learned, and the weekly email. Their specs are in the history of this folder at commit `2782452`.
- Rewards for turning up. A selfie is too easy to fake for anything worth money.
- Anything planned beyond tomorrow, polls, and an "interested" button.
- A mobile app, seller offers, host tools.
- Any change to the organizer pages, the campus screen or the campus feeds.

## Capabilities

### New Capabilities

- `find-tonight`: the three things, how they are chosen, ideas and checked places, tonight and tomorrow, and the city.
- `find-going`: the link, in or not, when it is on, when it is gone, "I'm here" and the selfie.
- `find-sources`: what may be read and how, what is kept, repeats, the same event twice, and location.
- `find-event-reading`: tags and the judgement given to each event, and the founder's hand controls.
- `find-publish`: adding an event by link, by hand or by forwarding an email, and the newsletter inbox.
- `find-search`: the questions and the wall, behind "None of these".
- `find-gate`: who can open Find and who sees a school's events.
- `find-measure`: the numbers.

### Modified Capabilities

- `member-control`: "My information shows everything, by source" and "Download everything" include Find.

## Impact

- **New code:** `app/find/` (page, link page, admin), `lib/find/` (sources, a reader per format, event reading, ideas, choosing, going, inbox), `app/api/cron/find-sources`, `app/api/find/inbox`.
- **Reused, unchanged in behaviour:** `parseFeed` in `lib/campus/import.ts`, `lib/guarded-fetch.ts`, the AI Gateway wrapper, the same-word table, `isAdmin`, and My information export and delete.
- **Database:** `find_*` tables only, in additive migrations. One database serves localhost and production.
- **Schedule:** one new entry in `vercel.json`.
- **Data files in the repo:** ideas and checked places.
- **No new dependency.**
- **Cost:** one small-model call per new event and per newsletter.
- **Needs the founder:** Luma's written permission before the public opening, a mail address for the inbox, and an Eventbrite app registration if organizers are to connect.
