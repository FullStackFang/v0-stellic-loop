## ADDED Requirements

### Requirement: The page opens by asking
`/find` SHALL open on a wall of real upcoming events with one question in front of it. It SHALL ask at most four questions, one at a time: what sounds good, when, what usually stops them, and what they wish were on. Each question SHALL offer ready answers and a box for the person's own words, and SHALL be skippable. The questions are about this visit; they SHALL NOT be presented as a profile to fill in.

#### Scenario: First visit
- **WHEN** a person opens `/find` for the first time
- **THEN** they see the wall and the first question, and nothing asks them to sign in

#### Scenario: Skipping
- **WHEN** a person skips a question
- **THEN** the next one is asked and the wall is unchanged

#### Scenario: Coming back
- **WHEN** a signed-in person who has answered before opens `/find`
- **THEN** they see fresh picks from their last answers, with "Start over"

### Requirement: Each answer removes what does not fit
After each answer, the events that do not fit SHALL leave the wall and the rest SHALL stay on screen without the wall being redrawn. A person who has asked for reduced motion SHALL see the same result without movement.

#### Scenario: Answering "Saturday"
- **WHEN** a person answers "Saturday" to the second question
- **THEN** only events on other days leave, and the remaining tiles are the same tiles as before

### Requirement: Any event on the wall opens
Every event on the wall SHALL open its panel at any question. Closing the panel SHALL return to the same question with the answers kept.

#### Scenario: Opening one early
- **WHEN** a person opens an event during the second question and closes it
- **THEN** they are still at the second question

### Requirement: Dates stay with names
A wall tile that shows an event's name SHALL also show its date.

#### Scenario: A small tile on a phone
- **WHEN** "Zumba" on Monday 28 December is shown by name on a phone
- **THEN** its tile reads the date and the name

### Requirement: Words are read into what, when and where
Ready answers SHALL be applied by fixed rules. A person's own words SHALL be read into what is wanted, when, where and tags from a fixed set, looking up to 60 days ahead. Words read before SHALL be answered from the kept phrase list without a model call, and that list SHALL NOT record who said them. When the reading fails, Find SHALL match the words plainly against title, place and tags.

#### Scenario: A loose request
- **WHEN** a person types "something outdoors Saturday morning"
- **THEN** what remains is outdoor events that start before noon on the coming Saturday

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
A search SHALL return only events held in Find's own store. It SHALL NOT fetch from the wider web at the time of asking.

#### Scenario: Nothing gathered matches
- **WHEN** a person searches for something no source holds
- **THEN** Find says nothing matches yet, keeps the want, and returns no invented result

### Requirement: At most three picks, on one screen
The picks SHALL be at most three events, and only those that fit well. When fewer fit, fewer SHALL be shown. All picks, with the way to change them, SHALL be visible without scrolling on a 1366 by 650 laptop window and a 390 by 664 phone window. A past, cancelled, gone or hidden event SHALL never be shown, and no event SHALL appear twice.

#### Scenario: Two good matches
- **WHEN** only two events fit well
- **THEN** two picks are shown, and no loose match fills the third place

#### Scenario: A past event
- **WHEN** an event ended an hour ago
- **THEN** it is neither on the wall nor a pick

### Requirement: Pictures first
Among events that fit equally well, one with a real photograph SHALL be picked before one without. An event without a picture SHALL still be findable, and SHALL be shown with its name and date, never with a stand-in photograph.

#### Scenario: Equal fit
- **WHEN** two events fit equally and only one has a photograph
- **THEN** the one with the photograph is picked first

### Requirement: Changing the picks
Beneath the picks the person SHALL be able to say what is not right, by a ready answer or in their own words, and the picks SHALL change in place.

#### Scenario: Later on
- **WHEN** a person presses "Later on"
- **THEN** the picks are replaced by ones on later dates that fit the same answers

### Requirement: What a pick shows
Each pick SHALL show its picture, date and time, title, place, the people line when there is one, a save button and "Open".

#### Scenario: A pick
- **WHEN** "Winter Bird Walk" is a pick
- **THEN** it shows its picture, "Sat 26 Dec", "9:00 am", "Prospect Park, Brooklyn", save and "Open"

### Requirement: The event panel
"Open" SHALL show a panel over the page with: the picture, date, title and place; who is interested; add to calendar (Google, or a file for Apple and Outlook); who runs it or lists it, with "Follow"; a link to send; save; and the event's own page. An event with no end time SHALL be given two hours in a calendar.

#### Scenario: Apple or Outlook
- **WHEN** a person presses "Apple or Outlook"
- **THEN** a calendar file for that one event downloads

### Requirement: This week for you
Find SHALL be able to choose the same kind of short selection with no answers given: events in the next seven days, by what it has learned, the person's networks, source weight and date. The weekly email uses it.

#### Scenario: No history
- **WHEN** the selection is made for a person with no history
- **THEN** it is chosen by source weight and date

### Requirement: Who sees which sources
A person SHALL see events from New York public sources, and from a school's sources only when that school is one of theirs.

#### Scenario: A Cornell-only event
- **WHEN** a person confirmed for NYU searches for a Cornell Tech student event
- **THEN** it is not in their results

### Requirement: Results give no reasons
The page SHALL NOT show why a result is ranked where it is: no score, no reason line, no "because you". The people line is the only exception.

#### Scenario: A lifted result
- **WHEN** an event ranks first because the person has added similar ones
- **THEN** its row looks like every other row
