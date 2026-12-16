## ADDED Requirements

### Requirement: Monthly outreach job
The shelf SHALL offer the job Monthly outreach, asking one per screen: the month, the events to feature (preselected: the group's dated events in that month), who receives it (members, or members plus pasted addresses), and the tone in one line. Its first screen SHALL show last month's counts: opened, answered, came.

#### Scenario: Starting March
- **WHEN** Nat opens Monthly outreach in late February
- **THEN** March's three dated events are preselected and February's counts are shown

### Requirement: The draft comes from the group's facts and names nobody
The group's assistant SHALL draft one email (subject plus 3 to 6 sentences) and one short post per featured event from the events' titles, times, places and public links, the member count and the "what members want" phrases that pass the privacy floor. The draft SHALL NOT include any member's name, address or answer. The organizer SHALL edit every part before sending.

#### Scenario: Draft
- **WHEN** Nat presses Draft with three events and tone "upbeat, recruiting season"
- **THEN** an editable email and three posts appear, each event with its public link, and no member named

### Requirement: Sending attaches a headcount and gives each person their own link
On Send, each featured event without an open headcount SHALL get a Get a headcount ask closing at the event's start. Members SHALL receive the email by their chosen way with their own answer links. Pasted addresses SHALL receive public event links only and SHALL NOT be stored.

#### Scenario: Replies become answers
- **WHEN** a member presses "I'm in" in the email for the case-competition night
- **THEN** that is their answer on its headcount and Open now updates

### Requirement: Posts are copied, never posted
Each post SHALL have a Copy pill and a Share to WhatsApp pill using `https://wa.me/?text=`. Loopd SHALL NOT post to any social network.

#### Scenario: Copy for Instagram
- **WHEN** Nat presses Copy on a post
- **THEN** the text with its event link is on the clipboard and nothing is sent anywhere
