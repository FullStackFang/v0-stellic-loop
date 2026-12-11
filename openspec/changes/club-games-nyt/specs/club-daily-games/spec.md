## ADDED Requirements

### Requirement: Today list in the Front page look
The Games page SHALL lay out today's games like the NYT Games home, in the approved Front page look: a serif title, the date in the club's timezone, the streak as five day squares, and one ruled row per game with its icon, name, one line, up to four faces of classmates who played today (animal faces only), the number who played, and one pill. The pill SHALL read Play when the game is untouched today, Finish when it is part played, and Done when it is finished. Under the rows SHALL be the class map row and "New questions in <h>h <m>m" until midnight in the club's timezone.

#### Scenario: Part played
- **WHEN** a member has answered one of two Would you go questions today
- **THEN** the Would you go row reads "1 of 2 done" and its pill reads Finish

#### Scenario: Faces never photos
- **WHEN** a member sees who played today
- **THEN** the faces are animals, never directory photos

### Requirement: A splash before each game
Opening a game SHALL show its splash first: its icon, its name in large serif type, one line on how to play, a How to play pill and a Play pill, then the date, the round number and the club's name. How to play SHALL open a three-line sheet. The first time a person ever opens a game the sheet SHALL open by itself.

#### Scenario: First visit
- **WHEN** a member opens This or that for the first time
- **THEN** the How to play sheet opens over the splash, and closing it leaves Play

#### Scenario: Later visit
- **WHEN** the same member opens This or that on another day
- **THEN** the splash shows without the sheet

### Requirement: The Puzzle box board while playing
While a game is played its choices SHALL be soft rounded tiles with no outline; a picked tile SHALL turn dark with white text; the questions left SHALL show as a row of dots; and the game SHALL offer a skip pill beside Submit. Submit SHALL be needed to save a pick on the board.

#### Scenario: Changing a pick
- **WHEN** a member taps Ana, then Zoe, then Submit on the Who's close board
- **THEN** only Zoe is saved

### Requirement: Streak
A member's streak SHALL count consecutive days, in the club's timezone, on which they finished at least one game in that club, ending today or yesterday. The best streak SHALL be the longest such run.

#### Scenario: Missed a day
- **WHEN** a member played Monday and Tuesday, skipped Wednesday, and played Thursday
- **THEN** on Thursday their streak is 1 and their best is 2

### Requirement: Today's done
When a member has finished all three games for the day, the page and each game SHALL show the results card: played days, current streak, best streak, map filled, a grid of coloured squares for what they played without any answers or names, the small class map, one "Share with the class" pill, and the time until new questions.

#### Scenario: All three played
- **WHEN** a member finishes Would you go after the other two
- **THEN** the results card shows, with one square per answer in each game's colour

### Requirement: Sharing a day's grid
Share with the class SHALL open the phone's share sheet (or copy the link where there is none) with a link whose preview picture is that member's grid for that day. The picture and link SHALL show no answers, sides, names or faces. Opening the link SHALL lead to the club's Games page under the club's usual access rules.

#### Scenario: Link in the class chat
- **WHEN** a member shares their grid to a group chat
- **THEN** the preview shows coloured squares and the date, and no answer can be read from it

#### Scenario: Someone outside the club opens it
- **WHEN** a person who is not in the club opens the shared link
- **THEN** they see the club's usual unavailable page

### Requirement: The look's own parts
The games SHALL use Source Serif 4 served from the app's own files, and the four game icons SHALL be drawn as SVG in their four colours. The four colours SHALL appear only in icons and in the results grid.

#### Scenario: No outside font
- **WHEN** the Games page loads
- **THEN** no font is requested from outside the app
