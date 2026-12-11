# im-in-if Specification

## Purpose
TBD - created by archiving change im-in-if. Update Purpose after archive.
## Requirements
### Requirement: Granny Annie's is the test
The feature SHALL be proven on the real page `/deal/granny-annies` before it is offered anywhere else. One automated test SHALL walk the whole mechanic on that deal's own data, and the founder SHALL walk the same steps by hand on the page.

#### Scenario: The walk on Granny Annie's
- **WHEN** on `/deal/granny-annies` with 12 in, Maya presses Maybe, adds Priya, Sam and Dev, and sends; then Sam says I'm in from his link
- **THEN** the page says 12 in until Sam's yes and 14 in after it, Maya and Sam are each told "It's on" once, and when Maya is not marked close to Sam no page or message Sam could reach before his yes carried her name

#### Scenario: The walk with only a no
- **WHEN** in the same walk Sam presses Not this time and nobody else answers
- **THEN** the page stays at 12 in, Maya is told once with Go anyway and Pick someone else, and Go anyway makes it 13 in

### Requirement: Maybe opens one thing at a time
On a deal page the three answers SHALL be three pills in one row: I'm in, Maybe, Can't. No field SHALL be shown in the deal card before a press. Maybe SHALL open a sheet over the page, headed "I'd go with…", that shows one person at a time, with Skip and a button that adds that person. Each person added SHALL become a tab along the top of the sheet. At the end of the tabs, a dots pill SHALL open a search by name, a link to send to someone who is not on the page yet, and a line to say it in one's own words. Done SHALL be offered from the first person added. After Done the sheet SHALL ask for one thing, the person's own Cornell email, and send. There SHALL be no control for how many of the people it takes, and none for how the invitation reads. The look is `/demo/mockups-im-in-if.html`, look A.

#### Scenario: Adding three people
- **WHEN** a person presses Maybe, adds Priya, adds Sam, and Dev is on the card
- **THEN** the sheet shows tabs for Priya, Sam and Dev, the dots, Done, Skip and "Dev too", and nothing else

#### Scenario: The dots
- **WHEN** the person presses the dots and types "Li"
- **THEN** Lina is offered to add, with "Someone not here yet" and "Say it your way" under her

#### Scenario: The page does not change shape
- **WHEN** the sheet is open or closed
- **THEN** the deal card is the same height as before the press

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

### Requirement: Back on the page after sending
After sending, the deal card SHALL say who the person would go with and that nobody sees this unless they say yes, with Go anyway and Can't.

#### Scenario: Back on the page
- **WHEN** Maya has sent to Priya, Sam and Dev
- **THEN** the deal card reads "Maybe · You'd go with Priya, Sam or Dev", with Go anyway and Can't, and "The first yes makes it on. Nobody sees this unless they say yes."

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

### Requirement: On a deal only confirmed people are counted
A person who said Maybe on a deal SHALL NOT be counted in the deal's number or shown a chair until they are confirmed. When confirmed they SHALL be counted exactly as if they had pressed I'm in. A person who says yes from an invitation and adds nobody SHALL be counted at once.

#### Scenario: Waiting
- **WHEN** A has added B on a deal with 12 in, and B has not answered
- **THEN** the page still says 12 in

#### Scenario: Confirmed
- **WHEN** B says yes
- **THEN** the page says 14 in, and A and B are each told "It's on"

### Requirement: Adding up to three people
A person SHALL have at most three people added on one event who are waiting or have said yes. The same person SHALL NOT be added twice by the same sender on the same event.

#### Scenario: A fourth person
- **WHEN** a person with three tabs tries to add a fourth
- **THEN** the sheet says three is the most, and nothing is sent

#### Scenario: A place frees up
- **WHEN** one of the three says no and the sender adds someone else
- **THEN** the new person is accepted

### Requirement: Answering from a link with no account
The invitation email's two answers SHALL each open a page showing the event, the same nudge line as the email, I'm in and Not this time, with no sign-in and no install. An email link SHALL NOT act until a button on the page is pressed. One yes SHALL answer every person who picked the reader for that event. After a yes the page SHALL link to the deal page, where the reader can press Maybe for people of their own.

#### Scenario: A yes with no account
- **WHEN** a person with no Loopd account opens the link and presses I'm in
- **THEN** their yes is recorded for everyone who picked them, and the page links to the deal

#### Scenario: A mail scanner opens the link
- **WHEN** the link is fetched and no button is pressed
- **THEN** no answer is recorded

### Requirement: The invitation is a nudge
An invitation email SHALL say that someone wants the reader at the event and SHALL NOT state a condition. Its subject SHALL be that sentence alone. The email SHALL fit one phone screen and carry no logo: a lead-in naming who wants the reader there, the event's name and picture, its day, time and place, the deal and its count, the two answers, Privacy and Don't send me these. It SHALL read the same when a mail program hides the picture.

#### Scenario: One close friend
- **WHEN** Maya, who is close to Sam, picks Sam for Innovation Wrap Up
- **THEN** Sam's email has the subject "Maya wants you there" and nowhere says "if you do"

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

### Requirement: Don't send me these
Every invitation SHALL carry "Don't send me these", also as the unsubscribe header. Pressing it SHALL stop all later invitations to that address. The sender SHALL NOT be told; the pick ends as no answer.

#### Scenario: Opted out
- **WHEN** a person who pressed "Don't send me these" is picked again by anyone
- **THEN** no message is sent to them

