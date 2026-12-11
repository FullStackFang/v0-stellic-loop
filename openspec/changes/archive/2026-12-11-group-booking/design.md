## Context

Founder test, 2026-12-06: a climbing crew from a WhatsApp group, a gym with a 6+ price. He pays the gym for everyone,
collects later, and does everything the gym needs by hand. Mockup: public/demo/mockups-climb-booking.html. Loopd When
(`/when`) is the nearest thing already built: one link, open to anyone with it, Loopd sign-in to answer, the organizer
acts. Group dues (`lib/dues`) already has the Venmo "said / paid" pattern.

## Goals / Non-Goals

**Goals:** one link carries the outing from "I'm in" to "came"; the organizer's by-hand steps are each one press; the
venue gets one page with everything it needs.

**Non-Goals:** taking money (no Stripe here), talking to the gym's systems, emailing anyone, groups (an outing is not
tied to a Loopd group yet), minors' waivers, more than one time per outing.

## Decisions

- **D1 Open by link, signed in to act** (as When). The outing id is a random uuid in the address; it is kept out of
  search. Signed out, the page shows the outing and the count; every press asks for Loopd sign-in and comes back.
- **D2 Tickets first, money after booking.** "I'm in" writes a ticket with the next spot number; leaving keeps the row
  (left_at) so a spot number is never reused. Joining stops at the outing's most, and once it is booked. Leaving stops
  once it is booked (then it is between them and the organizer).
- **D3 The organizer pays the venue.** "Booked" records the confirmation and `paid_cents` = price × tickets at that
  moment. Only then does each ticket owe the price to the organizer. The organizer's own ticket owes nothing.
- **D4 Paying back.** A ticket keeps `way` (venmo, zelle, cash) and `back` ('said' by them, 'got' by the organizer).
  The Venmo link fills the amount and the note "<title>"; the Zelle number is shown to copy. The organizer can mark
  'got' straight away (cash in hand) and undo it.
- **D5 Venue accounts** live in `booking_account(venue_key, person_id)`; venue_key = lower(trimmed venue name). States:
  'make' (asked the organizer), 'made' or 'linked' with a member number. The next outing at the same venue finds it.
- **D6 The waiver** is the venue's text stored on the outing. A signature row keeps the fields, the typed signature,
  the time, and a sha256 of the text signed. Once anyone has signed, the text cannot change. The organizer sees the
  signed fields (the venue needs them), nobody else does; the signer is told so on the sheet.
- **D7 Receipt** is a page (`/book/[id]/receipt`), organizer only, styled for print: the browser's "Save as PDF" makes
  the file. No PDF library.
- **D8 Loyalty**: `came_at` on a ticket, set by the organizer. Punches = tickets with came_at at the same venue_key for
  that person. A perk line ("every 5th climb $15") and `punch_every` are on the outing; the card shows how many to go.
- **D9 Readiness**: until the migration is run, `/book` says it is not set up yet (the `there()` pattern).

## Risks / Trade-offs

- People say "I paid" and haven't → the organizer confirms by hand (Venmo has no API). Accepted for the test.
- A waiver signed in Loopd may not satisfy the gym's insurer → the founder agrees it with the gym first.
- Personal details (birth date, phone, emergency contact) are stored → organizer-only, deleted with the outing.

## Migration Plan

Run `20261206100000_group_booking.sql` once (additive, safe twice). Rollback: drop the four tables.
