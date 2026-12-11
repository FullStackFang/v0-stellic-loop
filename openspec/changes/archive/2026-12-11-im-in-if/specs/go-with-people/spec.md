## MODIFIED Requirements

### Requirement: Go with is the same from every place it is offered
Go with SHALL be offered on feed events in the side panel and on the campus page, and SHALL do the same thing from each. The card on the event's own page SHALL NOT offer Go with: it offers I'm in, I'm in if… and Can't (openspec im-in-if). When the person holds a Go with number on the event, the card SHALL show it as a line, and Can't in the card SHALL take them off the event's plan as Can't does in the side panel.

#### Scenario: From the side panel
- **WHEN** a connected student presses Go with on a feed event in the side panel
- **THEN** they are in that event's want and plan

#### Scenario: The card shows the number, not the control
- **WHEN** a student who pressed Go with "at least 3" in the side panel opens that event's page
- **THEN** the card says they would go if at least 3 go, and offers no Go with control

### Requirement: Going works as for any plan on a want
Settling, going, the "it's on" email, Can't, Stay, check-in and the step log SHALL work for an event's plan exactly as for any plan on a want, with one exception: a person who has also named people on the event (openspec im-in-if) SHALL be made going only when everyone they named is in as well as their number being met. "Same time next week" SHALL NOT be asked for an event's plan. The want SHALL close when its event ends.

#### Scenario: Enough are in
- **WHEN** the fourth person presses Go with and every person's minimum is 4 or less
- **THEN** all four are going, each hears once, and the event shows "Going" to each of them

#### Scenario: No next week for events
- **WHEN** an event that went ends
- **THEN** nobody is asked "same time next week" and its want closes

#### Scenario: The number is met but a named person is not in
- **WHEN** a person holds "at least 2", has named Sam, two others are going and Sam has not answered
- **THEN** the person is not going yet
