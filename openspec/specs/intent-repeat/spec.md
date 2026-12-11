# intent-repeat Specification

## Purpose
TBD - created by archiving change conditional-intents. Update Purpose after archive.
## Requirements
### Requirement: Same time next week
The morning after a plan that was on, each person who checked in (or who was going, where the plan had no check-in) SHALL be asked once, "Same time next week?", on the card and by email when sending is on, with "I'm in again" and "Not this time". Nobody else SHALL be asked this way.

#### Scenario: After a run that happened
- **WHEN** a plan was on Tuesday at 6:00 AM and four people checked in
- **THEN** on Wednesday each of the four sees "Same time next week?" once

#### Scenario: A plan that lapsed
- **WHEN** a plan was not on when it started
- **THEN** nobody is asked about next week

### Requirement: The next plan is made once and settled like any other
The first "I'm in again" SHALL add one plan to the same want seven days after the last, with the same time, place and cost, and SHALL count as that person's "I can". Later presses SHALL answer that same plan. Everyone else in the want SHALL be asked about it as for any plan. Each person's conditions SHALL carry over unchanged, and nobody SHALL be going until their conditions hold.

#### Scenario: First yes
- **WHEN** the first of four people presses "I'm in again"
- **THEN** next Tuesday's 6:00 AM plan exists on the want with one "I can", and nobody is going yet

#### Scenario: Enough say yes
- **WHEN** three more press "I'm in again" and each said "with at least 4"
- **THEN** all four are going on next week's plan

#### Scenario: Not this time
- **WHEN** a person presses "Not this time"
- **THEN** the question goes away for them and they stay in the want

### Requirement: Meeting again is counted
A want SHALL count as met again when, after a first plan on which two or more people checked in, a later plan on it was on and two or more people checked in.

#### Scenario: Second week
- **WHEN** a want's first plan had 4 check in and next week's plan has 3 check in
- **THEN** the want counts as met again

