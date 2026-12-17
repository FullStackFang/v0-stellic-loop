## ADDED Requirements

### Requirement: The admin adds clubs from CampusGroups
The admin SHALL be able to paste one or more CampusGroups club links, one per line, and add each as a club of a campus, with its name and public officer list read from the school's site. A link already added SHALL be read again, not added twice. Links that cannot be read SHALL be listed back, and their clubs kept without officers. No member of a club SHALL be added, and nobody SHALL be messaged.

#### Scenario: Three links
- **WHEN** the admin pastes three Cornell CampusGroups club links
- **THEN** three clubs exist at Cornell Tech, each with its name and officers, and no group or member was made

#### Scenario: One unreadable
- **WHEN** one of the links' officer pages cannot be read
- **THEN** the admin is told which, and that club is kept without officers

#### Scenario: Not the admin
- **WHEN** anyone other than the admin tries to add a club
- **THEN** it is refused

### Requirement: A club is found before a group is started
While a person types a name on "What's your group called?", clubs at their campus and groups listed there whose names share a word with it SHALL be offered first, at most three, each with its name, where it came from and how many people are in it. Starting a new group by that name SHALL stay offered as the last line.

#### Scenario: The club exists
- **WHEN** Priya types "Cornell AI"
- **THEN** "Cornell AI Club, from CampusGroups" is offered above "Start “Cornell AI”"

#### Scenario: No club matches
- **WHEN** she types "Thursday bouldering"
- **THEN** only "Start “Thursday bouldering”" is offered

### Requirement: Listed officers take the lead
On a club's page, a person signed in with their school email whose name is on the club's officer list SHALL be offered "Take the lead". Taking it SHALL make them the owner of a new Loopd group for the club when it has none, or an organizer of its group when it has one, and land them on that group's Home. The match SHALL follow the club claim's name rule, and every such lead SHALL be listed for the admin as automatic.

#### Scenario: First officer
- **WHEN** Priya Shah, President on the list, signed in with her Cornell email, takes the lead of a club with no group
- **THEN** the Cornell AI Club group exists with her as owner, is listed on the campus, and she lands on its Home

#### Scenario: Second officer
- **WHEN** Dev Rao, Treasurer on the list, takes the lead afterwards
- **THEN** he becomes an organizer of the same group, and no second group is made

#### Scenario: Personal email
- **WHEN** Priya signs in with a Gmail address and opens the club
- **THEN** she is not offered "Take the lead" and is offered the asks instead

### Requirement: Anyone else asks
A person who may not take the lead SHALL be offered "Ask to join" and "Ask to help run it". Asking to join a club with a group SHALL be a join request its owners and organizers decide. Asking to join a club with no group SHALL be kept and become a join request when the club gets a group, and the person SHALL be told so. Asking to help run it SHALL go to the group's owners and organizers, or to the admin when the club has no group. Neither ask SHALL make a group.

#### Scenario: Join a led club
- **WHEN** a student asks to join Cornell AI Club, which Priya leads
- **THEN** Priya sees the request beside the group's other join requests, and the student sees "Sent"

#### Scenario: Help with a club nobody leads
- **WHEN** a person not on the list asks to help run a club with no group
- **THEN** the admin sees the request with the club's officer list, and no group is made

#### Scenario: Join before anyone leads
- **WHEN** a student asks to join a club with no group, and later an officer takes the lead
- **THEN** the new group's owner sees the student's join request

### Requirement: A wrong lead is undone
When the admin takes back an automatic lead, the person's role in the club's group SHALL be removed. The group, its members and what it holds SHALL stay.

#### Scenario: Taken back
- **WHEN** the admin takes back Dev's automatic lead
- **THEN** Dev is no longer an organizer of Cornell AI Club, and the group and its members remain
