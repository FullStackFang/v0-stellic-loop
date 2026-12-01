## Context

The campus assistant connection (`/api/mcp/campus`, `lib/campus/assistant.ts`) has five tools about events. Its card (`lib/campus/assistant-card.ts`) and one-use taps (`lib/campus/tap.ts`) are built. Groups live on the team side (`emba_*` tables): a group has no campus, there is no list of groups, and the only way in is its join link, in "ask first" or "admit on sign-in" mode (spec `open-join`). Words are matched without a model through `lib/campus/words.ts` (the good-for table and the same-word rows) and `lib/campus/search.ts` (`fit`). Connecting any assistant is Ink+ (`hasAssistants` in `lib/campus/ink.ts`). `campus-intents` (wants with no time or place) is specified and not built.

Founder rules that apply: ranking stays silent; paid features are shown to all and offered on press; every clickable thing is a pill; the edu gate stays; the founder runs production SQL.

## Goals / Non-Goals

**Goals:**
- One sentence in a chat returns groups worth joining, with the next step on the same card.
- Loopd never reads a person's mail, calendar or LinkedIn. It receives phrases.
- The person sees what is sent, and what is kept.
- Works for a student on the free plan.

**Non-Goals:**
- Google or LinkedIn sign-in scopes, uploads or scraping.
- Suggesting people to meet. Only people the person already knows are shown, as today.
- A browsable directory page of all groups (the list is reached by search only, for now).
- Any model call on Loopd's side.

## Decisions

**D1. The assistant reads; Loopd gets phrases.** `find_groups` takes `about`: 1 to 15 phrases, each up to 40 characters, letters, digits and spaces. Anything else is refused. The tool's description tells the assistant: look at the user's calendar and mail from this term if you can, otherwise ask the user what they do most weeks; reduce it to short phrases of activities and kinds of club; show the user the phrases and let them take any out before calling; never include message text, a person's name, an address or a number. Loopd cannot enforce what the assistant does before the call; it enforces the shape of what arrives, and D7 keeps nothing by default. Alternative: MCP sampling or a prompt template. Rejected for now: not every chat app supports them, and a tool description works everywhere.

**D2. A sixth tool on the campus connection.** Not a new connection: the person is already asked to connect one address, and the card is shared. The "exactly five" requirement becomes six. Alternative: fold it into `find` with a `kind` argument. Rejected: `find` changes nothing and returns events; this one returns groups and has its own preparation text.

**D3. A group must be listed to be found.** New table `campus_group_listing(org_id, loop_id, campus_id, words text[], listed_by, listed_at)`. An owner or organizer whose own campus it is turns on "List at <campus>" on the group's settings and writes one line of what the group is for; the line and the group's name give its words through the existing table in `words.ts`. Unlisting removes the row. A group that is not listed is never returned, counted or hinted at. A club claimed through `club-claim` is offered the switch on the claim's confirmation, not listed for it.

**D4. Matching, with words.** For each listed group on the person's campus: `fit` of its name and words against each phrase, summed; plus 1 for each member the person knows (`knownTo`). Groups scoring 0 on the phrases are left out however many friends are in them. Up to 6 groups, best first. No score and no reason is returned (ranking is silent); the assistant may say in its own words why something fits, from the phrases it sent.

**D5. What a row holds.** Group name, members count, its next event (title, day, time, place) from the group's events when it has one, first names of members the person knows (the same rule as `whos_in`), and how joining works: `join` (admits on sign-in), `ask` (asks first) or `in` (already a member). Never a member the person does not know, never the organizer's name.

**D6. Two more kinds of row.** (a) One event this week from `find`'s own list that best fits the phrases, if any scores above 0, with its Interested button. (b) Once `campus-intents` is built: up to two phrases that matched no group but match an intent on the campus, with the count wanting it and an "I want this" button; and a phrase that matches nothing is offered as "Nobody has started this yet". Until intents exist, (b) is not returned.

**D7. Joining is a tap.** `find_groups` returns, for each joinable row, a one-use code made by `tap.ts` with a new kind `group_join`, used by the card's Join button or by `/c/tap/<code>`. The press admits the person as the join link would in that group's mode (never above member, never a removed person, per `open-join`). After it, the card shows the group's next event with "I'm in", which is the existing `join` tap for that event.

**D8. Keeping phrases is asked, not assumed.** After the list, the card offers "Keep these for next time?" with Keep and Not now. Keep is a tap (`interest_keep`) that writes `campus_person_interest(person_id, phrase, kept_at)`, replacing what was kept before. Without it nothing is stored: the phrases live only in the tool call's reply and the request log records the tool name, not its arguments. Kept phrases show on the account page with a Clear pill. What kept phrases feed (campus ranking, the weekly prompt) is a later change. Open: the founder may prefer keep-by-default.

**D9. Free.** `find_groups` and the taps it makes work on every plan. A person without Ink+ may make one assistant connection limited to this tool: the connection page offers "Find my groups, free" beside the Ink+ ask, and on such a connection the other five tools answer with what Ink+ adds and where to get it (shown, then offered, per the founder's rule). Alternative: free only through the copy-and-paste page. Rejected: the chat is the pitch.

**D10. The copy-and-paste page.** `/c/find`: step 1, a "Copy the prompt" pill (the prompt asks any assistant for a comma-separated list of up to 15 short phrases and nothing else); step 2, a box to paste into and "Find my groups". The result is the same list drawn with the campus cards, with the same Join and Keep. Signed out, it shows the two steps and asks for a school email at "Find my groups".

**D11. Works before the migration.** As the existing tools do: with the tables absent, `find_groups` answers that it is not set up yet, and the settings switch is not shown.

## Risks / Trade-offs

- [No groups are listed on day one] → The founder lists the pilot groups first; the event row and, later, the intent rows keep the answer from being empty. With nothing at all to show, the tool says so plainly and offers the campus page.
- [The assistant sends more than it should] → The input shape (D1) refuses long or odd text; nothing is kept without Keep (D8); arguments are not logged.
- [Listing exposes a private group] → Off by default, owner or organizer only, and the row shows only name, size, next event and people the viewer already knows.
- [A free connection weakens Ink+] → It carries one tool. The other five say what Ink+ adds.
- [Six tools, not five] → Accepted: the founder approved the mockup knowing it adds a tool.

## Migration Plan

One SQL file, run by the founder: the two tables with row-level security on and no public grants, and the two new tap kinds if `campus_tap.kind` is checked. Code is safe to deploy before it (D11). To undo: drop the two tables; the tool then answers "not set up yet".

## Open Questions

- Keep by default, or only on the Keep press (D8 assumes the press)?
- Should a listed "ask first" group show to everyone, or only groups that admit on sign-in?
- May the founder list a group on a campus for a pilot without being its organizer?
