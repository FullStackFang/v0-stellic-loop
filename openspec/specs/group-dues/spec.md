# group-dues Specification

## Purpose
TBD - created by archiving change group-dues. Update Purpose after archive.
## Requirements
### Requirement: An owner or organizer sets dues
An owner or organizer SHALL be able to set a group's dues: an amount from $1 to $500, what it covers (a term, a year, or once), and a name for the round. A group SHALL have no dues until this is done. Members, followers and assistants SHALL NOT be able to set or change dues.

#### Scenario: Setting dues
- **WHEN** an organizer sets $10 a term for "Spring 2027"
- **THEN** the group's Money page shows $10 for Spring 2027 to every member

#### Scenario: A member tries
- **WHEN** a member submits dues for the group
- **THEN** it is refused and nothing changes

#### Scenario: Out of range
- **WHEN** an organizer sets $0.50 or $600
- **THEN** it is refused

### Requirement: The amount holds for a round
Once any member has paid or said they paid in a round, the amount of that round SHALL NOT be changed. An owner or organizer SHALL be able to end the round and start another, which starts an empty list and keeps the old one.

#### Scenario: Changing after a payment
- **WHEN** one member has paid $10 and the organizer changes the amount to $15
- **THEN** it is refused, with the way to start a new round

#### Scenario: A new round
- **WHEN** the organizer starts "Fall 2027"
- **THEN** nobody is marked paid for Fall 2027, and Spring 2027's payments are kept

### Requirement: The group chooses its ways to be paid
An owner or organizer SHALL be able to switch on Venmo (with the group's Venmo handle), and Zelle or cash. A member SHALL be offered only the ways that are on. With none on, the Money page SHALL say how much is owed and that the group has not said how to pay yet.

#### Scenario: Venmo only
- **WHEN** a group has only Venmo on
- **THEN** a member sees one way to pay, Venmo

#### Scenario: A bad handle
- **WHEN** an organizer saves a Venmo handle with a space or a slash in it
- **THEN** it is refused

### Requirement: Paying with Venmo
The Venmo pill SHALL open Venmo addressed to the group's handle with the dues amount and a note naming the group and the round. Loopd SHALL then ask the member whether they sent it. "I sent it" SHALL record the payment as said, not as paid.

#### Scenario: The link
- **WHEN** a member of the 6am Crew presses Venmo for $10 dues
- **THEN** the address opened names the group's handle, the amount 10.00 and a note with "6am Crew" and the round

#### Scenario: I sent it
- **WHEN** the member presses "I sent it"
- **THEN** their own Money page says it is waiting to be confirmed, and they are not counted as paid

#### Scenario: Not yet
- **WHEN** the member presses "Not yet"
- **THEN** nothing is recorded

### Requirement: An owner or organizer confirms and marks
An owner or organizer SHALL be able to confirm a payment a member said they sent, to mark any member paid by Zelle or cash, and to undo either. Each such act SHALL be recorded with who did it and when.

#### Scenario: Confirming Venmo
- **WHEN** an organizer presses Confirm on a member who said they sent it
- **THEN** the member is paid, by Venmo

#### Scenario: Marking cash
- **WHEN** an organizer marks a member paid by cash
- **THEN** the member is paid, with no step taken by the member

#### Scenario: Undoing
- **WHEN** an organizer undoes a payment marked by mistake
- **THEN** the member is not paid

#### Scenario: A member confirms themselves
- **WHEN** a member who is not an owner or organizer tries to confirm their own payment
- **THEN** it is refused

### Requirement: Who has paid is for owners and organizers
The list of members with each one's state, the count paid and the total SHALL be shown to owners and organizers only. A member SHALL see only their own state. A follower SHALL see nothing about dues.

#### Scenario: A member looks
- **WHEN** a member opens the Money page
- **THEN** it shows the dues and their own state, and no other member's state, no count and no total

#### Scenario: An organizer looks
- **WHEN** an organizer opens it with 9 of 12 paid
- **THEN** it shows the twelve members, each one's state and way, "9 of 12" and the total collected

#### Scenario: Someone who left
- **WHEN** a member who paid has left the group
- **THEN** they are not in the list, and their payment is still in the total

### Requirement: Reminders respect the member's choice
"Remind" SHALL queue one message for each member who has neither paid nor said they paid, sent the way that member chose for the group, and to nobody who chose not to be messaged. A member SHALL be reminded about dues at most once in any three days. With sending switched off, nothing SHALL be queued and the page SHALL say so.

#### Scenario: Three unpaid
- **WHEN** an organizer presses Remind with three unpaid members, one of whom chose no messages
- **THEN** two messages are queued

#### Scenario: Pressed again the next day
- **WHEN** Remind is pressed again a day later
- **THEN** no further message is queued for those two

#### Scenario: Paid in between
- **WHEN** a member pays and Remind is pressed four days later
- **THEN** that member is not messaged

### Requirement: Money is done on the site
Setting dues, paying, saying sent, confirming, marking, undoing and reminding SHALL each require the person's own sign-in on the site. No assistant connection SHALL be able to do any of them.

#### Scenario: An assistant's token
- **WHEN** a request to confirm a payment arrives with an assistant's access
- **THEN** it is refused

### Requirement: Quiet until set up
Until the dues tables exist, the group's bar SHALL show no Money link and the Money page SHALL say dues are not set up yet, with no error.

#### Scenario: Before the migration
- **WHEN** a member opens a group before the tables exist
- **THEN** the group's pages work as before, with no Money link

