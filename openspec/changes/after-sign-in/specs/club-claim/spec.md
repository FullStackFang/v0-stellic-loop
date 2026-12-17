## MODIFIED Requirements

### Requirement: An officer on the list is approved at once
When the person signed in with an email of their school, and their name is on the club's public officer list, the club SHALL be theirs at once, with the role the list gives. Two names SHALL count as the same when their first and last words match, ignoring case, accents, apostrophes, hyphens and anything between. A name of one word SHALL never match. When the claim is for a club added from CampusGroups, approval SHALL also give the person the lead of the club's Loopd group, as the campus-clubs capability says.

#### Scenario: Name on the list
- **WHEN** Ana Lopez, signed in with her school email, checks a club whose list has "Ana María López, Treasurer"
- **THEN** she is told the club is hers and that she is on its officer list as Treasurer, and it shows under "Your clubs" as "Yours"

#### Scenario: A club already on Loopd
- **WHEN** Ana's claim is for a club the admin added from CampusGroups, which has no group yet
- **THEN** the club's group is made with her as owner

#### Scenario: No school email
- **WHEN** someone whose name is on the list checks it, signed in with an email that is not their school's
- **THEN** they are treated as not on the list

#### Scenario: Checking again
- **WHEN** someone who already has the club checks it again
- **THEN** they are told it is theirs, and the school's site is not read again
