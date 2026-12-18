## Why

An outing on `/book` goes once enough people are in, but the money is done by hand: the organizer pays the venue for everyone and then chases each person on Venmo, Zelle or cash. Paying by card only when the outing goes removes the fronting and the chasing, and it is the one thing a tip jar like Buy Me a Coffee cannot do, because it has no group and no number to reach. The founder approved the mockup on 2026-12-17 (`public/demo/mockups-pay-if-it-goes.html`): "we're just recreating the process and making it seamless", free for now.

## What Changes

- An organizer can switch an outing to **pay by card, only if it goes**, and set a time to decide by. The money lands in the Stripe account of a group they run that has Loopd Pay set up.
- On such an outing, "I'm in" asks for a card. The card is saved, not charged. The person holds a ticket as before.
- When the number needed is reached, every saved card is charged the price at once and the outing is going ahead. Anyone who joins after that pays as they join.
- If the time to decide by passes first, nobody is charged and the saved cards are forgotten.
- A person can step out before it goes; their card is forgotten.
- A card that fails when charged shows on the organizer's page as not paid, with "Ask again", which gives that person a way to pay now.
- The organizer's page shows each person's card state and one strip: charged, Stripe's card fee, "Loopd takes $0", and what lands.
- **Loopd takes nothing.** Its share is one number, set to zero. Stripe's card fee comes out of what the group receives.
- Paying the organizer back by Venmo, Zelle or cash stays for outings that do not switch the card on.

## Capabilities

### New Capabilities
- `pay-if-it-goes`: a card saved at "I'm in" on an outing and charged only when the number needed is reached by the time set: saving, charging together, the deadline, stepping out, a failed card, a refund, and what the organizer and the member see.

### Modified Capabilities

None. `group-booking` keeps every requirement it has: a ticket on I'm in, the organizer booking and paying the venue, and paying the organizer back for outings without cards. `loopd-pay` and `group-dues` are untouched.

## Impact

- Database: a migration adding to `booking` (card on, the group paid, decide-by time, when it was called off for time) and to `booking_ticket` (the saved card's ids at Stripe, the payment, its state). Additive, safe to run twice. Localhost and production share one database.
- `lib/pay/api.ts`: three new calls on the group's Stripe account: save a card, charge a saved card later, forget a card.
- `lib/booking/`: new rules beside `booking.ts`; `join` and `leave` learn about a saved card.
- `app/book/`: the card sheet, the member's states, the organizer's switch, rows and strip; `app/book/book.css`.
- `app/api/cron/`: the deadline is swept by a scheduled job that already runs.
- `app/api/pay/webhook/route.ts`: a refund made at Stripe reaches the ticket.
- Needs Stripe keys. It runs against the sandbox today; on the real site the switch says "Coming soon" until Loopd Pay has live keys.
