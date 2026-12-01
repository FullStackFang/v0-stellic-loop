## MODIFIED Requirements

### Requirement: Five tools for going out
The system SHALL offer an assistant connection for the campus side with exactly six tools: `find`, `whos_in`, `interested`, `join`, `close_loop` and `find_groups`. It SHALL be separate from the team connection, which SHALL keep its tools unchanged.

#### Scenario: Listing the tools
- **WHEN** an assistant connects to the campus address and lists tools
- **THEN** it receives those six and no others

#### Scenario: The team connection
- **WHEN** an assistant lists the team connection's tools after this change
- **THEN** they are the same as before
