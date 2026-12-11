# official-club Specification

## Purpose
TBD - created by archiving change official-club. Update Purpose after archive.
## Requirements
### Requirement: Only the admin marks a top-level group as an official club
The system SHALL keep an official mark per group in `group_official`. Only the admin SHALL add or remove the mark. The mark SHALL be refused on a group inside another group. Removing the mark SHALL leave the group, its members and its placements unchanged.

#### Scenario: Admin marks a top-level group
- **WHEN** the admin marks a top-level group official
- **THEN** the group is an official club and its head shows the "Official club" seal

#### Scenario: An inner group cannot be marked
- **WHEN** the admin tries to mark a group that sits inside another group
- **THEN** nothing is saved and the admin is told only a top-level group can be a club

#### Scenario: Someone else tries to mark a group
- **WHEN** a person who is not the admin, including the group's owner, tries to mark it
- **THEN** the request is refused and nothing is saved

#### Scenario: Taking the mark back
- **WHEN** the admin takes the mark back from a club
- **THEN** the seal, the Games section and the bar pill go, and its members and placements remain

### Requirement: A class list becomes an official club with one press
The admin directory SHALL offer "Make it a club" for a cohort. It SHALL start a top-level group owned by the admin, place every contact of that cohort in it, and mark it official with that cohort, all in one transaction. A cohort SHALL have at most one club.

#### Scenario: First press
- **WHEN** the admin presses "Make it a club" for `emba-nyc-2027`
- **THEN** a group "EMBA NYC 2027" exists at `/groups/emba-nyc-2027`, its 60 contacts are placed in it, and it is marked official with that cohort

#### Scenario: Pressing again after the list grew
- **WHEN** the admin presses it again after two contacts were added to the cohort
- **THEN** no second group is made and the two new contacts are placed in the existing club

#### Scenario: A step fails
- **WHEN** placing the contacts fails
- **THEN** no group and no mark are left behind

### Requirement: A placed classmate joins an official club with one press
A person whose account is linked to a contact placed in an official club, and who has no role in it, SHALL see "Join the club" on the club's pages. Pressing it SHALL make them a member at once, with no organizer approval. Nobody SHALL become a member without that press.

#### Scenario: Placed classmate joins
- **WHEN** a placed classmate presses "Join the club"
- **THEN** they are a member and the club's pages open for them as for any member

#### Scenario: Placement alone does not join
- **WHEN** a placed classmate signs in and opens no club page
- **THEN** they have no role in the club

#### Scenario: Someone not placed
- **WHEN** a person who is neither a member nor placed opens the club
- **THEN** they see the group's usual "not yours" page and no "Join the club"

### Requirement: The bar shows the person's club as a pill
For a person who is a member of, or placed in, one or more official clubs, the top bar on every page SHALL show one dark pill before "Claim your club". The pill SHALL carry the club's picture, its name and the check seal, and lead to the club's Games page. With two or more clubs it SHALL show the one opened last with "+n" and open a list of all of them. On a phone it SHALL show the picture and a short name beside the menu. A person in no club SHALL see no pill.

#### Scenario: One club
- **WHEN** a member of EMBA NYC 2027 opens This week
- **THEN** the bar shows the "EMBA NYC 2027" pill with the seal, and pressing it opens `/groups/emba-nyc-2027/games`

#### Scenario: Two clubs
- **WHEN** a person in two clubs last opened the second
- **THEN** the pill shows the second club with "+1", and pressing it lists both clubs

#### Scenario: No club
- **WHEN** a person in no official club opens any page
- **THEN** the bar is as it was before this change

### Requirement: The club's head carries the seal and a Games section
On every page of an official club, the group head SHALL show a dark "Official club" pill with the seal under the club's name, and SHALL add a dark Games section after Tools. Games SHALL be the last button of the phone's bottom bar. Groups inside the club, and plain groups, SHALL show neither.

#### Scenario: A member on the club's Team page
- **WHEN** a member opens the club's Team page
- **THEN** the head shows the seal under the name and the sections Team, Members, Dues and Games

#### Scenario: A group inside the club
- **WHEN** a member opens "Running crew", inside the club
- **THEN** its head has no seal and no Games section

