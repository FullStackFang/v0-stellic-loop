## ADDED Requirements

### Requirement: One contact per email
The system SHALL keep at most one contact per email address, stored in small letters with spaces trimmed. A contact SHALL hold name, preferred name, employer, title, town and cohort when known, and SHALL exist with or without an account.

#### Scenario: The same address twice
- **WHEN** the class list names `AB12@Cornell.edu` and a deal pledge later uses `ab12@cornell.edu`
- **THEN** there is one contact for `ab12@cornell.edu`, and the pledge does not overwrite the directory's name or employer

### Requirement: A contact links to an account only by a verified email
The system SHALL set a contact's account only when a person signs in with that verified email. A typed email (pledge, invitation, form) SHALL never link a contact to an account. A contact already linked SHALL stay with its first account; a second account proving the same email SHALL be refused.

#### Scenario: A classmate signs in
- **WHEN** a person signs in with Google as `ab12@cornell.edu` and an unlinked contact has that email
- **THEN** the contact is linked to that person and stamped with the time

#### Scenario: A typed email does not link
- **WHEN** someone types `ab12@cornell.edu` on a deal page
- **THEN** no contact is linked to any account

### Requirement: The class list loads as a cohort
The EMBA NYC 2027 class list SHALL load as 60 contacts with cohort `emba-nyc-2027`. Loading it again SHALL update their directory fields and SHALL keep the admin's pull, notes, ties and placements.

#### Scenario: Loading twice
- **WHEN** the class list SQL is run a second time after the admin marked someone "Pulls people in"
- **THEN** there are still 60 contacts and the mark is unchanged

### Requirement: The admin marks pull and notes
On `/c/admin/directory` the admin SHALL be able to set each contact's pull (Not sure, Quiet, Joins in, Pulls people in) and a note of up to 1000 characters. Anyone who is not the admin SHALL be told the page does not exist, and every action SHALL check the admin again.

#### Scenario: A member opens the directory
- **WHEN** a signed-in person who is not the admin opens `/c/admin/directory`
- **THEN** they get the not-found page

### Requirement: A contact can be removed by its owner
`/remove-me` SHALL delete the contact for an email, with its ties and placements, once a link sent to that address is pressed.

#### Scenario: Removal
- **WHEN** a classmate confirms removal of `ab12@cornell.edu`
- **THEN** their contact, stated ties and group placements are gone
