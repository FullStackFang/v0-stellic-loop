# ask-conditions Specification

## Purpose
TBD - created by archiving change tool-members. Update Purpose after archive.
## Requirements
### Requirement: The plain answer first, then what it depends on
A headcount's answer screen SHALL ask "Are you coming?" with yes, maybe and no, then "Does it depend on anything?". One question SHALL be shown at a time.

#### Scenario: Plain yes
- **WHEN** a member presses yes and then "No, I'm in"
- **THEN** they are counted with no conditions

### Requirement: Conditions are parsed and confirmed
Text a member types SHALL be turned by the group's assistant into conditions (fewest people, most cost, a named member going, a time window, or other) and shown back as chips the member can change. The answer SHALL count only after the member confirms. The raw text, the parsed result and every correction SHALL be stored and SHALL NOT be shown to anyone else.

#### Scenario: Parsed and corrected
- **WHEN** a member types "if at least five come and it's under $20" and changes the parsed 5 to 4
- **THEN** their answer is yes-if with fewest 4 and most $20, and the correction is stored

### Requirement: Standing conditions prefill, never auto-answer
A member SHALL be able to save conditions to their own record. Saved conditions SHALL prefill the "Does it depend on anything?" step of every headcount and SHALL count only after the member confirms on that ask. Saved conditions SHALL NOT be shown to any group.

#### Scenario: Prefilled
- **WHEN** a member with the saved condition "at least 5, under $20" answers yes to a new headcount
- **THEN** the conditions step shows those chips ready, and the answer counts once they confirm

### Requirement: Counting drops and repeats
The count SHALL start with everyone who said yes or confirmed yes-if, remove anyone whose checked conditions fail for those remaining, and repeat until nobody drops. "Most people", "not if X comes" and "other" conditions SHALL NOT be solved and SHALL be shown to organizers as a total needing them.

#### Scenario: A chain
- **WHEN** 6 said yes-if-at-least-6 and one of them changes to no
- **THEN** the other 5 drop in turn, the count is 0, and each is told they are not counted until 6 are in

#### Scenario: Organizers see totals only
- **WHEN** an organizer opens the ask on the site or through their assistant
- **THEN** they see "3 people need at least 5" and never any member's condition text

### Requirement: Maybes lapse
A maybe SHALL become a no 24 hours before the ask closes. The member SHALL be told when answering and warned once 12 hours before.

#### Scenario: Lapse
- **WHEN** a maybe is not changed by 24 hours before closing
- **THEN** it becomes a no and an `ask.lapsed` event is logged

### Requirement: Any member can nudge the group
Any member SHALL be able to nudge an open ask: one reminder to those not answered, not saying who pressed it, at most once per person per ask per day.

#### Scenario: Second nudge the same day
- **WHEN** two members press nudge on the same ask on the same day
- **THEN** each person not answered gets one reminder that day

