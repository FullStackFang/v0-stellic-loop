## ADDED Requirements

### Requirement: "None of these" asks
"None of these" on the three SHALL open a wall of tonight's and tomorrow's events and ideas with one question in front of it. It SHALL ask at most three questions, one at a time: what sounds good, tonight or tomorrow, and what usually stops them. Each question SHALL offer ready answers and a box for the person's own words, and SHALL be skippable. The questions are about this visit; they SHALL NOT be presented as a profile to fill in.

#### Scenario: Not these
- **WHEN** a person presses "None of these"
- **THEN** they see the wall and the first question, and nothing asks them to sign in

#### Scenario: Skipping
- **WHEN** a person skips a question
- **THEN** the next one is asked and the wall is unchanged

#### Scenario: The end of the questions
- **WHEN** the last question is answered
- **THEN** the picks replace the three, with the same "Send to a friend"

### Requirement: Each answer removes what does not fit
After each answer, the events that do not fit SHALL leave the wall and the rest SHALL stay on screen without the wall being redrawn. A person who has asked for reduced motion SHALL see the same result without movement.

#### Scenario: Answering "Tomorrow"
- **WHEN** a person answers "Tomorrow" to the second question
- **THEN** only tonight's leave, and the remaining tiles are the same tiles as before

### Requirement: Any event on the wall opens
Every event on the wall SHALL open its panel at any question. Closing the panel SHALL return to the same question with the answers kept.

#### Scenario: Opening one early
- **WHEN** a person opens an event during the second question and closes it
- **THEN** they are still at the second question

### Requirement: Dates stay with names
A wall tile that shows a name SHALL also show tonight or tomorrow, and the time.

#### Scenario: A small tile on a phone
- **WHEN** "Zumba" is shown by name on a phone
- **THEN** its tile reads "Tomorrow, 9:00 am" and the name

### Requirement: Words are read into what, when and where
Ready answers SHALL be applied by fixed rules. A person's own words SHALL be read into what is wanted, when, where and tags from a fixed set, for tonight and tomorrow. Words read before SHALL be answered from the kept phrase list without a model call, and that list SHALL NOT record who said them. When the reading fails, Find SHALL match the words plainly against title, place and tags.

#### Scenario: A loose request
- **WHEN** a person types "something outdoors tomorrow morning"
- **THEN** what remains is outdoor things that start before noon tomorrow

#### Scenario: Close to a ready answer but not the same
- **WHEN** a person types "a short walk"
- **THEN** it is read as walking and short, and all-day hikes leave the wall

#### Scenario: A phrase seen before
- **WHEN** a second person types "a short walk"
- **THEN** it is read the same way with no model call

#### Scenario: The reading fails
- **WHEN** the model call fails for "film screenings"
- **THEN** events with "film" or "screening" in the title, place or tags remain

### Requirement: Only what Loopd has gathered
The questions SHALL choose only from events and ideas in Find's own store. It SHALL NOT fetch from the wider web at the time of asking.

#### Scenario: Nothing gathered matches
- **WHEN** a person searches for something no source holds
- **THEN** Find says nothing matches and offers "Write your own"

### Requirement: Who sees which sources
A person SHALL see events from their city's public sources, and from a school's sources only when that school is one of theirs.

#### Scenario: A Cornell-only event
- **WHEN** a person confirmed for NYU searches for a Cornell Tech student event
- **THEN** it is not in their results

### Requirement: Results give no reasons
The page SHALL NOT show why a result is ranked where it is: no score, no reason line, no "because you".

#### Scenario: A lifted result
- **WHEN** an event ranks first because people went to similar ones
- **THEN** its row looks like every other row
