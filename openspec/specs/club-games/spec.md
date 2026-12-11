# club-games Specification

## Purpose
TBD - created by archiving change official-club. Update Purpose after archive.
## Requirements
### Requirement: Each official club has a Games page
The system SHALL serve `/groups/<namespace>/games` for a top-level official club. Its members and its placed classmates SHALL be able to open it. For any other group the address SHALL be not found, and for anyone else it SHALL show the group's usual "not yours" page. The page SHALL show the Who's close ticket and a "Groups in this club" row.

#### Scenario: Member opens Games
- **WHEN** a member opens `/groups/emba-nyc-2027/games`
- **THEN** they see the Who's close ticket with Play and the club's inner groups they can open

#### Scenario: Placed classmate who has not joined
- **WHEN** a placed classmate who has not joined opens the Games page
- **THEN** the ticket shows "Join the club" instead of Play

#### Scenario: Not a club
- **WHEN** anyone opens `/games` under a plain group or a group inside a club
- **THEN** the page is not found

### Requirement: Who's close plays on the club's own people
Who's close SHALL build its deck from the contacts placed in the club being played. A classmate's answer SHALL be saved only when both people are placed in that club and the first one is the classmate's own contact. Classmates SHALL see animal faces only. What anyone answered SHALL never be shown to other classmates.

#### Scenario: Deck stays in the club
- **WHEN** a member plays Who's close in EMBA NYC 2027
- **THEN** every person in every round is placed in EMBA NYC 2027

#### Scenario: Answer about someone outside the club
- **WHEN** a save names a person who is not placed in the club
- **THEN** nothing is saved and the save is refused

#### Scenario: Too few people
- **WHEN** a club has fewer than two placed contacts
- **THEN** the ticket says "Not enough classmates yet" and shows no Play

### Requirement: Old game addresses lead to the club
`/c/close` SHALL send a person who is in an official club to that club's Games page, and SHALL otherwise show its current sign-in line. `/c/admin/close` SHALL take a club (`?club=<namespace>`), defaulting to the first official club with a cohort.

#### Scenario: Classmate follows an old link
- **WHEN** a classmate in EMBA NYC 2027 opens `/c/close`
- **THEN** they land on `/groups/emba-nyc-2027/games`

#### Scenario: Admin plays as organizer
- **WHEN** the admin opens `/c/admin/close?club=emba-nyc-2027`
- **THEN** the organizer deck is that club's placed contacts, with directory photos

### Requirement: Groups in this club
The Games page SHALL list the groups directly inside the club that the viewer can open, each as a pill leading to it, and SHALL offer "Start a group in the club". That pill SHALL open the new-group form with the club already picked as the parent.

#### Scenario: Starting a group in the club
- **WHEN** a member presses "Start a group in the club"
- **THEN** the new-group form opens with EMBA NYC 2027 as the group it goes inside

