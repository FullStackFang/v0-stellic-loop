## ADDED Requirements

### Requirement: Pasting a link adds an event
When a person pastes an event's web address into any box on Find, Find SHALL read that one public page for the event's title, time and place, show it back, and store it when the person confirms. The stored event SHALL carry "Added by a member" as its source and a link to the pasted page. Find SHALL NOT read any other page of that site.

#### Scenario: A Luma link
- **WHEN** a person pastes a public Luma event link
- **THEN** they see its title, day, time and place with "Add this event", and pressing it stores the event

#### Scenario: A page with no event details
- **WHEN** the pasted page gives no readable time
- **THEN** Find says it could not read an event there and stores nothing

#### Scenario: Already known
- **WHEN** the pasted event is one Find already holds
- **THEN** the person is shown that event, and no second one is made

### Requirement: Who sees a pasted event
A pasted event SHALL be visible at once to the person who added it and to people in their networks. It SHALL be visible to everyone else only after an admin approves it.

#### Scenario: Before approval
- **WHEN** a Cornell person pastes a club event
- **THEN** other Cornell people can find it, and an NYU person cannot

#### Scenario: After approval
- **WHEN** an admin approves it
- **THEN** every confirmed person can find it

### Requirement: Pasted events wait in admin
Admin SHALL list pasted events waiting for approval, each with who added it, with "Approve" and "Hide".

#### Scenario: Hidden
- **WHEN** an admin hides a pasted event
- **THEN** nobody but the person who added it sees it
