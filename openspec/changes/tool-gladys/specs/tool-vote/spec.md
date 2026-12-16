## ADDED Requirements

### Requirement: Get a vote job
The shelf SHALL offer the job Get a vote, asking one per screen: the question, the options (or yes/no), who votes (everyone or chosen members), when it closes, and whether results show names or counts. It SHALL create one ask of kind `one` or `many` with chasing on.

#### Scenario: Executive vote
- **WHEN** Gladys asks "Approve the Q1 budget?", yes/no, the 5 executives, closing Friday 5pm, counts
- **THEN** a vote exists for those 5, each is reached by their chosen way, and it shows in Open now as "0 of 5"

### Requirement: A vote chases itself
For an ask with chasing on, Loopd SHALL remind each person who has not answered at the open, at the halfway point, and 24 hours before closing, through their chosen way, at most once per person per ask per day. A reminder SHALL state how many have not answered and the closing time and SHALL NOT name any member. The organizer SHALL be able to stop chasing with one pill.

#### Scenario: Halfway reminder
- **WHEN** a vote is halfway to closing and 2 of 5 executives have not voted
- **THEN** those 2 each get one reminder reading like "2 still to vote by Friday" with their own link, and the 3 who voted get nothing

#### Scenario: Once a day
- **WHEN** two reminder points fall on the same day for one person
- **THEN** that person gets one reminder that day

### Requirement: A vote is met when everyone voted or it closes
A vote SHALL be met when every chosen person has voted, or end when it closes. Results SHALL follow the reveal setting.

#### Scenario: Everyone voted early
- **WHEN** the fifth executive votes on Wednesday
- **THEN** the vote is met, chasing stops, and Home offers the next job
