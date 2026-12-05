## Why

A student is signed up for an event on Luma, opens Loopd, and it is nowhere to be seen; the guest list Luma shows them is full of classmates, and Loopd shows none of them. Today Loopd only knows events from the feeds it reads and from presses inside Loopd, so it asks people to enter again what another service already knows about them. The extension already runs in the person's browser, signed in where they are signed in: it can be their agent across every service, and the people they go out with, on any service, are the best signal there is of who they know and which groups they are really in.

This change makes the extension that agent, starting with Luma, and sets the rule for what the server gets: **what is yours is sent; what is other people's is used on your laptop, and reaches the server only as codes that name no one.** It is the warm graph Gigi builds from meeting metadata, built here from going out together, which is a stronger signal, without holding anyone's name who has not joined.

## What Changes

- **Readers in the extension, one per service.** Each turns a service's pages into one shape: the event (title, time, place, link, host), the person's own status (going, waitlist, hosting, interested, cancelled) and the guests the page shows. Luma first: the home page (upcoming events the person is signed up for) and an event page (status and guest list). Posh, Eventbrite and CampusGroups follow on the same shape.
- **Your own attendance goes to the server automatically**, after one consent given when connecting, with a per-event "Hide from Loopd". It becomes a Loopd event the person's groups and the people who know them can see, as "I'm in" does today.
- **One event, many links.** The same event on Luma and CampusGroups is one Loopd event: matched by link first, then by title, start time and place.
- **Guests become codes, not names, on the server.** The extension hashes each guest's stable profile id on the service before anything leaves the laptop, and the server keys that hash again with a secret before keeping it, so neither the id nor a name is ever stored. The server keeps who went with whom between codes. Names stay on the laptop, where the service already showed them. A guest list the host hides is never read.
- **A code joins its person when they join.** When a guest connects the extension and visits that service, their own code is sent with their account, and their history of going out with others is theirs from day one.
- **Who you know, from going out together, across services.** Ties are weighted: a small event counts more than a large one, again counts more than once, recent more than old, checked in more than signed up. "Who you know" adds these ties to the groups and outings it reads today, and the counts are never shown, as now.
- **Groups are suggested, never made.** When the same few people keep going to things together, Loopd suggests "Make it a group?" to the members among them. The host calendar (a Luma calendar such as "Cornell EMBA (unofficial)") names it and anchors it to an existing Loopd group when there is one.
- **The panel shows it.** "You're going": everything the person is in this week from every source, including plans posted in Loopd, which the panel misses today. "People you know are going" on the card and on each row: Loopd members the person knows, plus, on the laptop only, names from the guest list the service shows them.
- **Behaviour for the thesis, in aggregate.** Signed up against checked in, cancellations, waitlists, who turns up given who else is going, and which groups meet again, kept per event and per tie, studied in aggregate, never a score of a person.
- **Consent, removal, deletion.** One consent at Connect in plain words; a "Remove me" page where someone who never joined removes their code with the profile link of their own account; deleting an account deletes its codes, ties and events shared from the extension.
- **What the extension may send changes** (the list in `events-across-cornell` D14 and on `/ext/connect`): it adds the person's own events and status on services it reads, and guest codes. **BREAKING** for the store listing's data disclosure, which must be updated before the store item carries this.

## Capabilities

### New Capabilities

- `service-readers`: the extension's per-service readers, the common shape, the Luma reader, what each reader keeps on the laptop and what it may send.
- `own-attendance`: a person's own events from other services sent after consent, hidden per event, merged into one Loopd event per real event, and shown in "You're going".
- `co-attendance-ties`: guest codes, the keyed code, ties between codes and people, their weights, a code joining its person, and "who you know" drawing on ties.
- `suggested-groups`: finding groups of people who keep going out together, suggesting them to members only, and anchoring them to a host.
- `attendance-consent`: the consent at Connect, the per-event hide, the "Remove me" page, cascading deletion, and the aggregate-only rule for behaviour.

### Modified Capabilities

- `going-together`: "times out together" also counts events both people were checked in at on another service, when both are members; the rule that the count is never shown stays.

## Impact

- **Extension:** `extension/readers/` (new, Luma first), `content.js` (runs the reader on Luma pages), `panel.js` ("You're going", "People you know are going"), `worker.js` (new send kinds, the D14 whitelist), `manifest.json` (no new permissions: Luma is already in its content scripts), `STORE.md` and `/ext/connect` text.
- **Server:** new tables for event links from services, a person's status on an event, guest codes, ties and suggested groups; `lib/campus/knows.ts` reads ties; `lib/campus/ext-panel.ts` lists events from every source; new `/api/ext/attendance`, `/api/ext/guests`, a "Remove me" page; deletion in `lib/emba/privacy.ts`.
- **Secrets:** a server-only key for guest codes (`LOOPD_GUEST_KEY`), never in the extension.
- **Outside approvals:** Cornell's OK on reading signed-in Luma pages (as for CampusGroups); the Chrome Web Store privacy answers updated.
- **Builds on:** `loopd-browser-extension`, `events-across-cornell` (both not yet archived), `going-together`, `outings`, `member-plans`.
