## Why

Search engines and assistants handle big public events. They miss small, community and school-only things, get dates wrong, and cannot tell what fits a person or who they would go with. Today a person looking for something to do checks Google, then each site, feed and newsletter they know of, one by one.

Loopd Find gathers those missed sources into one place and returns a short, curated list, ranked by the person's networks and by what they actually do. The founder wants to use it himself at once, so the page comes before any email.

This replaces the pasted "Wish and Digest" brief. Six rounds of questions with the founder (2026-12-22) settled what follows.

## What Changes

- **A new page, `/find`, that asks instead of waiting to be searched:** a wall of real events with one question in front of it. Each answer drops what does not fit, until at most three picks are left on one screen. Any event can be opened at any point.
- **What is missing counts too:** one question asks what they wish were on. If nothing fits, it is kept as "Not on yet" with what would make them go.
- **Its own store of sources and events,** not tied to a campus. A source is a published event feed: a calendar file, or one of three known data formats (the NYC Parks file, the events plugin most museums use, the Cornell calendar system). No page scraping, nothing behind a sign-in.
- **Every event carries its source,** shown by name on each result, and who it is for (New York public, or one school).
- **Location from coordinates:** borough and neighbourhood are worked out from an event's coordinates with the city's published neighbourhood map, falling back to the source's own home. Sign-up asks nothing about where a person is.
- **Each event is read once on arrival:** up to three free tags, and a plain judgement of whether it is a real thing a person can turn up to. Weak events stay out of the short lists and are still found by a direct search.
- **Every set of answers is a want,** kept with its words, how it was read, and every change after.
- **Your list:** saved events, "Not on yet" wants, hosts followed, and a private calendar address that stays up to date.
- **People you know:** faces on events saved by people from your school and groups who show their name; a number for everyone else. Names are off by default and asked about once, at the first save. "Ask to go" says who will see it is you before it sends.
- **What Loopd has learned about you:** shown on one page, each item removable. No interest picker. For people already on Loopd it reads their existing history.
- **Sign-in only when needed:** public events are open to anyone. A school's own events and people need a confirmed school: a school email, or a school and LinkedIn address approved by the founder. Alumni count. Until that milestone, only admins can open the page.
- **Publishing by link:** a confirmed person pastes an event link into the same box. It shows at once to them and their networks, and to everyone else after the founder approves it.
- **Admin:** sources (status, read now, add, pause, turn up or down), events (hide, star, correct tags), wants grouped by similarity with names hidden, access requests, and the numbers.
- **A fixed set of 15 test questions,** run against Loopd, Google and one assistant once, and against Loopd after every change to sources, tagging or ranking.
- **Later milestones in this change:** counting clicks to the original page; a weekly email that is approved before it is sent; and a want that reaches a number.

### Not in this change

- Newsletters forwarded to a Loopd address, and site pages without a feed
- Confirming that someone went (a check-in, a location, a code to scan)
- A person's own assistant reading their record
- Turning a want that reaches its number into an event automatically
- Offers from sellers, tools for hosts, reports for organizations
- Other cities
- A mobile app
- Any change to the organizer pages, the campus screen or the campus feeds, which stay as they are with no flag
- The open `campus-intents` change, which is left where it stands

## Capabilities

### New Capabilities

- `find-sources`: the sources a founder adds, how each is read, what is kept per event, repeats, the same event from two sources, and location.
- `find-event-reading`: tags and the quality judgement given to each event on arrival, and the founder's hand controls.
- `find-search`: the `/find` page, its questions and wall, how words are read, how the picks are chosen, and the event panel.
- `find-wants`: a search recorded as a want, its thread, counts on similar wants, and what the founder sees.
- `find-list`: Your list, saving, following, the calendar address, who is interested, names, and asking someone to go.
- `find-learned`: what Loopd has learned about a person, seeing and removing it, and reading existing history.
- `find-gate`: who can open Find, asking to be let in for a school, and the founder's approval.
- `find-publish`: adding an event by pasting its link.
- `find-measure`: the test questions, counted clicks, and the admin numbers.
- `find-delivery`: the weekly email with approval before sending, and a want reaching its number.

### Modified Capabilities

- `after-sign-in`: "Not in a group yet" gains a fourth choice that leads to Find.
- `member-control`: "My information shows everything, by source" and "Download everything" now include searches, added events and learned items.

## Impact

- **New code:** `app/find/` (page, thread, list, learned, admin), `lib/find/` (sources, readers per format, event reading, search, wants, people line, gate, publish, measure), `app/api/cron/find-sources`, `app/api/find/go/[id]` (the counted redirect).
- **Reused code, unchanged in behaviour:** `parseFeed` in `lib/campus/import.ts`, `lib/guarded-fetch.ts`, the AI Gateway wrapper used by the want and event readers, the same-word table in `lib/campus/words.ts`, `isAdmin`, the Resend sender and the mail frame in `lib/campus/pact-mail.ts`, `campus_school_ask`, the LinkedIn connect step, My information export and delete.
- **Read only:** past check-ins, kept phrases, wants, ties and group membership from the campus and group tables.
- **Database:** new `find_*` tables in additive migrations. One database serves localhost and production, so each migration is live everywhere when applied.
- **Schedule:** one new entry in `vercel.json`.
- **A data file in the repo:** the city's neighbourhood boundaries.
- **No new dependency.** `ical.js` and the AI SDK are already installed.
- **Cost:** one small-model call per event on arrival, and one per phrase nobody has typed before.
