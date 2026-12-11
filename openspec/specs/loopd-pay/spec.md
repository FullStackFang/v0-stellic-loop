# loopd-pay Specification

## Purpose
TBD - created by archiving change group-dues. Update Purpose after archive.
## Requirements
### Requirement: A group connects to be paid by card
An owner or organizer SHALL be able to connect the group to Stripe through Stripe's own onboarding, started from the Money page. Loopd Pay SHALL be switchable on only once Stripe reports the account can take payments. Before starting, the page SHALL say in plain words that the person connects as themselves and that payouts go to the bank account they give.

#### Scenario: Not connected
- **WHEN** an organizer switches on Loopd Pay for a group with no connected account
- **THEN** they are taken to connect, and Loopd Pay stays off

#### Scenario: Connected
- **WHEN** Stripe reports the group's account can take payments
- **THEN** Loopd Pay can be switched on, and members see its pill

#### Scenario: A member tries to connect
- **WHEN** a member who is not an owner or organizer starts connecting
- **THEN** it is refused

### Requirement: Paying by card
With Loopd Pay on, a member SHALL be able to pay the round's dues on Stripe's hosted checkout page. Loopd SHALL NOT collect or store card details.

#### Scenario: Pay
- **WHEN** a member presses the Loopd Pay pill
- **THEN** they are taken to Stripe's checkout for the group's dues, with the group named

#### Scenario: Already paid
- **WHEN** a member who has paid this round presses nothing, because no pay pill is shown
- **THEN** no second payment can be started for the round

### Requirement: The fee is shown before the tap
The Money page SHALL show the member's card total and what the group receives before the member presses pay. When the group has the member cover the fee, the total SHALL be the smallest amount for which the group receives the full dues after the card fee and Loopd's 3%. When the group covers it, the member SHALL pay the dues amount.

#### Scenario: Member covers, $10
- **WHEN** dues are $10 and the member covers the fee
- **THEN** the pill shows a total above $10 and the page says the club gets $10

#### Scenario: Club covers, $10
- **WHEN** the group covers the fee
- **THEN** the member pays $10 and the organizer's page shows what the group receives

### Requirement: Paid on Stripe's word only
A card payment SHALL be marked paid only when a webhook signed by Stripe says the checkout completed. A webhook delivered twice SHALL mark once. A request that is not signed by Stripe SHALL change nothing.

#### Scenario: Back from checkout before the webhook
- **WHEN** the member returns from checkout and the webhook has not arrived
- **THEN** the page says the payment is finishing, and they are not yet counted as paid

#### Scenario: The webhook
- **WHEN** the signed webhook arrives
- **THEN** the member is paid, by Loopd Pay, with no act by an organizer

#### Scenario: A forged call
- **WHEN** a call without Stripe's signature claims a payment
- **THEN** nothing is marked

### Requirement: Loopd never holds the money
Dues paid by card SHALL go to the group's own Stripe account, with Loopd's fee taken by Stripe as part of the payment. Loopd SHALL hold no balance for a group.

#### Scenario: A $10 payment
- **WHEN** a member pays
- **THEN** the dues are in the group's Stripe account, and Loopd's 3% is in Loopd's

### Requirement: A refund undoes it
An owner or organizer SHALL be able to refund a member's card payment in full from the list. When Stripe confirms the refund, the member SHALL no longer be paid.

#### Scenario: Refund
- **WHEN** an organizer refunds a card payment and Stripe confirms it
- **THEN** the member is not paid for the round

### Requirement: Shown before it is ready
When Stripe is not set up for Loopd, Loopd Pay SHALL still be shown on the Money page, marked as coming soon, and SHALL NOT be switchable on.

#### Scenario: No Stripe keys
- **WHEN** an organizer opens Money and Loopd has no Stripe keys
- **THEN** Loopd Pay is shown as coming soon, and Venmo and cash work

