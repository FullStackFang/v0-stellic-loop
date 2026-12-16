## ADDED Requirements

### Requirement: Asks write to the event log
Creating, answering, reminding, lapsing, closing and meeting a group ask SHALL each append one event with the ask's id, the group, the person's id where there is one, the time and the source (site, link, assistant or email). Events SHALL NOT be edited or deleted, and SHALL NOT contain free text a member typed.

#### Scenario: An answer from a link
- **WHEN** a member answers a headcount from their emailed link
- **THEN** one `ask.answered` event is appended with source `link` and no text

#### Scenario: A changed answer
- **WHEN** a member changes yes to no
- **THEN** a second `ask.answered` event is appended and the first is kept
