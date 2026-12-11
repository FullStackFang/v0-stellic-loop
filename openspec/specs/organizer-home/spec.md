# organizer-home Specification

## Purpose
TBD - created by archiving change organizer-home. Update Purpose after archive.
## Requirements
### Requirement: Home is for owners and organizers
A group SHALL have a Home page that only its owners and organizers can open, through their own sign-in. The old Organize address SHALL lead to it.

#### Scenario: A member opens it
- **WHEN** a member who is not an owner or organizer opens Home
- **THEN** it is unavailable to them and shows nothing about the group

#### Scenario: The old address
- **WHEN** an organizer opens the Organize address
- **THEN** they arrive at Home

### Requirement: Four numbers, counted from the group's own rows
Home SHALL show: how many are going to the group's next event; how many members it has and how many joined in the last 30 days; dues collected this round with how many have paid; and how many weeks in a row the group has met, with how many of last week's people had also come the week before. A number whose source is absent SHALL be left out, not shown as zero.

#### Scenario: No dues
- **WHEN** the group has no dues
- **THEN** the dues number is not shown

#### Scenario: Weeks running
- **WHEN** the group had an event with two or more members in on it in each of the last three weeks, and none the week before
- **THEN** weeks running is 3

#### Scenario: A gap
- **WHEN** the group met two weeks ago and three weeks ago, and neither this week nor last
- **THEN** weeks running is 0

#### Scenario: No event planned
- **WHEN** the group has no upcoming event
- **THEN** the first number says no event is planned

### Requirement: Needs you
Home SHALL list, at most five and in a fixed order, the things only an owner or organizer can do now: payments to confirm, unpaid members to remind, people asking to join, an event within seven days that is short of its number, and an ask closing within 48 hours with under half answered. Each SHALL lead to where it is done. With none, Home SHALL say nothing needs them.

#### Scenario: A payment to confirm
- **WHEN** a member has said they sent dues on Venmo
- **THEN** Needs you lists it with a way to confirm

#### Scenario: Nothing
- **WHEN** none of the checks finds anything
- **THEN** Needs you says nothing needs them

### Requirement: What members want, with no names
Home SHALL list up to five things the group's members want, most wanted first: the group's open ideas with how many are interested, and phrases that three or more of its members have kept in Loopd, with the count. It SHALL never name a member, and SHALL never show or count a phrase kept by fewer than three of the group's members. Each row SHALL offer to plan it, opening the group's new-event form with the words filled in.

#### Scenario: Two members
- **WHEN** two members of the group have kept "trail running"
- **THEN** it is not shown and not counted

#### Scenario: Three members
- **WHEN** a third member keeps it
- **THEN** Home shows "trail running" with the count 3 and no names

#### Scenario: Plan it
- **WHEN** the organizer presses Plan it on "A Sunday long run"
- **THEN** the new-event form opens with that as its title

#### Scenario: Someone outside the group
- **WHEN** a person who is not in the group has kept the same phrase
- **THEN** they are not counted

### Requirement: Setup in five steps
Until the organizer hides it or all five are done, Home SHALL show five steps, Claim, Members, Money, Tools and Go live, each marked done or not from the group's own state and each leading to its page.

#### Scenario: A new group
- **WHEN** a person starts a group and opens Home
- **THEN** Claim is done and the other four are not

#### Scenario: All done
- **WHEN** all five are done
- **THEN** the steps are no longer shown

### Requirement: The week's note
Home SHALL show a note of at most four sentences about the group's week, written from the numbers and wants on the page and stating nothing that is not in them. For a group on Organizer Pro, when the operator has switched it on, the note SHALL be written by a model once a week from those numbers only, with no member's name or email given to the model; otherwise, or when that run failed, the rule-written note SHALL be shown.

#### Scenario: The switch is off
- **WHEN** the operator has not switched the model on
- **THEN** no model is called for any group

#### Scenario: What the model is given
- **WHEN** the weekly run writes a note for a Pro group
- **THEN** what it sends holds counts, event titles and wanted phrases, and no person's name or email

#### Scenario: A failed run
- **WHEN** the run fails for a group
- **THEN** Home shows the rule-written note

### Requirement: Organizer Pro is shown to all and asked for
The Pro note SHALL be shown on every group's Home, marked as Pro. Pressing it on a group without Pro SHALL record the person's ask to subscribe and tell them they are on the list. It SHALL take no payment.

#### Scenario: Get Pro
- **WHEN** an organizer presses Get Pro
- **THEN** the ask is recorded once for that person and group, and the page says they are on the list

### Requirement: Quiet without the new tables
Home SHALL work when the dues, kept-phrase, Pro and note tables are absent, leaving out only the parts that need them.

#### Scenario: Before any migration
- **WHEN** an organizer opens Home before the new tables exist
- **THEN** it shows going, members, weeks running, the wants from ideas, and the announcement form

