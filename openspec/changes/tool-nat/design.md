## Context

LaunchBrief (Nat's repo, read 2026-12-16) is a Node command-line renderer: card JSON files, a locked HTML/CSS layout, headless Chromium to PNG and PDF, layout checks, and a static review board with downloads and copy-caption buttons. Its rules: sources are the truth, rendering is not approval, don't invent facts, layouts are locked, look at the output. It is single-brand (the club's logo, reds, cream and Roboto are in the code).

Loopd already has: events with public links, members and their chosen way to be reached, `ImageResponse` pictures (`lib/og.tsx`), the note writer on the AI gateway (`lib/home/note-writer.ts`), email behind `reach-email.ts` and `LOOP_REACH_SENDING`, and the hub's asks and log (organizer-hub).

Nat gave the tool to be recreated inside Loopd. The layouts and rules are recreated in Loopd's code; the club's logo and colours are that group's brand kit data, uploaded by its organizer, not files in this repo.

## Goals / Non-Goals

**Goals:** one press turns an event into a dated kit of on-brand graphics with captions; every word editable; replies from members land as a headcount.

**Non-Goals:** posting or scheduling to LinkedIn, Instagram or any account; AI-generated pictures; PDF export; a free-form layout editor; a mailing-list manager; tracking pixels.

## Decisions

**D1. One card component, two outputs.** A card is one React component taking `{ layout, kind, lines, brand, size }`, written in the flex-only subset `next/og` accepts. The board shows it in the page; the PNG route renders the same component through `ImageResponse` at the real pixel size. Alternative: keep Puppeteer as LaunchBrief does. Rejected: a browser on the server is heavy, and two renderers drift.

**D2. Two locked layouts first.** Series (kinds: count, word, live, question) and Statement cover ten of the eleven cards in Nat's speaker kit. Sizes are the same component at 1080×1080, 1920×1080, 2160×1080 and 1200×630. A layout is changed for every card or not at all; per-card fitting is by line breaks (`|`) and an accent (`*word*`), as LaunchBrief's `titleBySize` did.

**D3. Recipes are code, not the model.** A recipe is a list of `{ kind, daysBefore or time, optional }` per campaign kind (event, online event, speaker event, no date). Post dates are computed from the event's start. The model never decides how many posts or when.

**D4. Slots: code fills facts, the assistant fills words.** The writer returns only the free lines (headline, question, paired lines, caption hooks and bodies), capped and cleaned as the week note is. Dates, times, places, the link, the group's name and a speaker's name are inserted by code from the event. If a fact is absent the post carries a "needs" marker and cannot be Ready. The writer gets no member names, addresses or answers.

**D5. Draft, Ready, Posted, set only by a person.** A new or edited post is Draft. Ready and Posted are presses. Nothing is sent or posted because a kit was made. Editing a Ready post's lines returns it to Draft.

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

## What Nat already uses (from the repo; to confirm with Nat)

- Channels: LinkedIn and WhatsApp (a caption each), Instagram (square cards, "link in bio"), Eventbrite (tickets, banner), a club Gmail address, an application or interest form link.
- Finishing: Canva. LaunchBrief exports PDF with live text because Canva imports it; this change drops PDF, which may take away a step she relies on.
- Making: Claude Code against the repo on a Mac; an earlier UI prototype on Replit.
- Process: a brand canon (voice and naming rules, not in the repo), a per-speaker checklist (headshot, credentials, registration link, QR), Draft/Ready/Posted, layouts changed only with her approval.
- Not in the repo: who posts and with what, whether posts are scheduled, how members are emailed, how attendance is counted.

## Open Questions

- Does Nat still open cards in Canva? If yes, keep a PDF or SVG download.
- Who posts, from which accounts, and is anything scheduled?
- The brand canon: can the voice rules be brought in as the brand kit's voice?

- Which optional posts Nat wants in the default speaker recipe (sold out, thank you) and how many question cards.
- Whether the photo anchor card and the recruiting photo layout are needed for the pilot.
