## Context

The first version of this change asked questions, kept lists and wants, and sent a weekly email. On 2026-12-22 and 23 the founder turned it into something smaller and faster. His words, which bind this work:

- "share and show interest and then sort of go or not and that's it"; "a last minute thing, not a planned ahead of thing. Go now or tomorrow". Otherwise things stall.
- Fill the night "with some proposals like study at so and so or boardgame night".
- A photo is not for sharing; it is "a way to check in, like a selfie upload". The album stays in the back pocket.
- Parks alone feel empty. "Luma, Partiful, Eventbrite, CampusGroups, all of it", and mailing lists. In his own city and when he travels.

What was found on 2026-12-23 by opening each source:

| Source | Found | Terms |
|---|---|---|
| Luma | A calendar feed per city, documented at help.luma.com/p/ical-syncing. New York 31 upcoming, London 34, Austin 11, Lisbon 6, in Christmas week, nearly all with coordinates. A curated list, not all of Luma. Many work events | No republishing without written permission "except … bona fide uses of the Service through our publicly supported interfaces"; images may not be reused as stand-alone files |
| Eventbrite | Official connection reads only accounts whose owner consents; past events may not be stored | "You agree not to scrape, crawl, or employ any automated means to extract data from the Sites" |
| Partiful | Public city pages exist; no feed or connection found | Forbids "data mining, robots, scraping, or similar data gathering or extraction methods" |
| CampusGroups | Schools and clubs publish feeds; many places are hidden behind sign-in | Content may not be reused "for commercial purposes" without written permission |
| Cornell calendar, New York | The feed answers and holds no events (winter break) | Published feed |
| The Skint | A public feed with dense, dated listings that suit this use | No terms page found |
| Nonsense NYC | Email only | Not read |
| NYC Parks | About 430 events per two weeks, with coordinates | Robots file disallows the folder; developer terms not yet read |

These are readings of public pages, not legal advice.

Standing rules: a clickable mockup before any screen; every clickable thing is a pill; no bare floating text; no scroll bars; no dashed lines; ranking stays silent; no emoji; local `main` only; no Docker; affected tests only; no build to check data work.

## Goals / Non-Goals

**Goals:** something worth sending every night; an answer in two taps with no account; a true count of links that became nights out; a second city without new code.

**Non-Goals:** completeness; planning ahead; proving attendance beyond doubt; the live web at the moment of asking; everything under Later in the proposal.

## Decisions

### D0. The look
`public/demo/mockups-tonight-2.html` (approved 2026-12-23: "ok this is good") is the reference for the three, the chat card, in or not, and "I'm here". `public/demo/mockups-find-3.html` (approved 2026-12-22) is the reference for the questions and the wall behind "None of these". It shows Luma's pictures on the founder's "lets assume they let us for now"; the code keeps none until Luma agrees. From both, to keep: everything on one screen on phone and laptop, real photographs only, nothing overlaps a card's edge, a control never moves the page when it changes, a new answer never redraws the wall.

### D1. Tables
All `find_*`, no `campus_id`.

| Table | Holds |
|---|---|
| `find_source` | name, kind, url, city, time zone, audience, tier, borough (New York only), weight, on/off, terms note, public-use permission date, last read and result |
| `find_event`, `find_event_source`, `find_event_reading` | as built in 2.1, plus the reading: tags, work event, needs registration, judgement, by model or rule, by hand |
| `find_plan` | token, event or idea, what, city, start, end, place, what someone brings, sender's name, sender's person if signed in, device key hash, created |
| `find_answer` | plan, first name, person if signed in, device key hash, in or not, answered, here time, who marked them |
| `find_selfie` | plan, picture bytes, taken by, taken time |
| `find_shown` | idea or event, day, city, shown count, sent count. No person |
| `find_phrase` | normalised words, question, reading, by model or rule. No person (6.3) |

The migration of 2.1 has not been run, so its file is changed in place rather than followed by a second one.

*Not reused:* `campus_outing`. It belongs to a campus listing and needs an account; its rules differ (no "gone at the start"). Its preview and check-in code is read as a pattern.