### Requirement: Matching confirms everyone whose conditions hold, together
The people a person added are the people they want to go with: the person SHALL be confirmed when at least one of them is in. After every answer, the system SHALL work out who is confirmed: starting from everyone going or who said yes or Maybe, it SHALL remove anyone who added people none of whom is in the set, repeat until nobody is removed, and confirm who remains. The set confirmed together SHALL be recorded with its time.

#### Scenario: The first yes
- **WHEN** A adds B, C and D, and C says yes
- **THEN** A and C are confirmed together, and B and D can still say yes

#### Scenario: Two maybes that name each other
- **WHEN** A says Maybe adding B, and B says Maybe adding A
- **THEN** A and B are confirmed together

#### Scenario: A chain
- **WHEN** A adds B, B says Maybe adding C, and C says yes
- **THEN** A, B and C are confirmed at the same moment, and none was confirmed before C's yes

#### Scenario: Nobody yet
- **WHEN** A adds B and C, and neither has answered
- **THEN** A is not confirmed

### Requirement: Everyone confirmed is told
Each person confirmed together SHALL be told once, "It's on", naming the others confirmed with them.

#### Scenario: It's on
- **WHEN** A, B and C are confirmed together
- **THEN** each of the three gets one "It's on" naming the other two

### Requirement: A no or no answer tells the sender
When a person says Not this time, each sender who picked them SHALL be told gently and offered Go anyway and Pick someone else. A person who has not answered by the deadline SHALL expire quietly; the sender SHALL be told "No answer from [name]" and offered Go anyway. The deadline SHALL be three hours before the event starts, or its start when that is sooner than three hours away.

#### Scenario: A no
- **WHEN** B presses Not this time
- **THEN** A gets one message with Go anyway and Pick someone else, and B hears nothing more

#### Scenario: No answer
- **WHEN** the deadline passes with no answer from B
- **THEN** A gets "No answer from B" with Go anyway

#### Scenario: Go anyway
- **WHEN** A presses Go anyway
- **THEN** A is going, as if they had pressed I'm in

### Requirement: Picks stay private
A pick SHALL be visible only to the sender until the picked person says yes. Nobody else, and no count shown to others, SHALL reveal who picked whom.

#### Scenario: A third person looks
- **WHEN** A has added B and a third student opens the deal page
- **THEN** nothing they see says A added anyone

### Requirement: No friend's address is typed on a deal page
On a deal page, Loopd SHALL send an invitation only to an address its owner gave when they said I'm in or Maybe on that deal, or, for a pick made by a known classmate, the address the organizer holds for that classmate in the deal's class directory. It SHALL keep no address for a person reached by a shared link until that person answers with their own.

#### Scenario: A shared link
- **WHEN** a friend outside the class opens a link the sender shared and says I'm in with their Cornell email
- **THEN** that is the first time Loopd holds their address

#### Scenario: A classmate
- **WHEN** Nat, on his link, picks Lydia from the class
- **THEN** her invitation goes to the address in the class directory, and nobody typed it

### Requirement: History is kept
Picks, invitations (who was named in it, how many were counted, sent, opened, answered, answer), commitments (I'm in, Maybe, Can't, each kept and never overwritten), matches and attendance SHALL be recorded, and every change of state SHALL be added to a log with its time. Nothing in the log SHALL be changed or removed.

#### Scenario: A changed mind
- **WHEN** a person says yes and later Can't
- **THEN** the log holds both, in order

### Requirement: Attendance ticks and an export
The organizer SHALL be able to tick who showed up for an event. An export as CSV SHALL give how many invitation emails were sent, how many were opened, how many readers said yes, how many were confirmed and how many of those attended, with the same counts split by whether the email named a sender.

#### Scenario: The export
- **WHEN** ten invitations went out naming a sender with four yeses of whom three were ticked, and ten naming nobody with two yeses of whom one was ticked
- **THEN** the CSV has a "named" row of 10, 4, 3 and a "not named" row of 10, 2, 1

### Requirement: Sending is switched on separately
With `PACT_MAIL_SENDING` off, invitations SHALL be queued and none sent. The wait SHALL be set by `PACT_MAIL_WAIT_MINUTES`, 120 when unset.

#### Scenario: Sending off
- **WHEN** sending is off and a proven sender adds a person
- **THEN** the invitation is queued with its send time, and no email leaves

### Requirement: Phase 2, three answers on the extension card
On the page of an event Loopd lists, the extension card SHALL offer I'm in, Maybe and Can't, on the same engine. Each press SHALL be kept as a commitment with its type, where it was pressed and when. On a members-only CampusGroups event, Maybe SHALL be shown turned off with one line saying that members-only events stay on the laptop, and nothing about the event SHALL be sent. On an event Loopd has not seen, it SHALL be turned off with one line saying to press I'm in first.

#### Scenario: The three buttons
- **WHEN** a connected student opens the page of an event Loopd lists
- **THEN** the card shows I'm in, Maybe and Can't

#### Scenario: A members-only event
- **WHEN** a student opens a members-only CampusGroups event page
- **THEN** Maybe cannot be pressed, the line says why, and Loopd's server received nothing about the event

### Requirement: Phase 2, a number and picked people must both hold
A person who holds a Go with number on an event and has also picked people SHALL be confirmed only when at least one person they picked is in and at least their number are going. The record of the match SHALL say, for each person, which conditions held and where each was set.

#### Scenario: People in, number short
- **WHEN** A holds "at least 4" from the side panel and picked B on the card, B says yes, and only two would be going
- **THEN** A is not confirmed

#### Scenario: Both hold
- **WHEN** two more people then go
- **THEN** A is confirmed, and the match records a people condition from the card and a count condition of 4 from the side panel

