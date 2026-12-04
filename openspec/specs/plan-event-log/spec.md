# plan-event-log Specification

## Purpose
TBD - created by archiving change plan-event-log. Update Purpose after archive.
## Requirements
### Requirement: Every step on a want's plan is logged once and never changed
The system SHALL write one row to the plan step log for each step a person takes, or the rule takes for them, on a plan of a want: joined, left, terms, can, cant, stay, going, dropped, again_yes, again_no and checked_in. The application SHALL never update or delete a row of the log.

#### Scenario: A change of mind keeps both answers
- **WHEN** a person in a want answers "I can" on a plan, then "Can't", then "I can" again
- **THEN** the log holds three rows for that person and plan, of kinds can, cant and can, in that order, each with its own time

#### Scenario: Pressing Stay is logged
- **WHEN** a person presses Stay on a plan after the count fell under their number
- **THEN** the log holds a stay row for that person and plan

### Requirement: Going and dropping are logged whatever caused them
The system SHALL log a going row whenever a person is added to the outing of a plan on a want, and a dropped row whenever they are removed from it, whether by their answer, by leaving the want, by leaving the outing or by moving to another outing.

#### Scenario: The rule puts someone as going
- **WHEN** a plan's settling puts a person as going because their terms now hold
- **THEN** the log holds a going row for them with `by` set to rule

#### Scenario: Can't while going drops the person
- **WHEN** a person who is going answers "Can't"
- **THEN** the log holds a cant row followed by a dropped row for that person and plan

#### Scenario: Leaving the want drops them from every plan ahead
- **WHEN** a person going on two plans ahead leaves the want
- **THEN** the log holds a left row and a dropped row for each of the two plans

### Requirement: Each step records the group as it was just before it
Each row SHALL carry, as of just before the step: how many people had answered "I can" on the plan, how many were going, how many were in the want, the person's own minimum and maximum, and the person's answer so far.

#### Scenario: Answering into a group of three
- **WHEN** a person answers "I can" on a plan where three others said "I can", two are going and five are in the want
- **THEN** their can row records can_count 3, going_count 2, in_want 5 and their answer so far as none

### Requirement: Want-level steps are logged against each plan ahead
A step on the want itself (joined, left, terms) SHALL write one row per plan ahead on that want, each with that plan's snapshot, and one row without a plan when there is no plan ahead.

#### Scenario: Changing terms with no plan ahead
- **WHEN** a person changes their minimum on a want with no plan ahead
- **THEN** the log holds one terms row for them with no plan and their old minimum in the snapshot

### Requirement: The log stays private and never shows a person
The log SHALL be readable only by server code, SHALL be shown on no page, and SHALL never be used to show a score or ranking of a person. Deleting a person or a want SHALL delete their rows.

#### Scenario: No page reads the log
- **WHEN** any campus, want or group page is rendered
- **THEN** nothing from the plan step log is read or shown

### Requirement: The app works the same before the log exists
Until the migration that creates the log is run, every action SHALL behave exactly as before and write nothing.

#### Scenario: Answering before the migration
- **WHEN** a person answers "I can" while the log table does not exist
- **THEN** the answer is saved and settled as before, with no error

