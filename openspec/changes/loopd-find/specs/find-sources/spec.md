## ADDED Requirements

### Requirement: Sources are added by the founder
Find SHALL read only the sources an admin has added. Each source SHALL have a name, a kind (calendar file, Parks file, events plugin, Cornell calendar system, Luma calendar), an address, who it is for (New York public, or one school), a tier (city, institution, organization), a home borough, and an on or off state. Find SHALL NOT read event pages in bulk, anything behind a sign-in, or a platform's whole catalogue.

#### Scenario: Adding a source
- **WHEN** an admin adds "LES Ecology Center" as an events-plugin source for New York public and presses "Read now"
- **THEN** its upcoming events are stored, and the source shows the time of the read, "ok" and the number of events

#### Scenario: A source that is off
- **WHEN** a source is switched off
- **THEN** it is not read, and its events no longer appear in any list or search

### Requirement: Reading a source
Each source that is on SHALL be read once a day by a scheduled job, with a user agent that names Loopd and gives a contact address. A source MAY be read on demand by an admin. When a read fails, Find SHALL record the error on the source, keep the events it already holds, and not try again until the next day.

#### Scenario: A read fails
- **WHEN** a source's address returns an error
- **THEN** the source shows the error and the time, and its earlier events are still listed

#### Scenario: A source's stated gap is respected
- **WHEN** a source declares that it should be read no more than every 12 hours
- **THEN** Find does not read it more often than that, including by "Read now"

### Requirement: What is kept for each event
For each event Find SHALL keep: title, start, end, whether it is all day, place name, address, coordinates when the source gives them, a description cut to a short length, a link to the original page, the address of its picture and the name of its host when the source gives them, the source and the source's own id, when it was first and last seen, and whether it is cancelled. Times SHALL be stored in UTC and shown in New York time.

#### Scenario: An event with no time zone
- **WHEN** the Parks file gives "7:30 am" with no zone
- **THEN** the event is stored as 7:30 in New York

#### Scenario: A source that stamps local times as UTC
- **WHEN** a source is marked as doing so and gives 10:00 UTC for a Saturday shift
- **THEN** the event is shown at 10:00 in New York

#### Scenario: A changed event
- **WHEN** a later read gives the same event with a new start time
- **THEN** the stored event has the new start and the same first-seen time

### Requirement: Cancelled and vanished events
An event SHALL be marked cancelled when its source says so, or when its title begins with "CANCELED" or "CANCELLED". An event that disappears from its source before its start SHALL be marked gone. Neither SHALL appear in any list or search.

#### Scenario: Cancelled in the title
- **WHEN** a Parks event arrives titled "CANCELED: Winter Bird Walk"
- **THEN** it is stored as cancelled and does not appear in a search for bird walks

#### Scenario: Gone from the feed
- **WHEN** an event due on Saturday is missing from Thursday's read
- **THEN** it is marked gone and is not shown

### Requirement: Repeating events
A repeating event in a calendar file SHALL be stored as one event per date, for dates up to 60 days ahead.

#### Scenario: A weekly event
- **WHEN** a calendar file holds one entry that repeats every Tuesday
- **THEN** Find holds one event for each Tuesday in the next 60 days and none beyond

### Requirement: The same event from two sources
Within a source, the source's own id SHALL identify an event. Across sources, two events SHALL be treated as one when their titles match after normalising, their starts are within 15 minutes, and their places match. The one event SHALL keep the link and name of each source.

#### Scenario: Same event in two feeds
- **WHEN** Prospect Park and NYC Parks both list "Winter Bird Walk" at 9:00 on the same day at the same place
- **THEN** a search returns it once, and the event holds both sources

#### Scenario: Same title, different day
- **WHEN** two sources list "Winter Bird Walk" on different days
- **THEN** they are two events

### Requirement: Borough and neighbourhood
An event with coordinates SHALL be given its borough and neighbourhood from the city's published neighbourhood map. An event without coordinates SHALL take its source's home borough and no neighbourhood. An event whose location is hidden by its source SHALL show "Location on the event page".

#### Scenario: Coordinates only
- **WHEN** an event's place text is "Margaret Corbin Circle" and its coordinates fall in Washington Heights
- **THEN** the event is in Manhattan, Washington Heights

#### Scenario: No location from the feed
- **WHEN** a Green-Wood event has no place and no coordinates
- **THEN** the event is in Brooklyn with no neighbourhood

#### Scenario: Hidden location
- **WHEN** a source gives "Sign in to download the location"
- **THEN** the result shows "Location on the event page"

### Requirement: A source's terms are recorded before it is read
A source whose site restricts automated reading of its feed SHALL be added switched off, with a note of what was found, and SHALL be switched on only by an admin.

#### Scenario: NYC Parks
- **WHEN** NYC Parks is added
- **THEN** it is off, its note says the robots file disallows the folder and the developer terms are to be read, and no read happens until an admin turns it on
