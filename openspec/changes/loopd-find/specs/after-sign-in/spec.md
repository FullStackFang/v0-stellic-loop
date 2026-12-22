## MODIFIED Requirements

### Requirement: Not in a group yet
A signed-in person in no group, with no pending invitation and no campus, SHALL see on `/groups` "You're not in a group yet" with four choices: start a group (to `/groups/new`), waiting for an invite (it comes by email), ask to be let in for your school (to `/find`), and the games, one row below the others.

#### Scenario: Gmail sign-up with no invite
- **WHEN** a person signs up with a Gmail address and is in no group
- **THEN** they land on `/groups` and see the four choices, start first

#### Scenario: Later invited
- **WHEN** the same person is later added to a group and signs in
- **THEN** they land on that group

#### Scenario: Asking for a school
- **WHEN** that person presses "Ask to be let in for your school"
- **THEN** they arrive on `/find` with the request open
