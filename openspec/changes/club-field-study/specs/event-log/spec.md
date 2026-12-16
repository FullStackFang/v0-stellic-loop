## ADDED Requirements

### Requirement: Each count is replayed into the log
Each time a headcount is counted, the log SHALL receive one event with the ids and answers it counted, their parsed conditions, and the result (counted, dropped, unresolved). It SHALL NOT contain raw text a member typed.

#### Scenario: A drop chain
- **WHEN** one member leaves and two more drop
- **THEN** one count event records the inputs and that three are no longer counted
