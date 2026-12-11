# Coming soon: what is built, what to check, what is not started

Written 2026-12-11 from the open tasks of every change in `openspec/changes/`. Each line is one thing to check or
decide. Tick it here when it is done. A line can be out of date where a step was done and its task was never ticked;
the change's own `tasks.md` (named in brackets) has the detail.

- **Check** = built, needs a look or a real-world run.
- **You** = waits on a step only the founder can take (SQL, a key, a yes, publishing).
- **Coming soon** = specified, little or nothing built.

## Money

- [ ] **Chip in: later months of a monthly gift.** You: after it is live, add `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted` to the connected-accounts webhook at Stripe. Until then only the first month is recorded. [chip-in 7.4]
- [ ] **Chip in: Apple Pay and Google Pay.** Coming soon: each group's Stripe account needs the site's domain registered. Cards work today. [chip-in 6.7]
- [ ] **Chip in: the Money card's buttons.** Check: press Hide, Refund and Stop on the Money page, signed in. The functions behind them passed against Stripe; the presses themselves were not seen. [chip-in]
- [ ] **Chip in and dues: real money.** You: everything runs on the Stripe sandbox. Real payments need a live Stripe account and its keys. [group-dues 8.3]
- [ ] **Dues: Venmo on a phone.** Check: the Venmo link opens the app with the amount and note filled in. [group-dues 6.2]
- [ ] **Dues: official clubs.** You: ask Campus Activities how official clubs may take money. [group-dues 8.3]
- [ ] **Group booking (climbing).** You: run the migration, make the climbing outing, walk it with two phones. [group-booking 4.2]

## Plans on campus

- [ ] **Wants without a time or place ("campus intents").** Coming soon: post what you want to do, others join, anyone proposes a day, time and place, asks go out by email. Nothing built. [campus-intents]
- [ ] **Plans with conditions ("I'm in if").** Check: two accounts in the browser: post with conditions, join, add a plan, answer until it is on. You: three switches to turn on, in order. [conditional-intents 11.2, 11.3]
- [ ] **I'm in / Maybe / Can't on a deal (Granny Annie's).** You: run the migration; walk `/deal/granny-annies` with two browsers; set the email keys and `PACT_MAIL_SENDING=on`; tick who showed up and pull the CSV. [im-in-if 8.3–8.5]
- [ ] **A plan with a place and an open time.** Check: post "run @southpoint tomorrow", mark a time from a second account. [campus-plan-place-and-time 6.2]
- [ ] **Campus tags.** You: read "My calls the founder has not confirmed" in its design and say which to change; check "@jogging @collegetown" on the live site. [loop-campus-tags 1.2, 9.3]
- [ ] **Event links and feeds for a group.** Check: the real form and page in a browser. You: choose the first feeds for the EMBA cohort. [loop-group-event-links]
- [ ] **On you (what each group needs from you).** Check: walk it as a plain member: a to-do posted, ticked, the organizer's count changes. The week's row of whole tickets that snaps is not finished. [loop-on-you 6.6, 7.2]

## Groups and organizers

- [ ] **Moving a group under another by dragging.** Coming soon: place, move and take out, with who gains and loses access shown first. Nothing built. [loop-group-links]
- [ ] **Group picture.** Coming soon: a drawn picture for a group (Ink+), shown on its tile and in the bar; faces set close when there is none. Mostly not built. [loop-group-picture]
- [ ] **Tools shelf.** Coming soon: a Tools link in the group's bar. Check: connect a real Discord channel and a real Google Sheet. [group-tools-shelf 6.2, 7.2]
- [ ] **Organizer home.** You: a yes, with the cost for the pilot groups, before it is switched on. [organizer-home 4.4]
- [ ] **Claiming a club.** Check on the live site: a real claim by a listed officer, and one sent for review. [loop-club-claim 5.4]
- [ ] **Rename, archive, collapse.** Check: collapse survives a reload; rename, archive and restore from the menu; a member sees none of it. [loop-organize-and-fix 6.2, 6.3]
- [ ] **Reaching members (asks by email and WhatsApp).** Coming soon: WhatsApp opt-in, asks with reply buttons, the inbound webhook. You: the email sending domain, the Meta business account and number, the three demos. [loop-club-reach]
- [ ] **Assistants on a team.** Check: two different real assistants on one team; run the team deliverable. [loop-team-layer 5.x]
- [ ] **Trips.** You: three demos (flights, an idea becoming a plan, a plan in a real calendar). Check: invites in Google, Apple and Outlook calendars. [loop-trip]

## People

- [ ] **Class directory: remove me.** Coming soon: `/remove-me` deletes a contact after a link sent to that address is pressed. [people-graph 9.1]
- [ ] **Class directory: privacy wording.** You: one paragraph for the Privacy page, wording to you first. [people-graph 9.2]
- [ ] **"Use my directory photo" in the avatar picker.** Coming soon: mockup first. [people-graph 11.4]
- [ ] **Door QR for a deal.** Coming soon: mockup first. [people-graph 7.4b]
- [ ] **Who to invite to one plan.** Coming soon: the "I'm in if" evidence and a read for one plan's invitees. [people-graph 12.4, 12.5]

## Browser extension

- [ ] **Loopd card on event sites.** Check: load it in a real Chrome; with the network panel open, confirm only the page address and the token are sent. You: publish to the Chrome Web Store when wanted. [loopd-browser-extension 5.2–5.6]
- [ ] **Reading Luma and other services.** Coming soon: the Luma reader, who sees a service event, known faces on the event card, groups suggested from shared events (mockup first). You: Cornell's OK on reading signed-in pages. [browser-agent-cross-service]
- [ ] **Extension after "I'm in if".** You: reload it, a real Chrome walk, resubmit the store listing. [im-in-if 11.3]

## Ink (the paid plan) and animals

- [ ] **Own animal as a draft until you keep it.** Coming soon: draw, draw again, keep; the "makes left" badge; pictures stored in Blob. You: create the Vercel Blob store. Mostly not built. [loop-own-animal-drafts]
- [ ] **Start from an animal (Ink+).** You: draw one on localhost as an Ink+ account and judge it. [loop-dress-up 2.2]
- [ ] **Save your picture.** Check: each shape as a real file: round profile crop, lock screen, sticker. [loop-save-picture 5.1]
- [ ] **Ink and Ink+ across the app.** Check as free, Ink and Ink+: ticket pile, avatar, account row, picker, colours card, Assistants, Seats. [loop-ink-tiers 8.2]
- [ ] **Ink buttons field test.** Check signed out: press Ink+ on Conga and Get Ink on Seats, then see both in the admin's Premium tab. [loop-ink-field-test 5.2]
- [ ] **Seats.** You: a yes on localhost, and whether Seats still says "In the works". [loop-seats-modes 3.3, 3.4]

## The whole app

- [ ] **One loader everywhere.** Check with a slow network: page changes, a cold open, each school's colours, reduced motion, a phone. The older pages (`/emba`, `/b`, `/p`, `/trip`) still have buttons without the small loader. [loop-loading-seats 8.x, 10.1, 12.x]
- [ ] **Lighter pages.** You: two open questions: sign-in scripts for signed-out visitors on Doodles, Ink and organizers; the front door's headline on a laptop. [loop-lighter-pages 7.1, 7.4]
- [ ] **Venue AI report.** You: choose the five venues and approve each batch. [venue-ai-report 4.4]

## Not Loopd, or older

- **Quorum board by text message** [quorum-board-sms]: waits on a Twilio Verify service and its three keys.
- **Period (offline finance workbench)** [period-offline-finance-workbench]: a separate app; nothing started.
