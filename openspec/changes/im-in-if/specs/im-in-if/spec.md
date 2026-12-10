## ADDED Requirements

### Requirement: Granny Annie's is the test
The feature SHALL be proven on the real page `/deal/granny-annies` before it is offered anywhere else. One automated test SHALL walk the whole mechanic on that deal's own data, and the founder SHALL walk the same steps by hand on the page.

#### Scenario: The walk on Granny Annie's
- **WHEN** on `/deal/granny-annies` with 12 in, Maya presses Maybe, adds Priya, Sam and Dev, and sends; then Sam says I'm in from his link
- **THEN** the page says 12 in until Sam's yes and 14 in after it, Maya and Sam are each told "It's on" once, and no page or message Sam could reach before his yes carried Maya's name when she chose to stay anonymous

#### Scenario: The walk with only a no
- **WHEN** in the same walk Sam presses Not this time and nobody else answers
- **THEN** the page stays at 12 in, Maya is told once with Go anyway and Pick someone else, and Go anyway makes it 13 in

### Requirement: Maybe opens one thing at a time
On a deal page the three answers SHALL be three pills in one row: I'm in, Maybe, Can't. No field SHALL be shown in the deal card before a press. Maybe SHALL open a sheet over the page, headed "I'd go with…", that shows one person at a time, with Skip and a button that adds that person. Each person added SHALL become a tab along the top of the sheet. At the end of the tabs, a dots pill SHALL open a search by name, a link to send to someone who is not on the page yet, and a line to say it in one's own words. Done SHALL be offered from the first person added. After Done the sheet SHALL ask for one thing, the person's own Cornell email, and send. There SHALL be no control for how many of the people it takes. The look is `/demo/mockups-im-in-if.html`, look A.

#### Scenario: Adding three people
- **WHEN** a person presses Maybe, adds Priya, adds Sam, and Dev is on the card
- **THEN** the sheet shows tabs for Priya, Sam and Dev, the dots, Done, Skip and "Dev too", and nothing else

#### Scenario: The dots
- **WHEN** the person presses the dots and types "Li"
- **THEN** Lina is offered to add, with "Someone not here yet" and "Say it your way" under her

#### Scenario: The page does not change shape
- **WHEN** the sheet is open or closed
- **THEN** the deal card is the same height as before the press

### Requirement: Who can be added on a deal page
The people shown in the sheet SHALL be those who have said I'm in or Maybe on the same deal, by first name and face, and SHALL be shown only inside the sheet. A person who is not among them SHALL be reached by a link the sender shares themselves; no address of theirs is typed or kept.

#### Scenario: Someone not here yet
- **WHEN** a person presses "Someone not here yet"
- **THEN** they get a link to send, and Loopd sends that friend nothing

### Requirement: On a deal the sender proves their address first
On a deal page, no invitation SHALL be sent until the sender has pressed a link sent to the address they typed as their own. Until then the sender SHALL NOT count as having said yes-if.

#### Scenario: Someone types another person's address
- **WHEN** a person types sam@cornell.edu as their own, names two friends, and Sam never presses the link
- **THEN** no friend receives anything, and the friends' addresses are deleted at the deadline

#### Scenario: Proven
- **WHEN** the sender presses "Send your invitations" in their email
- **THEN** one invitation is queued for each friend they named

### Requirement: On a deal only confirmed people are counted
A person who said I'm in if… on a deal SHALL NOT be counted in the deal's number or shown a chair until they are confirmed. When confirmed they SHALL be counted exactly as if they had pressed I'm in. A friend who says yes and names nobody SHALL be counted at once.

#### Scenario: Waiting
- **WHEN** A has named B on a deal with 12 in, and B has not answered
- **THEN** the page still says 12 in

#### Scenario: Confirmed
- **WHEN** B says yes
- **THEN** the page says 14 in, and A and B are each told "It's on"

### Requirement: The group wording on a deal uses the deal's school
On a deal, the group wording SHALL read "Someone from [the deal's school] will go to [event] if you do." and SHALL be allowed for any sender whose address is proven.

#### Scenario: Anonymous on Granny Annie's
- **WHEN** a proven sender chooses Keep me anonymous on Granny Annie's
- **THEN** the wording is "friend" or "group", and the group line says "Someone from Cornell"

### Requirement: Three answers on the card
On the page of an event Loopd lists, the card SHALL offer I'm in, I'm in if… and Can't. Each press SHALL be kept as a commitment with its type, where it was pressed and when, and an earlier commitment SHALL NOT be overwritten.

#### Scenario: The three buttons
- **WHEN** a connected student opens the page of an event Loopd lists
- **THEN** the card shows I'm in, I'm in if… and Can't

#### Scenario: Can't is kept
- **WHEN** the student presses Can't after an earlier I'm in if…
- **THEN** both commitments are on record, each with its time, and the student's named people are no longer conditions

### Requirement: Adding up to three people
A person SHALL have at most three people added on one event who are waiting or have said yes. The same person SHALL NOT be added twice by the same sender on the same event.

