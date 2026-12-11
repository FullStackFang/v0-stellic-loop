# group-booking Specification

## Purpose
TBD - created by archiving change group-booking. Update Purpose after archive.
## Requirements
### Requirement: An outing anyone with the link can open
The system SHALL let a signed-in person create a group booking with a title, venue, start time, group price, the
number needed for that price, an optional most, and how to be paid back (Venmo handle, Zelle number, cash), and SHALL
show it at its own link to anyone who has the link, signed in or not.

#### Scenario: Signed out
- **WHEN** someone signed out opens the link
- **THEN** they see the outing, the price and how many are in, and pressing I'm in takes them to sign in and back

### Requirement: A ticket on I'm in
The system SHALL give a signed-in person a ticket with the next spot number when they press I'm in, SHALL refuse once
the outing has its most or is booked, and SHALL let them give the ticket back before it is booked.

#### Scenario: The sixth person
- **WHEN** the sixth person presses I'm in on an outing that needs 6
- **THEN** they get ticket #6 and the outing shows it is going ahead

### Requirement: The organizer books and pays the venue
The system SHALL let only the organizer mark the outing booked with a confirmation number, recording the amount paid as
the price times the tickets held, and SHALL show the booking on every ticket.

#### Scenario: Booked
- **WHEN** the organizer marks it booked with confirmation BB-4471
- **THEN** every ticket shows Booked · BB-4471 and each holder other than the organizer owes the price

### Requirement: Paying the organizer back
After booking, the system SHALL let each holder choose Venmo, Zelle or cash and say they paid, and SHALL let only the
organizer mark a holder as paid back or undo it. Loopd SHALL NOT take money.

#### Scenario: Venmo said, then confirmed
- **WHEN** a holder says they paid by Venmo and the organizer marks it got
- **THEN** the holder sees Paid back and the organizer's still-owed total drops by the price

### Requirement: Venue accounts
The system SHALL let a holder ask the organizer to make their account at the venue or link one they have with a member
number, SHALL let the organizer record a made account's number, and SHALL keep it for later outings at the same venue.

#### Scenario: Next outing
- **WHEN** a holder with a linked account takes a ticket for another outing at the same venue
- **THEN** their account shows as linked with the same member number

### Requirement: The venue's waiver signed in Loopd
When the outing has waiver text, the system SHALL let each holder sign it with full name, birth date, phone, emergency
contact, an 18-or-older confirmation and a typed signature; SHALL keep the time and a hash of the text signed; SHALL show
the signed details only to the signer and the organizer; and SHALL refuse changes to the text once anyone has signed.

#### Scenario: Under 18
- **WHEN** a holder does not confirm they are 18 or older
- **THEN** the waiver is not signed

### Requirement: A receipt for the venue
The system SHALL give the organizer one printable page listing each holder, member number, when they signed the
waiver, the price and total paid, signature lines, and the signed waivers after it. No one else SHALL see it.

#### Scenario: Someone else opens the receipt
- **WHEN** a holder who is not the organizer opens the receipt address
- **THEN** they are told only the organizer can see it

### Requirement: A punch card
When the outing has a punch rule, the system SHALL let the organizer mark who came, and SHALL show each holder how many
outings at that venue they have come to and how many more until the perk.

#### Scenario: A punch
- **WHEN** the organizer marks a holder as came
- **THEN** that holder's count at the venue goes up by one

