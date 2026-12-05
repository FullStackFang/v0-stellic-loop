# go-with-people Specification

## Purpose
TBD - created by archiving change events-across-cornell. Update Purpose after archive.
## Requirements
### Requirement: Go with people puts an event on the threshold engine
Pressing Go with on an event SHALL, in one step, put the person in the event's want with their own minimum and answer "I can" on the event's plan.
- The first press on an event SHALL create its want and plan on the event's own listing.
- There SHALL be at most one want per event.
- The want SHALL count against no person's limit of open wants.
- Its arm SHALL be drawn at random, as for any want.

#### Scenario: First press on an event
- **WHEN** a person presses Go with on an event nobody has pressed, with "at least 3"
- **THEN** the event has one want and one plan, the person is in it with minimum 3, and their answer is "I can"

#### Scenario: A second person joins
- **WHEN** a second person presses Go with on the same event
- **THEN** they join the same want and plan, and no second want is made

### Requirement: Go with is the same from every place it is offered
Go with SHALL be offered on feed events in the side panel, in the card on the event's own page, and on the campus page, and SHALL do the same thing from each. In the card, it SHALL replace "I'm in" for feed events. Plans posted by people SHALL keep "I'm in".

#### Scenario: From the card on CampusGroups
- **WHEN** a connected student presses Go with in the Loopd card on a CampusGroups event page that Loopd lists
- **THEN** they are in that event's want and plan, exactly as if they had pressed it in the side panel

### Requirement: Each person's minimum stays private
The person SHALL choose "I'd go if at least N go", with 2 when they don't choose. Only they SHALL see their number. Others SHALL see the count of people in and their faces.

#### Scenario: Another person views the event
- **WHEN** a person who has not pressed views an event that three people pressed, with minimums 2, 3 and 4
- **THEN** they see "3 would go" and no minimum

### Requirement: Going works as for any plan on a want
Settling, going, the "it's on" email, Can't, Stay, check-in and the step log SHALL work for an event's plan exactly as for any plan on a want. "Same time next week" SHALL NOT be asked for an event's plan. The want SHALL close when its event ends.

#### Scenario: Enough are in
- **WHEN** the fourth person presses Go with and every person's minimum is 4 or less
- **THEN** all four are going, each hears once, and the event shows "Going" to each of them

#### Scenario: No next week for events
- **WHEN** an event that went ends
- **THEN** nobody is asked "same time next week" and its want closes

### Requirement: Event wants live with their events
An event's want SHALL NOT appear in the Wants list, and SHALL be reached through its event.

#### Scenario: The Wants tab
- **WHEN** a person who pressed Go with on two events opens the Wants list
- **THEN** neither event's want is listed

### Requirement: Old "I'm in" on feed events moves to Go with
A person already in an older outing on a feed event who presses Go with SHALL be moved into the plan's outing.

#### Scenario: Moving an old outing
- **WHEN** a person in an older outing on a feed event presses Go with on it
- **THEN** they are in the plan's outing and no longer in the older one

