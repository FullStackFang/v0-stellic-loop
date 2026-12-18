## Why

Nat runs the EMBA Consulting Club and spent hours every month on its marketing, to the point of writing a tool for it: LaunchBrief, "one brief in, a full campaign kit out". It has produced real, posted campaigns: one speaker event became ten or more branded graphics in posting order, each with a LinkedIn and a WhatsApp caption. Nat gave the tool to the founder (2026-12-16) to recreate, refactor, simplify and build into Loopd.

In Loopd the brief mostly writes itself: the group already holds the event's date, time, place and link, and its members. So the job is LaunchBrief's kit with less typing, plus the one thing a standalone tool cannot do: tell the members and get their answers back as a headcount.

This answers the question that blocked the first version of this proposal. Nat's campaigns are social-first (graphics and captions), so the kit leads and the email to members is an optional last step.

## What Changes

- **Campaign kit** job on the hub (organizer-hub): pick one of the group's events, or "something without a date" (recruiting, an interest form, a thank-you), and get a dated set of posts.
- **Posts in posting order.** A recipe per kind of campaign sets which posts and when (for an event: who it is for, a question to bring, 7 days, 3 days, tonight, 1 hour, we're live; a speaker event adds question cards). The organizer leaves posts out or adds the optional ones (sold out, thank you).
- **Every post is a graphic in the club's brand** in locked layouts recreated from Nat's: Series (lockup, pill and date, one huge thing, a call with the arrow) and Statement (lockup, eyebrow, headline with an accent line, paired lines, rule and foot). Sizes: square, wide, 2:1 banner, link card. Downloaded as PNG and as PDF with live text.
- **A caption per channel** (LinkedIn, WhatsApp) with Copy and Share to WhatsApp. Loopd posts nothing anywhere.
- **The board**: every post with its picture, date and state (Draft, Ready, Posted); the open post's lines and captions are edited in place and the picture follows.
- **A brand kit per group**: logo (the group's picture), accent, paper and ink colours, the line under the name, and the voice in one line.
- **Facts are filled in by code, words by the assistant.** Dates, times, places, links and names come from the event. A post missing a fact says what it needs and cannot be marked Ready.
- **Members too (optional).** One email to members with their own answer links, which opens a Get a headcount ask (organizer-hub) on the event.
- **Last campaign's numbers** on the first screen: opened the link, answered, came, from the log.

Left out of LaunchBrief on purpose: the command line, headless Chromium, timestamped output folders, the sketches lane. Later: the speaker-photo anchor card with its QR, and the dark photo layout used for recruiting.

## Capabilities

### New Capabilities
- `tool-outreach`: the Campaign kit job, recipes, the locked card layouts and sizes, captions per channel, the board and post states, the brand kit, the optional email with a headcount, last campaign's numbers.

### Modified Capabilities

(none)

## Impact

- `lib/tools/` JOBS entry; `lib/campaign/` for recipes, the card component and the writer (beside `lib/home/note-writer.ts`, same gateway, model from env).
- Pictures through `next/og` (`ImageResponse`), which `lib/og.tsx` and `lib/campus/save-picture.tsx` already use. No new dependency, no browser on the server.
- Additive migration: brand kit, campaigns, campaign posts.
- `reach-email.ts` for the optional email; public event links (group-events); `lib/qr.ts` later.
- Depends on organizer-hub. Mockup: `public/demo/mockups-tool-nat.html`. Model spend per kit is about a cent; no paid picture runs.
