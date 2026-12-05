## ADDED Requirements

### Requirement: One consent at Connect
Before the extension sends anything from a reader, the person SHALL be shown, at Connect, what is read and sent in plain words, and SHALL be able to connect without it. The consent and the version of its words SHALL be recorded.

#### Scenario: Not now
- **WHEN** the person presses "Not now" on the consent
- **THEN** the extension connects and works as before, and no reader sends anything

#### Scenario: Words change
- **WHEN** the consent's words change
- **THEN** readers stop sending until the person agrees to the new words

### Requirement: Remove me, without an account
A person who never joined SHALL be able to remove their code by giving their own profile link on the service, without signing in. The code's ties SHALL be deleted and the code refused from then on, and the page SHALL NOT say whether the code existed.

#### Scenario: A guest removes themselves
- **WHEN** someone pastes their Luma profile link on /remove-me
- **THEN** every tie with their code is deleted, their code is refused from then on, and the page says the same thing whether or not anything was found

### Requirement: Deletion cascades
Deleting a Loopd account SHALL delete its attendance from other services, the codes joined to it, and its ties.

#### Scenario: Account deleted
- **WHEN** a member deletes their account
- **THEN** none of their attendance, codes or ties remain
