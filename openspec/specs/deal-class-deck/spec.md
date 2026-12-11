# deal-class-deck Specification

## Purpose
TBD - created by archiving change deal-people-from-the-class. Update Purpose after archive.
## Requirements
### Requirement: Personal links
A deal MAY name a cohort. On such a deal the organizer SHALL be able to email each contact of that cohort their own link to the deal with one press, only while invitation sending is on. Each contact SHALL get at most one such email per deal, and none if they have opted out. Opening a personal link SHALL make the phone that classmate on that deal and SHALL leave the plain deal address in the address bar. Opening alone SHALL NOT count as an answer or as proof; the first press on the page SHALL. "Not you?" SHALL forget it on that phone.

#### Scenario: Sending the links
- **WHEN** the organizer presses "Email the class their links" on Granny Annie's twice
- **THEN** each classmate who has not opted out gets one email with their link, once, and the second press says how many were sent before

#### Scenario: Opening a personal link
- **WHEN** Nat opens his link
- **THEN** the page knows him as Nat without his typing anything, and the address bar shows the plain deal address

#### Scenario: A mail scanner opens the link
- **WHEN** the link is fetched and nothing on the page is pressed
- **THEN** Nat's party is not proven and nothing is recorded as his answer

### Requirement: A typed address is never a classmate
A phone SHALL be known as a classmate only through that classmate's personal link. A typed address that belongs to a contact who was sent a personal link SHALL be refused, with "This address has its own link. Check your Cornell email." A phone known only by a typed address SHALL be shown nothing of any classmate's picks, order or prompts.

#### Scenario: Someone types Nat's address
- **WHEN** another student types nat@cornell.edu and presses I'm in
- **THEN** they are told the address has its own link, nothing is saved as Nat, and nothing on their screen suggests anyone

### Requirement: The class for a known classmate
A known classmate SHALL see, in Maybe and Bring someone, every contact of the deal's cohort and everyone else on the deal, once each, never themselves, by first name (with the last initial when two share it) and an animal face, never an address. The order SHALL be: the people they marked themselves and the organizer's marks touching them, strongest first; then people in; then people whose last answer is Maybe; then the rest A to Z. Another person's own answers about them SHALL NOT affect their order. No reason, label, level or score SHALL be shown. A visitor who is not a known classmate SHALL see the sheet as before this change.

#### Scenario: Seeded ties
- **WHEN** the organizer has marked Nat close to Lydia and friends with Sam, and Nat opens Maybe from his link
- **THEN** Lydia comes first, then Sam, then the people in, and nothing on the screen says why

#### Scenario: Someone else's private answer
- **WHEN** Priya said in the close-tie game that she is close to Nat, and nobody else marked them
- **THEN** Priya is not moved up in Nat's order

#### Scenario: A shared-link visitor
- **WHEN** a visitor with no personal link presses Maybe
- **THEN** they see only the people who answered on the deal, as before

### Requirement: Your people first
When a known classmate says I'm in or Maybe, Loopd SHALL prompt them for their people: at most three from the first group of their order, at level friends or close, who have not answered on the deal, have not opted out and have not been picked by them. After I'm in, Bring someone SHALL open on them one at a time, each with Ask and Not now; after Maybe, the deck SHALL start with them. Ask SHALL make the same pick as any pick. The prompt SHALL say only that the person is not in yet. It SHALL work both ways. Each prompt shown and its answer SHALL be logged.

#### Scenario: Nat says I'm in from his link
- **WHEN** the organizer has marked Nat and Lydia close, Lydia has not answered, and Nat says I'm in from his link
- **THEN** Bring someone opens on "Lydia isn't in yet" with Ask Lydia and Not now, and nothing says they are close

#### Scenario: The other way
- **WHEN** Lydia says Maybe from her link first and Nat has not answered
- **THEN** her deck starts with Nat

#### Scenario: Already answered
- **WHEN** Lydia has said Can't
- **THEN** Nat is not prompted for her

