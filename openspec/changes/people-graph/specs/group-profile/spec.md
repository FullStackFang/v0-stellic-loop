## ADDED Requirements

### Requirement: Every group has a profile with fixed fields
Each group SHALL have a profile with these fields: job to be done, what they do, cadence, usual size, usual days and times, usual places, budget per person, how they decide, threshold, leads and health. Each value SHALL say whether it is stated or derived.

#### Scenario: A new group
- **WHEN** a group has no outings and nothing typed
- **THEN** its profile has every field, each empty, none invented

### Requirement: The admin types stated fields
The admin SHALL be able to type job (one line, ≤160), what they do (≤8 words), cadence (weekly, biweekly, monthly, termly, ad hoc), usual size, usual days and times, budget, how they decide (lead picks, poll, first to N, whoever shows) and threshold. Values outside these shapes SHALL be refused.

#### Scenario: A bad cadence
- **WHEN** the admin saves cadence "sometimes"
- **THEN** nothing is saved and the page says which field was refused

### Requirement: Derived fields come from what happened, with a floor
The system SHALL work out cadence, usual size, usual days and times, places, budget, threshold, leads and health from the group's own wants, plans and outings, recompute them nightly, and give each the count it rests on. A derived field SHALL be empty below its floor (cadence and days need 3 outings that happened; size needs 3 with check-ins).

#### Scenario: Weekly in fact
- **WHEN** a group's last 5 plans went on 6, 7, 7, 8 days apart on Thursdays near 7pm
- **THEN** derived cadence is weekly, usual time is Thursday 19:00, resting on 5 outings

#### Scenario: Too little to say
- **WHEN** a group has had 2 outings
- **THEN** derived cadence and days are empty

### Requirement: Stated and derived are both returned
When a field has a stated and a derived value, both SHALL be returned, the stated one marked as the one to use.

#### Scenario: They disagree
- **WHEN** stated cadence is weekly and derived cadence is monthly
- **THEN** the profile returns both, stated first
