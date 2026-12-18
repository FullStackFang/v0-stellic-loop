## Why

A group's giving page lives on Loopd, but the people who would give are on the group's own website. Buy Me a Coffee solved this with a button and a corner widget that anyone can paste, and givers already know how those work. The founder approved the same pattern for Loopd Pay on 2026-12-17 (`public/demo/mockups-chip-anywhere.html`).

## What Changes

- A group with Chip in on can put Loopd Pay on any website by pasting one line of code. The line loads a small script from Loopd (`/pay.js`).
- **A button in the page.** A "Chip in" pill with the Loopd Pay mark, drawn where the line is pasted. Its words and colour are the organizer's.
- **A corner button.** A round button fixed in the left or right corner, with a short line beside it. 
- Pressing either opens the giving window over the other site, without leaving it: above the corner on a laptop, a sheet from below on a phone. The window is the Chip in window that exists (amounts, monthly, name, message, card, thank-you), with a "Loopd Pay" pill at its foot that opens the group's page on Loopd.
- **A "Put it on your site" card on the group's Money page**, for owners and organizers: Button, Corner button, Link, QR code. Each shows what it will look like and one thing to copy or save. The link's copy pill moves here from the Giving page card.
- A new page on Loopd that holds the giving window alone, made to be shown inside another site.

Nothing changes in how a gift is charged, settled, refunded or stopped.

## Capabilities

### New Capabilities
- `pay-anywhere`: Loopd Pay on a site that is not Loopd: the pasted line, the button, the corner button, the window over the other site, and the Money card the code is copied from.

### Modified Capabilities

None. Chip in's own rules are in the open change `chip-in`, which has no spec in `openspec/specs/` yet; this change adds to it and alters none of its requirements. `loopd-pay` and `group-dues` are untouched: dues need a signed-in member and stay on Loopd.

## Impact

- New: `public/pay.js` (plain script, no build step), `app/chip/[namespace]/window/page.tsx` and its inner-group twin, a "Put it on your site" card beside `app/groups/[namespace]/chip-panel.tsx`.
- Changed: `app/chip/window.tsx` (its three steps can be drawn without the button and dialog around them), `app/chip/actions.ts` (the way back from a bank's page may be the window page), `app/chip/chip.css`, `next.config` (the font may be loaded from another site).
- Reused: `lib/qr.ts`, `components/campus/qr.tsx`, `components/campus/pay-mark.tsx`, all of `lib/chip` and `lib/pay`.
- No migration. No new dependency.
- It works today against the Stripe sandbox. On the real site it shows nothing until Loopd Pay has live keys, as Chip in itself does.