### D2. One reader per format
Each reader returns the shape in `lib/find/read.ts`. `luma` is `ics` with the city's feed address, the link taken from the first description line, and pictures dropped. `campusgroups` is `ics` with a school as audience. `tribe`, `localist` and `parks` as first planned. All go through `lib/guarded-fetch.ts`, once a day, with Loopd's name and contact address.

An address on partiful.com or eventbrite.com is refused as a source, in one place (`addSource`), and never fetched by `find-publish`.

*Existing behaviour elsewhere:* group event links and the extension already read a single Eventbrite page a member brings. This change does not touch them; the founder is told, because the terms above bear on them too.

### D3. The same event twice, repeats
As first planned: same source id; across sources, matching title, start within 15 minutes, place within 150 metres or the same name. The matcher is lifted from `eventFor` in `lib/campus/agent.ts` into a shared pure function.

### D4. City and place
A source has a city and a zone; its events take them. A city is a constant in `lib/find/cities.ts`: name, zone, centre. The city file for New York's neighbourhoods is dropped from this change: a borough comes from the source, and an event's address says the rest.

*Why no device location:* the city is enough for tonight, and asking for location at the door loses people.

### D5. Reading an event
As first planned (small model, word rules when it fails, a hand correction sticks), plus two facts the choice needs: is it work, and does it need registration. Switch `FIND_READER_MODEL=on`.

### D6. Ideas and checked places
`lib/find/data/ideas.json`: about 30 ideas, each with what to do, what someone brings, the kind of place, earliest and latest start, indoors or out, season, and a photograph we may use with its credit. `lib/find/data/places.json`: about 20 places near Cornell Tech and the Upper East Side, each with hours per weekday, whether a group may sit, who checked and when, and dates checked for holidays.

Pairing is a pure function: ideas × places open for two hours from the start, inside the window, checked within 90 days.

*Why files:* the founder reviews them as a list, and they need no admin screen. They move to a table when someone other than us edits them. *Alternative:* the 100-odd places already on the campus map; rejected for now, because they hold no checked hours.

### D7. Choosing the three
Candidates start later than now plus 30 minutes and before the end of tomorrow, in the city's day. Good events first, then ideas, each scored by how often it is sent and gets a yes (`find_shown`, `find_plan`, `find_answer`), then by a daily seed so the page is not the same every night but is the same all evening. No two of one kind. Work events only when asked for.

### D8. The link
`/find/t/[token]`, 128 random bits, `noindex`. Its preview image and text are made from the plan. A device key in a cookie, stored only as a hash, lets a person change their own answer; losing it means answering again. Counting is under a lock on the plan, so two answers at once cannot both be "the first yes". States are worked out from the time and the answers, never stored: needs one more, on, happening, over, gone.

The sender learns of the first yes by opening the link again. With no account and no phone number Loopd cannot tell them, and in practice the chat does. A message is a later choice.

### D9. "I'm here" and the selfie
Uses the phone's own camera or picture picker. The picture is shrunk in the browser to 800 pixels, stripped of its location data, sent once, and stored in the database as the group and event pictures are. A daily job deletes it after seven days. Marking others is by name; a marked person can undo it.

### D10. The inbox
One address on a mail service that posts each email to `/api/find/inbox`, with its signature checked. Senders are matched to a member's address or a listed newsletter; the rest is dropped. The model is given the text and may answer only with a list of events in a fixed shape, so an email cannot instruct it. The email is not kept.

*Which service:* the sender already in use (Resend) offers inbound mail; whether the founder's plan covers it is checked in 6.1.

### D11. The gate
Admins only until 5.1. The link page opens to anyone holding a link an admin sent, so the first test can run before the page is public. A school's events use the existing `campus_person` row.

### D12. Permissions before the public opening
Luma, each CampusGroups school and each newsletter carry a permission date on their source. A source without one is shown to admins only once the page is public. The letters are drafted in 5.1; the founder sends them.

## Risks / Trade-offs

