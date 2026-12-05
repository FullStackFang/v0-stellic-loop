## MODIFIED Requirements

### Requirement: Times out together
The system SHALL count, for a person and each other person, the number of different outings on which both checked in, plus the number of different events on another service at which both were members going and both checked in through Loopd. An outing or event where only one of the two checked in SHALL NOT count.

#### Scenario: Two outings together
- **WHEN** Ana and Dev have both checked in on two different outings
- **THEN** Ana's count with Dev is 2, and Dev's count with Ana is 2

#### Scenario: One of them did not check in
- **WHEN** Ana and Bea were in the same outing and only Ana checked in
- **THEN** Ana's count with Bea is 0

#### Scenario: Same outing, counted once
- **WHEN** Ana and Dev checked in on one outing
- **THEN** the count is 1, however many other people were in it

#### Scenario: A Luma event both checked in at
- **WHEN** Ana and Dev were both going to a Luma event and both pressed "Did you go?" yes
- **THEN** it adds 1 to their count
