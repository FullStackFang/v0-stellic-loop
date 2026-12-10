## ADDED Requirements

### Requirement: A group switches Chip in on
An owner or organizer SHALL be able to switch Chip in on for a group from its Money page, and set one line on what the money does, three amounts, and an optional goal. Chip in SHALL be switchable on only when the group's Stripe account can take payments.

#### Scenario: No Stripe account yet
- **WHEN** an organizer switches Chip in on for a group whose Stripe account cannot take payments
- **THEN** it is refused, with words that say to finish setting up Loopd Pay first

#### Scenario: Switched on
- **WHEN** an organizer of a group with a ready Stripe account switches Chip in on
- **THEN** the group's Chip in page opens for anyone, and the Money page shows its address

#### Scenario: A member tries
- **WHEN** a member who is not an owner or organizer changes a Chip in setting
- **THEN** it is refused

### Requirement: The page is open to anyone
The Chip in page of a group with Chip in on SHALL open for a person who is not signed in, and SHALL show the group's name, its line, one Chip in button and who has given. The button SHALL open a window on the same page with the three amounts, a custom amount, a way to make it monthly, and an optional name and message. A group with Chip in off SHALL answer not found.

#### Scenario: Signed out
- **WHEN** a person with no Loopd account opens a group's Chip in address
- **THEN** the page shows and they can give without signing in

#### Scenario: Switched off
- **WHEN** anyone opens the address of a group with Chip in off
- **THEN** the page is not found

### Requirement: Giving once
A giver SHALL be able to give an amount between $1 and $500 once, in the window on the group's page, on the group's own Stripe account. The card form in the window SHALL be Stripe's own, so Loopd SHALL NOT collect or store card details, and the giver SHALL NOT be sent to another page to pay by card.

#### Scenario: Give $10
- **WHEN** a giver picks $10, Once, and presses the button
- **THEN** the window shows Stripe's card form for that group's account, and paying there ends on the thank-you in the same window

#### Scenario: Outside the range
- **WHEN** a giver enters an amount under $1 or over $500
- **THEN** no checkout is started and the page says what the range is

### Requirement: Giving monthly
A giver SHALL be able to give the same amount every month. The first payment SHALL be taken at checkout and each later one a month apart, on the group's own Stripe account.

#### Scenario: Monthly
- **WHEN** a giver picks $10, Monthly, and completes checkout
- **THEN** the group has one more monthly supporter, and the gift is on the list as monthly

### Requirement: The fee box
The window SHALL show the exact amount the giver's card is charged on the button that pays. The window offers no fee box: the giver is charged the gift. Where a gift is started with the fee covered, the charge SHALL be the smallest amount from which the group receives the full gift after the card fee and any share Loopd takes.

#### Scenario: Covered, $10 once
- **WHEN** a $10 gift given once is started with the fee covered
- **THEN** the charge is above $10 and the group receives $10

#### Scenario: In the window
- **WHEN** a giver reaches the card form for a $10 gift
- **THEN** the button shows $10

### Requirement: Paid on Stripe's word only
A gift SHALL count as paid only after Loopd has asked Stripe about that checkout and Stripe says it is paid. A notice delivered twice SHALL mark once. A call not signed by Stripe SHALL change nothing. A checkout on one group's account SHALL never mark a gift to another group.

#### Scenario: Back from checkout
- **WHEN** the giver returns from a paid checkout
- **THEN** the thank-you screen shows, and the gift is paid

#### Scenario: Left checkout unpaid
- **WHEN** a giver opens checkout and leaves without paying
- **THEN** nothing shows on the wall, the list or the counts

#### Scenario: A forged call
- **WHEN** a call without Stripe's signature claims a gift was paid
- **THEN** nothing is marked

### Requirement: Stopping monthly support
A monthly supporter SHALL be able to stop their support without a Loopd account and without writing to anyone, from an address shown to them on the thank-you screen. An owner or organizer SHALL also be able to stop one from the list. A stopped support SHALL take no further payment.

#### Scenario: The supporter stops
- **WHEN** a supporter opens their stop address and presses Stop
- **THEN** the support is ended at Stripe and no longer counts as a monthly supporter

