# group-tools Specification

## Purpose
TBD - created by archiving change group-tools-shelf. Update Purpose after archive.
## Requirements
### Requirement: A shelf of tools for owners and organizers
A group SHALL have a Tools page that only its owners and organizers can open. It SHALL show one tile per tool, each with the tool's name, one line saying what it does today, and its state: on, to connect, or to copy.

#### Scenario: A member opens it
- **WHEN** a member who is not an owner or organizer opens Tools
- **THEN** it is unavailable to them

#### Scenario: The tiles
- **WHEN** an organizer opens Tools
- **THEN** there are tiles for Loopd Pay, Venmo, Calendar, CampusGroups, Discord, Google Sheets, WhatsApp and Your assistant

### Requirement: Discord posts to a channel the organizer chose
An owner or organizer SHALL be able to connect Discord by pasting a channel's webhook address. Only an address on Discord's own webhook path SHALL be accepted, and it SHALL be saved only if a test post succeeds. Once connected, Loopd SHALL post to that channel when an event is added to the group, when an event reaches its number, and when an announcement is sent to members. A post SHALL NOT name a member or carry an email or anything about dues.

#### Scenario: Another site's address
- **WHEN** an organizer pastes an address that is not a Discord webhook
- **THEN** it is refused and nothing is requested from it

#### Scenario: A dead webhook
- **WHEN** the test post is refused by Discord
- **THEN** nothing is saved and the tile says the address did not work

#### Scenario: An event is added
- **WHEN** Discord is connected and an organizer adds "Tuesday run, 6am, Arts Quad"
- **THEN** one post goes to the channel with the title, day, time, place and a link

#### Scenario: Not connected
- **WHEN** Discord is not connected and an event is added
- **THEN** nothing is posted anywhere

#### Scenario: The address after saving
- **WHEN** the organizer opens Tools again
- **THEN** the webhook address is not shown

### Requirement: Discord stops when it keeps failing
After three posts in a row fail, Loopd SHALL stop posting for that group, and the tile SHALL say Discord needs reconnecting. A failed post SHALL NOT stop the event or announcement itself from being saved.

#### Scenario: The channel was deleted
- **WHEN** three posts in a row fail
- **THEN** no fourth is tried, and the tile says to reconnect

### Requirement: A live sheet from one private address
An owner or organizer SHALL be able to create a private address that returns the group's roster as a table: each member's name, email, role and the day they joined, and, when the group has dues, whether they have paid this round, how and when. The tile SHALL give the formula to paste into a sheet and SHALL say that anyone with the address can read the roster. Followers and people who have left SHALL NOT be in it.

#### Scenario: Creating it
- **WHEN** an organizer creates the address and opens it
- **THEN** it returns one row per current member

#### Scenario: With dues
- **WHEN** the group has dues and 9 of 12 have paid
- **THEN** nine rows say paid, with the way and the date

#### Scenario: A wrong address
- **WHEN** an address with an unknown token is opened
- **THEN** it returns nothing about any group

### Requirement: The sheet address can be replaced
An owner or organizer SHALL be able to replace the address. The old one SHALL stop working at once.

#### Scenario: Replaced
- **WHEN** the address is replaced and the old one is opened
- **THEN** it returns nothing

### Requirement: WhatsApp is a message to copy, and says so
The WhatsApp tile SHALL say that apps cannot post in a WhatsApp group chat, and SHALL offer a ready invite message with the group's join link, and a ready message for the group's next event when it has one. Loopd SHALL send nothing to WhatsApp for this tile.

#### Scenario: Copy invite
- **WHEN** an organizer presses Copy invite
- **THEN** a short message naming the group, with its join link, is on the clipboard

#### Scenario: No next event
- **WHEN** the group has no upcoming event
- **THEN** only the invite message is offered

### Requirement: A pasted roster adds members after one confirm
An owner or organizer SHALL be able to paste a roster. Loopd SHALL find the email addresses in it, leave out those already in the group, show how many would be added and who, and add them as members only when the organizer confirms. At most 200 SHALL be added from one paste.

#### Scenario: A CampusGroups export
- **WHEN** an organizer pastes 40 rows of which 5 are already members
- **THEN** Loopd shows 35 to add, and adds none yet

#### Scenario: Confirm
- **WHEN** the organizer confirms
- **THEN** the 35 are members of the group

#### Scenario: No addresses
- **WHEN** the pasted text holds no email address
- **THEN** Loopd says it found none and adds nobody

### Requirement: The other tiles show their real state
The Calendar tile SHALL be on and give the group's calendar address to copy. The CampusGroups tile SHALL be on when the group has an approved club claim or a CampusGroups feed, and otherwise lead to claiming. The Loopd Pay and Venmo tiles SHALL show whether each is on for the group's dues and lead to Money. The assistant tile SHALL lead to the connections page.

#### Scenario: Venmo is on
- **WHEN** the group's dues have Venmo on
- **THEN** the Venmo tile says On

### Requirement: Quiet until set up
Without the tools table, the shelf SHALL still open, showing the tiles that need no table and marking Discord and Google Sheets as coming soon.

#### Scenario: Before the migration
- **WHEN** an organizer opens Tools before the table exists
- **THEN** Calendar, CampusGroups, WhatsApp and Your assistant work, and Discord and Sheets say coming soon

