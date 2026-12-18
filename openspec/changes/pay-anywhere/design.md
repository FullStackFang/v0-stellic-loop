## Context

Chip in (openspec `chip-in`) is a public page, `/chip/<group>`, with one button that opens a window: give, pay, thanks. It needs no sign-in. The card form is Stripe's, drawn on the group's own Stripe account, and each press is a Next server action (`app/chip/actions.ts`). Nothing on Loopd forbids being shown in a frame today.

The look and behaviour are fixed by the approved mockup, `public/demo/mockups-chip-anywhere.html`. Where this document and the mockup differ, the mockup wins, except for the three stand-ins it names: the site address, the hand-drawn card fields and the QR pattern.

## Goals / Non-Goals

**Goals:**
- One pasted line puts a working button or corner button on any site.
- Giving happens over the other site; the giver never leaves it.
- The other site's styles cannot break the button, and the script cannot break the other site.
- No new money path: the same checkout, settle, refund and stop as Chip in.

**Non-Goals:**
- Dues on another site (they need a signed-in member).
- An API for a site to build its own checkout.
- A list of sites allowed to show a group's button.
- Supporters' names or a goal bar on the other site.
- Apple Pay and Google Pay inside the window. They are found out about (task 1.2), not promised.

## Decisions

**D1. The window is a frame showing a page on Loopd.** The script adds an `<iframe>` whose address is `/chip/<group>/window`. Stripe's form, the publishable key and the server actions all stay on Loopd's own address, so they work as they do now, and the other site's styles and scripts cannot reach the card form. Buy Me a Coffee's widget is built the same way. Considered: drawing the form in the other site's page with a public API behind it. That means new endpoints, cross-site rules and Stripe loaded on a page Loopd does not control, for no gain the giver can see.

**D2. The button and corner button are drawn by the script, in a shadow root.** They must show at once and sit in the other site's layout, so they are not frames. A shadow root keeps the other site's CSS off them. The script is plain JavaScript in `public/pay.js`, as the browser extension's scripts are, with the mark's drawing and its styles written inside it. No build step, no dependency.

**D3. The script finds Loopd from its own address.** `new URL(document.currentScript.src).origin` is where the frame and the font come from, so the same file works on localhost, a preview and the real site with nothing configured.

**D4. What the pasted line says.** One `<script async>` tag with `data-group` (the group's namespace, or `namespace/slug` for a group inside another) and either `data-button` (the words, 24 characters at most) or `data-corner` (`left` or `right`) with `data-line` (40 at most). `data-colour` is a six-digit hex colour for both; anything else falls back to Loopd blue. Unknown or missing values never throw: a line with no group draws nothing. Two lines on one page (a button and a corner button) share one window.

**D5. The button is a link first.** It is an `<a>` to the group's page on Loopd. With the script running, a press opens the window and the link is not followed. If the frame cannot load, the link still works.

**D6. The frame tells the page around it one thing: close.** The window's close and Done presses post `{ loopdPay: 'close' }` to the parent. The script acts on it only when it comes from the frame it made and from Loopd's address. Nothing is sent into the frame. Escape and a press on the dimmed page (phone) also close it.

**D7. The window page draws the steps bare.** `ChipWindow` today is a button and a `<dialog>`. Its three steps move into a component that both it and the window page use; the window page draws them with the head and foot, and no button or dialog. The frame is 384px wide, so the stacked layout the window already has under 700px applies without new rules. The window page is found only when Chip in is on, like the open page, and is not indexed.

**D8. One fixed size.** 384 by 446 on a laptop, full width by 470 as a sheet on a phone, as in the mockup, capped to the room on screen. No step changes the frame's size. Stripe's real card form may be taller than the mockup's drawn fields (task 1.1 measures it); if so the one height is raised for every step, and the fields are not scrolled.

**D9. The way back from a bank's page stays in the frame.** A card that needs the bank's own page returns to `/chip/<group>/window?paid=…`, so the thank-you is drawn in the frame on the other site. `PAGE` in `app/chip/actions.ts` admits the window path beside the open page's.

**D10. The frame's permissions.** `allow="payment; clipboard-write"`: the second for "Copy the stop link" on the thank-you. The mockup's monthly thank-you says the stop link is in the email; no such email is sent today, so the real words and pill stay as they are on Chip in.

**D11. Any site may show it.** The open page is public and a gift needs card details typed in, so framing adds no way to take money by a hidden press. The limit on unpaid checkouts per group (chip-in D8) already covers a flood. Other pages on Loopd are left as they are: this change adds no framing rule to any of them.

**D12. The font.** The button and line use Archivo, loaded by the script from Loopd, with the system font until it arrives and if it never does. `/fonts/Archivo.woff2` is served with a header that lets another site load it.

**D13. The Money card.** A fourth card for owners and organizers, shown when the group's Chip in is on. Button, Corner button, Link, QR code in one row of pills; options and a live preview side by side at a fixed height; one dark strip with the thing to copy. The preview draws with the same code as `pay.js` so the two cannot drift. The QR is `lib/qr.ts`; "Save picture" downloads a PNG. The Giving page card's own link and copy pill are removed, since the Link tab is now that.

## Risks / Trade-offs

- [The other site's content rules (`frame-src`, `script-src`) block the script or frame] → Nothing can be done from Loopd. The Money card says so in one line, and the Link and QR tabs work everywhere.
- [Stripe's card form does not fit the fixed height] → Task 1.1 measures it in the sandbox before any size is settled.
- [Wallets do not show inside a frame on another site] → Cards work regardless. Task 1.2 finds out what Stripe needs; the answer is written here before anything is built on it.
- [A browser blocks server actions or storage in a frame from another site] → No cookie is read and the actions are posted to Loopd's own address from Loopd's own page. Task 5.2 clicks a gift through from a page on a different address to prove it.
- [`pay.js` is cached by the other site's visitors after it changes] → It is small and has no version in its address; it is served to be checked again within an hour.
- [The script is run twice, or before the page has a body] → It keeps one record on `window` and waits for the body.

## Migration Plan

No data changes. The script and the window page are new addresses; removing them removes the feature and leaves Chip in as it is.

## Open Questions

- Does Stripe show Apple Pay or Google Pay in a frame on another site, and what must be registered for it (task 1.2)?
- How tall is Stripe's card form at 384px wide (task 1.1)?
