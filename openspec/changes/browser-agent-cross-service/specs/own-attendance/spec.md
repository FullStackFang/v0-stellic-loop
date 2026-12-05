## ADDED Requirements

### Requirement: Own events arrive without entering them again
The system SHALL record, for a connected person who has consented, each event with a status that the extension sends, as that person's attendance on one Loopd event, keeping each change of status with its time.

#### Scenario: Signed up on Luma
- **WHEN** the person visits their Luma home page listing the "Cornell EMBA Holiday Party"
- **THEN** Loopd records them as going to that event, and the event appears in their "You're going"

#### Scenario: Cancelled on Luma
- **WHEN** the person later cancels on Luma and visits the page again
- **THEN** their status becomes cancelled, the change is kept with its time, and the event leaves "You're going"

### Requirement: One event, many links
The system SHALL treat an event that arrives with a link it already holds as that event; otherwise as the same event when it is on the same campus, starts within 15 minutes, its title is similar above the set bar, and its place agrees when both name one; otherwise as a new event. The admin SHALL be able to split a wrong match.

#### Scenario: Same party on Luma and CampusGroups
- **WHEN** the party is listed from CampusGroups and a person's Luma event has a similar title, the same start and the same place
- **THEN** both links belong to one Loopd event and its counts include both

#### Scenario: Different events at the same time
- **WHEN** two events start at the same time with unrelated titles
- **THEN** they stay two events

### Requirement: Who sees an event from another service
An event that came only from a person's service attendance SHALL be seen by the members going to it and by people who know one of them, and SHALL NOT appear on the whole campus list. Its link SHALL be shown only to those people.

#### Scenario: Invitation-only dinner
- **WHEN** Ana is going to an invitation-only Luma dinner and Bea knows Ana, and Cy knows no one going
- **THEN** Bea sees the dinner with Ana's face; Cy does not see it

### Requirement: Hide from Loopd
A person SHALL be able to hide any one of their events from Loopd. Hiding SHALL remove their attendance from what anyone sees and stop it being sent again; if they were the only member on an event from another service, the event SHALL no longer be seen by anyone.

#### Scenario: Hide a doctor's appointment wrongly read
- **WHEN** the person presses "Hide from Loopd" on a row
- **THEN** the row leaves their panel and nobody else sees them on it, and the next visit to that page sends nothing for it

### Requirement: You're going
The panel SHALL show "You're going" above the picks: this week's events the person is going to or hosting from any service, the outings and plans they are in, and Go with that reached its number, each as a row with the faces of members they know who are going and, on the laptop, the count of other guests the service showed them.

#### Scenario: A plan from "I'm in" and a Luma event
- **WHEN** the person pressed "I'm in" on a card last week and is signed up on Luma for a party
- **THEN** both are rows in "You're going"

#### Scenario: Guests nobody knows
- **WHEN** a Luma party shows 40 guests, 3 of whom the person knows in Loopd
- **THEN** the row shows the 3 faces and "+ 37 on Luma"
