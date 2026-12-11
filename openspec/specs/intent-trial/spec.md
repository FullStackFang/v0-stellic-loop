# intent-trial Specification

## Purpose
TBD - created by archiving change conditional-intents. Update Purpose after archive.
## Requirements
### Requirement: Two arms, assigned by want
When the operator has switched the trial on, each new want SHALL be put, at random with equal chance, in one of two arms that it keeps for its life: threshold, where people are going only when their conditions hold, or open, where a person is going the moment they answer "I can" and the fewest-people condition is neither asked nor applied. The cost limit SHALL apply in both arms. With the trial off, every new want SHALL be threshold. The arm SHALL NOT be shown to members.

#### Scenario: Open arm
- **WHEN** a person answers "I can" on a plan of an open-arm want
- **THEN** they are going at once, and joining that want does not ask for a fewest-people number

#### Scenario: Trial off
- **WHEN** the operator's switch is off and a want is posted
- **THEN** it is a threshold want

#### Scenario: Not shown
- **WHEN** a member opens a want
- **THEN** nothing on the page names its arm

### Requirement: The founder's counts
An admin-only page SHALL show, for each arm: wants posted; wants with a plan; plans that were on; people made going; people who checked in; wants met again; lines read, corrected and abandoned, split by whether the rules or a model read them; and acts done and refused. The page SHALL show counts only and no person's name. Wants marked as tests SHALL be left out, and an admin SHALL be able to mark a want as a test from that page.

#### Scenario: By arm
- **WHEN** an admin opens the page after six threshold wants and five open wants were posted
- **THEN** the table has those two columns with 6 and 5 on the first row

#### Scenario: Not an admin
- **WHEN** a person who is not an admin opens the page
- **THEN** they are refused

#### Scenario: A test want
- **WHEN** an admin marks a want as a test
- **THEN** it is left out of every count

