## MODIFIED Requirements

### Requirement: My information shows everything, by source
A signed-in person SHALL have one page listing everything Loopd holds about them, grouped as "you gave", "your community's directory" and "from what you did"; per group, which fields it sees, changeable per field; connected assistants with what each may do, each removable; standing conditions; and who looked (group, role, when) for the last 12 months. "From what you did" SHALL include their searches on Find with every turn, the events they saved, the hosts they follow, whom they asked to go and who asked them, whether their name shows, and what Find has learned about them.

#### Scenario: Revoking a field
- **WHEN** a member turns off "phone" for the AI club
- **THEN** the AI club's organizers no longer see the phone number, from that moment

#### Scenario: Who looked
- **WHEN** an organizer of the AI club exports a roster that includes the member
- **THEN** My information shows "AI club · organizer · exported the roster" with the date

#### Scenario: Searches are listed
- **WHEN** a person who has searched Find twice opens My information
- **THEN** both searches are listed with their words and dates

### Requirement: Download everything
A person SHALL be able to download everything held about them as JSON and CSV after reauthenticating, including directory facts and derived data, and excluding other people's personal details. The download SHALL include their Find searches, added events, follows, asks, clicks and learned items. Deleting their information SHALL remove those too, and SHALL keep counts that name nobody.

#### Scenario: Download
- **WHEN** a member downloads their data
- **THEN** the file holds their fields by source, their answers and conditions, their groups and their check-ins, and no other member's name

#### Scenario: Find data in the download
- **WHEN** a person who has searched and added events downloads their data
- **THEN** the file holds their searches, added events, clicks and learned items

#### Scenario: Deleting
- **WHEN** that person deletes their information
- **THEN** their searches, adds, clicks and learned items are gone, and the count of similar wants others see drops by theirs