#### Scenario: A wrong address
- **WHEN** someone opens a stop address that matches no support
- **THEN** the page is not found and nothing is stopped

### Requirement: A failed month
When Stripe reports that a month's payment failed, the support SHALL be marked late and SHALL NOT count toward the goal or the monthly count until a payment succeeds.

#### Scenario: Card declined on renewal
- **WHEN** Stripe reports a failed payment for a monthly support
- **THEN** the support is late and the count of monthly supporters is one lower

### Requirement: The wall
The page SHALL show the name and message of paid gifts, newest first, except those the giver kept private and those an owner or organizer hid. A gift with no name SHALL show as "Someone". A message SHALL be shown as plain text.

#### Scenario: A public gift
- **WHEN** a gift with a name and a message is paid
- **THEN** it is on the wall

#### Scenario: Kept private
- **WHEN** a gift was started as private (the window does not offer this yet)
- **THEN** it is not on the wall, and it still counts in the organizer's totals

#### Scenario: Hidden
- **WHEN** an organizer hides a gift
- **THEN** it leaves the wall, and can be shown again

### Requirement: A goal counted in people
The goal is kept in the rules and the table and is not on a page yet: neither the Money page nor the open page offers or shows it. When it is, the page SHALL show how many monthly supporters it has out of the goal, and the group's line on what happens then. Meeting the goal SHALL charge or refund no one.

#### Scenario: 18 of 25
- **WHEN** a group with a goal of 25 has 18 active monthly supporters
- **THEN** the page shows 18 of 25 and the goal's line

#### Scenario: No goal
- **WHEN** the group has set no goal
- **THEN** no goal is shown

### Requirement: The organizer's list
An owner or organizer SHALL see, on the Money page, every paid gift with its date, name, amount, whether it is once or monthly, and the giver's email from checkout, and the count of people who gave once and of people who give monthly. Members and followers SHALL NOT see the list or the emails.

#### Scenario: An organizer looks
- **WHEN** an organizer opens Money for a group with gifts
- **THEN** they see the list and both counts

#### Scenario: A member looks
- **WHEN** a member who is not an owner or organizer opens Money
- **THEN** they see no list of gifts and no email

### Requirement: A refund undoes a gift
An owner or organizer SHALL be able to refund one gift's payment in full. When Stripe confirms it, the gift SHALL leave the wall and the paid totals. A refund made in the group's Stripe dashboard SHALL have the same effect.

#### Scenario: Refund
- **WHEN** an organizer refunds a gift and Stripe confirms it
- **THEN** the gift is marked refunded and is off the wall

### Requirement: Make it monthly
After a gift given once, the thank-you screen SHALL offer to give the same amount monthly.

#### Scenario: Gave once
- **WHEN** a giver returns from a paid, once-only checkout
- **THEN** the thank-you screen has a pill that starts a monthly checkout for that amount

### Requirement: Limits on the open page
Starting a checkout SHALL be refused for a group that has had 20 or more checkouts started and left unpaid in the last ten minutes.

#### Scenario: A burst
- **WHEN** a twenty-first checkout is started for a group within ten minutes of twenty unpaid ones
- **THEN** it is refused, with words that say to try again in a few minutes

### Requirement: Loopd's share is one number per kind
Loopd's share of a gift SHALL come from one named constant for gifts given once and one for monthly gifts, and from nowhere else.

#### Scenario: Once
- **WHEN** a gift is given once with the constant at 0
- **THEN** the checkout carries no share for Loopd

#### Scenario: Monthly
- **WHEN** a monthly gift is started with the constant at 3%
- **THEN** the subscription carries a 3% share for Loopd

### Requirement: Shown before it is ready
When Stripe is not set up for Loopd, or the Chip in tables are not there, the Money page SHALL show Chip in as coming soon, not switchable, and every Chip in address SHALL answer not found.

#### Scenario: No Stripe keys
- **WHEN** an organizer opens Money and Loopd has no Stripe keys
- **THEN** Chip in is shown as coming soon

### Requirement: Site only
Nothing about Chip in SHALL be readable or doable by an assistant acting for a person.

#### Scenario: An assistant asks
- **WHEN** a call made through an assistant's access tries to change a Chip in setting or read the list
- **THEN** it is refused
