## MODIFIED Requirements

### Requirement: Organizers start on Home
After signing in, a person who is an owner or organizer of at least one group SHALL land on the Home of the group they last opened as organizer, or their first such group. A sign-in link carrying its own destination SHALL go there instead. Other people SHALL land as the after-sign-in capability says.

#### Scenario: Organizer of two groups
- **WHEN** Gladys, organizer of Ezra Ventures and a member of the AI club, signs in, having last opened Ezra Ventures' Home
- **THEN** she lands on Ezra Ventures' Home

#### Scenario: Member only
- **WHEN** a person who runs no group and is a member of one signs in
- **THEN** they land on that group's page
