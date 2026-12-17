# organizer-hub Specification

## Purpose
TBD - created by archiving change organizer-hub. Update Purpose after archive.
## Requirements
### Requirement: Organizers start on Home
After signing in, a person who is an owner or organizer of at least one group SHALL land on the Home of the group they last opened as organizer, or their first such group. A sign-in link carrying its own destination SHALL go there instead. Other people SHALL land as the after-sign-in capability says.

#### Scenario: Organizer of two groups
- **WHEN** Gladys, organizer of Ezra Ventures and a member of the AI club, signs in, having last opened Ezra Ventures' Home
- **THEN** she lands on Ezra Ventures' Home

#### Scenario: Member only
- **WHEN** a person who runs no group and is a member of one signs in
- **THEN** they land on that group's page

### Requirement: Open now lists every open ask with one bottleneck
Home SHALL show, first, every open ask of the group, soonest closing first, each with its title, progress, closing time, one bottleneck line and one pill that opens it. The bottleneck SHALL be the first of: "Needs a host" when a host is required and none offered; "N short of T" when a threshold T is set and not reached; "N maybes lapse tomorrow" when maybes lapse within 24 hours; "Waiting on N people" when anyone has not answered; else "Ready". The bottleneck and progress SHALL show counts only and SHALL NOT name a member.

#### Scenario: Short of a threshold
- **WHEN** a headcount needs 8 and 6 have said yes, 3 have not answered
- **THEN** its row shows "6 of 8" and "2 short of 8"

#### Scenario: Everyone answered, threshold met
- **WHEN** every invited member has answered and the threshold is reached
- **THEN** the row shows "Ready"

#### Scenario: No open asks
- **WHEN** the group has no open ask
- **THEN** Open now shows one line inviting the organizer to start their key tool, with its pill

### Requirement: Jobs start asks through a guided flow
The shelf SHALL show a row of jobs above the connector tiles. Each job SHALL ask the organizer three to five plain questions, one per screen, then show the finished ask with one Create pill. Every job SHALL create exactly one ask, which SHALL appear in Open now. This change SHALL provide the job Get a headcount: what, when it closes, who (everyone or chosen members), and an optional fewest number.

#### Scenario: Get a headcount
- **WHEN** an organizer answers "AI club build night", "closes Thursday 6pm", "everyone", "at least 8" and presses Create
- **THEN** an ask exists with those settings, members are reached by their chosen way, and it appears in Open now with "0 of 8"

### Requirement: One key tool pinned on Home
The setup step Tools SHALL ask "What is your biggest headache?" with a fixed list. The answer SHALL pin one job large on Home, changeable with one pill. A headache whose job is not yet built SHALL pin Get a headcount.

#### Scenario: Votes headache before votes exist
- **WHEN** an organizer picks "Getting votes in" before Get a vote is built
- **THEN** Get a headcount is pinned

### Requirement: A next job after an ask ends
When an ask is met or closes, Home SHALL offer one next job in one line with one pill, for one day.

#### Scenario: Headcount met
- **WHEN** a headcount reaches its number
- **THEN** Home offers "Check people in at the door" for that event

### Requirement: Quiet without the new columns
When the migration has not run, Home SHALL show as it did before this change, with no error.

#### Scenario: Before the migration
- **WHEN** the threshold column is absent
- **THEN** Home renders its earlier sections and no Open now

