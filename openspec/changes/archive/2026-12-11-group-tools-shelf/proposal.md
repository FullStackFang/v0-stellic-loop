## Why

The pitch promises that Loopd "plugs into what clubs use": CampusGroups, WhatsApp, Discord, Calendar, Google Sheets, Stripe. Today calendar invites and reading a CampusGroups page exist; the rest is a slide. Shopify's answer to "it has to work with my other tools" is one shelf where each tool says what it does. This change builds that shelf and makes each promise true as far as each tool allows, and says so plainly where it does not. Mockup approved 2026-12-01: `public/demo/mockups-group-suite.html`, section 4.

## What Changes

- **A Tools page on every group**, for its owners and organizers: one tile per tool, with what it does today and one pill (On, Connect, or Copy).
- **Discord (new, real).** The organizer pastes a channel's webhook address. Loopd posts there when an event is added, when it is on, and when an announcement is sent. Nothing about a named member is posted.
- **Google Sheets (new, real).** A private address the organizer pastes into a sheet once; the sheet then shows the live roster and, when the group has dues, who has paid. The address can be replaced, which stops the old one.
- **WhatsApp (new, honest).** No app can post into a WhatsApp group chat. The tile gives a ready message with the group's join link to copy and drop in the chat, and a second one for the next event.
- **CampusGroups roster (new).** The organizer pastes the roster exported from CampusGroups (or any list of emails). Loopd shows who is new and adds them as invited members after one confirm.
- **Calendar, CampusGroups page, Loopd Pay, Venmo, Your assistant** tiles show their real state and lead to the page where each is set.
- Tools a group has no use for stay off; nothing is on by default except what already was.

## Capabilities

### New Capabilities
- `group-tools`: the shelf, who may open it, what each tile says, Discord posting, the Sheets address, the WhatsApp message, and the roster paste.

### Modified Capabilities

(none)

## Impact

- New `lib/tools/` (Discord, sheet, roster; tests), `app/groups/[namespace]/tools/` and its inner-group twin, `app/api/sheet/[token]/route.ts`, `app/groups/tools-actions.ts`, a Tools link in the group's bar for owners and organizers.
- Database (the founder runs the SQL): `group_tool` (group, tool, its setting, who connected it, when).
- Discord posts leave through `lib/guarded-fetch.ts`, to Discord's webhook host only.
- No new dependencies. No Google or Discord app review: both connections are a pasted address.
