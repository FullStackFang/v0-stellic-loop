## Why

Nat runs the Consulting Club and spends hours every month preparing its marketing campaign, to the point of writing their own code to automate basic outreach (customer interviews). The group already holds what a campaign is made of: its events, its members, what members want. A job on the hub (organizer-hub) can draft the month from that and send it, so Nat edits once instead of building it.

**Blocking open question:** the interviews give one sentence on Nat. What the campaign contains (emails, Instagram, LinkedIn, flyers) and what Nat's code automated must be confirmed with Nat before the build starts. This proposal assumes email to members plus copy-ready posts.

## What Changes

- **Monthly outreach** job: which month, which events to feature (preselected: the group's dated events that month), who receives it (members, or members plus a pasted list), and the tone in one line.
- **One draft from the group's own facts.** The group's assistant writes one email for the month and one short post per featured event, from the events' titles, times, places and public links, and the counts of what members want. No member is named. The organizer edits the text in place.
- **Every featured event carries a headcount.** Sending attaches a Get a headcount ask (organizer-hub) to each featured event, so replies come back as answers and show in Open now.
- **Send and copy.** The email goes through the existing email sender to members who chose email. Posts are copy pills only (and Share to WhatsApp via the wa.me link). Loopd posts nothing to Instagram or LinkedIn.
- **Last month's numbers** on the job's first screen: how many opened the link, answered, and came, from the log.

## Capabilities

### New Capabilities
- `tool-outreach`: the Monthly outreach job, the draft, headcounts per featured event, sending and copying, last month's numbers.

### Modified Capabilities

(none)

## Impact

- `lib/tools/` JOBS entry, a draft writer beside `lib/home/note-writer.ts` (same gateway, model from env), `reach-email.ts` for sending, public event links (group-events).
- No migration beyond storing the sent campaign (additive table).
- Depends on organizer-hub. Mockup first: `public/demo/mockups-tool-nat.html`. Model spend per draft is a fraction of a cent.
