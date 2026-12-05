## ADDED Requirements

### Requirement: One shape for every service
The extension SHALL turn each supported service's pages into one shape: for each event, its link, title, start, end, place, host, the person's own status (going, waitlist, hosting, interested, cancelled, or none), whether the page shows its guests, and the guests it shows, each with the service's stable profile id where the page carries one and the name the page shows.

#### Scenario: A Luma event page the person is going to
- **WHEN** the person opens a Luma event page that says they are registered and shows its guest list
- **THEN** the reader returns that event with status going, guests shown, and each listed guest with their profile id and name

#### Scenario: A required field is missing
- **WHEN** a page's layout changed and the reader cannot find the event's title or start
- **THEN** the reader returns nothing and the extension sends nothing for that page

### Requirement: Luma home page lists the person's events
The Luma reader SHALL read the person's upcoming events from the Luma home page when the person visits it, each with the person's status.

#### Scenario: Three upcoming events
- **WHEN** the person visits luma.com/home and it lists three upcoming events they are registered for
- **THEN** the reader returns the three events with status going

### Requirement: A hidden guest list is not read
When a page does not show its guest list to the person, the reader SHALL return no guests and SHALL NOT read any part of the page for guests.

#### Scenario: Host hides the list
- **WHEN** the host of a Luma event hides its guest list
- **THEN** the reader returns guests not shown and an empty guest list

### Requirement: What a reader may send
The extension SHALL send to Loopd, from a reader, only: the person's own events with a status (title, start, end, place, host, link, status, service), a hash of each guest's profile id for an event whose guests are shown, and a hash of the person's own profile id on that service. It SHALL NOT send guest names, photos or profile links, nor events whose status is none, nor members-only CampusGroups events unless the person pressed "Share with my group".

#### Scenario: Guest names stay on the laptop
- **WHEN** the reader returns an event with forty named guests
- **THEN** the message to Loopd carries forty hashes and no name, photo or profile link

#### Scenario: An event the person is not in
- **WHEN** the person opens a Luma event page they are not registered for
- **THEN** nothing about the event or its guests is sent

#### Scenario: Before consent
- **WHEN** the person has not given the consent at Connect
- **THEN** no reader sends anything
