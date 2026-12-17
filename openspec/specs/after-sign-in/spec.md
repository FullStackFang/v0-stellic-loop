# after-sign-in Specification

## Purpose
TBD - created by archiving change after-sign-in. Update Purpose after archive.
## Requirements
### Requirement: Where a person lands after signing in
After signing in or signing up, a person SHALL land on the first of these that applies: a destination carried by the sign-in link; the Home of the group they last opened as owner or organizer, else their first such group; `/groups/new`, when they came from "Start your group"; their group, when they are a member of exactly one; `/groups`, when they are a member of more than one; their campus, when they have one (with the admin and class-list rules of the front door); otherwise `/groups`. Signing in and signing up SHALL land alike.

#### Scenario: Member of one group
- **WHEN** Ezra, a member of Ezra Ventures and of no other group, who runs none, signs in
- **THEN** he lands on Ezra Ventures' group page

#### Scenario: Member of several groups
- **WHEN** a person who is a member of three groups and runs none signs in
- **THEN** they land on `/groups`

#### Scenario: Organizer who is also a member elsewhere
- **WHEN** Gladys, organizer of one group and member of two others, signs in
- **THEN** she lands on the Home of the group she organizes

#### Scenario: Student with no group
- **WHEN** a person with a Cornell email who is in no group signs in
- **THEN** they land on their campus screen

#### Scenario: Sign-up from an invite
- **WHEN** a person signs up from a group's invite link
- **THEN** they land where the invite leads, not by these rules

### Requirement: Start your group carries through sign-in
"Start your group" on the front page SHALL lead a signed-out person to sign-in marked as starting a group, and after sign-in or sign-up to `/groups/new`. A signed-in person pressing it SHALL go straight to `/groups/new`. Only that one mark SHALL be read from the address; any other value SHALL be ignored.

#### Scenario: New organizer
- **WHEN** a signed-out visitor presses "Start your group" and signs up with Google
- **THEN** they land on "What's your group called?"

#### Scenario: A made-up value
- **WHEN** the sign-in address carries `then=/c/admin`
- **THEN** it is ignored and the person lands by the usual order

### Requirement: A member opens on what waits on them
A member SHALL land on their group's Team page, which opens on This week with each thing that needs them marked, and the bar's On you SHALL list those things with their buttons. `/groups` SHALL list first each group (with the groups inside it) where something waits on the person, and SHALL say on its row how many.

#### Scenario: A vote waits
- **WHEN** Ezra lands on Ezra Ventures and the exec vote is open and he has not voted
- **THEN** he lands on its Team page, the vote is marked as needing him, and On you lists it with its Vote button

#### Scenario: Nothing waits
- **WHEN** a member opens a group where nothing waits on them
- **THEN** the page starts as it does today

#### Scenario: Several groups
- **WHEN** a person in three groups has an answer owed only in the second
- **THEN** `/groups` lists the second group first, with "1 on you" on its row

### Requirement: Not in a group yet
A signed-in person in no group, with no pending invitation and no campus, SHALL see on `/groups` "You're not in a group yet" with three choices: start a group (to `/groups/new`), waiting for an invite (it comes by email), and the games, one row below the other two.

#### Scenario: Gmail sign-up with no invite
- **WHEN** a person signs up with a Gmail address and is in no group
- **THEN** they land on `/groups` and see the three choices, start first

#### Scenario: Later invited
- **WHEN** the same person is later added to a group and signs in
- **THEN** they land on that group

