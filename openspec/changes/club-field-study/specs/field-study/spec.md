## ADDED Requirements

### Requirement: Consent before research rows
Members of a pilot group SHALL see the consent on the join screen ("What this group will see") with the founder-supplied text. Only members who consent SHALL appear in the export or the survey. The product SHALL work the same either way.

#### Scenario: No consent
- **WHEN** a member declines
- **THEN** they use every tool as normal and none of their rows appear in any export

### Requirement: Random assignment only behind the flag
With `RESEARCH_RANDOMIZATION` on, each new headcount SHALL be assigned "threshold" or "no threshold" and one invite version (names, count only, neither), balanced within each group. Everyone invited to one ask SHALL see the same version. With the flag off, nothing SHALL be assigned.

#### Scenario: Flag off
- **WHEN** a headcount is created with the flag unset
- **THEN** no assignment row exists and the ask shows the group's normal setting

#### Scenario: Balance
- **WHEN** a group creates 12 headcounts with the flag on
- **THEN** each invite version is assigned 4 times and each threshold arm 6 times

### Requirement: An export that names nobody
A script SHALL write the log to CSV with each person as a random id new to that export, dates coarsened to the day, and no names, emails, group names, free text or raw condition text. Both the plain answer and the parsed conditions SHALL be columns.

#### Scenario: Two exports cannot be joined
- **WHEN** the export runs twice
- **THEN** the same person has different ids in the two files

### Requirement: An optional short survey
Consenting members SHALL be offered the three UCLA-3 loneliness items when they join and six weeks later. Skipping SHALL change nothing else.

#### Scenario: Six weeks later
- **WHEN** a consenting member reaches six weeks in the group
- **THEN** they are offered the three items once
