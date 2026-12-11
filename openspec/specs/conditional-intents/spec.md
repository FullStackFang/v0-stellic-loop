# conditional-intents Specification

## Purpose
TBD - created by archiving change conditional-intents. Update Purpose after archive.
## Requirements
### Requirement: Posting a want
A signed-in person SHALL be able to post a want on a campus: one line saying what they want to do, with up to four @tags. A want SHALL need no day, no time and no place. It SHALL appear at once, with no approval, with the poster in it. A want SHALL NOT show who posted it. A person SHALL have at most ten open wants they posted.

#### Scenario: Run the island
- **WHEN** a signed-in person posts "Run around the island before class @running"
- **THEN** a want with that title and tag is on the campus with 1 in, them included, and nothing on it names them as its poster

#### Scenario: Signed out
- **WHEN** a signed-out visitor tries to post a want
- **THEN** they are sent to sign in and afterwards back to the posting panel

#### Scenario: Empty line
- **WHEN** a person posts an empty line
- **THEN** the system refuses and no want is made

### Requirement: A close want is offered first
While a person types, the panel SHALL offer the one open want on the campus that shares an activity with the line (the same word group as tags) and has the most people in, with its title, its count and "I'm in". Pressing "I'm in" SHALL put them in that want instead of posting. They SHALL still be able to post their own. Nothing SHALL be merged automatically.

#### Scenario: Jogging finds running
- **WHEN** a person types "jogging along the river" and a want "Run the island @running" with 3 in exists
- **THEN** the panel offers "Run the island", 3 in, with I'm in

#### Scenario: Nothing close
- **WHEN** a person types "learn to knit" and no open want shares an activity
- **THEN** nothing is offered and Post posts their want

### Requirement: Each person's own conditions
Everyone in a want SHALL have two conditions of their own: the fewest people they would go with, counting themselves (a whole number from 2 to 50, 2 when they say nothing), and the most they would pay (no limit when they say nothing). A person SHALL be able to see and change their own conditions at any time while in the want. One person's conditions SHALL NOT be shown to anyone else.

#### Scenario: Joining with conditions
- **WHEN** a person presses "I'm in" on a want and sets "with at least 5" and "up to $20"
- **THEN** they are in the want with those two conditions, and other people see only that the count went up by one

#### Scenario: Saying nothing
- **WHEN** a person presses "I'm in" and sets nothing
- **THEN** they are in with a fewest-people number of 2 and no cost limit

#### Scenario: Changing a condition
- **WHEN** a person in a want changes "with at least 5" to "with at least 3"
- **THEN** every plan ahead on that want is settled again with the new number

### Requirement: A plan on a want
Anyone in a want SHALL be able to add a plan to it: a day, a time and a place, all required, within the next 14 days, and a cost (free when not said). A want MAY have several plans ahead at once. A plan SHALL NOT show who added it, on the card, the map, the email or the want page. The person who added it SHALL count as having answered "I can", and SHALL be able to cancel it. Plans added SHALL count toward the person's limit of three plans ahead.

#### Scenario: Adding a plan
- **WHEN** a person in "Run the island" adds Tuesday, 6:00 AM, Southpoint Park, free
- **THEN** the want shows that plan, the plan is on the map and in the list, and nothing names who added it

#### Scenario: Missing the place
- **WHEN** a person tries to add a plan with a day and a time and no place
- **THEN** Send stays off and no plan is made

#### Scenario: Not in the want
- **WHEN** a person who is not in the want tries to add a plan
- **THEN** the system refuses

#### Scenario: A line with everything
- **WHEN** a person posts "Run the island Tue 6am at Southpoint @running"
- **THEN** the want and its first plan are made together

### Requirement: Answering a plan
Everyone in a want SHALL be asked once about each plan added to it, by a card at the top of the campus page and by email when sending is on, with "I can" and "Can't". An answer SHALL be changeable until the plan starts. Answering "I can" SHALL NOT by itself make a person going.

#### Scenario: I can
- **WHEN** a person in the want presses "I can" on a plan
- **THEN** their answer is kept and the plan is settled again

#### Scenario: Can't
- **WHEN** a person who was going presses "Can't"
- **THEN** they are no longer going and the card no longer asks them

#### Scenario: Joining late
- **WHEN** a person joins a want that already has a plan ahead
- **THEN** the card asks them about that plan and no email is sent for it

