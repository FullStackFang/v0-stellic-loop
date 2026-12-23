## ADDED Requirements

### Requirement: One link
"Send to a friend" SHALL make one link for that thing at that time, hand it to the phone's own share sheet, or copy it on a laptop. The sender SHALL be in from the start. In a chat the link SHALL preview with the picture, time, what it is and the sender's first name. The link SHALL be unguessable and kept out of search engines.

#### Scenario: Sent to a chat
- **WHEN** Sam sends board games to a group chat
- **THEN** the chat shows a card reading "Tonight, 8:00 pm", "Board games", "Sam's in. You?"

### Requirement: In or not
Anyone with the link SHALL be able to answer "I'm in" or "Not tonight" with a first name and no account. There SHALL be no "maybe" or "interested". An answer SHALL be changeable from the same device until the start.

#### Scenario: A friend without an account
- **WHEN** Maya opens the link, types "Maya" and presses "I'm in"
- **THEN** she is in, and was not asked to sign in or give a phone number

#### Scenario: Changing it
- **WHEN** Maya opens the link again and presses "I can't make it now"
- **THEN** she is no longer listed as in

### Requirement: One yes and it is on
The plan SHALL be on as soon as one person besides the sender is in. If only the sender is left, it SHALL go back to needing one more.

#### Scenario: The first yes
- **WHEN** Maya is the first to say she is in
- **THEN** the page reads "It's on" for Sam and for Maya

### Requirement: A no is private
"Not tonight" SHALL be seen only by the sender.

#### Scenario: Omar opens the link
- **WHEN** Maya has said not tonight and Omar opens the link
- **THEN** he sees who is in, and nothing about Maya

### Requirement: Nobody by the start, and it is gone
When nobody besides the sender is in at the start time, the link SHALL read that it did not happen this time and offer three new things. No one SHALL be told who did not answer.

#### Scenario: Eight o'clock
- **WHEN** it is 8:00 pm and only Sam is in
- **THEN** the link no longer takes answers and shows no names

### Requirement: The original event is honoured
For a real event, being in SHALL NOT be presented as a ticket. The page SHALL say when the event asks people to register and link to its page. If the event is cancelled at its source, the link SHALL say so.

#### Scenario: Registration needed
- **WHEN** the plan is a Luma event that needs registration
- **THEN** after "I'm in" the person sees "Register on Luma"

### Requirement: I'm here
From 30 minutes before the start until four hours after it, a person who is in SHALL be able to press "I'm here". A selfie SHALL be optional. A person who is here SHALL be able to check in others who said they were in, by pressing their names. No face recognition and no device location SHALL be used.

#### Scenario: One person for the table
- **WHEN** Sam takes a selfie and presses Maya's and Omar's names
- **THEN** all three are here

#### Scenario: No photo
- **WHEN** Maya presses "I'm here" without a photo
- **THEN** she is here

#### Scenario: Marked by mistake
- **WHEN** Omar was marked here and was not
- **THEN** he can take himself off

### Requirement: The selfie proves presence and nothing else
A selfie SHALL be visible only to the people marked here on that plan. Anyone of them SHALL be able to delete it at once. It SHALL be deleted after seven days, leaving who was here. It SHALL NOT be shown in Find, used to promote anything, or offered for sharing.

#### Scenario: Someone who said not tonight
- **WHEN** Maya said not tonight and opens the link next morning
- **THEN** she does not see the selfie

#### Scenario: A week later
- **WHEN** seven days have passed
- **THEN** the selfie is gone from the database

### Requirement: Names do not travel
The names on a link SHALL be shown only to people who hold it. Thirty days after the plan, names typed without an account SHALL be removed, keeping the counts.

#### Scenario: A month later
- **WHEN** 31 days have passed
- **THEN** the plan holds how many were in and how many were here, and no typed name
