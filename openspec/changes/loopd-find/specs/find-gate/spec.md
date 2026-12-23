## ADDED Requirements

### Requirement: Admins only at first
Until the founder opens it, `/find` and everything under it SHALL open only for an admin, except a link an admin has sent, which SHALL open for anyone who holds it. Anyone else SHALL get the not-found page.

#### Scenario: A member before the gate
- **WHEN** a signed-in member who is not an admin opens `/find`
- **THEN** they get the not-found page

### Requirement: Public events are open; school things need a confirmed school
Once the gate is built, anyone SHALL be able to see the three from public sources and answer a link without signing in. Sending SHALL need only a first name. Sign-in SHALL be asked for only to add an event or to see a school's events. A school's sources SHALL be shown only to a signed-in person confirmed for it, by their email or by the founder's approval. Students and alumni SHALL count alike.

#### Scenario: Signed out
- **WHEN** a signed-out person opens `/find` and sends one to a friend
- **THEN** it is sent, and they were never asked to sign in

#### Scenario: A school email
- **WHEN** a person signs in with a Cornell address
- **THEN** Cornell events can be among their three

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
Admin SHALL list waiting requests with the person's name, email, school and LinkedIn address, each with "Approve" and "Decline". Approving SHALL give the person that school, which opens that school's sources. Declining SHALL let the person ask again.

#### Scenario: Approved
- **WHEN** an admin approves a Cornell request
- **THEN** on that person's next visit to `/find` Cornell events can be among their three

#### Scenario: Declined
- **WHEN** an admin declines a request
- **THEN** the person sees the form again with a line saying it could not be confirmed
