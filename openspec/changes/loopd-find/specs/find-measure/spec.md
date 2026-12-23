## ADDED Requirements

### Requirement: Four numbers
Admin SHALL show, by week and by city: how many people sent a link; the share of links that got a yes; the share of those where at least two people were here; and the share of people who answered a link and later sent one of their own. Each SHALL be split between events and ideas.

#### Scenario: An empty week
- **WHEN** no one has sent a link
- **THEN** each number shows a dash, not zero percent

#### Scenario: A link becomes a night out
- **WHEN** Sam sends a link, Maya says she is in, and both are here
- **THEN** it counts once as sent, once as a yes and once as a night out

### Requirement: What each idea and source did
Admin SHALL show, for each idea and each source, how often it was shown, sent, got a yes and got people there. Counts SHALL name no one.

#### Scenario: Judging a source
- **WHEN** an admin opens Sources
- **THEN** each source shows its events in the next two days and how many were sent
