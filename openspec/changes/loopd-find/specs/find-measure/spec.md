## ADDED Requirements

### Requirement: A fixed set of test questions
The repo SHALL hold a fixed list of 15 search questions, and a script that runs each against Find and writes the picks (up to three) with source, date and place. The questions SHALL never be shown to members.

#### Scenario: A run
- **WHEN** the script is run
- **THEN** it writes 15 blocks, each a question and up to three picks, outside the repo

#### Scenario: Editing the set
- **WHEN** the founder replaces a question in the list
- **THEN** the next run uses the new question

### Requirement: Clicks to the original page are counted
The pill that opens an event's original page SHALL go through an address on Loopd that records the person, the event and the time, and then sends the person straight to the original page. Opens of the page SHALL NOT be counted.

#### Scenario: A click
- **WHEN** a person presses "Open" on a result
- **THEN** one click is recorded and their browser arrives at the event's own page

#### Scenario: An unknown event
- **WHEN** the address is opened for an event that does not exist
- **THEN** the not-found page is shown and nothing is recorded

### Requirement: The numbers
Admin SHALL show: the share of searches with at least one good match; the share of people who opened at least one event's original page; searches per person; the share of open wants that later found a match; and the share of people who came back in their fourth week.

#### Scenario: An empty week
- **WHEN** no one has searched
- **THEN** each number shows a dash, not zero percent