### Requirement: Going only when the conditions hold
For each plan, the system SHALL find the largest set of people who answered "I can", whose cost limit is not below the plan's cost, and whose fewest-people number is not above the size of that set. If that set has two or more people, exactly those people SHALL be going. A person SHALL NOT be made going while one of their conditions does not hold. The set SHALL be found again after every answer, join, leave and change of conditions on the want.

#### Scenario: Five who each want five
- **WHEN** four people who each said "with at least 5" have answered "I can" and a fifth with the same number answers "I can"
- **THEN** all five are going, and before the fifth answered none of them were

#### Scenario: Mixed numbers
- **WHEN** three people answer "I can" with fewest-people numbers 2, 2 and 5
- **THEN** the first two are going and the third is waiting

#### Scenario: Too dear
- **WHEN** a plan costs $25 and a person with "up to $20" answers "I can"
- **THEN** they are not going and are not counted toward anyone else's number

#### Scenario: One person
- **WHEN** only one person has answered "I can"
- **THEN** nobody is going

### Requirement: Where you stand is said plainly
A plan's card SHALL tell the viewer which one of these is true for them: they are going; they answered "I can" and it takes N more people for their conditions to hold; they answered "Can't"; they have not answered. A plan with two or more people going SHALL be shown as on ("It's on") with the count going. A plan that was not on when it started SHALL say "Not enough this time".

#### Scenario: Waiting on two
- **WHEN** a person with "with at least 5" has answered "I can" and three people in all could go at their terms
- **THEN** their card says it is on for them with 2 more

#### Scenario: On
- **WHEN** a plan has 4 people going
- **THEN** every viewer sees "It's on" and 4 going

#### Scenario: Lapsed
- **WHEN** a plan's start time passes with fewer than two going
- **THEN** its card says "Not enough this time" and it leaves the list of plans ahead

### Requirement: Going is kept when someone drops
Once a person is going, another person's "Can't" or leaving SHALL NOT remove them. If the count falls below their fewest-people number, the system SHALL tell them once, on the card, with the new count and "Stay" and "Drop out". The freed spot SHALL be offered to people who answered "I can" and were waiting, by finding the set again.

#### Scenario: One of five drops
- **WHEN** five people who each said "with at least 5" are going and one presses "Can't"
- **THEN** four are still going, and each sees "Now 4 going; you said 5" with Stay and Drop out

#### Scenario: A waiting person fills in
- **WHEN** a going person drops and a waiting person's conditions now hold
- **THEN** the waiting person is going

### Requirement: Going is an outing
The people going on a plan SHALL be the members of that plan's one outing, so that invites, check-in and rewards work as for any outing. Everyone going through the want SHALL be in the same outing.

#### Scenario: Check-in
- **WHEN** two people going on a plan through its want arrive at the place
- **THEN** each can check in as on any outing

### Requirement: Finding, joining and leaving a want
Open wants SHALL be listed on the campus page with title, tags, count and "I'm in", SHALL be found by search through their title and tags, and SHALL each have a page that works as a share link. Any signed-in person SHALL be able to press "I'm in" and, once in, "Leave". Leaving SHALL remove the person from every plan ahead on that want. A want with nobody left in it SHALL close and leave the campus. A signed-out visitor SHALL see the title and the count, and a sign-in that brings them back to join.

#### Scenario: Leaving
- **WHEN** a person going on a plan leaves its want
- **THEN** they are no longer going, and the plan is settled again for the others

#### Scenario: Last one out
- **WHEN** the only person in a want leaves
- **THEN** the want is no longer on the campus or in search

#### Scenario: Shared link, signed out
- **WHEN** a signed-out visitor opens a want's page
- **THEN** they see its title and how many are in, and Sign in to join

### Requirement: Wants inside a group
A member of a group SHALL be able to post a want in that group. Such a want SHALL be seen, joined and answered only by members of the group, SHALL be listed on the group's Team page, and SHALL be counted under "What members want" on the group's Home. All other rules for wants SHALL apply unchanged.

#### Scenario: Members only
- **WHEN** a person who is not in the group opens the campus page
- **THEN** the group's want is not listed and is not found by search

#### Scenario: On Home
- **WHEN** four members are in a want posted in their group
- **THEN** the organizer's Home lists it under "What members want" with 4

### Requirement: Works before the migration
Until the tables for wants exist, the campus page SHALL work as it does today and SHALL show no want rows and no way to post one.

#### Scenario: Tables missing
- **WHEN** the campus page is opened before the migration has been run
- **THEN** it renders with today's posting panel and no error

