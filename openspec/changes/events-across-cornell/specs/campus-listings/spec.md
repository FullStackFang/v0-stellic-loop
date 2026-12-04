## REMOVED Requirements

### Requirement: Source label without a link out
**Reason**: The founder wants people to register on the event's own page (2026-11-24), and a link back to the source helps when republishing club events.
**Migration**: Replaced by "Source label with a link out" below.

## ADDED Requirements

### Requirement: Source label with a link out
An event from a feed SHALL show a label with its source name (CampusGroups, Cornell events or Luma) and its host name, and, when the feed item has its own https page, a pill that opens that page, named for the source ("Open on CampusGroups"). A plan posted by a person SHALL show no source label.

#### Scenario: CampusGroups event
- **WHEN** a person views an event imported from a CampusGroups feed whose item has its own page
- **THEN** it shows a "CampusGroups" label, the host club's name and an "Open on CampusGroups" pill to that page

#### Scenario: Posted plan
- **WHEN** a person views a plan posted by a person
- **THEN** it shows no source label and no link out
