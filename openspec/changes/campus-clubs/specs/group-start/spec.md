## MODIFIED Requirements

### Requirement: One page starts a group
The site SHALL offer one page for starting a group. Its header SHALL be a single row holding the group's name, the handle the group will get, and where the group lives. Only the name SHALL be required. As the name is typed, clubs and listed groups already on Loopd at the person's campus that share a word with it SHALL be offered above starting a new one, as the campus-clubs capability says. The handle SHALL be suggested from the name and SHALL be editable until the group is made. The page SHALL be shown to every person signed in with a verified email: any of them may start a group of their own at the top level, and a new group SHALL start there unless the person puts it inside a group they run. An assistant SHALL NOT start a top-level group.

#### Scenario: Name only
- **WHEN** a person with a verified email types a name no club shares and chooses "Create group"
- **THEN** a top-level group with that name and the suggested handle exists and the person is its owner

#### Scenario: A club by that name exists
- **WHEN** a person types "Cornell AI" and Cornell AI Club was added from CampusGroups
- **THEN** the club is offered first, and choosing it opens the club's page instead of making a group

#### Scenario: Handle follows where the group lives
- **WHEN** the person types "NBAE 6830" and puts the group inside "Team 1" of `@emba-2027`
- **THEN** the header shows the handle `@emba-2027/nbae-6830`

#### Scenario: Not allowed to start anything
- **WHEN** a person whose email is not verified, and who runs no group, opens the page
- **THEN** the form is not shown