#### Scenario: A fourth person
- **WHEN** a person with three tabs tries to add a fourth
- **THEN** the card says three is the most, and nothing is sent

#### Scenario: A place frees up
- **WHEN** one of the three says no and the sender adds someone else
- **THEN** the new person is accepted

### Requirement: One pill for how the invitations read
The last step of the sheet SHALL carry one pill, "Sent as: whatever reads best", which pressed again reads "Sent as: my name" and then "Sent as: anonymous". It SHALL apply to every invitation in that send. After sending, the deal card SHALL say who the person is in with and that nobody sees this unless they say yes.

#### Scenario: Back on the page
- **WHEN** Maya has sent to Priya, Sam and Dev
- **THEN** the deal card reads "Maybe · You'd go with Priya, Sam or Dev", with Go anyway and Can't, and "The first yes makes it on. Nobody sees this unless they say yes."

### Requirement: Off where it cannot work
On a members-only CampusGroups event, I'm in if… SHALL be shown turned off with one line saying that members-only events stay on the laptop, and nothing about the event SHALL be sent. On an event Loopd has not seen, it SHALL be turned off with one line saying to press I'm in first.

#### Scenario: A members-only event
- **WHEN** a student opens a members-only CampusGroups event page
- **THEN** I'm in if… cannot be pressed, the line says why, and Loopd's server received nothing about the event

### Requirement: Answering from a link with no account
Each named person SHALL get one email with a link. The link SHALL open a page showing the event, the invitation line, Yes, I'm in and Not this time, with no sign-in and no install. An email link SHALL NOT act until a button on the page is pressed. After a yes, the person SHALL be able to name up to three people of their own.

#### Scenario: A yes with no account
- **WHEN** a person with no Loopd account opens the link and presses Yes, I'm in
- **THEN** their yes is recorded and the page offers to name their own people

#### Scenario: A mail scanner opens the link
- **WHEN** the link is fetched and no button is pressed
- **THEN** no answer is recorded

### Requirement: One message per named person
At most one invitation message SHALL be sent per sender, recipient and event. No reminder SHALL be sent. Every message to a named person SHALL carry "Don't send me these", and pressing it SHALL stop all later invitations to that address.

#### Scenario: No repeat
- **WHEN** an invitation has gone out and the deadline approaches with no answer
- **THEN** no second message is sent

#### Scenario: Opted out
- **WHEN** a person who pressed "Don't send me these" is named again by anyone
- **THEN** no message is sent to them

### Requirement: Matching confirms everyone whose conditions hold, together
The people a person added are the people they want to go with: the person SHALL be confirmed when at least one of them is in. After every answer, the system SHALL work out who is confirmed: starting from everyone going or who said yes or maybe, it SHALL remove anyone who added people none of whom is in the set, repeat until nobody is removed, and confirm who remains. The set confirmed together SHALL be recorded with its time.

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

### Requirement: A number and named people must both hold
A person who holds a Go with number on an event and has also named people SHALL be confirmed only when everyone they named is in and at least their number are going. The record of the match SHALL say, for each person, which conditions held and where each was set.

#### Scenario: People in, number short
- **WHEN** A holds "at least 4" from the side panel and named B on the card, B says yes, and only two would be going
- **THEN** A is not confirmed

#### Scenario: Both hold
- **WHEN** two more people then go
- **THEN** A is confirmed, and the match records a people condition from the card and a count condition of 4 from the side panel

### Requirement: Everyone confirmed is told
Each person confirmed together SHALL be told once, "It's on: you, [names]".

#### Scenario: It's on
- **WHEN** A, B and C are confirmed together
- **THEN** each of the three gets one "It's on" naming the other two

### Requirement: A no or no answer tells the sender
When a named person says Not this time, the sender SHALL be told gently and offered Go anyway and Pick someone else. A named person who has not answered by the deadline SHALL expire quietly; the sender SHALL be told "No answer from [name]" and offered Go anyway. The deadline SHALL be three hours before the event starts, or its start when that is sooner than three hours away.

#### Scenario: A no
- **WHEN** B presses Not this time
- **THEN** A gets one message with Go anyway and Pick someone else, and B hears nothing more

#### Scenario: No answer
- **WHEN** the deadline passes with no answer from B
- **THEN** A gets "No answer from B" with Go anyway

#### Scenario: Go anyway
- **WHEN** A presses Go anyway
- **THEN** A is going, as if they had pressed I'm in

### Requirement: Named people stay private
A named person SHALL be visible only to the sender until that person says yes. Nobody else, and no count shown to others, SHALL reveal who was named.

#### Scenario: A third person looks
- **WHEN** A has named B and a third student opens the event
- **THEN** nothing they see says A named anyone

### Requirement: An anonymous sender is never shown to the recipient
When a sender chose Keep me anonymous, or the wording drawn does not carry their name, their name SHALL NOT appear in any email, page, address or answer from the server that the recipient can reach before they are confirmed together.

