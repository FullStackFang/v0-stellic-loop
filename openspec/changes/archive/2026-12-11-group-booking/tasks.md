## 1. Data

- [x] 1.1 Migration `20261206100000_group_booking.sql`: booking, booking_ticket, booking_account, booking_waiver
- [x] 1.2 `lib/dues/dues.ts`: one Venmo pay-link builder that takes any note

## 2. Library (lib/booking)

- [x] 2.1 Create and edit an outing (organizer), read it as anyone / a holder / the organizer
- [x] 2.2 Tickets: I'm in, give back, most and booked limits
- [x] 2.3 Booked: confirmation and amount paid
- [x] 2.4 Paying back: way, said, got, undo
- [x] 2.5 Venue accounts: make, made, link
- [x] 2.6 Waiver: sign, text locked once signed, organizer-only details
- [x] 2.7 Came and punches
- [x] 2.8 Tests `lib/__tests__/booking.test.ts`

## 3. Pages (app/book)

- [x] 3.1 `/book/new`: the form
- [x] 3.2 `/book/[id]`: the outing, the ticket, paying back, account, waiver, punch card; the organizer's desk
- [x] 3.3 `/book/[id]/receipt`: the venue's page, print to PDF
- [x] 3.4 `/book`: your outings
- [x] 3.5 WhatsApp text to copy at each step; link preview words
- [x] 3.6 Page tests

## 4. Ship

- [x] 4.1 tsc, affected tests, one production build
- [ ] 4.2 Founder: run the migration, make the climbing outing, real walk with two phones