- **The friend could just be asked in the chat** → the link must bring a better idea than the person had. That is what the first test measures.
- **Luma says no** → New York falls back on newsletters, ideas and published feeds; travel loses most of its value. So permission is asked for early.
- **A place turns out shut** → hours checked by hand, 90 days, holidays apart. A few places done well before many.
- **Ideas read as fake events** → marked as ideas, no host, no count.
- **Anyone can type any name** → the link lives in a chat of friends; no name is public.
- **A selfie of someone who did not want one** → anyone present can delete it at once; it is never shown elsewhere and lasts seven days.
- **Late December is the thinnest week** → source counts are taken again in the second week of January before judging any source.
- **One database** → additive migrations, each with its undo.

## Migration Plan

Additive migrations per milestone. Undo: sources off, remove the `vercel.json` entry, drop `find_*`. No existing table changes.

## Next, after this change

Date night (founder, 2026-12-23): he and his partner have a weekly date night on no fixed day and want ideas, quick sourcing and convenience. Events first; dinner and booking later, handing over to OpenTable rather than replacing it.

He uses it alone first, weekly, and it opens to others slowly. The flow is approved (`public/demo/mockups-date-night.html`): the person books on the venue's own page; Loopd's assistant only records the confirmation, follows up, and links what comes before and after. Venues are shown totals only.

Kept simple for now (founder, 2026-12-23: "do just the event for now"): single events only, with no before or after, no dinner and no chaining.

`lib/find/data/date-nights.json` is the first list: 38 New York places read on 2026-12-23, almost all from their own site or Playbill, good until 31 January. `sure: false` marks a day the site did not state. On a holiday only events dated for that day are offered. Left out because their site could not be read or gave no January facts: the Met, MoMA, Morgan, Guggenheim, New-York Historical, NYBG, Gagosian, Hauser & Wirth, the Drawing Center, Film at Lincoln Center, Joe's Pub, 92NY, Caveat, Smalls and Mezzrow, Cafe Carlyle, David Zwirner.

## The pilot page (founder, 2026-12-24: "i want these things to turn up in the app")

`/find` is live on localhost for the admin, ahead of 2.6, 3.1 and 3.2, and stores nothing, so it needs no migration. `lib/find/tonight.ts` reads two pages when it opens, kept for 30 minutes: Luma's New York feed, and the front page of smallslive.com (Smalls, Mezzrow, Jazzcultural). To those it adds `dated.json`, single events checked by hand, and `date-nights.json`. Three at a time, different kinds first, pictures first. It opens with the bear's questions, ahead of 6.3 (founder: "what happened to the whole chat interface that helps filter into it"): what are we planning for, where will you be, what sounds good, tonight or tomorrow. What does not fit falls off the wall, any tile opens at any question, and three are left; a date gets two places to go and one night in from `nights-in.json`. Words typed are matched by rule in `lib/find/interview.ts`, with no model. Near means 2 miles, then 5, then everywhere; the points are in `spots.json` (OpenStreetMap), and home is kept in the browser only. Two ways in for now (founder, 2026-12-26: "lets have it work for one person (traveling, alone in the city whatever, and date night)"): Just me, which starts from where you are, counts the day as well as the evening and offers people to meet; and Date night, evenings only, with a night in. Sending waits. Shows carry their own times for each date, read from Playbill by hand (ten shows to 27 December, Hamilton and Oh, Mary! to 3 January); a show with no time for a date is not shown. Only New York has enough: on 26 December Luma had nothing within two days in Lisbon, London or Austin. Still to come from the spec: the city, ideas, sending, and changing an idea.

SmallsLIVE's terms give its site for "personal non-commercial purposes only", and the pictures are the venues' own, shown from their sites. Both need permission before anyone but the founder is let in (D12). On Christmas Eve Luma had nothing in New York until 27 December.

## Open Questions

- Will Luma allow public use of its city feed? (5.1)
- Do the Parks terms allow a daily read? (2.4)
- Which Cornell newsletters may be read into Loopd for Cornell people? The founder names them. (6.2)
- What is the page called in the menu? "Find my groups" already exists at `/c/find`; proposed: "Tonight".
