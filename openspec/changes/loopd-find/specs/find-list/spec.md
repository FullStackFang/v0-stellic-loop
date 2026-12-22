## ADDED Requirements

### Requirement: Saving an event
A person SHALL be able to save any event to their list with one press, and remove it with one press. Saving counts as being interested. It SHALL NOT ask whether they are going.

#### Scenario: Save and remove
- **WHEN** a person presses save on a pick and then presses it again
- **THEN** the event joins their list and then leaves it

### Requirement: Your list
Your list SHALL open over the page and hold saved events that have not passed, soonest first; "Not on yet" wants, each with "Stop"; the hosts the person follows, each with "Stop"; "Show my name"; and "Keep it in my calendar". Past saved events SHALL be kept under one "Past" pill.

#### Scenario: A list with everything
- **WHEN** a person has saved two events, wants pottery and follows Prospect Park Alliance
- **THEN** the list shows the two events by date, then pottery, then Prospect Park Alliance

#### Scenario: A saved event is cancelled
- **WHEN** a saved event is cancelled by its source
- **THEN** it stays on the list marked "Cancelled"

### Requirement: Keep it in my calendar
A signed-in person SHALL be able to turn on a private calendar address that holds everything they save and stays up to date. Turning it off SHALL make the old address stop working.

#### Scenario: Saving later
- **WHEN** a person who has turned it on saves another event
- **THEN** that event is in the calendar at its next refresh

#### Scenario: Turned off
- **WHEN** they turn it off
- **THEN** the address no longer returns their events

### Requirement: Following a host
A signed-in person SHALL be able to follow the host of an event, and its new events SHALL be included in their weekly email. The page SHALL NOT suggest that the host is on Loopd or works with Loopd. A source that only lists others' events SHALL read "Lists this", not "Runs this".

#### Scenario: NYC Parks
- **WHEN** an event comes from the NYC Parks file with no named host
- **THEN** its panel reads "Lists this"

### Requirement: The people line
To a signed-out person, an event SHALL show only how many people are interested ("4 interested"), and nothing below two. To a signed-in person it SHALL show the first names and faces of people in their networks who show their name, and the rest as a number ("Sam, Omar +2"). A person's networks SHALL be their confirmed school, with the schools grouped with it, and the Loopd groups they are in. Loopd SHALL NOT read a person's contacts.

#### Scenario: Signed out
- **WHEN** four people have saved an event and a signed-out person sees it
- **THEN** it reads "4 interested", with no name or face

#### Scenario: Two classmates
- **WHEN** two of the four are the viewer's classmates and show their names
- **THEN** it reads "Sam, Omar +2"

#### Scenario: Outside the network
- **WHEN** a person who shares no school or group with them sees the same event
- **THEN** it reads "4 interested"

### Requirement: Names are off until a person says otherwise
A person's name SHALL be hidden by default. At their first save while signed in, Find SHALL ask once whether classmates may see it is them, with "Show my name" and "Just count me", each shown as classmates would see it. Closing the question SHALL mean "Just count me". The choice SHALL cover everything they save and want, and SHALL be changeable from Your list with immediate effect.

#### Scenario: Closed without an answer
- **WHEN** a person closes the question
- **THEN** they are counted, not named, and are not asked again

#### Scenario: Saved before signing in
- **WHEN** a person saves an event signed out and then signs in
- **THEN** the event is on their list and the question is asked then

#### Scenario: Changing it later
- **WHEN** a person turns "Show my name" off
- **THEN** their name is gone from every event and want at the next load

### Requirement: Hide me on this one
A person who shows their name SHALL be able to hide it on a single saved event. They SHALL still be counted there and named elsewhere.

#### Scenario: One private event
- **WHEN** a person hides themself on one event
- **THEN** classmates see one more in the number and not their name, on that event only

### Requirement: Ask to go
Where an event shows people the viewer can see by name, the viewer SHALL be able to ask them to go. Before anything is sent, Find SHALL say who will see that it is them ("Sam and Omar will see it's you") and need a second press. Only named people SHALL be asked. The ask SHALL appear in the asked person's list with yes and no. A yes SHALL show both as going together. A no SHALL NOT be reported; the ask simply stays "Asked".

#### Scenario: The warning
- **WHEN** a person who chose "Just count me" presses "Ask to go"
- **THEN** they read who will see it is them, and nothing is sent until they press "Ask them"

#### Scenario: A yes
- **WHEN** Sam says yes
- **THEN** the asker's event reads "Going with Sam"

#### Scenario: A no
- **WHEN** Omar says no
- **THEN** the asker still sees "Asked" and is not told

#### Scenario: The rest are left alone
- **WHEN** two more people are interested and not named
- **THEN** they are not asked and the asker is not told who they are

### Requirement: Going alone
When a person answers that having nobody to go with stops them, events that people in their networks have saved SHALL rank ahead of equally fitting ones.

#### Scenario: Nobody to go with
- **WHEN** a signed-in person gives that answer
- **THEN** an event a classmate has saved comes before an equal one nobody they know has saved
