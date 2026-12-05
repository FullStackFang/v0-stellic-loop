## ADDED Requirements

### Requirement: Groups are found from going out together
The system SHALL find sets of 3 to 12 members in which every two have at least 3 shared events in the last 120 days, at most 3 suggestions per person, and name each from the most common host of their shared events.

#### Scenario: Four classmates
- **WHEN** Stephen, Abhi, Cara and Josh were all at four Cornell EMBA events since October
- **THEN** a suggestion "Cornell EMBA" with the four of them is made

### Requirement: Suggested, never made
A suggestion SHALL be shown only to the members in it, each seeing only the members they know, and SHALL become a group only when at least two accept; nobody SHALL be added to a group without accepting.

#### Scenario: One accepts
- **WHEN** only Stephen accepts
- **THEN** no group exists yet and nobody else is told who accepted

#### Scenario: Someone outside the set
- **WHEN** Dana is not in the suggestion
- **THEN** Dana sees nothing of it

### Requirement: Anchor to an existing group
When the host of the shared events matches an existing Loopd group that some of the members are in, the suggestion SHALL offer joining that group instead of making a new one.

#### Scenario: The group already exists
- **WHEN** a Loopd group "Cornell EMBA" exists with Stephen in it, and Abhi and Cara keep going to its events
- **THEN** Abhi and Cara are offered to join that group
