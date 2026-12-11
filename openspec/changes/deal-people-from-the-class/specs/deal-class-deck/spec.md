## ADDED Requirements

### Requirement: A deal offers its class
A deal MAY name a cohort. On a deal with a cohort, Maybe and Bring someone SHALL offer, besides the people who answered on the deal, every contact of that cohort in the people graph, by first name (their preferred name, else the first word of their name) and an animal face, never an address. A person SHALL appear once, whether or not they have answered. The person looking SHALL NOT be offered themselves.

#### Scenario: A classmate who has not answered
- **WHEN** Lina is in the class directory for the deal's cohort and has not opened the deal
- **THEN** Maybe offers "Lina" with an animal face, and nothing about her address

#### Scenario: A deal without a cohort
- **WHEN** a deal names no cohort
- **THEN** its sheet offers only the people who answered on it, as before

### Requirement: The plain order
A visitor who is not identified by a personal link SHALL see the people in one order that does not depend on who is looking: people in, by when they came; then people whose last answer is Maybe; then the rest of the class A to Z by the name shown. The sheet SHALL show one person at a time from the top, and the dots SHALL search the whole list by name.

#### Scenario: Two visitors on shared links
- **WHEN** Maya and Dev each open the deal from the class chat at the same moment and press Maybe
- **THEN** both see the same people in the same order

#### Scenario: Searching
- **WHEN** a visitor presses the dots and types "Pri"
- **THEN** every Priya in the class is offered, wherever she falls in the order, each with her last initial

### Requirement: Personal links
The organizer SHALL be able to email each contact of a deal's cohort their own link to the deal, with one press, only while invitation sending is on. Each contact SHALL get at most one such email per deal, and none if they have opted out. Opening a personal link SHALL make the phone that person on that deal, with their address counted as proven, and SHALL remove the token from the address bar.

#### Scenario: Sending the links
- **WHEN** the organizer presses "Email the class their links" on Granny Annie's twice
- **THEN** each classmate who has not opted out gets one email with their link, once

#### Scenario: Opening a personal link
- **WHEN** Sam opens his link
- **THEN** the page knows him as Sam without his typing anything, and the address bar shows the plain deal address

### Requirement: The personal order
A person identified by a personal link SHALL see first the people they have a tie to in the tie graph, strongest first; then people placed in a group with them; then the plain order. The sheet SHALL show no reason, label, level or score for the order.

#### Scenario: Seeded ties
- **WHEN** the organizer has marked Sam close to Priya and friends with Dev, and Sam opens Maybe from his personal link
- **THEN** Priya comes first, then Dev, then Sam's group, then the rest, and nothing on the screen says why

#### Scenario: The plain link on the same phone later
- **WHEN** Sam later opens the plain deal link on the same phone
- **THEN** he still sees his personal order, because the phone knows him

### Requirement: What was shown is logged
Each time the sheet opens, Loopd SHALL record which order was shown (plain or personal), the first twenty people in it, and who saw it (the party, or the phone when there is none yet). Every skip, pick, unpick and Done SHALL be recorded with its time and the person's position in the list. Nothing recorded SHALL be changed or removed.

#### Scenario: A skip
- **WHEN** Maya skips Dev, the third card, and picks Priya, the fourth
- **THEN** the log holds the order Maya was shown, a skip of Dev at 3 and a pick of Priya at 4, in order
