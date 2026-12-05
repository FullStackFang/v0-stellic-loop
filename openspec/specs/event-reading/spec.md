# event-reading Specification

## Purpose
TBD - created by archiving change events-across-cornell. Update Purpose after archive.
## Requirements
### Requirement: Each new or changed feed event is read once by a model
When the event reader is on, the system SHALL, after each hourly feed read, ask a model to read each feed event that is new or whose title or about text changed since its last reading. The reading SHALL hold:
- a kind from a closed list;
- up to three tags resolved to existing campus tags;
- whether the event is open to anyone;
- a place from the campus's own places, or none;
- a confidence for open and for place, with one reason for each.

The reading SHALL be stored with the model's name and the time.

#### Scenario: A new CampusGroups event
- **WHEN** the hourly read creates an event "Board games and cider" whose about text says "in the Straight"
- **THEN** a reading is stored with kind social, the tag games, open yes, place Willard Straight Hall, and a reason naming "the Straight"

#### Scenario: Nothing changed
- **WHEN** an event already read comes in from its feed again with the same title and about text
- **THEN** the model is not asked again

### Requirement: Sure readings show without review; unsure ones wait
A feed event whose feed is marked for review SHALL show without the founder when either of these holds:
- its reading has open yes and a place from the campus list, both with confidence at or above the show bar;
- it has a place seen on a CampusGroups page and a reading of open yes.

Otherwise it SHALL wait in admin › Events, with the model's guesses as pills the founder can fix. A place set by hand SHALL win over a place seen on a page, and a place seen on a page SHALL win over the model's guess.

#### Scenario: Sure enough
- **WHEN** an event is read with open yes at 0.93 and place Collegetown Bagels at 0.90, with the bar at 0.85
- **THEN** the event shows at Collegetown Bagels, marked as a best guess

#### Scenario: Unsure place
- **WHEN** an event is read with place Weill auditorium at 0.62
- **THEN** the event waits in admin › Events with "Weill auditorium" and the model's reason as pills

### Requirement: Rooms read from logged-in CampusGroups pages fill in places
When a connected student opens a CampusGroups event page while logged in, and that event matches a Loopd listing that is open to everyone, the extension SHALL send the location the page shows. The system SHALL match that text to the campus's places and store the first match as the place seen. Text that matches no place SHALL wait in admin › Events as "seen" text. The extension SHALL read nothing else from the page.

#### Scenario: A hidden room becomes known
- **WHEN** a logged-in student opens the CampusGroups page of an open event whose public feed hid its location, and the page shows "Bloomberg Center 091"
- **THEN** the event's place becomes Bloomberg Center for everyone, without the founder

#### Scenario: A place set by hand is kept
- **WHEN** a student's page shows a room for an event whose place the founder set by hand
- **THEN** the founder's place is kept

### Requirement: Events not open to everyone stay hidden
An event whose title says it is for members, officers or a board SHALL be read as not open before any model is asked. An event read as not open SHALL stay hidden from Loopd's lists until the founder shows it.

#### Scenario: A members-only meeting
- **WHEN** a feed item is titled "Members-only planning meeting"
- **THEN** it is read as not open, no model is asked, and it is not listed

### Requirement: The app works the same with the reader off
With the reader switch off, when the model fails or times out, or before the migration runs, feed events SHALL wait for review exactly as before, and nothing SHALL be charged.

#### Scenario: The model times out
- **WHEN** the model does not answer within its time limit for an event
- **THEN** the event waits for review with no reading, and the next hourly read tries again

