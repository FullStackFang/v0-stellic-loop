## MODIFIED Requirements

### Requirement: Signed in, one side panel
Signed in, every page that wears the app's bar SHALL draw it as one panel down the left side in place of a top bar. Signed out, and on a shared event's lean bar, the top bar SHALL stay as it was.

#### Scenario: A signed-in organizer on a campus page
- **WHEN** a signed-in person who runs a group opens their campus page on a laptop
- **THEN** the page has no top bar, and a panel on the left shows a group card with its sections, On you, This week, Games, Assistants, Ink and their account

#### Scenario: Signed out
- **WHEN** someone signed out opens a campus page
- **THEN** it has the top bar with This week, Games, Ink, Claim your club and Sign in, as before

### Requirement: The open group unfolds into its sections
The panel SHALL show one group at a time in a card at its top, with that group's sections under it as rows, in this order: Home (for someone who runs it), Team, Members, Tools (for someone who runs it), then Money (Dues for a member) when dues are set up, and Games on an official club. The group shown SHALL be the one whose page is open, else the one shown last, else the first group the person joined. On a laptop the group page SHALL NOT draw its own row of sections as well; on a phone that row SHALL stay the bottom bar.

#### Scenario: An organizer on their group
- **WHEN** an organizer opens /groups/fangtastic-fun/team on a laptop
- **THEN** the panel's card shows Fangtastic Fun with Home, Team, Members and Tools under it, Team marked as the page, and the page shows no second row of sections

#### Scenario: A member on their group
- **WHEN** a member who runs nothing opens their group's Team page
- **THEN** the panel shows Team and Members under the group's card, and no Home or Tools

#### Scenario: Back on the campus
- **WHEN** someone who last opened Fangtastic Fun opens their campus page
- **THEN** the card shows Fangtastic Fun with its sections, none of them marked

## ADDED Requirements

### Requirement: The group card opens a picker of every group
Pressing the group card SHALL open a picker beside the panel listing every group the person is in, a group inside another indented after it, each with how many things in it wait on them and the shown one marked; then official clubs they are on the list of and have not joined, each to its Games; then Start a group (for someone in a group) and All groups. Past six groups it SHALL offer a search box. It SHALL close on Escape, a press outside it, or a link in it pressed. On a phone it SHALL open as a sheet from below.

#### Scenario: Switching group
- **WHEN** someone on EMBA NYC 2027's Home presses the card and then Fangtastic Fun
- **THEN** the picker closes, Fangtastic Fun's page opens, and the card shows Fangtastic Fun
