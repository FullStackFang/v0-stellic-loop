# my-groups Specification

## Purpose
TBD - created by archiving change tool-members. Update Purpose after archive.
## Requirements
### Requirement: One list of everything open across a member's groups
A signed-in member SHALL have one list of every open ask across all their groups (headcounts, votes, signatures, things to do), soonest closing first, each with its group, what is asked, and one pill to answer.

#### Scenario: Two groups
- **WHEN** a member of Ezra Ventures and the AI club opens My groups
- **THEN** they see Ezra's vote and signature ask and the AI club's headcount in one list

### Requirement: Suggest something
My groups SHALL offer "Suggest something": a member proposes a session in one of their groups with a time, an optional fewest number, and a host needed. It SHALL appear in Open now with "Needs a host" until someone offers to host.

#### Scenario: A proposed session
- **WHEN** a member proposes "Claude Code study hall, Tue 7pm, at least 4"
- **THEN** it appears in the AI club's Open now as "Needs a host"

