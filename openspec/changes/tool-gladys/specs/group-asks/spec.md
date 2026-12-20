## ADDED Requirements

### Requirement: Loopd may send scheduled reminders for asks with chasing on
For an ask with chasing on (a vote or a signature ask), Loopd SHALL send reminders itself on the schedule in tool-vote, through each person's chosen way, naming nobody. Asks without chasing SHALL keep what they have today: the one reminder Loopd sends before closing, and the asker's copy-to-WhatsApp reminder.

#### Scenario: An ordinary ask
- **WHEN** a member asks the group "Pizza or tacos?" with no chasing
- **THEN** Loopd sends its one reminder as before and nothing more, and the asker's reminder control works as before
