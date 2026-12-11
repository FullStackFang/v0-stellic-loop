## MODIFIED Requirements

### Requirement: Maybe opens one thing at a time
On a deal page the three answers SHALL be three pills in one row: I'm in, Maybe, Can't. No field SHALL be shown in the deal card before a press. Maybe SHALL open a sheet over the page, headed "I'd go with…", that shows one person at a time, with Skip and a button that adds that person. Each person added SHALL become a tab along the top of the sheet. At the end of the tabs, a dots pill SHALL open a search by name, a link to send to someone who is not on the page yet, and a line to say it in one's own words. Done SHALL be offered from the first person added. After Done the sheet SHALL ask for the person's first name, with their Cornell email offered as optional ("Tell me when it's on"), and send. A person the phone already knows SHALL be asked nothing. There SHALL be no control for how many of the people it takes, and none for how the invitation reads. The look is `/demo/mockups-im-in-if.html`, look A, with the list of `/demo/mockups-deal-class.html`.

#### Scenario: Adding three people
- **WHEN** a person presses Maybe, adds Priya, adds Sam, and Dev is on the card
- **THEN** the sheet shows tabs for Priya, Sam and Dev, the dots, Done, Skip and "Dev too", and nothing else

#### Scenario: The dots
- **WHEN** the person presses the dots and types "Li"
- **THEN** Lina is offered to add, with "Someone not here yet" and "Say it your way" under her

#### Scenario: The page does not change shape
- **WHEN** the sheet is open or closed
- **THEN** the deal card is the same height as before the press

#### Scenario: Sending with a first name only
- **WHEN** a person on a shared link picks Priya, presses Done, types "Maya" and leaves the email empty
- **THEN** the pick is saved and waits as any pick does, and the phone knows Maya on this deal from then on

### Requirement: I'm in opens Bring someone
After a person says I'm in on a deal page, the same sheet SHALL open by itself, headed "Who should come with you?", with Done always offered. It SHALL offer first the person's own link, shown as the message it sends, then the people who said Maybe on the deal, then, on a deal with a class, the rest of the class in the order the person would see in Maybe. A pick made here SHALL be an invitation and not a condition: the person is counted at once, and the reader's yes SHALL count only the reader. The look is `/demo/mockups-im-in-invite.html`.

#### Scenario: Bring someone after I'm in
- **WHEN** Maya says I'm in on a deal with 12 in, picks Priya and Dev, and presses Done
- **THEN** the page says 13 in, and the deal card reads "You're in · 13th. Asked Priya and Dev", with Bring someone and Can't

#### Scenario: A yes to someone who is in
- **WHEN** Priya says yes to Maya's invitation
- **THEN** the page says 14 in, and nothing about Maya changes

#### Scenario: The person's own link
- **WHEN** a friend opens the link Maya shared
- **THEN** the deal card says "Maya is in and wants you there" above I'm in, Maybe and Can't

#### Scenario: Someone already in, in the Maybe sheet
- **WHEN** a person pressing Maybe reaches Lina, who is in
- **THEN** Lina's card says she is in already and that picking her puts the person in now

#### Scenario: A classmate who has not answered
- **WHEN** Maya, in, picks Lina, who is in the class and has not opened the deal
- **THEN** Lina gets one invitation at her directory address after the wait, and Maya stays counted

### Requirement: Who can be added on a deal page
The people shown in the sheet SHALL be those who have said I'm in or Maybe on the same deal and, on a deal with a class, every contact of that class (capability deal-class-deck), by first name and face, and SHALL be shown only inside the sheet. A person who is in neither SHALL be reached by a link the sender shares themselves; no address of theirs is typed or kept.

#### Scenario: Someone not here yet
- **WHEN** a person presses "Someone not here yet"
- **THEN** they get a link to send, and Loopd sends that friend nothing

### Requirement: Names only for close ties
A sender SHALL be named in an invitation only when the sender's address is proven (they opened a personal link, or are signed in with that address) and the sender and the reader are marked close. Any other sender SHALL be counted and never named, in the subject, the body, the plain text, the headers, the link and the page the answers open, until the two are confirmed together.

#### Scenario: Not close
- **WHEN** Dev, who is not marked close to Sam, picks Sam
- **THEN** Sam's email reads "Someone wants you there" and carries Dev's name nowhere

#### Scenario: A mix
- **WHEN** Maya (close, on her personal link), Dev and Priya (not close) pick Sam
- **THEN** Sam's email reads "Maya and 2 others want you there"

#### Scenario: Close but not proven
- **WHEN** someone types "Maya" with no email on a shared link and picks Sam, whom Maya is marked close to
- **THEN** Sam's email reads "Someone wants you there"

#### Scenario: Looking everywhere
- **WHEN** a sender with a one-of-a-kind name, not close to the reader, picks them, and the reader opens the email and the page and says yes without yet being confirmed
- **THEN** that name is in none of: the email's subject, text, HTML or headers, the link, the page, or any answer to the page's buttons

### Requirement: No friend's address is typed on a deal page
On a deal page, Loopd SHALL send an invitation only to an address its owner gave when they said I'm in or Maybe on that deal, or the address the organizer holds for them in the deal's class directory. It SHALL keep no address for a person reached by a shared link until that person answers with their own.

#### Scenario: A shared link
- **WHEN** a friend outside the class opens a link the sender shared and says I'm in with their Cornell email
- **THEN** that is the first time Loopd holds their address

#### Scenario: A classmate
- **WHEN** a sender picks Lina from the class
- **THEN** her invitation goes to the address in the class directory, and nobody typed it

## REMOVED Requirements

### Requirement: On a deal the sender proves their address first
**Reason**: The check email is friction on a phone at the event, and it guarded only against being named under a typed address. Unproven senders are now never named (Names only for close ties) and their picks draw no tie until a yes (tie-evidence-from-picks).
**Migration**: Picks on a deal are queued at once and wait the usual two hours. Proof now comes from a personal link or an account, and only decides naming. Parties proven before this change stay proven.
