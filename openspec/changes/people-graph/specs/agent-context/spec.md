## ADDED Requirements

### Requirement: One read for a person
The system SHALL give server-side agents one read for a contact holding: their directory fields and pull; their groups (joined and placed, with role); their 15 strongest ties (stated and observed); their interests when linked; their last 10 outings or events; and their open conditions. Every fact SHALL carry its source (stated, observed, derived or member).

#### Scenario: A classmate with an account
- **WHEN** an agent reads Ann, linked, placed in two groups, with three stated ties and one outing
- **THEN** it gets all of these in one answer, each labelled

### Requirement: One read for a group
The system SHALL give server-side agents one read for a group holding: its profile (stated and derived); its labelled roster; how tied its people are to each other and its strongest pairs; its last 10 plans with when, where, cost, how many and whether they went on; and its parent and sub-groups.

#### Scenario: A group read
- **WHEN** an agent reads "Thursday run"
- **THEN** it gets the profile, roster, ties inside the group and recent plans in one answer

### Requirement: Reads are bounded
Each read SHALL cap every list (ties 15, plans 10, outings 10, roster 200) so it fits in one prompt.

#### Scenario: A big group
- **WHEN** a group has 400 people on its roster
- **THEN** the read returns 200 and says it is cut short

### Requirement: Open conditions in one shape
The system SHALL list each person's open conditions on a plan as `at least N people`, `needs a named person` or `at most a price`, with where each came from (Go with N, deal, pact). The list SHALL only read; it SHALL NOT change how any condition settles.

#### Scenario: Go with 4 under $20
- **WHEN** Ann holds Go with 4 with a $20 cap on a want's plan
- **THEN** the list has two rows for Ann on that plan: at least 4, at most 2000 cents, source go_with

### Requirement: Only the server and the admin read context
Person and group reads SHALL be callable only from server jobs and admin pages, never from a member page or a member assistant tool.

#### Scenario: A member page
- **WHEN** a member page is rendered
- **THEN** it does not call either read
