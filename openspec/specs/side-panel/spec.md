# side-panel Specification

## Purpose
TBD - created by archiving change side-panel. Update Purpose after archive.
## Requirements
### Requirement: Signed in, one side panel
Signed in, every page that wears the app's bar SHALL draw it as one panel down the left side in place of a top bar. Signed out, and on a shared event's lean bar, the top bar SHALL stay as it was.

#### Scenario: A signed-in organizer on a campus page
- **WHEN** a signed-in person who runs a group opens their campus page on a laptop
- **THEN** the page has no top bar, and a panel on the left shows On you, their groups, Start a group, This week, Games, Assistants, Ink and their account

#### Scenario: Signed out
- **WHEN** someone signed out opens a campus page
- **THEN** it has the top bar with This week, Games, Ink, Claim your club and Sign in, as before

### Requirement: The open group unfolds into its sections
In the panel, the group whose page is open SHALL show its sections under its name, in this order: Home (for someone who runs it), Team, Members, Tools (for someone who runs it), then Money (Dues for a member) when dues are set up, and Games on an official club. On a laptop the group page SHALL NOT draw its own row of sections as well; on a phone that row SHALL stay the bottom bar.

#### Scenario: An organizer on their group
- **WHEN** an organizer opens /groups/fangtastic-fun/team on a laptop
- **THEN** the panel shows Fangtastic Fun with Home, Team, Members and Tools under it, Team marked as the page, and the page shows no second row of sections

#### Scenario: A member on their group
- **WHEN** a member who runs nothing opens their group's Team page
- **THEN** the panel shows Team and Members under the group, and no Home or Tools

### Requirement: While a page loads, the panel keeps the groups
While On you is still being read, the panel SHALL show the person's groups as the bar already has them, with the open group's sections, so the panel never empties between pages.

#### Scenario: Moving from the campus to a group
- **WHEN** someone signed in presses a group in the panel
- **THEN** the panel keeps every group row while the group's page loads, and its counts arrive in place

### Requirement: On a phone, a strip and a menu
At phone width the panel SHALL be a strip along the top with the wordmark and a menu button; the menu SHALL open the whole panel (On you, the groups, the campus, Assistants, Ink and the account) over the page and close on Escape, on a press outside it, and when a link in it is pressed.

#### Scenario: Opening the menu
- **WHEN** someone signed in presses the menu at 390px wide
- **THEN** the panel with their groups opens over the page, and pressing a group closes it

