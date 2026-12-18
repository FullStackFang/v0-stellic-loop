## ADDED Requirements

### Requirement: An organizer switches an outing to pay by card, only if it goes
The organizer of an outing SHALL be able to switch on paying by card, naming a group they own or organize whose Loopd Pay can take payments, and a time to decide by that is before the outing starts.

#### Scenario: Switched on
- **WHEN** the organizer switches cards on with a ready group and a time to decide by
- **THEN** the outing shows its price, the number needed and that time, and "I'm in" asks for a card

#### Scenario: No group that can take payments
- **WHEN** the organizer runs no group whose Loopd Pay is ready
- **THEN** cards cannot be switched on and the page offers the way to set Loopd Pay up

#### Scenario: No Stripe keys
- **WHEN** Loopd has no Stripe keys
- **THEN** the switch reads "Coming soon" and the outing works as it does without cards

#### Scenario: Someone else's group
- **WHEN** the organizer names a group they do not own or organize
- **THEN** cards are not switched on

### Requirement: A card is saved at I'm in and not charged
On an outing with cards on, saying "I'm in" SHALL save the person's card and charge nothing. Before the card is given, the page SHALL say the amount, the number needed and the time to decide by.

#### Scenario: A card saved
- **WHEN** a signed-in person says I'm in and gives a card
- **THEN** they hold a ticket, their card is saved, nothing is charged, and their page says so with the card's last four digits

#### Scenario: The sheet closed
- **WHEN** the person closes the sheet without giving a card
- **THEN** they hold no ticket and are not counted

#### Scenario: What counts
- **WHEN** the page shows how many are in
- **THEN** it counts the organizer and every person whose card is saved

### Requirement: Reaching the number charges everyone once
When the count reaches the number needed before the time to decide by, the system SHALL charge each saved card the outing's price, once, and the outing SHALL be going ahead. Loopd SHALL take no share of the charge.

#### Scenario: The last person joins
- **WHEN** the person who brings the count to the number needed saves their card
- **THEN** every saved card is charged the price, each member's page says it is on and what was charged, and the group's Stripe account receives each charge less the card fee

#### Scenario: Two people join at the same moment
- **WHEN** two people save a card at once and either would bring the count to the number
- **THEN** each card is charged exactly once

#### Scenario: Loopd's share
- **WHEN** a card is charged for an outing
- **THEN** no application fee is taken

#### Scenario: Joining after it goes
- **WHEN** a person says I'm in after the outing is going ahead and there is room
- **THEN** their card is charged the price as they join

### Requirement: Nobody is charged if the number is not reached in time
If the time to decide by passes before the number is reached, the system SHALL charge nobody, forget every saved card, and show the outing as not having gone. It SHALL not go later.

#### Scenario: The time passes
- **WHEN** the time to decide by passes with fewer than the number needed
- **THEN** no card is charged, the saved cards are removed at Stripe, and each member's page says nothing was charged

#### Scenario: Joining after the time
- **WHEN** a person opens the outing after it lapsed
- **THEN** there is no I'm in

### Requirement: A person can step out before it goes
A person whose card is saved SHALL be able to step out before the outing goes. Their card SHALL be forgotten and they SHALL no longer be counted.

#### Scenario: Stepping out
- **WHEN** a person steps out before the number is reached
- **THEN** their ticket is given back, their card is removed at Stripe, and the count falls by one

#### Scenario: After it goes
- **WHEN** a person whose card was charged tries to step out
- **THEN** they are told to ask the organizer

### Requirement: A change to the terms asks for the card again
If the organizer changes the price, the number needed or the time to decide by, or calls the outing off, before it goes, every saved card SHALL be forgotten.

#### Scenario: The price changes
- **WHEN** the organizer changes the price after three people saved a card
- **THEN** those three hold no saved card, are not counted, and their page asks them to say I'm in again at the new price

### Requirement: A card that fails is shown and can be paid
A card that cannot be charged SHALL leave its holder with their ticket, marked not paid. The organizer SHALL be able to ask again, and the person SHALL then be able to pay on their page.

#### Scenario: A card is declined
- **WHEN** one card is declined as the outing goes
- **THEN** the others are charged, the organizer's page shows that person as not paid with "Ask again", and the strip counts only what was charged

#### Scenario: Asked again
- **WHEN** the organizer presses Ask again and the person opens the outing
- **THEN** their page says the card did not go through and lets them pay now

#### Scenario: Paid after failing
- **WHEN** that person pays
- **THEN** the organizer's page shows them as charged and the strip adds their payment

### Requirement: The organizer sees where the money stands
The organizer's page SHALL list each person with their card's state, and show what is or would be charged, Stripe's card fee, Loopd's share as $0, and what lands in the group's account.

#### Scenario: Waiting
- **WHEN** four of six are in
- **THEN** each row reads card saved, not charged, and the strip shows what six would come to

#### Scenario: Gone
- **WHEN** the outing has gone and five of six cards were charged
- **THEN** the strip shows five charges, their card fees, $0 for Loopd and the amount that lands

#### Scenario: A member who is not the organizer
- **WHEN** another person opens the outing
- **THEN** they see who is in and their own card's state, and no one else's

### Requirement: The organizer can give a payment back
The organizer SHALL be able to refund a charged person in full.

#### Scenario: A refund
- **WHEN** the organizer refunds one person
- **THEN** the whole charge goes back to their card, their row reads refunded, and the strip falls by that charge

### Requirement: Outings without cards work as before
An outing with cards off SHALL keep its ticket on I'm in and its Venmo, Zelle and cash pay-back. An outing with cards on SHALL not show those ways.

#### Scenario: Cards off
- **WHEN** a person says I'm in on an outing with cards off
- **THEN** they hold a ticket at once, with no card asked for

#### Scenario: Cards on
- **WHEN** an outing has cards on
- **THEN** no page of it offers Venmo, Zelle or cash
