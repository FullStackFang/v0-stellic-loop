## ADDED Requirements

### Requirement: Guests are kept as codes
The server SHALL key each guest hash it receives with a secret held only on the server before keeping it, and SHALL NOT store or log the hash it received. A code on the refusal list SHALL never be kept.

#### Scenario: A guest list arrives
- **WHEN** the extension sends forty guest hashes for an event
- **THEN** the server keeps forty codes linked to the event and no received hash appears in any table or log

#### Scenario: Someone removed themselves
- **WHEN** a hash arrives whose code is on the refusal list
- **THEN** it is dropped

### Requirement: Ties from going out together
The system SHALL keep a tie between any two of people and codes who were at the same event, weighted so that a smaller event counts more than a larger one, both checked in counts double, and older events count less (half every 180 days).

#### Scenario: A dinner outweighs a party
- **WHEN** Ana and Dev were at one dinner of 8, and Ana and Eli at one party of 300
- **THEN** Ana's tie with Dev weighs more than her tie with Eli

#### Scenario: Recent outweighs old
- **WHEN** two otherwise equal shared events were a week ago and a year ago
- **THEN** the recent one adds more weight

### Requirement: A code joins its person
When a connected person's own hash for a service arrives, the system SHALL make every tie of that code a tie of the person, once; a second account sending the same hash SHALL be refused.

#### Scenario: Abhi joins
- **WHEN** Abhi was a code at six events with Stephen and then connects and visits Luma
- **THEN** Abhi's ties with Stephen carry those six events

#### Scenario: Someone else's profile
- **WHEN** a code already joined to Abhi arrives from another account
- **THEN** it is refused and logged, and Abhi's ties are unchanged

### Requirement: Who you know draws on ties
"Who you know" SHALL include members whose tie with the person is above the set bar, described as "Went to things with you", after a shared group and outings checked in together. Ties with codes SHALL never be shown to anyone.

#### Scenario: Gone to three things together
- **WHEN** Ana and Dev, both members, were at three small events together on Luma
- **THEN** Dev's face appears on events Ana sees, as someone she knows

#### Scenario: A code is never shown
- **WHEN** Ana has strong ties with a code of someone who never joined
- **THEN** nothing on any screen stands for that code

### Requirement: Behaviour is read in aggregate only
Status changes, check-ins and ties SHALL be read only in aggregate (per event, group or campus) for anything shown, and no figure about one person SHALL be shown to anyone, organizers included.

#### Scenario: Organizer view
- **WHEN** an organizer looks at their event
- **THEN** they see the expected headcount and no person's show-up record
