## MODIFIED Requirements

### Requirement: One sign-in door
The system SHALL show signed-out visitors to `/` the organizer landing page, whose sign-up and log-in lead to one sign-in screen at `/sign-in`. That screen SHALL speak to organizers: "Start your group" when the person came to start one, "Welcome back" otherwise, with Google, LinkedIn and Email on one line. There SHALL be no separate admin sign-in.

#### Scenario: Signed out at the front door
- **WHEN** a signed-out visitor opens `/`
- **THEN** they see the landing page, and its "Log in" opens `/sign-in`

#### Scenario: Came to start a group
- **WHEN** a visitor presses "Start your group"
- **THEN** the sign-in screen is headed "Start your group"

#### Scenario: The admin signs in at the same door
- **WHEN** the admin signs in on the sign-in screen
- **THEN** they land on a campus screen with the Admin link, and no other person sees that link
