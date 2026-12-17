## Context

The one bar is `TopBar`. Signed-in callers: `Bar` (groups layout) and `CampusBar` with a viewer. Its `children` are the `OnYou` counters, read on the server and streamed in a Suspense. `OnYouView.mine` already lists every group with its href and how many things wait on the person. Section rules live in `SuiteHead`: Team and Members for all, Home and Tools for someone who runs the group, Money when dues are set up, Games on an official club.

## Decisions

- D1 `TopBar` gains `inside`: signed in and not lean. Then it renders `<aside class="cs-dock">` and not the header. Callers pass it; signed-out callers are untouched.
- D2 The panel is fixed to the left, 260px; the page makes room with `.cs:has(> .cs-dock)` padding. No page's own structure changes. The panel scrolls on its own, with no scroll bar drawn.
- D3 `OnYouPanel` gets `side`. In it, the groups are rows (not behind a Groups pill), and the current group unfolds into its sections. On you stays a button; its panel opens beside the side panel.
- D4 The sections are worked out from what the panel already has: `OnYouMine.runs` (owner or organizer on the group or one it sits in, the group tree's `canStart`), `money` (dues set up on this server, read once in `OnYou`), official from the bar's clubs. "Asking to join" stays on the Members page itself.
- D5 `SuiteHead`'s section row is hidden at laptop width when the panel is on the page (CSS `:has`), so there is one place for sections; the phone keeps it as the bottom bar. A locked official club keeps its row, which explains the lock.
- D6 The loading copy: `rememberBar` keeps `children` too, so the copy keeps the groups. Once the page arrives, On you streams in; its Suspense fallback is `OnYouWait`, the same rows drawn from `BarGroup` (which now carries `runs`), so the list does not empty and fill. Money and Games are known only with On you, so they are the last sections: arriving, they add a row at the end and move nothing.
- D7 Class names start `cs-dock`: `cs-side` and `cs-rail` were already the campus page's side column and carousel.

## Risks

- The counters stream in after the page: until they arrive the panel shows the small blot where the groups go, as the pills did.
- Pages that draw their own wide layouts get 260px less: checked at 1280 and 1440.
