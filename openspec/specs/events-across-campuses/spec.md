# events-across-campuses Specification

## Purpose
TBD - created by archiving change events-across-cornell. Update Purpose after archive.
## Requirements
### Requirement: Campuses in one family share one week of events
The system SHALL let a campus belong to a family. For a person who may use any campus in a family, the week's events API SHALL return the upcoming events of the next seven days from every campus in that family. Each event SHALL carry its own campus, shown as a school pill. A person who may use no campus SHALL get no events.

#### Scenario: A Cornell Tech student sees Ithaca events
- **WHEN** a connected person who may use Cornell Tech opens the side panel
- **THEN** the list holds events from Cornell, Cornell Tech and Weill Cornell, each with its school pill

#### Scenario: A campus with no family
- **WHEN** a person's campus has no family set
- **THEN** the list holds only that campus's events

### Requirement: Filters by school, day and tag
The side panel SHALL offer school pills (All and each campus in the family), a day choice and a tag choice, and the filters SHALL combine.

#### Scenario: Filtering to Weill on Friday
- **WHEN** a person presses the Weill pill and picks Friday
- **THEN** only Weill Cornell events on Friday are listed

### Requirement: Each event shows who would go, never anyone's number
Each event SHALL show how many people pressed Go with, up to three faces, and the name of one person the viewer has gone out with who pressed it, when there is one. It SHALL NOT show anyone's minimum.

#### Scenario: A friend is in
- **WHEN** Jason, who went to an outing with the viewer, pressed Go with on an event
- **THEN** the event shows "Jason too" beside the count, and no number Jason set

### Requirement: Calendars are added by the founder
New calendar feeds SHALL be added in admin, each to one campus. A member's "Add a calendar link" press SHALL only send the link to the founder, and SHALL add no feed by itself.

#### Scenario: A club lead sends their Luma calendar
- **WHEN** a member presses "Add a calendar link" and pastes a Luma calendar address
- **THEN** the founder is told, and no feed is created until the founder adds it

