# find-my-groups Specification

## Purpose
TBD - created by archiving change campus-find-my-groups. Update Purpose after archive.
## Requirements
### Requirement: A group is found only when it is listed
An owner or organizer SHALL be able to list their group on their own campus, with one line of what it is for, and to unlist it. A group that is not listed SHALL never be returned, counted or hinted at by `find_groups` or the copy-and-paste page. Listing SHALL be off for every group until it is turned on.

#### Scenario: Not listed
- **WHEN** a climbing group exists and is not listed, and a person asks for "climbing"
- **THEN** the group is not in the answer and the answer does not say one exists

#### Scenario: Listed
- **WHEN** its organizer lists it at Cornell Tech with "Bouldering on Thursdays"
- **THEN** a Cornell Tech person asking for "climbing" is shown it

#### Scenario: A member tries to list
- **WHEN** a member who is not an owner or organizer tries to list the group
- **THEN** it is refused

#### Scenario: Another campus
- **WHEN** a person at another campus asks for "climbing"
- **THEN** the Cornell Tech group is not shown

### Requirement: Only short phrases are accepted
`find_groups` SHALL accept between 1 and 15 phrases, each of at most 40 characters made of letters, digits and spaces. It SHALL refuse anything else and return no groups.

#### Scenario: A pasted email
- **WHEN** an assistant passes a phrase of 300 characters
- **THEN** the call is refused and nothing is matched or kept

#### Scenario: Sixteen phrases
- **WHEN** sixteen phrases are passed
- **THEN** the call is refused

### Requirement: The assistant is told how to prepare
The description of `find_groups` SHALL tell the assistant to draw the phrases from the user's own calendar and mail when it can read them and otherwise to ask the user, to show the user the phrases and let them remove any before calling, and never to include message text, a person's name, an address or a number.

#### Scenario: Reading the tool list
- **WHEN** an assistant lists the campus tools
- **THEN** the description of `find_groups` carries those instructions

### Requirement: Groups that fit come back with their next step
`find_groups` SHALL return up to six listed groups on the person's campus whose name or words match at least one phrase, best first. Each SHALL carry its name, how many members it has, its next event when it has one, the first names of members the person knows, and whether the person can join at once, must ask, or is already in. It SHALL return no score and no reason for the order.

#### Scenario: Two friends inside
- **WHEN** Dev and Noor, whom Ana knows, are in the climbers, and Ana asks for "climbing"
- **THEN** the climbers row names Dev and Noor and gives the member count

#### Scenario: Friends but no fit
- **WHEN** Dev is in a chess group and none of Ana's phrases match it
- **THEN** the chess group is not returned

#### Scenario: A stranger's name
- **WHEN** a group has 23 members and Ana knows two of them
- **THEN** no other member's name, and no organizer's name, is returned

#### Scenario: Already a member
- **WHEN** Ana is in the run crew and asks for "running"
- **THEN** the row says she is in and offers no Join

### Requirement: One thing on this week
When an event on the person's campus this week matches a phrase, `find_groups` SHALL include the best one, as `find` would describe it, with its Interested step. When none matches, it SHALL include none.

#### Scenario: Trivia
- **WHEN** Ana's phrases include "Thursday trivia" and a trivia night is on this Thursday
- **THEN** the answer includes that event with who she knows is going

### Requirement: Wants nobody has started
Once intents exist on the campus, a phrase that matched no group and matches an intent SHALL be returned with how many want it and an "I want this" step, at most two. Before intents exist, no such row SHALL be returned.

#### Scenario: Three others asked
- **WHEN** no group matches "product design" and an intent for it has 3 people in
- **THEN** the answer includes it with the count 3 and "I want this"

#### Scenario: Intents not built
- **WHEN** the intent tables are absent
- **THEN** the answer has no such row and no error

### Requirement: Joining a group needs the person's tap
`find_groups` SHALL never add the person to a group. For each row the person can join it SHALL give a one-use step for the person to press, on the card or in Loopd. Pressing it SHALL admit the person as that group's join link would: at once when the group admits on sign-in, as a request when it asks first, never above member, and never a person who was removed.

#### Scenario: The assistant calls again
- **WHEN** an assistant calls any tool without the person's press
- **THEN** the person is in no new group

#### Scenario: Admits on sign-in
- **WHEN** Ana presses Join on the climbers, which admit on sign-in
- **THEN** she is a member, and the card shows the group's next event with "I'm in"

#### Scenario: Asks first
- **WHEN** Ana presses the step on a group that asks first
- **THEN** her request is sent and the card says the organizer will answer

#### Scenario: A used step
- **WHEN** the same step is pressed twice
- **THEN** the second press changes nothing

### Requirement: Nothing is kept without Keep
The phrases SHALL be stored only when the person presses Keep. Without it, Loopd SHALL store no phrase and SHALL not record the phrases in its request log. Kept phrases SHALL be shown to the person in Loopd, where they can clear them.

#### Scenario: Not now
- **WHEN** Ana gets her list and presses Not now, or nothing
- **THEN** no phrase of hers is stored

#### Scenario: Keep
- **WHEN** Ana presses Keep
- **THEN** her phrases are stored, replacing any kept before, and her account page lists them with a way to clear them

#### Scenario: Cleared
- **WHEN** Ana clears them
- **THEN** none remain stored

### Requirement: Free with a school email
`find_groups`, its Join step and Keep SHALL work for a person on any plan who has a campus. A person without Ink+ SHALL be able to connect an assistant for this tool; on that connection the other campus tools SHALL answer with what Ink+ adds and where to get it, and SHALL do nothing else.

#### Scenario: Free plan
- **WHEN** a free-plan Cornell Tech student connects and calls `find_groups`
- **THEN** she gets her groups

#### Scenario: Another tool on the free connection
- **WHEN** her assistant calls `whos_in`
- **THEN** the answer says this comes with Ink+ and gives the page, and names no one

#### Scenario: No campus
- **WHEN** a person with a non-school email calls `find_groups`
- **THEN** the answer says a school email is needed and lists nothing

### Requirement: Nothing to show is said plainly
When no listed group, event or want matches, `find_groups` SHALL say so and give the campus page's address. It SHALL NOT pad the answer with groups that do not match.

#### Scenario: No match
- **WHEN** Ana asks for "falconry" and nothing matches
- **THEN** the answer says nothing fits yet and links the campus page

### Requirement: The same search without a connection
Loopd SHALL offer a page with a prompt to copy into any assistant, a box to paste the assistant's list into, and a search that returns the same groups, event and wants, with the same Join and Keep, under the same rules. Signed out, the page SHALL show both steps and ask for a school email before searching.

#### Scenario: Pasted list
- **WHEN** a signed-in student pastes "climbing, running, board games" and presses Find my groups
- **THEN** she sees the groups `find_groups` would return for those phrases

#### Scenario: Signed out
- **WHEN** a signed-out visitor presses Find my groups
- **THEN** she is asked to sign in with a school email, and no group is shown before she does

