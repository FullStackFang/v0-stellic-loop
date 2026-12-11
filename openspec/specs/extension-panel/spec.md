# extension-panel Specification

## Purpose
TBD - created by archiving change events-across-cornell. Update Purpose after archive.
## Requirements
### Requirement: A side panel with the week, picks and rules
The extension SHALL open a Chrome side panel from its toolbar icon. For a connected student, the panel SHALL show, in order:
1. the week across their campus family, with filters;
2. their picks;
3. events matching their rules;
4. their rules;
5. events only they can see.

Every event row SHALL offer Go with and a pill that opens the event's own page. A student who is not connected SHALL see one line about what Loopd does and a Sign in with school email pill.

#### Scenario: Opening the panel
- **WHEN** a connected Cornell Tech student presses the Loopd toolbar icon
- **THEN** the side panel opens with this week's events across Cornell, their three picks and their rules

### Requirement: Standing rules are read on the laptop and only suggest
A student SHALL be able to type a standing rule in plain words. Where Chrome's built-in model is available, it SHALL turn the rule into tags, days, a time window, a minimum number of people and whether to check the calendar, all shown as pills the student can fix before saving. Where the model is not available, the same pills SHALL be offered as a form.

Rules SHALL be kept only on the laptop. An event that matches a rule SHALL be shown above the picks, marked "Matches your rule", with Go with set to the rule's minimum. It SHALL be committed only when the student presses.

#### Scenario: A typed rule
- **WHEN** a student types "Thursday AI mixers if 3 go and I'm free"
- **THEN** the panel shows the pills @ai, Thursday, at least 3 and only if free, and saves them on Save

#### Scenario: A match is not committed by itself
- **WHEN** a Thursday @ai event appears and the student's calendar is free then
- **THEN** it shows as "Matches your rule" with Go with at 3, and the student is not in it until they press

#### Scenario: No built-in model
- **WHEN** the laptop cannot run Chrome's built-in model
- **THEN** the rule box shows the pills as a form, and picks still work

### Requirement: Rule matches are counted, never the rule
For each rule match it shows, the extension SHALL send only the event's id, and whether the student pressed Go with on it. It SHALL NOT send the rule's text or its terms.

#### Scenario: Counting would-have-accepted
- **WHEN** a rule match is shown and the student presses Go with on it
- **THEN** Loopd records one match for that event and student, marked as tapped, and nothing about the rule

### Requirement: Members-only events stay on the laptop
When a student opens a CampusGroups event page whose event Loopd does not list as open to everyone, the extension SHALL keep its title, time, room and address only on the laptop. It SHALL show it under "Only you see these" with Open on CampusGroups and Add to calendar. It SHALL send nothing about it to Loopd.

#### Scenario: A club-only meeting
- **WHEN** a logged-in student opens a members-only CampusGroups event page
- **THEN** it appears in their panel under "Only you see these", and Loopd's server received nothing about it

### Requirement: The extension sends only what it says it sends
The extension SHALL send to Loopd only:
- the address of event pages on the four sites;
- a room for an event that is open to everyone;
- Go with, Can't and Not for me presses;
- rule-match ids;
- for Maybe and Bring someone on an event Loopd lists: the people the student picks, as a tapped person or a typed first name and email, when they press Send; and I'm in and Can't presses.

It SHALL send nothing from the calendar, the rules, members-only events, other sites or other pages. A typed friend's email SHALL be sent only when the student presses to save it. The panel and the connect page SHALL say this in one line, and offer Disconnect.

#### Scenario: Browsing another site
- **WHEN** a connected student browses a page that is not an event page on the four sites
- **THEN** the extension sends nothing

#### Scenario: Typing without saving
- **WHEN** a student types a friend's email under Maybe and closes the card without pressing Send
- **THEN** the extension sent nothing about the friend

