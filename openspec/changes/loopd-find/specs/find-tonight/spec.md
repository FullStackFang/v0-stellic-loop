## ADDED Requirements

### Requirement: Three things, tonight or tomorrow
`/find` SHALL open on at most three things for tonight in the person's city, with "Tomorrow" one press away. It SHALL NOT show anything that starts after tomorrow, has started, or is cancelled, gone or hidden. All three and the send button SHALL be visible without scrolling on a 1366 by 650 laptop window and a 390 by 664 phone window.

#### Scenario: Wednesday evening
- **WHEN** a person in New York opens `/find` at 5:40 pm on Wednesday
- **THEN** they see up to three things that start later on Wednesday, one of them chosen, and "Send to a friend"

#### Scenario: Too late for tonight
- **WHEN** nothing suitable starts later tonight
- **THEN** the page opens on "Tomorrow"

#### Scenario: Next week's event
- **WHEN** a good event is eight days away
- **THEN** it is not shown

### Requirement: Good events first, ideas fill the rest
A real event judged good SHALL be placed before an idea. Ideas SHALL fill the places left. The three SHALL be of different kinds, and work events (mixers, founder and investor events) SHALL be left out unless the person asked for them.

#### Scenario: One good event tonight
- **WHEN** only a backgammon night is good tonight
- **THEN** it is shown first, followed by two ideas of other kinds

#### Scenario: A mixer
- **WHEN** a "B2B AI Mixer" is on tonight and the person has not asked for work events
- **THEN** it is not among the three

### Requirement: What each one shows
An event SHALL show its picture when its source allows it, start time, name, place and source, and open the original page. An idea SHALL show a picture, start time, what to do, the place and what someone brings. An idea SHALL say it is an idea, and SHALL NOT name a host, a ticket or a number of people going.

#### Scenario: An idea
- **WHEN** board games is one of the three
- **THEN** it reads "8:00 pm", "Board games", "Tata Innovation Center", "Someone brings a game", and is marked as an idea

### Requirement: Ideas name only checked places
An idea SHALL be offered only at a place whose hours, and whether a group may sit there, were checked by a person within the last 90 days, and only when the place is open for at least two hours from the start. On a public holiday a place SHALL be offered only when it was checked for that day. Outdoor ideas SHALL be held to daylight unless marked for the evening.

#### Scenario: Closing soon
- **WHEN** a café closes at 8:00 pm
- **THEN** "Study together, 7:00 pm" is not offered there

#### Scenario: An old check
- **WHEN** a place was last checked 91 days ago
- **THEN** no idea names it, and admin lists it as due

#### Scenario: Christmas Day
- **WHEN** it is 25 December and a place has no check for that day
- **THEN** no idea names it

### Requirement: The person can change an idea
Before sending, a person SHALL be able to change an idea's time and place, or write their own thing to do. A place they type SHALL be shown as typed and not presented as checked.

#### Scenario: Their own idea
- **WHEN** a person writes "Dumplings at my place, 7:30"
- **THEN** it can be sent like any of the three

### Requirement: The city
Find SHALL use the city the person last chose, and offer the cities it has sources for. It SHALL NOT ask for the device's location. Times SHALL be shown in that city's time zone. A city without checked places SHALL show events only.

#### Scenario: A trip
- **WHEN** a person who lives in New York chooses Lisbon
- **THEN** they see tonight's events in Lisbon, in Lisbon time

#### Scenario: Nothing there tonight
- **WHEN** a city has nothing tonight or tomorrow
- **THEN** the page says so and offers "Write your own", and invents nothing

### Requirement: What gets people out comes up more
An idea or a kind of event that is sent and gets a yes SHALL be shown more often, and one that is shown often and never sent SHALL be shown less. The page SHALL give no reason for a choice.

#### Scenario: A dud
- **WHEN** an idea has been shown 200 times and never sent
- **THEN** it ranks below ideas that have been sent
