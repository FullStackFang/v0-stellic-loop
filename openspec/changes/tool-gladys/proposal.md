## Why

Gladys runs Ezra Ventures, a 23-member student investment group, across WhatsApp, Google Drive, Zoho, BoldSign for agreements and Google Forms for polls. Her worst week in the customer interviews was 10 days chasing executives for one vote. Two jobs on the hub (organizer-hub) take that away: a vote that chases itself, and signatures collected in the signing tool she already uses.

## What Changes

- **Get a vote** job: the question, the options (or yes/no), who votes (everyone, or chosen members such as the executives), when it closes, and whether results show names or counts. Builds on the asks kinds `one` and `many`.
- **The vote chases itself.** Each person who has not voted is reached by their chosen way (email, assistant, WhatsApp where on) at set points: when it opens, halfway, and 24 hours before it closes. Never more than once a day per person. The reminder names nobody. The organizer can stop chasing.
- **Collect signatures** job: the document's name, its link in the organizer's own signing tool (BoldSign, DocuSign, a Google Doc), who must sign, by when. Members press "I've signed"; the organizer confirms or undoes each one. Loopd does no e-signing. Uses the asks kind `done`.
- **Done-when for both:** a vote is met when everyone has voted or it closes; signatures are met when every chosen person is confirmed.
- **Seed group "Ezra Ventures (demo)"** with invented people, key tool Collect signatures, one open vote and one signature ask, for showing Gladys.

## Capabilities

### New Capabilities
- `tool-vote`: the Get a vote job, automatic chasing, results by the reveal setting.
- `tool-signatures`: the Collect signatures job, "I've signed", organizer confirm and undo.

### Modified Capabilities
- `group-asks`: a reminder may also be sent by Loopd on a schedule for a vote or signature ask, still naming nobody (today Loopd sends nothing itself).

## Impact

- `lib/tools/` JOBS entries (from organizer-hub), `lib/emba/team-asks.ts` (signature confirm state), the scheduled job that already handles lapse and reach sending (`reach-send.ts`, gated by `LOOP_REACH_SENDING`).
- One additive migration: a signature's confirm state and the ask's chase settings.
- Depends on organizer-hub. Mockup first: `public/demo/mockups-tool-gladys.html`.
