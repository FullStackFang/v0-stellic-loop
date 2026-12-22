## ADDED Requirements

### Requirement: Interests are learned, not picked
Find SHALL build what it knows of a person from what they answered, what they saved, who they follow, and the networks they are in. The questions on `/find` are about one visit; Find SHALL NOT ask a person to fill in a profile of interests.

#### Scenario: After a few searches
- **WHEN** a person has searched for bird walks twice and added one
- **THEN** birdwatching is among the things Loopd has learned about them

### Requirement: Existing history is read
For a person already on Loopd, Find SHALL also read their kept phrases, past check-ins, wants, ties and groups from where they are stored, without copying or changing them.

#### Scenario: An EMBA classmate's first visit
- **WHEN** a classmate who has checked in at two climbing outings opens `/find` for the first time
- **THEN** climbing events rank higher for them than for a person with no history

### Requirement: See it and remove it
`/find/you` SHALL list everything Find has learned about the person, each item with where it came from (searched, added, kept earlier, a group) and a pill to remove it. A removed item SHALL stop affecting their results and SHALL NOT be learned again from the same past actions.

#### Scenario: Removing an item
- **WHEN** a person removes "birdwatching"
- **THEN** bird walks no longer rank higher for them, and the item does not return unless they search for it again

### Requirement: Open to everyone signed in to Find
A signed-in person who uses Find SHALL be able to open My information, whether or not they are in a group.

#### Scenario: No group
- **WHEN** a signed-in person in no group opens My information
- **THEN** the page opens and shows what Find holds about them
