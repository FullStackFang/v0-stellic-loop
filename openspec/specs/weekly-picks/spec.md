# weekly-picks Specification

## Purpose
TBD - created by archiving change events-across-cornell. Update Purpose after archive.
## Requirements
### Requirement: Three picks a week from a fixed score
The system SHALL rank, for each connected person, the open events of the next seven days in their campus family that they have not pressed Go with on and have not hidden. The extension SHALL show the top three.

Ranking SHALL use a fixed score from:
- the person's kept interests;
- the tags of things they checked in to in the last 90 days;
- people they have gone out with who pressed Go with;
- tags shared with wants they are in.

Ties SHALL go to more people in, then to the earlier start. No model SHALL choose picks.

#### Scenario: A runner
- **WHEN** a person keeps @running, and Sam and Priya, who went out with them, pressed Go with on Sunday's run
- **THEN** Sunday's run is among their three picks

#### Scenario: A new member
- **WHEN** a person has no interests, check-ins, outings or wants
- **THEN** their picks are the three events at their own school that the most people would go to

### Requirement: Each pick says why in one line, never a score
Each pick SHALL show one line naming the largest part of its score in words, such as "You keep @running" or "Sam and Priya are in". No score, rank or number for the person SHALL be sent or shown.

#### Scenario: Why a pick
- **WHEN** a pick's score comes mostly from two people the viewer went out with
- **THEN** its line names those two people

### Requirement: Not for me hides a pick
Pressing "Not for me" SHALL hide that event from the person's picks for good and bring in the next one. It SHALL NOT hide the event from the list.

#### Scenario: Hiding a pick
- **WHEN** a person presses "Not for me" on the AI reading group
- **THEN** it leaves their picks, the next candidate takes its place, and the AI reading group still shows in the list

### Requirement: Free/busy is checked on the laptop and never sent
When the student has connected Google Calendar in the side panel, the extension SHALL ask Google for free/busy only, and SHALL leave out picks at times the student is busy. Neither the calendar token nor the answer SHALL be sent to Loopd. Without a connection, or when Google fails, the picks SHALL be shown without the check.

#### Scenario: Busy on Thursday evening
- **WHEN** a connected student is busy Thursday 6–8 PM
- **THEN** an event Thursday at 6:30 PM is not among their picks, and Loopd's server received nothing about it

#### Scenario: Google does not answer
- **WHEN** Google's free/busy call fails
- **THEN** the picks are shown as for a student who has not connected

