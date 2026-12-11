## Context

A group's calendar feed exists (`lib/emba/team-calendar.ts`, `feedAddress`), as do calendar invites, a CampusGroups club page reader (`lib/campus/club-claim.ts`), adding one member by email (`lib/emba/add-member.ts`), join links (`lib/emba/access-requests.ts`), announcements (`lib/emba/announcements.ts`) and the assistant connections page. Outbound requests go through `lib/guarded-fetch.ts`. The reach outbox handles messages to individual members and already has a WhatsApp way for one-to-one messages through Loopd's own number; that is unrelated to a club's group chat.

## Goals / Non-Goals

**Goals:**
- Every tool on the pitch slide has a tile that is true today.
- Connecting takes one paste, with nobody's review.
- A tile never claims more than it does.

**Non-Goals:**
- A Discord bot, a Google sign-in, or a WhatsApp Business group integration.
- Writing back to CampusGroups. It has no way in for students.
- Reading a Discord or WhatsApp chat.
- Partner tiles. The shelf is built so they can be added.

## Decisions

**D1. One table.** `group_tool(org_id, loop_id, tool, setting jsonb, secret text, connected_by, connected_at)`, one row per group and tool. `tool` is `discord` or `sheet` here. Tiles for tools that live elsewhere (calendar, dues, assistant) read their own state and have no row.

**D2. The shelf is a list in code.** `lib/tools/shelf.ts` exports the tiles in order: name, one line of what it does, how its state is read, where its pill leads. Adding a tool is adding an entry. Owners and organizers only.

**D3. Discord by webhook.** The organizer pastes a webhook address; it must be `https://discord.com/api/webhooks/<id>/<token>` (or `discordapp.com`), nothing else. Saving sends one test post ("Loopd is connected to <group>"); if Discord refuses it, nothing is saved. Loopd then posts on three moments: an event is added (title, day, time, place, link), an event reaches its number ("It's on"), and an announcement the organizer chose to send. Posts carry the group's name, the event's facts and a link, and never a member's name, email or what they owe. A post that fails three times in a row marks the tool as needing attention on its tile and stops posting until reconnected. The webhook address is a secret: it is never shown again after saving, only "Connected to a Discord channel".

Built note (D3): all three moments are wired, each after its write is saved. "Added" is `add` in `lib/emba/team-events.ts` (an owner or organizer, on the site or through an assistant); an event with no date is a label and is not posted, and an event a member adds by link is not posted. "It's on" is `settle` in `lib/emba/team-ideas.ts`, the one place an idea becomes a plan. The announcement post says the group has a new announcement and links to the group; it does not carry the announcement's words, because those can name a member and the channel may hold people who are not in the group.

**D4. Sheets by a private address.** Loopd makes an unguessable address, `/api/sheet/<token>`, that returns the roster as CSV: name, email, role, joined, and, when the group has dues, paid, way and date for the current round. The tile shows the formula to paste, `=IMPORTDATA("<address>")`. Google fetches it about hourly. "Replace the address" makes a new token and the old one stops at once. The address is read-only and returns nothing but that group's rows. Alternative: Google's API with sign-in. Rejected: needs Google's review, and a pasted formula does the job.

**D5. The address exposes members' emails to whoever holds it.** So: only an owner or organizer can create it, the tile says in plain words that anyone with the address can read the roster, and it is off until created. Followers and people who left are not in it.

**D6. WhatsApp is a message to copy.** Two pills: "Copy invite" (one or two lines and the group's join link, made if the group has none) and "Copy next event" (the event's facts and its share link). Where the browser offers its share sheet, the pill uses it. The tile says: "WhatsApp does not let apps post in a group chat. Paste this in yours."

Built note (D6): a join link is kept as a hash only, so Loopd cannot read back one made on Add people. The link the Tools page makes is kept in `group_tool` as a third tool, `invite`, so the invite can be copied again. Where a link made elsewhere is already on, the panel offers "Make a new join link" and says the old one stops.

**D7. Roster paste.** A box takes pasted text: a CSV export or loose lines. Loopd pulls out the email addresses (and a name beside each when there is one), drops those already in the group, and shows the count and the list. One confirm adds them through the existing add-member path as members, 200 at most per paste. Nothing is added before the confirm.

**D8. The other tiles.** Calendar: "On", with the group's feed address to copy. CampusGroups: "On" when the group has an approved club claim or a CampusGroups feed, otherwise a link to claim. Loopd Pay and Venmo: their state from `group-dues`, leading to Money; hidden if the dues tables are absent. Your assistant: leads to the connections page.

Built note (D8): a club claim belongs to a person, not a group. CampusGroups is "On" when an owner or organizer of the group holds an approved claim, or the group reads a CampusGroups feed. The Calendar address is the signed-in person's own feed address.

**D9. Quiet until set up.** Without `group_tool`, the shelf shows the tiles that need no table and marks Discord and Sheets "Coming soon".

## Risks / Trade-offs

- [A leaked sheet address] → D5: replaceable, read-only, one group.
- [A webhook used to spam a server] → Only the fixed three moments post, and only for the group that connected it.
- [A pasted roster adds people who did not ask] → They are added as the existing add-member path does today, which the organizer can already do one at a time; the confirm shows every address first.
- [Hourly is not "live"] → The tile says "updates about every hour".

## Migration Plan

One SQL file: `group_tool`. Run by the founder. Safe before it (D9).

## Open Questions

- Should Discord also post "who has not paid" reminders? This design says no: nothing about a named member is posted.
- Slack and GroupMe tiles: same shape as Discord (a pasted webhook). Add when a pilot club asks.
