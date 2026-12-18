## 0. Before anything

- [x] 0.1 What Nat's campaign contains and what their code automated: answered by LaunchBrief (Nat's repo, read 2026-12-16); proposal, design and spec rewritten around the campaign kit.

## 1. Mockup (stop for the founder's yes)

- [x] 1.1 `public/demo/mockups-tool-nat.html`: what it is for with the last campaign's counts, which posts, the board with Nat's November kit redrawn (edit a line and the card follows, sizes, captions per channel), members too with the email. Phone and laptop.
- [x] 1.2 Founder approves. "ok this is good can we wire it up and in" (Dec 18).
- [x] 1.3 Mockup catches up with the function list: the crimson Event card and Save the date at LaunchBrief's own numbers, a Message card with a real QR, two Assets, a headline worded for the Link card only, the four sizes, the runs-off-the-card check, the schedule with Copy all captions and Download all, a copy check, and earlier campaigns with Bring in a LaunchBrief campaign in place of the invented counts.

## 2. Cards

- [x] 2.1 Test first: the two layouts through `ImageResponse` at all four sizes (dot grid, seal, accent, line breaks). Settle what `next/og` cannot draw before anything else. Result: all five draw at every size; the dot grid on cream cards does not, so the paper is flat, as the design allows.
- [x] 2.2 The card component, shared by the board and the PNG route; bundled fonts. Event card, Save the date and Message (with QR from `lib/qr.ts`) first, then Series (count, word, live, question) and Statement; a line worded differently for one size. The crimson ground is the gradient her docs describe, without her building photograph: a brand kit holds no background picture yet.
- [x] 2.3 PNG route per post and size, organizer only.
- [ ] 2.3a PDF route per post and size: one page of the card's size, text as text, one flat background. Prove it by importing the file into Canva; both formats go in the Download all zip.

## 3. Data

- [x] 3.1 Additive migration: brand kit, campaigns, campaign posts (position, post date, layout, kind, lines, captions, state). Paste the SQL.
- [ ] 3.2 Brand kit read and write, defaulting to the group's picture. Done in lib/kit/store.ts with its action; the screen to change it is not built.

## 4. The kit

- [x] 4.1 Test then write recipes and post dates (event, online, speaker, no date).
- [x] 4.2 Test then write the slot filler: facts from the event, "needs" markers, no names of members. Words start as plain template lines; the model comes with 4.3.
- [ ] 4.3 The writer on the existing gateway pattern, free lines only, capped and cleaned; tests with a stub writer.
- [x] 4.4 Campaign kit JOBS entry on the guided flow: what it is for, which posts. On its own page (/tools/kit), since a kit is not an ask.
- [x] 4.4a Test then write bringing in a LaunchBrief campaign file; her example campaign is the fixture.
- [x] 4.5 The board: strip, open post, live edit, sizes, captions with Copy and Share to WhatsApp, Draft/Ready/Posted/Asset, channels per post, runs-off-the-card check, copy checks.
- [x] 4.6 Schedule view, Copy all captions, Download all as a zip, earlier kits on the first screen.

## 5. Members too

- [ ] 5.1 The email with answer links and the headcount on the event; Not this time sends nothing.
- [ ] 5.2 Last campaign's counts from the log.

## 6. Check

- [ ] 6.1 Affected tests, `tsc --noEmit`, walk it on localhost with sending printed to the console, compare three downloaded cards against Nat's samples, commit only these files on main.
