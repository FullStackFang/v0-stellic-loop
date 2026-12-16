## Context

The Pro week note (`lib/home/pro.ts`, `note-writer.ts`) already writes text from a group's numbers through the AI gateway with a model from env and cleans the result. Email sending exists behind `reach-email.ts` and `LOOP_REACH_SENDING`. Events have public share links (group-events).

## Goals / Non-Goals

**Goals:** a month's outreach drafted from the group's facts in one press; replies land as answers in Open now.

**Non-Goals:** posting to Instagram, LinkedIn or any social account; generated images (roadmap: announcement graphics); a mailing-list manager; tracking pixels.

## Decisions

**D1. Facts in, text out, nothing personal.** The writer gets event titles, times, places, public links, member count and the top "what members want" phrases that pass the existing privacy floor. It gets no names, emails or answers. Alternative: let it read the roster, rejected.

**D2. One email, one post per event.** Fixed shape keeps edits short: subject, 3–6 sentence email, one 1–2 sentence post per event. Lengths capped and cleaned as the week note is.

**D3. Headcount per featured event on send.** Each featured event gets a Get a headcount ask closing at the event start, unless it already has one. The email's links are each person's own answer link, so a reply is an answer.

**D4. Pasted list = one send, no storage.** Addresses pasted for non-members are used for that send and not kept, and get the public event link, not an answer link.

**D5. "Opened" means the link was opened**, recorded by the answer link's existing open event. No pixels.

## Risks / Trade-offs

- [Draft is bland or wrong] → the organizer edits before sending; nothing goes out unedited without a press.
- [Nat's real campaign is social-first] → that is the blocking question; if so D2 shifts weight to posts and the email becomes optional.
- [Sending to pasted addresses looks like spam] → capped count per send and an unsubscribe line in every email.

## Open Questions

- **Blocking:** what Nat's campaign contains and what their code did.
- Should the post text be per platform (Instagram vs LinkedIn)? Waits on the answer above.
