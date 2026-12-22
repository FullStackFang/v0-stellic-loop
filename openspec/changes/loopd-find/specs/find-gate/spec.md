## ADDED Requirements

### Requirement: Admins only at first
Until the gate is built, `/find` and everything under it SHALL open only for an admin. Anyone else SHALL get the not-found page.

#### Scenario: A member before the gate
- **WHEN** a signed-in member who is not an admin opens `/find`
- **THEN** they get the not-found page

### Requirement: Public events are open; school things need a confirmed school
Once the gate is built, anyone SHALL be able to answer the questions, open events and see picks from New York public sources without signing in. Sign-in SHALL be asked for only when Find has something to keep or send: seeing who they know, following, email, the calendar address, or keeping a list beyond this browser. A school's sources, and the names of people at that school, SHALL be shown only to a signed-in person confirmed for it, by their email or by the founder's approval. Students and alumni SHALL count alike.

#### Scenario: Signed out
- **WHEN** a signed-out person opens `/find` and answers the questions
- **THEN** they get picks from public sources and were never asked to sign in

#### Scenario: A school email
- **WHEN** a person signs in with a Cornell address
- **THEN** Cornell sources join their wall

#### Scenario: Not confirmed
- **WHEN** a person signed in with a Gmail address and no approval opens `/find`
- **THEN** they can use it with public events, and can ask to be let in for their school

### Requirement: Asking to be let in
The request page SHALL ask for two things: the school, chosen from those Loopd has, and the person's LinkedIn profile address. After sending, it SHALL say the request is waiting; public events stay open to them. A person SHALL have one open request at a time.

#### Scenario: Sending a request
- **WHEN** a Gmail person picks Cornell, gives their LinkedIn address and sends
- **THEN** the page reads that the request is waiting, and the request is in admin

#### Scenario: Asking twice
- **WHEN** the same person opens the page again
- **THEN** they see the waiting state, not the form

### Requirement: The founder approves by hand
Admin SHALL list waiting requests with the person's name, email, school and LinkedIn address, each with "Approve" and "Decline". Approving SHALL give the person that school, which opens that school's sources and people. Declining SHALL let the person ask again.

#### Scenario: Approved
- **WHEN** an admin approves a Cornell request
- **THEN** on that person's next visit to `/find` Cornell sources are on their wall

#### Scenario: Declined
- **WHEN** an admin declines a request
- **THEN** the person sees the form again with a line saying it could not be confirmed
