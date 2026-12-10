## ADDED Requirements

### Requirement: The admin states ties between contacts
The admin SHALL be able to mark any two contacts as Know, Friends or Close, or take the tie away. A tie SHALL be one per pair whichever side it was set from, and nobody SHALL be tied to themselves.

#### Scenario: Set from either side
- **WHEN** the admin marks Ann–Bob as Friends from Bob's card, then as Close from Ann's card
- **THEN** there is one tie, Close, shown on both cards

### Requirement: Stated and observed ties read together
The system SHALL offer one view of ties between contacts carrying the stated strength (if any), the number of events gone to together and its weight (if any, from `campus_tie` through linked accounts), and the last time either changed.

#### Scenario: Both kinds
- **WHEN** the admin marked Ann–Bob Close and their accounts went to 4 events together
- **THEN** the view has one row for Ann–Bob with stated 3 and observed events 4

#### Scenario: Nightly rebuild keeps stated ties
- **WHEN** the nightly job rebuilds observed ties
- **THEN** every stated tie is unchanged

### Requirement: Stated ties stay private
Stated ties, pull and notes SHALL be read only by admin pages and server-side jobs. No member page, email or member assistant tool SHALL show or hint at them.

#### Scenario: A member assistant asks
- **WHEN** a member's assistant calls any team or campus tool
- **THEN** the answer holds no stated tie, pull or note
