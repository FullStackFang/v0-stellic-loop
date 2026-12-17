## Context

The side panel (openspec side-panel, archived) drew On you, then every group as a row, the open one unfolded into its sections. The founder picked A of public/demo/mockups-group-picker.html: a switcher.

## Decisions

- D1. One group shown: the group whose page is open (the deepest whose address holds the path), else the one shown last in this tab, else the one the `loopd_panel` cookie names, else the first joined group. The cookie holds an address only and is matched against the person's own groups, so a stale one shows the first group.
- D2. The picker opens beside the panel at the place On you opens, and shares On you's open state: one of the two is open at a time, and Escape, a press outside, or a link pressed closes it.
- D3. Sections keep side-panel's order and rules (Home and Tools for someone who runs it; Money or Dues when dues are set up; Games on an official club). Away from the group's pages they are drawn with none marked.
- D4. The cookie's name lives in lib/home/landing.ts beside LAST_HOME: a constant exported from a client module reaches the server as a reference, not a string.
- D5. On a phone the panel stays the strip and menu; the picker opens from the card in the menu as a sheet from below. The mockup put the card in the strip itself; left for later if wanted.
