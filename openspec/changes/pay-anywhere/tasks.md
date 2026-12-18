## 1. Find out first

- [ ] 1.1 In the Stripe sandbox, draw the real card form at 384px wide and measure the tallest step. Settle the one window height (design D8) and write it there.
- [ ] 1.2 Read Stripe's current docs on wallets (Apple Pay, Google Pay) inside a frame on another site, and on registering payment method domains for a connected account. Write the answer into design, Open Questions. Build nothing for wallets in this change.
- [ ] 1.3 Read the Next docs in `node_modules/next/dist/docs/` for response headers on a file in `public/` and for server actions called from a page shown in a frame on another site.

## 2. The window page

- [ ] 2.1 Tests first: `ChipWindow` behaves as before after its three steps move into their own component (the existing `app/chip/chip-page.test.tsx` stays green).
- [ ] 2.2 Move the give, pay and thank-you steps out of `ChipWindow` into a component both can draw; add the "Loopd Pay" pill at the foot for the window page only.
- [ ] 2.3 Tests first, then `app/chip/[namespace]/window/page.tsx` and its inner-group twin: the steps with head and foot, no button, no dialog; not found when Chip in is off, with no keys, or before the migration; not indexed.
- [ ] 2.4 Close and Done post the close message to the parent (design D6). Test that it is posted, and to whom.
- [ ] 2.5 `app/chip/actions.ts`: `PAGE` admits the window path, so a bank's page returns into the frame (design D9). Test both paths and a wrong one.
- [ ] 2.6 Styles in `app/chip/chip.css` for the bare window at the fixed size from 1.1; every wait uses SeatsSmall or SeatsWord.

## 3. The script

- [ ] 3.1 Tests first (jsdom): a button line, a corner line, left and right, no group, a bad colour, two lines sharing one window, words and line cut to their limits, text never read as HTML.
- [ ] 3.2 `public/pay.js`: read the line, draw the button or corner button in a shadow root, with the mark and its styles inside the script (design D2 to D5).
- [ ] 3.3 Opening and closing: the frame above the corner on a wide screen, a sheet over a dimmed page on a narrow one; `allow="payment; clipboard-write"`; Escape; the close message checked for its source and address (design D6, D10). Tests for a message from elsewhere.
- [ ] 3.4 The font from Loopd with the system font to fall back on; `next.config` header so `/fonts/Archivo.woff2` loads from another site, and `pay.js` is checked again within an hour (design D12).

## 4. The Money card

- [ ] 4.1 Tests first: shown to an owner or organizer when Chip in is on, not to a member, not when it is off; the code for each kind carries the words, line, colour and corner; Link copies the address; the four keep one height.
- [ ] 4.2 The "Put it on your site" card to match the mockup, in the organizer look. The preview draws with the same code as `pay.js` (design D13).
- [ ] 4.3 QR code from `lib/qr.ts`, and "Save picture" as a PNG.
- [ ] 4.4 Remove the link and its copy pill from the Giving page card; update its tests.

## 5. Land

- [ ] 5.1 Only the affected tests with `--maxWorkers=3`, eslint, `tsc --noEmit`.
- [ ] 5.2 A page served from a different address than Loopd (a second localhost port) carrying both lines: click a sandbox gift through, once and monthly, on a laptop width and a phone width. Check each at Stripe.
- [ ] 5.3 Compare with `public/demo/mockups-chip-anywhere.html` side by side and fix what differs.
- [ ] 5.4 One production build, with no dev server running. Commit on local main (no push).
