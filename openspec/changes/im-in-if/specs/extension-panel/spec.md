## MODIFIED Requirements

### Requirement: The extension sends only what it says it sends
The extension SHALL send to Loopd only:
- the address of event pages on the four sites;
- a room for an event that is open to everyone;
- Go with, Can't and Not for me presses;
- rule-match ids;
- for I'm in if… on an event Loopd lists: the people the student names, as a tapped person or a typed name and email, and how each invitation should read.

It SHALL send nothing from the calendar, the rules, members-only events, other sites or other pages. A typed friend's email SHALL be sent only when the student presses to save it. The panel and the connect page SHALL say this in one line, and offer Disconnect.

#### Scenario: Browsing another site
- **WHEN** a connected student browses a page that is not an event page on the four sites
- **THEN** the extension sends nothing

#### Scenario: Typing without saving
- **WHEN** a student types a friend's email in I'm in if… and closes the card without saving
- **THEN** the extension sent nothing about the friend
