## ADDED Requirements

### Requirement: The class as ink dots
The class map SHALL draw every contact placed in the club as a small ink dot, grouped by the club's inner groups into crowds, each crowd under its name. Dots of people who know each other SHALL touch where the layout allows, and touching dots SHALL merge and mix their colours. Colours SHALL follow one gradient round the viewer by crowd; red SHALL be kept for the viewer's own ties. The layout SHALL be the same all day for a club and SHALL say nothing about which dot is whom.

#### Scenario: Same map all day
- **WHEN** a member opens the map twice on one day
- **THEN** every dot is in the same place both times

#### Scenario: Tiny crowd
- **WHEN** an inner group has fewer than four placed people
- **THEN** its people are drawn with "Everyone else" and the group's name is not shown

### Requirement: Only your own ties carry names
The map SHALL name and show faces only for the viewer and for the classmates the viewer said they are close to in Who's close, joined to the viewer by red runs of ink. No name, id, face or tie of any other dot SHALL reach the viewer's browser.

#### Scenario: What the browser receives
- **WHEN** a member's map loads
- **THEN** the data sent holds dot positions, sizes and crowds, plus only the member's own said ties with those classmates' animal faces and names

### Requirement: Replay and map filled
Replay SHALL drop the class in again from the middle outward and then run the viewer's red ink out to their ties. The map row and results card SHALL show "Map n%", the share of the viewer's possible pairs they have answered.

#### Scenario: Replay
- **WHEN** a member presses Replay the week
- **THEN** the dots drop in again and the red runs draw out last

### Requirement: Works without WebGL
Where WebGL2 is not available, the map SHALL show a still picture of the same dots, faces and names.

#### Scenario: Old phone
- **WHEN** a member's browser has no WebGL2
- **THEN** they see the same map as a still picture with no error
