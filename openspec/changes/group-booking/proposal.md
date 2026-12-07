## Why

The founder wants to run one real group outing through Loopd: a WhatsApp group going rock climbing at a gym that gives a
price for 6 or more. Today that takes a spreadsheet, a pile of Venmo requests, a clipboard of waivers and a guess at
who came. The test is whether one Loopd link can carry the whole thing at the lowest friction, with the founder doing
the gym side by hand (public/demo/mockups-climb-booking.html, agreed 2026-12-06).

## What Changes

- New **group booking** at `/book`: an organizer makes one outing with a venue, a time, a group price for N or more, the
  ways to pay them back (Venmo handle, Zelle number, cash), the gym's waiver wording, its email, and a loyalty rule.
- Anyone with the link sees the outing; signing in (Loopd's own) and pressing **I'm in** gives a **ticket** with a spot
  number at once. No money moves before it is booked.
- The organizer books and **pays the venue for everyone** in one go (outside Loopd), then marks it booked with the
  confirmation number; every ticket shows it.
- After booking, each person **owes the organizer** the price: Venmo (link with amount and note filled), Zelle (number to
  copy) or cash; they say "I paid", the organizer confirms. Nothing is charged by Loopd.
- **Gym account** per person and venue: "Make one for me" (the organizer makes it and types the member number) or
  "I have one" (they type it). Kept for the next outing at the same venue.
- **The venue's waiver signed in Loopd**: its own words, full name, birth date, phone, emergency contact, 18+ tick,
  typed signature, time.
- **Receipt for the venue**: one printable page (saved as PDF from the browser) with each climber, member number, when
  they signed, the total paid, signature lines, and the signed waivers after it.
- **Loyalty**: the organizer ticks who came; each tick is a punch toward the perk (every Nth outing at that venue).
- WhatsApp text to copy at each step; Loopd posts nothing itself.

## Capabilities

### New Capabilities
- `group-booking`: one outing with a group price, tickets, pay-the-organizer-back, venue accounts, the venue's waiver,
  the venue receipt, and a punch card.

### Modified Capabilities
<!-- none -->

## Impact

- New migration `supabase/migrations/20261206100000_group_booking.sql` (four tables), run by the founder by hand.
- New `lib/booking/`, `app/book/` (list, new, one outing, receipt), tests in `lib/__tests__/booking.test.ts` and
  `app/book/book-pages.test.tsx`.
- `lib/dues/dues.ts`: the Venmo pay link takes any note, so both use one builder.
- No new services: no payments API, no email sending, no gym integration.
