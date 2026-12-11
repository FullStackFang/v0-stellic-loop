## MODIFIED Requirements

### Requirement: Five tools for going out
The system SHALL offer an assistant connection for the campus side with exactly eight tools: `find`, `whos_in`, `interested`, `join`, `close_loop`, `find_groups`, `want` and `my_wants`. It SHALL be separate from the team connection, which SHALL keep its tools unchanged.

#### Scenario: Listing the tools
- **WHEN** an assistant connects to the campus address and lists tools
- **THEN** it receives those eight and no others

#### Scenario: The team connection
- **WHEN** an assistant lists the team connection's tools after this change
- **THEN** they are the same as before

## ADDED Requirements

### Requirement: Saying a want needs the person's tap
`want` called by an assistant with a line, and optionally a fewest-people number and a cost limit, SHALL NOT post a want or put the person in one. It SHALL return the fields as read, the close want when there is one, and a button for the person to press ("Post" or "I'm in") with a link that performs the same step in Loopd. Only the press SHALL post or join, with the conditions shown on the button's card. The press SHALL be accepted once, for ten minutes, and only from the person it was made for. Conditions set this way SHALL be marked as set through an assistant.

#### Scenario: The assistant states a want
- **WHEN** an assistant calls `want` with "pickup basketball, if at least 6 come"
- **THEN** no want is posted, and the answer carries the fields read (fewest people 6) and the button

#### Scenario: The person presses Post
- **WHEN** the person presses Post on the card within ten minutes
- **THEN** the want is on their campus with them in it and a fewest-people number of 6

#### Scenario: A close want exists
- **WHEN** an assistant calls `want` with "jogging by the river" and "Run the island" is open with 3 in
- **THEN** the answer offers "Run the island" with an "I'm in" button, and still allows posting a new one

### Requirement: My wants
`my_wants` SHALL return the wants the person is in: each title, the person's own two conditions, and for each plan ahead its day, time, place, cost, the person's answer and where they stand (going, waiting on N more, can't, not answered). It SHALL NOT return anyone else's conditions, and SHALL name other people only as the campus tools already allow.

#### Scenario: Where I stand
- **WHEN** a person in "Run the island" with "at least 5" who answered "I can" calls `my_wants` while three could go
- **THEN** the answer lists that want, their two conditions, Tuesday's plan, and that it is on for them with 2 more

### Requirement: No tool answers a plan
No assistant tool SHALL answer "I can" or "Can't" for a person, add a plan, or change a person's conditions on a want they are already in.

#### Scenario: Looking for a way to answer
- **WHEN** an assistant lists the campus tools
- **THEN** none of them takes an answer to a plan
