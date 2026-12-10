## ADDED Requirements

### Requirement: Conditions are kept as said, as parsed and as corrected
For every condition a person states, the system SHALL keep their own words, the parsed terms (people count, named person, price, time), which parser made them, when they were shown back, and the person's answer (confirmed, corrected or dropped) with the corrected terms. No version SHALL overwrite another.

#### Scenario: A correction
- **WHEN** Ann says "if five go and it's under 20" and the agent shows at least 5, at most $200, and Ann corrects the price to $20
- **THEN** the record holds her words, the parse with 20000 cents, the answer corrected, and the corrected terms with 2000 cents

### Requirement: One registry of random arms, drawn within each club
The system SHALL draw an experiment arm for a unit (a plan or an invitation) once, store it with its stratum (the group), and return the same arm on every later call. It SHALL NOT draw any arm while research is switched off.

#### Scenario: Drawn once
- **WHEN** a plan of "Thursday run" is assigned in `threshold-v1` and asked again later
- **THEN** both calls return the same arm and the stored stratum is "Thursday run"

#### Scenario: Switched off
- **WHEN** research is off and a new plan asks for an arm
- **THEN** no arm is drawn and the plan runs as it does today

### Requirement: Forecasts are frozen before the event
For each plan starting within 24 hours, the system SHALL write once a forecast from the plain RSVP count and once from the count whose conditions hold, with the inputs, before the start. A forecast row SHALL never be changed afterwards.

#### Scenario: Two forecasts
- **WHEN** a plan starting tomorrow at 7pm has 12 "I can" answers and 8 people whose conditions hold
- **THEN** two forecasts exist for it, rsvp 12 and conditions 8, made before 7pm tomorrow

### Requirement: Check-ins read as one list, including the deal page
The system SHALL read every check-in (outings, events seen elsewhere, deal page) as one list of plan, contact, time and how (QR, tap, self). The deal page SHALL accept a check-in by QR at the door or by the organizer's tap.

#### Scenario: Deal page at the door
- **WHEN** a pledger scans the door QR at Granny Annie's
- **THEN** the list has a row for that contact on `deal:granny-annies` with how = qr

### Requirement: Group outcomes match the application's measures
Each group's profile SHALL report, over the last 120 days with the count each rests on: formation rate (plans on ÷ plans made, lapsed included), attendance per interested person (check-ins ÷ everyone who showed interest, formed or not), and second-meeting rate (first meetings followed within 30 days by another with at least half the same people).

#### Scenario: A plan that never formed counts
- **WHEN** a group made 4 plans, 3 went on and 1 lapsed with 6 interested
- **THEN** formation rate is 3 of 4 and the 6 are in the attendance denominator

### Requirement: One research export without names
The admin SHALL be able to download one CSV with a row per contact × plan: group, arms, RSVP answer, conditions (words, parsed, corrected), whether each held, whether the plan formed, forecasts, showed, came back. Contacts SHALL appear by id only, never by name or email.

#### Scenario: Export
- **WHEN** the admin downloads the research export
- **THEN** no cell holds a name or an email address
