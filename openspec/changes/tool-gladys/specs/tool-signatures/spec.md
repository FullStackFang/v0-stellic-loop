## ADDED Requirements

### Requirement: Collect signatures job
The shelf SHALL offer the job Collect signatures, asking one per screen: the document's name, its https link in the organizer's own signing tool, who must sign, and by when. It SHALL create one ask of kind `done` with chasing on. Loopd SHALL NOT fetch the link or do any signing.

#### Scenario: Member agreement
- **WHEN** Gladys enters "2027 member agreement", her BoldSign link, all 23 members, by Jan 31
- **THEN** each member is reached with the document name, the link and an "I've signed" pill

### Requirement: I've signed, then the organizer confirms
A member's "I've signed" SHALL mark them claimed. The organizer SHALL see claimed members and SHALL confirm or undo each one. The ask SHALL be met when every chosen person is confirmed. The bottleneck SHALL read "Waiting on N signatures" while anyone has not claimed, else "N to confirm" while anyone claimed is unconfirmed.

#### Scenario: Claimed but not confirmed
- **WHEN** 20 have pressed "I've signed" and Gladys has confirmed 15
- **THEN** the bottleneck reads "Waiting on 3 signatures"; after the last 3 claim, it reads "5 to confirm"

#### Scenario: Undo
- **WHEN** Gladys finds one member's signature missing in BoldSign and presses undo
- **THEN** that member is back to claimed-not-confirmed and is not counted as done
