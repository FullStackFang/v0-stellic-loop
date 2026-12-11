## Why

On a deal page, Maybe and Bring someone offer only the people who already answered on that page, in the order they came, and they know nothing of the class or of who is close to whom. For Granny Annie's (Saturday 2026-12-12, 5:45pm) the people worth suggesting are the class, which Loopd already holds (the class directory and the tie map the founder is seeding), and the moment after someone says I'm in is when they would bring their closest friends, if asked. Sign-in is not an option at the bar (Cornell's Google with Duo).

Reviewed 2026-12-11 (Fable subagent): today the phone's identity on a deal is the address someone typed, so nothing personal (ties, prompts, named invitations) can be shown or sent on a typed address without letting anyone act as anyone. This change therefore makes a **personal link** the one way a phone becomes a classmate, and keeps everything else on the page as it is for Saturday.

## What Changes

- **Personal links.** The organizer presses "Email the class their links" once; each classmate of the deal's cohort gets one email with their own link. Opening it makes the phone that classmate on that deal, with nothing to type and no sign-in. It is the only thing that makes a phone a known classmate.
- **The class, for classmates.** A classmate on their link sees the whole class in Maybe and Bring someone, ordered by the tie map: their own marks and the organizer's first, then everyone else. No reason or score is shown.
- **Your people first.** Right after a classmate says I'm in or Maybe on their link, they are prompted for their closest ties who have not answered: "Lydia isn't in yet", with Ask Lydia and Not now. Both ways: whichever of Nat and Lydia answers first is prompted for the other.
- **Bring someone names you and goes fast.** An invitation from someone already in, sent from their personal link, names them ("Nat is in and wants you there") and goes out at the next run after ten minutes, outside the one-a-day limit. Maybe picks stay private and wait two hours, as now.
- **Typed addresses.** A typed address that belongs to a classmate who has a personal link is refused with "This address has its own link. Check your Cornell email." Anyone else on a shared link sees the page exactly as today.
- **What each pick was** (an invitation from someone in, or a Maybe condition) and whether its sender was proven are kept on the pick, so the tie graph can read them later.

Not for Saturday (written down in the design, "After the night"): Maybe without an email, no check email on shared links, the class for shared-link visitors, picks as tie evidence and the tie map tags, logging what was shown and skipped, the prompt by email for typed addresses.

## Capabilities

### New Capabilities
- `deal-class-deck`: personal links, the class and its order for a known classmate, and the "your people first" prompt.

### Modified Capabilities
- `im-in-if`: who can be added on a deal (the class, for a known classmate); a personal link counts as proof; Bring someone invitations from a proven sender are named and go fast; the one-a-day limit and bundling apply to Maybe picks only.

## Impact

- Code: `lib/deal/pledge.ts` (a deal's cohort), `lib/campus/pact.ts` (deck, order, prompt, pick kind, gathering), `lib/campus/pact-send.ts` (naming in `compose`, `inviteView`; the personal-link email), `app/deal/[slug]/` (route for the personal link, cookie, sheet, actions), `app/c/admin/` (the button).
- Database: one additive migration: `deal_personal_link`; `campus_pact.kind` and `campus_pact.named`.
- Email: the personal-link email, sent directly by the admin action behind `PACT_MAIL_SENDING`, once per classmate per deal.
- Privacy page: one paragraph (personal links, the class shown to classmates, who is named).
