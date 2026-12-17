## Why

The side panel listed every group the person is in, one under the next, and unfolded the open group's sections in the middle of that list. The founder: "i dont like how each of the groups are just stacked ... it doesn't make sense and feels redundant, why can't the current selected group be a picker". Every group name had the same weight, so the sections in use were squeezed between other groups' names.

## What Changes

- The panel shows one group at a time: a card at its top (picture, name, seal, how many things in it wait on the person) and that group's sections under it as full rows with icons.
- Pressing the card opens a picker beside the panel, where On you opens: every group the person is in (a group inside another indented after it), each with its count and the current one marked; then official clubs they are on the list of and have not joined; then Start a group and All groups. A search box appears past six groups. On a phone the picker is a sheet from below.
- On a page that is no group's, the card shows the group shown last (kept in the tab and in the `loopd_panel` cookie), else the first group joined.
- "Your groups", "Official clubs" and Start a group leave the panel body; they are in the picker.
- Mockup: public/demo/mockups-group-picker.html, A (the founder: "switcher is good").

## Capabilities

### New Capabilities

### Modified Capabilities
- `side-panel`: the panel shows one group through a switcher in place of the list of every group.

## Impact

components/campus/on-you.tsx (Switcher in place of DockGroups), components/campus/side.css, app/c/on-you.tsx (reads the cookie), lib/home/landing.ts (the cookie's name), app/c/on-you.test.tsx.
