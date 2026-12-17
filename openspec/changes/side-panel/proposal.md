## Why

Signed in, Loopd had three ways around: the landing bar outside, a second top bar inside (This week, Games, Ink, Assistants, Claim your club, Groups N, On you), and under it each group's own row of sections. A group's Home, the organizer hub, was two presses deep and hard to find. The founder picked B in public/demo/mockups-one-bar.html: outside keeps the landing bar; once signed in, one side panel holds everything.

## What Changes

- Signed in, the app's top bar (components/campus/top-bar.tsx) is drawn as a panel down the left side, on the campus pages and the groups pages alike. Signed out, and on a shared event's lean bar, nothing changes.
- The panel, top to bottom: the wordmark; On you with its count (its panel opens beside the side panel); Your groups, each a row with what waits on the person, the open group unfolded into its sections (Home first for someone who runs it); Start a group; official clubs not joined; what the person is going to; the campus (This week, Games); at the foot Assistants, Ink and the account card.
- "Groups N" and the separate "On you" pill go: the panel lists the groups and On you itself.
- "Claim your club" leaves the signed-in bar (Start a group stays; it will find clubs once openspec campus-clubs lands). Signed out it stays.
- A group page's row of sections is not drawn on a laptop, where the panel has them; on a phone it stays the bottom bar.
- On a phone the panel is a strip along the top (wordmark, menu); the menu opens the whole panel over the page.
- The loading copy of the bar (components/loading/page-wait.tsx) draws the panel with the groups it last showed, and while On you is read the panel shows the groups the bar already has (`OnYouWait`).

## Capabilities

### New Capabilities
- `side-panel`: where a signed-in person finds their groups, a group's sections, what is on them, the campus and their account.

### Modified Capabilities

## Impact

components/campus/top-bar.tsx, components/campus/on-you.tsx, app/c/on-you.tsx, lib/campus/on-you.ts (whether the person runs each group), components/loading/last-bar.ts, app/groups/suite-nav.tsx, a new components/campus/side.css. No database change.
