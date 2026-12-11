## ADDED Requirements

### Requirement: Picks are tie evidence
What people do on a deal SHALL become evidence in the tie graph, each as its own kind beside the organizer's marks and members' answers, never overwriting either:
- a pick: from the sender to the picked person;
- two people picking each other on the same event: both ways, stronger than one pick;
- a yes to an invitation: both ways, as something done;
- being confirmed together and both ticked as came: both ways, the strongest.
Evidence SHALL be linked to classmates by their address or their account.

#### Scenario: A pick from a personal link
- **WHEN** Sam, on his personal link, picks Priya
- **THEN** the tie graph holds a pick from Sam to Priya, and the organizer's own mark between them is unchanged

#### Scenario: Came together
- **WHEN** Sam and Priya are confirmed together and both ticked as came at the door
- **THEN** the tie between them stands at the strongest level, as something done

### Requirement: An unproven pick needs a yes
A pick from a sender whose address is not proven SHALL NOT be evidence until the picked person says yes to it.

#### Scenario: A typed name
- **WHEN** someone types "Maya" with no email on a shared link and picks Dev, and Dev never answers
- **THEN** the tie graph holds nothing new between Maya and Dev

#### Scenario: The yes comes
- **WHEN** Dev says yes to that invitation
- **THEN** the tie graph holds the yes between the two

### Requirement: The tie map shows ties from picks
The admin tie map SHALL mark ties whose evidence includes a pick, a pick back, a yes or coming together, so the organizer can tell them from ties only he marked.

#### Scenario: A new tie
- **WHEN** Sam picked Lina, whom the organizer never linked to him, and Lina said yes
- **THEN** the tie map shows a Sam–Lina tie with the mark for ties from picks
