# member-control Specification

## Purpose
TBD - created by archiving change member-control. Update Purpose after archive.
## Requirements
### Requirement: Joining shows what the group will see
Joining a group SHALL show one screen, "What this group will see", listing the fields the group requires (at most name and email), the optional fields, the directory facts it sees by community, and the research consent where the group is in the pilot. One approval SHALL record a grant per field. Directory facts SHALL be shown with their source.

#### Scenario: Joining Ezra Ventures
- **WHEN** a member joins Ezra Ventures and leaves LinkedIn unticked
- **THEN** Ezra's organizers see their name and email, and not their LinkedIn

### Requirement: A group sees only what was granted or is public in its community
Every organizer-facing read of a member, on the site and through an assistant, SHALL return only granted fields and directory facts of the group's own community. A group SHALL NOT see a member's other groups, answers to other groups, conditions or history elsewhere.

#### Scenario: Two groups
- **WHEN** Gladys, organizer of Ezra Ventures, opens a member who is also in the AI club
- **THEN** nothing about the AI club membership appears, on the site or through her assistant

#### Scenario: Directory inside its community
- **WHEN** an EMBA NYC 2027 group's organizer opens a classmate who granted nothing extra
- **THEN** they see the classmate's directory name, employer and title, labelled "EMBA NYC 2027 class list"

#### Scenario: Directory outside its community
- **WHEN** a non-EMBA group's organizer opens the same person who granted nothing extra
- **THEN** they see no directory facts

### Requirement: Groups get aggregates with a floor
Insights shown to a group SHALL be counts over its members and SHALL NOT be shown when fewer than 3 people make up the number. Condition text SHALL be shown only to its author.

#### Scenario: Small number
- **WHEN** 2 members share the condition "at least 5 people"
- **THEN** the organizer sees no line for it; at 3 they see "3 people need at least 5"

### Requirement: My information shows everything, by source
A signed-in person SHALL have one page listing everything Loopd holds about them, grouped as "you gave", "your community's directory" and "from what you did"; per group, which fields it sees, changeable per field; connected assistants with what each may do, each removable; standing conditions; and who looked (group, role, when) for the last 12 months.

#### Scenario: Revoking a field
- **WHEN** a member turns off "phone" for the AI club
- **THEN** the AI club's organizers no longer see the phone number, from that moment

#### Scenario: Who looked
- **WHEN** an organizer of the AI club exports a roster that includes the member
- **THEN** My information shows "AI club · organizer · exported the roster" with the date

### Requirement: Download everything
A person SHALL be able to download everything held about them as JSON and CSV after reauthenticating, including directory facts and derived data, and excluding other people's personal details.

#### Scenario: Download
- **WHEN** a member downloads their data
- **THEN** the file holds their fields by source, their answers and conditions, their groups and their check-ins, and no other member's name

### Requirement: Delete with a 30-day undo
Deleting SHALL, at once, hide the person from every group, revoke every assistant grant and sign them out everywhere. After 30 days their personal details SHALL be purged; groups keep anonymous counts of past events; research rows keep only random ids. Signing back in before then SHALL undo it. A "delete now" choice SHALL skip the wait after reauthentication.

#### Scenario: Purged
- **WHEN** 30 days pass after a member deletes
- **THEN** no group, export or assistant returns their name, email or answers, and past event counts are unchanged

#### Scenario: Directory listing remains
- **WHEN** an EMBA classmate deletes their account
- **THEN** the class list entry stays with its source, and no activity is linked to it

### Requirement: Raw condition text is kept 90 days
The words a member typed for a condition SHALL be purged 90 days after the ask closes; the parsed conditions SHALL stay with the answer.

#### Scenario: Purge
- **WHEN** 90 days pass after a headcount closes
- **THEN** its raw condition text is gone and its parsed conditions remain
