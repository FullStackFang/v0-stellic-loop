## MODIFIED Requirements

### Requirement: Each official club has a Games page
The system SHALL serve `/groups/<namespace>/games` for a top-level official club. Its members and its placed classmates SHALL be able to open it. For any other group the address SHALL be not found, and for anyone else it SHALL show the group's usual "not yours" page. The page SHALL show the Today list (Who's close, This or that, Would you go and the class map) and a "Groups in this club" row.

#### Scenario: Member opens Games
- **WHEN** a member opens `/groups/emba-nyc-2027/games`
- **THEN** they see today's date, their streak, a row for each of the three games with a Play, Finish or Done pill, the class map row, and the club's inner groups they can open

#### Scenario: Placed classmate who has not joined
- **WHEN** a placed classmate who has not joined opens the Games page
- **THEN** every game row shows "Join the club" instead of Play

#### Scenario: Not a club
- **WHEN** anyone opens `/games` under a plain group or a group inside a club
- **THEN** the page is not found

## ADDED Requirements

### Requirement: Who's close's pair-against-pair way is called Who's closer
The way of asking in Who's close that sets two people against each other SHALL be labelled "Who's closer", so it never shares a name with the This or that game.

#### Scenario: A Who's closer round
- **WHEN** a round of Who's close picks the way that sets two classmates against each other
- **THEN** its label reads "Who's closer"
