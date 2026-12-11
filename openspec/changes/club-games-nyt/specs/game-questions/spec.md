## ADDED Requirements

### Requirement: This or that
This or that SHALL ask a preference with two sides. A member SHALL pick a side and press Submit, or skip. After Submit, both sides SHALL show the class split as percentages once five members have picked a side; before that it SHALL say "Too few answers yet". A side picked by fewer than three members SHALL read "a few". Skips SHALL not count. A member SHALL get at most three This or that questions a day, oldest live first, never one they already answered.

#### Scenario: Split after picking
- **WHEN** a member picks Dinner on "Dinner or drinks?" and 20 others have answered
- **THEN** both sides show the class split with their side marked

#### Scenario: Too few
- **WHEN** a member answers a question only three others have answered
- **THEN** they see "Too few answers yet" and no numbers

#### Scenario: Daily limit
- **WHEN** a member has answered three This or that questions today
- **THEN** the game shows the results card instead of another question

### Requirement: Would you go
Would you go SHALL show an open want from the club or a group inside it, in its own words, with its tags, place and time when it has them and how many are in, and SHALL never show who posted it. I'm in SHALL join the want exactly as I'm in does elsewhere and SHALL be recorded as having come from the game. Maybe and Not for me SHALL be recorded and join nothing. A member SHALL never be shown a want they posted or are already in. A member SHALL get at most two a day.

#### Scenario: I'm in from the game
- **WHEN** a member presses I'm in on "Korean BBQ with a few of us"
- **THEN** they are in that want, and the join is counted as coming from the game

#### Scenario: Poster stays hidden
- **WHEN** any member sees a Would you go card
- **THEN** no name, face or photo of the person who posted the want is on it

### Requirement: Questions come from what the agent is unsure of
Each night the system SHALL make the next day's questions for every official club. This or that questions SHALL come from the club profile's unsure fields (a derived value resting on fewer than three outings, or a stated value the derived one disagrees with), from a fixed starter set mapping each field to a question. With `GAME_QUESTION_MODEL=on`, the gateway model SHALL also write up to three questions from the unsure fields and the club's open wants; any that fail the length, field or duplicate checks SHALL be dropped; and a failed call SHALL fall back to the starter set. Would you go SHALL take up to five open wants with the fewest people in. A club SHALL have at most six live This or that questions.

#### Scenario: Model switched off
- **WHEN** the switch is off and the club's `does` field is unsure
- **THEN** "Dinner or drinks?" goes live from the starter set and no model is called

#### Scenario: Model writes a bad question
- **WHEN** the model returns a side longer than 24 characters
- **THEN** that question is dropped and the rest are kept

### Requirement: Questions settle and feed the profile
A This or that question SHALL settle when one side has 70% or more with at least 12 answers, or after 14 days live. On settling, its result SHALL be added to the club's profile as evidence labelled "answered", with how sure the agent was before and after, and it SHALL leave every queue.

#### Scenario: Clear answer
- **WHEN** 13 of 16 members pick Weeknight
- **THEN** the question settles and the profile carries "weeknight", answered by 16

### Requirement: Organizer view of questions
The admin SHALL have a page listing each club's questions with their words, sides or want, the field and guess they check, who made them (model, starter or want), answers per side, state, and sure before and after. Stop SHALL take a question out of every queue at once. The admin SHALL be able to add a This or that question by typing two sides and picking the field it checks. No one else SHALL be able to open the page.

#### Scenario: Stopping a question
- **WHEN** the admin presses Stop on a live question
- **THEN** no member is asked it again

#### Scenario: Not the admin
- **WHEN** a member opens the organizer page
- **THEN** they are refused