#### Scenario: Looking everywhere
- **WHEN** a sender with a one-of-a-kind name chooses Keep me anonymous and the recipient opens the email, the link's page and says yes without yet being confirmed
- **THEN** that name is in none of: the email's subject, text, HTML or headers, the link, the page, or any answer to the page's buttons

### Requirement: The wording is drawn at random and recorded
For Whatever works best, the system SHALL choose one wording with equal chance among those allowed, and SHALL store the wording, the ones it was chosen from and the exact line when the invitation is queued. Show my name SHALL always send the named wording. Keep me anonymous SHALL choose only among wordings without the name. The group wording SHALL be allowed only when sender and recipient share a Loopd group of at least five members. A new wording SHALL be addable as one entry with its own rule for when it is allowed.

#### Scenario: Whatever works best, no group
- **WHEN** many invitations are queued with Whatever works best and no shared group
- **THEN** about half are "named" and half "friend", none is "group", and each row records which

#### Scenario: Fixed choices
- **WHEN** a sender chooses Show my name
- **THEN** the wording is "named", recorded as fixed

#### Scenario: Anonymous with a group
- **WHEN** a sender chooses Keep me anonymous and shares a twelve-member group with the recipient
- **THEN** the wording is "friend" or "group", never "named"

### Requirement: The invitation is a nudge
An invitation email SHALL say that someone wants the reader at the event and SHALL NOT state a condition. Its subject SHALL be that sentence alone. The email SHALL fit one phone screen and carry no logo: a lead-in naming who wants the reader there, the event's name and picture, its day, time and place, the deal and its count, the two answers, Privacy and Don't send me these. It SHALL read the same when a mail program hides the picture.

#### Scenario: One close friend
- **WHEN** Maya, who is close to Sam, picks Sam for Innovation Wrap Up
- **THEN** Sam's email has the subject "Maya wants you there" and nowhere says "if you do"

### Requirement: Names only for close ties
A sender SHALL be named in an invitation only when the sender and the reader are marked close. Any other sender SHALL be counted and never named, in the subject, the body, the plain text and the page the answers open.

#### Scenario: Not close
- **WHEN** Dev, who is not marked close to Sam, picks Sam
- **THEN** Sam's email reads "Someone wants you there" and carries Dev's name nowhere

#### Scenario: A mix
- **WHEN** Maya (close), Dev and Priya (not close) pick Sam
- **THEN** Sam's email reads "Maya and 2 others want you there"

### Requirement: Invitations wait and arrive as one
A pick SHALL NOT be emailed when it is made. It SHALL wait two hours, and every pick of the same reader for the same event in that time SHALL arrive as one email. A pick taken back during the wait SHALL send nothing. A reader SHALL get at most one invitation email per event per day.

#### Scenario: Three in the wait
- **WHEN** three people pick Sam for the same event within two hours
- **THEN** Sam gets one email, two hours after the first pick

#### Scenario: Taken back
- **WHEN** Maya adds Sam and takes him off ten minutes later
- **THEN** Sam gets nothing

### Requirement: The research line is shown
The sender's screen and the recipient's page SHALL both carry: "We sometimes test different wordings to learn what helps groups form. Your answers may be used for research." with a link to the privacy page.

#### Scenario: On both sides
- **WHEN** a sender opens I'm in if… and a recipient opens their link
- **THEN** both see the line and the link

### Requirement: No friend's address is typed on a deal page
On a deal page, Loopd SHALL send an invitation only to an address its owner gave when they said I'm in or Maybe on that deal. It SHALL keep no address for a person reached by a shared link until that person answers with their own. (Typed friend addresses, used once and deleted when unanswered, remain for the extension card in phase 2.)

#### Scenario: A shared link
- **WHEN** a friend opens a link the sender shared and says I'm in with their Cornell email
- **THEN** that is the first time Loopd holds their address

### Requirement: History is kept
Named people, invitations (wording, channel, sent, opened, answered, answer), commitments, matches and attendance SHALL be recorded, and every change of state SHALL be added to a log with its time. Nothing in the log SHALL be changed or removed, other than deleting a typed address.

#### Scenario: A changed mind
- **WHEN** a person says yes and later Can't
- **THEN** the log holds both, in order

### Requirement: Attendance ticks and an export per wording
The organizer SHALL be able to tick who showed up for an event, for people with and without accounts. An export as CSV SHALL give, per wording, how many invitations were sent, how many said yes and how many of those attended, counting only wordings drawn at random, and SHALL say at its top that it cannot compare a number against named people.

#### Scenario: The export
- **WHEN** ten random invitations went out as "named" with four yeses of whom three were ticked, and ten as "friend" with two yeses of whom one was ticked
- **THEN** the CSV has a "named" row of 10, 4, 3 and a "friend" row of 10, 2, 1

### Requirement: Sending and the random draw are switched on separately
With sending off, invitations SHALL be queued and none sent. With the random draw off, Whatever works best SHALL send the named wording, recorded as a default and left out of the export's counts.

#### Scenario: Before the review
- **WHEN** both switches are off and a student names a friend with Whatever works best
- **THEN** the invitation is queued as "named", marked default, and no email leaves
