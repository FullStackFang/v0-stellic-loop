## ADDED Requirements

### Requirement: Every search is a want
Each set of answers from a signed-in person SHALL be stored as a want with the answers, any words as typed, the reading (what, when, where, tags) and the time. Answers given while signed out SHALL be kept in that browser only, and SHALL be stored when the person signs in during the same visit.

#### Scenario: A search is kept
- **WHEN** a signed-in person types "a run club on a weekday evening"
- **THEN** a want exists with those words and a reading of running, weekday, evening

### Requirement: Changing the picks keeps the same want
Changing the picks SHALL update the same want, and the want SHALL keep every turn: its words, the reading after it, and the events shown. "Start over" SHALL start a new want.

#### Scenario: Narrowing
- **WHEN** a person says "nearer Midtown" beneath their run-club picks
- **THEN** the same want now reads running, weekday, evening, Midtown, and holds two turns

#### Scenario: A fresh start
- **WHEN** the person presses "Start over" and answers again
- **THEN** a second want is created

### Requirement: Not on yet
When a person names something they wish were on and nothing fits, Find SHALL say it is not on yet, SHALL ask what would make them go (for example someone to go with, or near them), and SHALL keep both as a "Not on yet" want. It SHALL NOT present another event as if it were the thing asked for.

#### Scenario: Pottery
- **WHEN** a person picks "Pottery", nothing fits, and they answer "Someone to go with"
- **THEN** the want reads pottery with the condition "someone to go with", and is shown as "Not on yet"

### Requirement: Still looking
A want whose latest turn found nothing that fits well SHALL stay open as "still looking" until the person closes it or 60 days pass. When an event that fits later arrives, the want SHALL show it the next time the person opens their list.

#### Scenario: Something turns up
- **WHEN** a person searched for pottery workshops and found none, and a pottery workshop is read in four days later
- **THEN** their list shows that workshop under the want

### Requirement: Others who want it too
Where other people's open wants are similar, Find SHALL show how many ("5 others want pottery too"). A first name and face SHALL show only for people in the viewer's networks who chose to show their name. Nobody's words or condition SHALL ever be shown. A count below two with nobody to name SHALL NOT be shown.

#### Scenario: A shared want
- **WHEN** five other people have open wants for pottery and none can be named to the viewer
- **THEN** the viewer sees "5 others want pottery too"

#### Scenario: Two of them can be named
- **WHEN** two of the five are classmates who show their names
- **THEN** the viewer sees "Omar, Theo and 3 more want pottery too"

#### Scenario: Below two
- **WHEN** only one other person has a similar want and cannot be named
- **THEN** no count is shown

### Requirement: What the founder sees
In admin, wants SHALL be listed by similar group with a count, each showing its words and its reading. The person SHALL be hidden until an admin opens one want.

#### Scenario: The grouped list
- **WHEN** an admin opens Wants
- **THEN** "pottery workshop · 7" is one row, opening to seven sets of words with no names

### Requirement: A person's own wants are theirs to remove
A person SHALL see every want of theirs and SHALL be able to remove any one. A removed want SHALL no longer count toward similar wants.

#### Scenario: Removing a want
- **WHEN** a person removes their pottery want
- **THEN** it is gone from their list and the count others see drops by one
