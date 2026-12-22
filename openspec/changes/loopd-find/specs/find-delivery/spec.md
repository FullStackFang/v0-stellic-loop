## ADDED Requirements

### Requirement: A weekly email of the same selection
Once a week Find SHALL prepare, for each person who has asked for it, an email holding their "This week for you", new events from hosts they follow, and where their open wants stand. It SHALL hold no past or cancelled event and no event twice, and each event SHALL show title, day and time, place, source, and one button to the original page through the counted address.

#### Scenario: The email matches the page
- **WHEN** a person's email is prepared on Monday
- **THEN** its events are the ones `/find` would show them at that moment

#### Scenario: Not asked for
- **WHEN** a person has not turned the email on
- **THEN** none is prepared for them

### Requirement: Nothing is sent before approval
Each week's emails SHALL be prepared as drafts. An admin SHALL be able to read a draft, send a test to themself, and approve the week. No email SHALL be sent while its week is a draft.

#### Scenario: A draft week
- **WHEN** the weekly job has run and no admin has approved
- **THEN** no email has left

#### Scenario: Approved
- **WHEN** an admin approves the week
- **THEN** each prepared email is sent once

### Requirement: Stopping in one press
Every email SHALL carry a link that stops this kind of email in one press, and the standard one-click stop header.

#### Scenario: Stopping
- **WHEN** a person presses the stop link and confirms
- **THEN** no further weekly email is prepared for them

### Requirement: A want that reaches its number
A group of similar open wants SHALL have a number, set by an admin. When the count reaches it, Find SHALL mark the group ready in admin and email each person in it once. Find SHALL NOT create an event.

#### Scenario: Reaching the number
- **WHEN** the number for pottery workshops is 8 and an eighth person's want joins
- **THEN** the group shows "ready" in admin and the eight are each emailed once
