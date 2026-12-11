# intent-reading Specification

## Purpose
TBD - created by archiving change conditional-intents. Update Purpose after archive.
## Requirements
### Requirement: A line is read into fixed fields
The system SHALL read a typed line into these fields, each empty when the line does not say it: what (the title), tags, day, time, place, cost, fewest people, most to pay. Reading SHALL always be possible by fixed rules. When the operator has switched the model on, a model SHALL read the line as well, and each field it returns that fails a check of its kind and range SHALL be replaced by the rules' value.

#### Scenario: Conditions in plain words
- **WHEN** a person types "Board games Friday 7pm at the Bridge, I'm in if at least five come and it's under $20"
- **THEN** the fields read are: Board games, Friday, 7:00 PM, the Bridge, fewest people 5, most to pay $20

#### Scenario: Nothing but a wish
- **WHEN** a person types "learn to DJ"
- **THEN** only the title is filled and every other field is empty

#### Scenario: The model is off
- **WHEN** the operator's switch is off
- **THEN** the line is read by the rules alone and no model is called

#### Scenario: The model fails
- **WHEN** the model does not answer in time or returns something that is not the fields
- **THEN** the rules' reading is shown and the person is not held up

### Requirement: Nothing is posted until the person confirms
The fields read SHALL be shown back as pills before anything is posted. Each pill SHALL open to be fixed or cleared. Only the person's press on Post SHALL make the want, and it SHALL be made from the fields as they stand at that moment. When a model read the line, the step SHALL say so.

#### Scenario: Fixing a number
- **WHEN** the pills show "with at least 5" and the person changes it to 4 and presses Post
- **THEN** they are in the want with a fewest-people number of 4

#### Scenario: Walking away
- **WHEN** a person sees the pills and closes the panel
- **THEN** no want is made

### Requirement: What was read and what was confirmed are both kept
For every line read, the system SHALL keep the line, the fields as the rules read them, the fields as the model read them when it did, which reader's fields were shown, and, on Post, the fields the person confirmed. A reading SHALL count as corrected when any shown field differs from the confirmed one, and as abandoned when it was never posted.

#### Scenario: Confirmed as read
- **WHEN** a person presses Post without changing a pill
- **THEN** the reading is kept as not corrected

#### Scenario: One pill changed
- **WHEN** a person changes the cost limit and presses Post
- **THEN** the reading is kept as corrected, with both values

### Requirement: The model is given the line and nothing about the person
A call to the model SHALL carry only the typed line, today's date and the names of the campus's places. It SHALL NOT carry the person's name, email, id, or anything about other people.

#### Scenario: What is sent
- **WHEN** a signed-in person's line is read by the model
- **THEN** the request holds the line, the date and place names, and no person's name, email or id

