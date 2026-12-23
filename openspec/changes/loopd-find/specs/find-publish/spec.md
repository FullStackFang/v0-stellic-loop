## ADDED Requirements

### Requirement: Pasting a link adds an event
A signed-in person SHALL be able to add an event by pasting its web address. Find SHALL read that one public page for the event's title, time and place, show it back, and store it when the person confirms. For Partiful and Eventbrite it SHALL NOT read the page: the person types or pastes the title, time and place, and the link is kept. The stored event SHALL carry "Added by a member" as its source and a link to the pasted page. Find SHALL NOT read any other page of that site.

#### Scenario: A Luma link
- **WHEN** a person pastes a public Luma event link
- **THEN** they see its title, day, time and place with "Add this event", and pressing it stores the event

#### Scenario: A Partiful link
- **WHEN** a person pastes a Partiful link
- **THEN** Find asks for the title, time and place, and makes no request to Partiful

#### Scenario: A page with no event details
- **WHEN** the pasted page gives no readable time
- **THEN** Find says it could not read an event there and stores nothing

#### Scenario: Already known
- **WHEN** the pasted event is one Find already holds
- **THEN** the person is shown that event, and no second one is made

### Requirement: Who sees a pasted event
A pasted event SHALL be visible at once to the person who added it and to people in their networks. It SHALL be visible to everyone else only after an admin approves it. Before it is approved, the person SHALL confirm that the event is open to anyone; a private invitation SHALL never be approved.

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

### Requirement: Forwarding an email adds events
A signed-in person SHALL be able to forward an email from their own address to Loopd's inbox. The events read from it SHALL wait in that person's view to confirm, and be seen by no one else until then. The email itself SHALL be deleted once read, and anything in it that is not the event (ticket codes, order numbers, other people's names) SHALL NOT be kept.

#### Scenario: A ticket email
- **WHEN** a person forwards their Eventbrite ticket email
- **THEN** they are shown the event's title, time, place and link to confirm, and the ticket code is not stored

#### Scenario: An unknown sender
- **WHEN** an email arrives from an address that is neither a member's nor a listed newsletter's
- **THEN** it is deleted unread

### Requirement: Newsletters
Loopd's inbox SHALL accept newsletters an admin has listed. Each event read from one SHALL keep only its title, time, place and link, name the newsletter, and link to the newsletter or the event's page. The newsletter's own sentences SHALL NOT be shown. An event with no clear time or place SHALL be judged weak. A newsletter addressed to a school's people SHALL be shown only to that school.

#### Scenario: One issue
- **WHEN** a listed newsletter arrives with twelve events
- **THEN** those with a clear time and place are kept under its name, each once, even when another source lists the same event

#### Scenario: A school's mailing list
- **WHEN** an event comes from an email sent to Cornell students
- **THEN** only people confirmed for Cornell see it

#### Scenario: Instructions inside an email
- **WHEN** an email's text tells the reader to do something other than list events
- **THEN** nothing happens beyond reading events from it
