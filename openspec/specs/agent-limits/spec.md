# agent-limits Specification

## Purpose
TBD - created by archiving change conditional-intents. Update Purpose after archive.
## Requirements
### Requirement: Every automatic act is checked against the person's limits
Before the system does anything for a person on a want without that person pressing a button at that moment (making them going, telling them a plan is on, asking them about a plan, asking them again next week, offering a freed spot), it SHALL check the act against that person's limits: that they are in the want, their answer to the plan, their cost limit and their fewest-people number, as the act requires. An act that fails the check SHALL NOT be done.

#### Scenario: Confirming inside the limits
- **WHEN** a person said "with at least 3" and "up to $10", answered "I can", and the plan is free with three able to go
- **THEN** the system makes them going

#### Scenario: Refusing outside the limits
- **WHEN** code asks to make a person going on a $25 plan and their limit is $20
- **THEN** the person is not made going

#### Scenario: Someone who left
- **WHEN** a person has left a want
- **THEN** no act is done for them on that want

### Requirement: Every act is on a record
Each act checked SHALL be written to a log with the person, the want, the plan, the kind of act, the limits it was checked against, whether it was done or refused, the reason when refused, and the time. A log row SHALL NOT be changed or removed by any screen.

#### Scenario: A done act
- **WHEN** the system makes a person going
- **THEN** the log has a row for that confirm, marked done, with their two conditions as they were at that moment

#### Scenario: A refused act
- **WHEN** an act fails the check
- **THEN** the log has a row marked refused with the reason

### Requirement: A person sees what was done for them
On a want's page, a person in it SHALL see their own log for that want in plain words with the time, newest first. Nobody SHALL see another person's log except an admin, as counts.

#### Scenario: Reading your own log
- **WHEN** a person opens a want they are going on
- **THEN** they see lines such as "Put you as going on Tuesday 6:00 AM: 5 could go, you said at least 5" with when it happened

#### Scenario: Someone else's log
- **WHEN** a person opens a want
- **THEN** nothing on the page shows what the system did for anyone else

