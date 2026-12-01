## Why

A student who has never opened Loopd should be able to say "connect me to Loopd and find me some groups" in their own assistant and get an answer that is useful on its own: real groups, the next time each meets, who they know in them, and a button to join. Reading Gmail or LinkedIn ourselves needs Google's audit and is closed on LinkedIn's side, so the student's assistant does the reading and Loopd is handed only a few words. Mockup approved 2026-11-30: `public/demo/mockups-find-my-groups.html`.

## What Changes

- **A sixth campus tool, `find_groups`.** It takes up to 15 short phrases of what the person is into and returns one card: groups on their campus that fit, one thing on this week, and wants nobody has started yet.
- **The tool tells the assistant how to prepare.** Look at the user's calendar and mail if it can; otherwise ask the user one question. Show the user the phrases before sending. Never send message text, other people's names or addresses.
- **Groups can be listed on a campus.** Today a group can only be reached by its join link, so there is nothing to find. An owner or organizer can list their group on their campus with a few words of what it is for. Only listed groups are ever returned.
- **Joining is the person's tap**, as for `join` today: a Join button on the card, or the same step in Loopd. A listed group that admits on sign-in joins at once; one that asks first sends the ask.
- **Nothing about the person is kept** unless they press Keep. Kept phrases are theirs to change or clear in Loopd.
- **Free for everyone with a school email.** Connecting an assistant stays Ink+ for the other tools; a connection made for `find_groups` alone is allowed on every plan.
- **A free door with no connection.** A page in Loopd with "Copy the prompt", a box to paste what the assistant said, and "Find my groups", giving the same list.
- **BREAKING (spec only):** the campus connection has six tools, not five.

## Capabilities

### New Capabilities
- `find-my-groups`: listing a group on a campus, what `find_groups` takes and returns, how phrases are matched, what the person sees before anything is sent, keeping phrases, and the copy-and-paste page.

### Modified Capabilities
- `campus-assistant-tools`: the tool list grows from five to six.

## Impact

- Database (the founder runs the SQL): `campus_group_listing` (group, campus, its words, who listed it) and `campus_person_interest` (person, phrase, kept when).
- `lib/campus/assistant.ts` (the tool), `lib/campus/assistant-card.ts` (the groups card), new `lib/campus/groups-found.ts` (matching, reusing `lib/campus/words.ts` and `lib/campus/search.ts`), `lib/campus/tap.ts` (a tap that joins a group), `lib/campus/ink.ts` and `app/groups/connection-actions.ts` (the free connection), the group's settings page (list on campus), a new page under `/c/` for the copy-and-paste door.
- The "nobody has started this yet" row needs `campus-intents`, which is not built. Until it is, that row is left out.
- No new dependencies. No AI model is called by Loopd.
