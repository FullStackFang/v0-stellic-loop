## ADDED Requirements

### Requirement: Each event is read once on arrival
When an event arrives, or its title or description changes, Find SHALL read it and store up to three tags, whether it is a work event, whether it needs registration, and one judgement: good, weak, or not an event. The judgement SHALL rest on four checks: it is a real thing a person can turn up to, it is open to the public or to the source's audience, its time is clear, and its place is clear. Only the title, place and shortened description SHALL be sent to the model.

#### Scenario: A real event
- **WHEN** "Winter Bird Walk, Saturday 9:00, Prospect Park Boathouse" arrives
- **THEN** it is judged good and tagged with words such as birdwatching, outdoors and walk

#### Scenario: A closure notice
- **WHEN** "Lawn closed for reseeding" arrives
- **THEN** it is judged not an event

#### Scenario: Unchanged text is not read again
- **WHEN** a later read brings the same title and description
- **THEN** no new reading is made

### Requirement: Tags are free and merged
Tags SHALL be free words, not a fixed list. Words the same-word table treats as one SHALL count as one tag.

#### Scenario: Two words, one tag
- **WHEN** one event is tagged "run club" and another "running"
- **THEN** a search for running finds both

### Requirement: Reading without the model
When the model is switched off or fails, Find SHALL tag the event by word rules, and SHALL judge it weak unless its title, time and place are all present, in which case good.

#### Scenario: The model call fails
- **WHEN** the model call times out for an event with a title, a time and a place
- **THEN** the event is stored with rule-made tags and judged good, and the reading records that rules made it

### Requirement: Weak events stay out of the short lists
An event judged weak SHALL NOT appear among the three or on the wall. An event judged not an event SHALL NOT appear anywhere outside admin.

#### Scenario: A vague listing
- **WHEN** an event with no place is judged weak
- **THEN** it is on neither the wall nor among the three

### Requirement: The founder's hand controls
An admin SHALL be able to hide an event, star an event, correct an event's tags or judgement, and turn a source's weight up or down. A hand correction SHALL survive later reads. A starred event SHALL come first among results it matches.

#### Scenario: A correction sticks
- **WHEN** an admin changes an event's judgement to good and the event's text later changes
- **THEN** the judgement is still good

#### Scenario: Hiding
- **WHEN** an admin hides an event
- **THEN** it appears in no list or search

#### Scenario: Turning a source down
- **WHEN** an admin lowers a source's weight
- **THEN** its events rank below equally fitting events from other sources

### Requirement: Long-running things
An event that runs longer than seven days SHALL be treated as a place to go, not an event: it SHALL be offered at most once a week to the same person, and only while it is open that evening.

#### Scenario: An exhibition
- **WHEN** an exhibition runs for three months and was one of a person's three on Monday
- **THEN** it is not among their three again that week
