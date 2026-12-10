## ADDED Requirements

### Requirement: The admin places contacts in groups
The admin SHALL be able to place any contact in any group, of any size and at any depth, as a member or a lead, and take them out. A contact SHALL be placeable without an account.

#### Scenario: Placing a classmate with no account
- **WHEN** the admin places Ann (no account) in "Thursday run" as lead
- **THEN** Ann shows on that group's roster as placed, lead

### Requirement: Placement grants nothing
Placing a contact SHALL NOT make them a member, give them access to the group, send them anything or show them anything. Membership SHALL still need the person's own yes.

#### Scenario: A placed contact signs in
- **WHEN** Ann, placed in "Thursday run", signs in for the first time
- **THEN** Ann is not a member of "Thursday run" and sees nothing of it unless it is listed or she is invited

### Requirement: One labelled roster per group
For agents and admin pages the system SHALL give each group one roster: members who joined and contacts placed by the admin, each labelled `member` or `placed`, a person appearing once.

#### Scenario: Both at once
- **WHEN** Bob joined "Thursday run" and the admin also placed him there
- **THEN** the roster lists Bob once, labelled member and placed
