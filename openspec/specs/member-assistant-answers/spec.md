# member-assistant-answers Specification

## Purpose
TBD - created by archiving change tool-members. Update Purpose after archive.
## Requirements
### Requirement: Members answer through their own assistant
The group connector SHALL offer members `list_open_asks`, `answer_ask` (an answer and optional conditions text, returning the parsed conditions unconfirmed), `confirm_conditions`, `propose_session` and `my_status`, under the same membership and visibility rules as the site.

#### Scenario: Answer from Claude
- **WHEN** a member tells their assistant "put me in for build night if Maya's going"
- **THEN** `answer_ask` returns the parsed condition "Maya going", and the answer counts only after `confirm_conditions`

### Requirement: Anyone's assistant can ask what is on, counts only
Without a member token, an assistant SHALL be able to ask what a group has on, when, how many are going and how to join, and SHALL receive counts only, never names.

#### Scenario: Outside agent
- **WHEN** a student's assistant asks what the AI club has this week
- **THEN** it gets the events, times, counts and join links, and no names

### Requirement: A one-page workshop guide
The repo SHALL hold a one-page guide for connecting a personal assistant to a group, written for a live workshop.

#### Scenario: Build night
- **WHEN** the AI club runs its build night
- **THEN** attendees can follow the guide to connect and answer one ask through their assistant

