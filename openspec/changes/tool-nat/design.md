## Context

LaunchBrief (Nat's repo, read 2026-12-16) is a Node command-line renderer: card JSON files, a locked HTML/CSS layout, headless Chromium to PNG and PDF, layout checks, and a static review board with downloads and copy-caption buttons. Its rules: sources are the truth, rendering is not approval, don't invent facts, layouts are locked, look at the output. It is single-brand (the club's logo, reds, cream and Roboto are in the code).

Loopd already has: events with public links, members and their chosen way to be reached, `ImageResponse` pictures (`lib/og.tsx`), the note writer on the AI gateway (`lib/home/note-writer.ts`), email behind `reach-email.ts` and `LOOP_REACH_SENDING`, and the hub's asks and log (organizer-hub).

Nat gave the tool to be recreated inside Loopd. The layouts and rules are recreated in Loopd's code; the club's logo and colours are that group's brand kit data, uploaded by its organizer, not files in this repo.

## Goals / Non-Goals

**Goals:** one press turns an event into a dated kit of on-brand graphics with captions; every word editable; replies from members land as a headcount.

**Non-Goals:** posting or scheduling to LinkedIn, Instagram or any account; AI-generated pictures; a free-form layout editor; a mailing-list manager; tracking pixels.

## Decisions

**D1. One card component, two outputs.** A card is one React component taking `{ layout, kind, lines, brand, size }`, written in the flex-only subset `next/og` accepts. The board shows it in the page; the PNG route renders the same component through `ImageResponse` at the real pixel size. Alternative: keep Puppeteer as LaunchBrief does. Rejected: a browser on the server is heavy, and two renderers drift.

**D2. Five locked layouts, in two groups.** What the code Nat handed over draws: the **Event card** (crimson ground; eyebrow, title, lede, accent note, a When block), its **Save the date** variant (weekday, a giant date, rule, event name, detail, seats; square only) and the **Message** card (centred stack of optional parts: eyebrow, headline, giant hero, unit, sub, body paragraphs, rule, question, QR code, optional lockup), used for countdowns, holding slides shown on screen during a session, QR and feedback cards and thank-yous. What her posted November kit shows, from a part of her tool that was not handed over: **Series** (cream; lockup, pill and date, one huge thing, a call with the arrow) and **Statement** (cream; eyebrow, headline with an accent line, paired lines, rule and foot). Sizes are the same component at 1080×1080, 1920×1080, 2160×1080 and 1200×630, exported at twice those pixels as hers are. A layout is changed for every card or not at all. Per-card fitting is by line breaks (`|`), an accent (`*word*`) and, as her `titleBySize` and `contentBySize` do, a different wording of a line for one size.

**D3. Recipes are code, not the model.** A recipe is a list of `{ kind, daysBefore or time, optional }` per campaign kind (event, online event, speaker event, no date). Post dates are computed from the event's start. The model never decides how many posts or when.

**D4. Slots: code fills facts, the assistant fills words.** The writer returns only the free lines (headline, question, paired lines, caption hooks and bodies), capped and cleaned as the week note is. Dates, times, places, the link, the group's name and a speaker's name are inserted by code from the event. If a fact is absent the post carries a "needs" marker and cannot be Ready. The writer gets no member names, addresses or answers.

**D5. Draft, Ready, Posted, set only by a person.** A new or edited post is Draft. A fourth state, Asset, marks a card that is not a post (a holding slide, a QR card for the room): it has no posting date or caption and is left out of the schedule. A post lists its channels and cannot be Ready while one of them has no caption. A kit is Ready when every post in it is Ready or Posted. Ready and Posted are presses. Nothing is sent or posted because a kit was made. Editing a Ready post's lines returns it to Draft.

**D6. Text that runs off the card blocks Ready.** The board measures the shown card; a line wider or taller than its box marks the post "runs off the card" until it is shortened or broken. This replaces LaunchBrief's Chromium layout checks.

**D7. Brand kit is small.** Logo (defaults to the group's picture), accent, paper, ink, the line under the name, voice in one line, one of the bundled fonts. No uploaded backgrounds: the dot texture and the faint seal are drawn from the colours and the logo.

**D8. Members too is the last, optional step.** One email in the Luma-style frame with each member's own answer links, and a Get a headcount ask on the event closing at its start unless one is open. "Opened" is the answer link's existing open event. No pasted address lists in this version.

**D9. Captions per channel.** LinkedIn (hook, link line, a paragraph) and WhatsApp (hook, one line of facts, link), the shapes of Nat's samples. A channel is a row in a list, so another is added without a migration (captions are a json map on the post).

## Risks / Trade-offs

- [`next/og` cannot draw something the layouts need, such as the dot grid or the clipped seal] → the first build task is a test rendering both layouts at all four sizes; fall back to a flat paper colour.
- [Copy is bland or wrong] → every line is edited in place; nothing is Ready without a press.
- [A club's brand looks wrong in two fixed layouts] → the pilot is Nat's club, whose layouts these are; more layouts are added one at a time, each for every card.
- [The email reads as spam] → members only, by their chosen way, with the stop line.

**D10. The link is wherever people register.** Nat tickets on Eventbrite (the 2:1 banner is its header image; one post is "sold out, more tickets added"). Captions and cards carry the event's registration link when it has one (Eventbrite, Luma), else its Loopd link. The Loopd headcount is for members and does not replace her ticketing.

**D11. PDF beside PNG, text kept as text.** The founder's call (Dec 17): the tool matches everything LaunchBrief does on its own; changes a marketer would want (a goal, results, members as a channel) are worked out with Nat afterwards and are not in this change. So every card also downloads as a one-page PDF of its pixel size, text as text over one flat background picture, because that is what Canva imports cleanly. Made from the same card component, by the route her README calls proven: the card to SVG with text left as text, then SVG to PDF, no browser. If that cannot keep the text live, headless Chromium prints the card, as LaunchBrief does. Task 2.3a proves it by opening the file in Canva.

Still not matched, on purpose: her sketch lane for new layouts (a code change by us), and the deck exporters in `export-toolkit`, which export slide decks and are not part of making a campaign.

## What Nat already uses (from the repo; to confirm with Nat)

- Channels: LinkedIn and WhatsApp (a caption each), Instagram (square cards, "link in bio"), Eventbrite (tickets, banner), a club Gmail address, an application or interest form link.
- Finishing: Canva. LaunchBrief exports PDF with live text because Canva imports it; so this change keeps PDF (D11).
- Making: Claude Code against the repo on a Mac; an earlier UI prototype on Replit.
- Process: a brand canon (voice and naming rules, not in the repo), a per-speaker checklist (headshot, credentials, registration link, QR), Draft/Ready/Posted, layouts changed only with her approval.
- Not in the repo: who posts and with what, whether posts are scheduled, how members are emailed, how attendance is counted.

## Open Questions

The founder's call (Dec 17): take the answers from LaunchBrief itself, not from a round of questions to Nat. What its code and docs say:

- **Which layouts first.** The three its code draws: Event card, Save the date, Message. The cream Series and Statement cards come next, redrawn from the sample kit, because the part of her tool that drew them was not handed over.
- **Cards for the room.** Yes. Message cards (countdown, holding slide, QR) and the Asset state are first-class in the code, so every recipe may carry them.
- **Who posts.** Nat, by hand. LaunchBrief only ever copies a caption and hands over a picture; its own roadmap lists scheduling as later. Loopd posts nothing and schedules nothing.
- **A new layout.** Rare and gated: LaunchBrief has a sketch, approve, promote path and locks the design file. Here a new layout is a code change by us.
- **The voice.** LaunchBrief points to a brand canon that was not in the handover. Until it arrives the brand kit's voice is a short line and an avoid list the organizer types, and copy checks only warn.

Still open, and none of them blocks the build:

- How many question cards the default speaker recipe carries, and whether Sold out and Thank you start on.
- Whether the photo anchor card and the recruiting photo layout are needed for the pilot.

## What LaunchBrief does, and where each part lands

Read from the code (`make-card.js`, `make-campaign.js`, `lib/build.js`, `event-card.css`), its tests and its docs. "Here" means this change.

| LaunchBrief | Here |
|---|---|
| A card is a config: copy, sizes, formats, post details, captions | A post row: layout, lines, sizes, channels, captions, state |
| Event card, Save the date, Message (with QR) | Same three layouts, same parts (D2) |
| Cream speaker-kit and recruiting cards (samples only, code not handed over) | Series and Statement redrawn from the samples; the photo layouts later |
| Four sizes; PNG at 2x | Same |
| PDF with live text, for Canva | Same, beside every PNG (D11) |
| `titleBySize`, `contentBySize` | A line can be worded differently for one size |
| Validation before anything renders (bad sizes, missing caption for a listed channel, duplicates) | The same rules as checks that refuse Ready, said in words |
| Layout checks: fonts loaded, text outside the card, sections overlapping | Runs-off-the-card and overlap checks on the board (D6) |
| Post details: title, post date, channels, RSVP link, event, state, which size is the thumbnail | Same fields |
| DRAFT, READY, POSTED, ASSET; campaign READY when all posts are | Same (D5) |
| Board per campaign: picture, state, post on, channels, RSVP, copy caption per channel, download per size | The board |
| Library of all campaigns | A list of the group's kits on the job's first screen |
| Run-of-show table; `copy.txt` with every caption in posting order; a complete "ready" folder | Schedule view; Copy all captions; Download all as one zip |
| A failed build never replaces the last good package | Not needed: there is no build step; a save either happens or does not |
| Brand rules on copy (no em or en dashes, at most one "!", at most one emoji, no hype; short name in the header, full name on first mention) | Copy checks on the brand kit, shown beside the caption; they warn, a person decides |
| Speaker package: anchor card with headshot, credentials and registration QR; wide version for Eventbrite with a phone-safe left half; question, countdown, day-of and thank-you cards; one page of all copy | Question, countdown, day-of, thank-you now. Anchor cards later: they need a photo upload and the speaker's consent |
| New layouts: sketch, Nat approves, promote into the shared templates (about fifteen styles added this way) | Not self-serve. A new layout is added in code after Nat approves a sketch. This is the largest thing her tool does that Loopd will not |
| Cards written by hand or with Claude Code in the repo | Lines drafted by the assistant from the event, then edited in place |

A LaunchBrief card or campaign file can be brought in as a kit (Event, Save the date and Message map field for field). That is also the test that the functions match: her example campaign and her sample cards, made here, set beside hers.
