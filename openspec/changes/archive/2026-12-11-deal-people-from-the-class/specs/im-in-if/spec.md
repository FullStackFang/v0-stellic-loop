## MODIFIED Requirements

### Requirement: I'm in opens Bring someone
After a person says I'm in on a deal page, the same sheet SHALL open by itself, headed "Who should come with you?", with Done always offered. For a known classmate (capability deal-class-deck) it SHALL open first on their people ("Your people first"), then offer their own link, then the people who said Maybe on the deal, then the rest of the class in their order; for anyone else it SHALL offer their own link, then the people who said Maybe on the deal. A pick made here SHALL be an invitation and not a condition: the person is counted at once, and the reader's yes SHALL count only the reader. When the sender is a known classmate the sheet SHALL say, before they pick, that the person will see it is from them. The look is `/demo/mockups-im-in-invite.html`, with `/demo/mockups-deal-class.html` for a known classmate.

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

#### Scenario: A classmate who has not opened the deal
- **WHEN** Nat, on his link and in, asks Lydia, who has not opened the deal
- **THEN** Lydia's invitation goes to her address in the class directory, and Nat stays counted

### Requirement: Who can be added on a deal page
The people shown in the sheet SHALL be those who have said I'm in or Maybe on the same deal and, for a known classmate, every contact of the deal's cohort (capability deal-class-deck), by first name and face, and SHALL be shown only inside the sheet. A person who is in neither SHALL be reached by a link the sender shares themselves; no address of theirs is typed or kept.

#### Scenario: Someone not here yet
- **WHEN** a person presses "Someone not here yet"
- **THEN** they get a link to send, and Loopd sends that friend nothing

### Requirement: On a deal the sender proves their address first
On a deal page, no invitation SHALL be queued until the sender is proven: they pressed a link sent to the address they typed as their own, or they are a known classmate through their personal link and pressed something on the page. Until then the sender SHALL NOT count as having said Maybe.

#### Scenario: Someone types another person's address
- **WHEN** a person types sam@cornell.edu as their own, Sam has no personal link, the person adds two people, and Sam never presses the check link
- **THEN** neither person receives anything

#### Scenario: Proven
- **WHEN** the sender presses "Send your invitations" in their email
- **THEN** each person they added is queued for an invitation, and the two-hour wait starts

#### Scenario: A personal link
- **WHEN** Nat, on his personal link, says Maybe and adds two people
- **THEN** no check email is sent, and each is queued at once with the two-hour wait

### Requirement: Names only for close ties
A Maybe pick's sender SHALL be named in an invitation only when the sender is proven and the sender and the reader are marked close. An invitation from someone already in, made from their personal link, SHALL name them to any reader ("Nat is in and wants you there"). Whether a pick names its sender SHALL be fixed when the pick is made and SHALL NOT change after. Any other sender SHALL be counted and never named, in the subject, the body, the plain text, the headers, the link and the page the answers open, until the two are confirmed together.

#### Scenario: Not close
- **WHEN** Dev, who is not marked close to Sam, says Maybe and picks Sam
- **THEN** Sam's email reads "Someone wants you there" and carries Dev's name nowhere

#### Scenario: A mix
- **WHEN** Maya (close), Dev and Priya (not close) pick Sam under Maybe
- **THEN** Sam's email reads "Maya and 2 others want you there"

#### Scenario: Bring someone from a personal link
- **WHEN** Nat, in, asks Dev from his personal link, and they are not marked close
- **THEN** Dev's email reads "Nat is in and wants you there"

#### Scenario: Maybe then Go anyway
- **WHEN** Dev picks Sam under Maybe, is not close to him, and later presses Go anyway
- **THEN** Sam's invitation still carries Dev's name nowhere

#### Scenario: Looking everywhere
- **WHEN** a Maybe sender with a one-of-a-kind name, not close to the reader, picks them, and the reader opens the email and the page and says yes without yet being confirmed
- **THEN** that name is in none of: the email's subject, text, HTML or headers, the link, the page, or any answer to the page's buttons

### Requirement: Invitations wait and arrive as one
A Maybe pick, and an invitation from a sender who is not named, SHALL NOT be emailed when it is made. It SHALL wait two hours, and every such pick of the same reader for the same event whose wait is over SHALL arrive as one email. A pick taken back during the wait SHALL send nothing. A reader SHALL get at most one such invitation email per event per day, and no reminder. A pick made less than three hours before the deadline SHALL skip the wait. A pick whose wait is not over SHALL NOT be sent with another pick's email. A named invitation from someone already in SHALL wait ten minutes, SHALL be sent on its own, and SHALL NOT count toward or be stopped by the one-a-day limit. A person already in SHALL be sent no invitation.

#### Scenario: Three in the wait
- **WHEN** three people pick Sam under Maybe within two hours
- **THEN** Sam gets one email, two hours after the first pick, naming or counting the picks whose wait is over

#### Scenario: Taken back
- **WHEN** Maya adds Sam and takes him off ten minutes later
- **THEN** Sam gets nothing

#### Scenario: No repeat
- **WHEN** an invitation has gone out and the deadline approaches with no answer
- **THEN** no second message about the same picks is sent

#### Scenario: Named and fast
- **WHEN** someone picked Lydia under Maybe on Friday afternoon, her invitation went out, and Nat asks her from his link on Friday evening
- **THEN** Lydia gets "Nat is in and wants you there" within half an hour

#### Scenario: A pick not yet due
- **WHEN** Dev's Maybe pick of Lydia is one hour old and Nat's named invitation to her is sent
- **THEN** Dev's pick is not in Nat's email and still waits its two hours

### Requirement: No friend's address is typed on a deal page
On a deal page, Loopd SHALL send an invitation only to an address its owner gave when they said I'm in or Maybe on that deal, or, for a pick made by a known classmate, the address the organizer holds for that classmate in the deal's class directory. It SHALL keep no address for a person reached by a shared link until that person answers with their own.

#### Scenario: A shared link
- **WHEN** a friend outside the class opens a link the sender shared and says I'm in with their Cornell email
- **THEN** that is the first time Loopd holds their address

#### Scenario: A classmate
- **WHEN** Nat, on his link, picks Lydia from the class
- **THEN** her invitation goes to the address in the class directory, and nobody typed it
