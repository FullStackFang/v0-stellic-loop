# conga-smoothness Specification

## Purpose
TBD - created by archiving change conga-smooth-followups. Update Purpose after archive.
## Requirements
### Requirement: The kept ground looks like the ground painted whole
The ground laid from kept squares SHALL show no break, gap or repeat where two squares meet, on either ground and at any screen size.

#### Scenario: The far bank's stitch on a laptop
- **WHEN** the Roosevelt Island ground is shown at 1440×900 with the Manhattan or Queens bank in view
- **THEN** the running stitch along the bank's shore runs unbroken across every join between squares

#### Scenario: Walking across the ground
- **WHEN** a line walks from one end of either ground to the other
- **THEN** no seam, missing square or cut-off name is seen

### Requirement: The kept ground holds a bounded amount of memory
The game SHALL keep no more squares of ground than about twice those in view, and SHALL give a dropped square's memory back when it drops it.

#### Scenario: A phone after a long game
- **WHEN** a game has been played on a phone-size screen across the whole ground
- **THEN** the squares kept number no more than twice those in view, and at least 40 may be kept

#### Scenario: A large screen
- **WHEN** the game is shown at 2560×1440 at full sharpness
- **THEN** squares left more than two squares outside the view are let go

### Requirement: The game carries on when a square cannot be made
The game SHALL keep drawing and keep running when the browser refuses a new canvas for a square of ground.

#### Scenario: The browser is out of canvas memory
- **WHEN** a square's canvas gives no drawing context
- **THEN** the kept squares are dropped, that frame's ground is painted directly, and the next frame is still asked for

### Requirement: New ground coming into view does not cost a frame
The game SHALL lose no frame to painting new squares of ground while a line walks or dashes, at 60 frames a second on the measuring machine.

#### Scenario: Dashing across a large screen
- **WHEN** a line dashes for ten seconds at 1920×1080 and at 2560×1440, full sharpness
- **THEN** no gap between frames is longer than 25 ms

### Requirement: A rope is drawn only where it is seen
The game SHALL stroke only the parts of a line's rope that are on screen, and the rope SHALL look as it did when stroked whole.

#### Scenario: A long line mostly off screen
- **WHEN** a line of 100 animals has ten of them on screen
- **THEN** only the rope through those ten and their neighbours is stroked

#### Scenario: The look is unchanged
- **WHEN** the frozen measuring scene is drawn before and after
- **THEN** the ropes on screen are the same in colour, width, twist and shadow

### Requirement: A paused game does not repaint
While paused, the game SHALL NOT repaint the picture, except once after something it shows has changed.

#### Scenario: Paused and left alone
- **WHEN** the game is paused and nothing else happens
- **THEN** the canvas is not drawn to on the frames that follow

#### Scenario: The window is resized while paused
- **WHEN** the window's size changes during a pause
- **THEN** the picture is drawn once at the new size

#### Scenario: A pause does not blur the picture
- **WHEN** a game is paused for a minute and resumed
- **THEN** the sharpness is what it was before the pause

### Requirement: Smoothness is measured by a kept script
The repository SHALL hold a script that plays scripted Conga rounds in a browser and reports frame gaps, script time per frame, every stretch of script over 25 ms with what ran in it, and time spent collecting garbage.

#### Scenario: Measuring a change
- **WHEN** the script is run against the running app at 1920×1000 on the Columbia ground
- **THEN** it plays at least 60 seconds across at least three rounds without anyone at the keyboard and prints those four measures

### Requirement: Starting a round does not cost a frame
Pressing Start or Again once a card has been up for a second SHALL NOT run more than 25 ms of script in one stretch on the measuring machine.

#### Scenario: Again after a round
- **WHEN** a round has ended, its card has been up for a second, and Again is pressed
- **THEN** the stretch of script that starts the new round is under 25 ms

#### Scenario: Again pressed at once
- **WHEN** Again is pressed before the next world has finished being got ready
- **THEN** the round still starts, on a world as warmed as any other

### Requirement: Playing makes little garbage
During ordinary play at 1920×1000 on the Columbia ground, on the measuring machine, the game SHALL make under 8 MB of memory a second, as the middle of three runs of the measuring script. (Collector time follows from it but swings by a third between runs of one build, so it is reported and not marked.)

#### Scenario: A minute of play
- **WHEN** the measuring script is run three times
- **THEN** the middle figure for memory made is under 8 MB a second

#### Scenario: The rules are unchanged
- **WHEN** the rules' tests (`app/conga/sim.test.ts`) are run
- **THEN** they pass with no test changed

### Requirement: What is out of view is not worked out
The game SHALL NOT build per-animal drawing data for a line with no animal in view, and SHALL NOT draw a stop sign that is out of view.

#### Scenario: A line across the ground
- **WHEN** a line of 50 is wholly outside the view
- **THEN** no object is made for its animals that frame, and its name and rope are not drawn

#### Scenario: It comes into view
- **WHEN** that line's head or any of its animals comes into view
- **THEN** it is drawn whole as before

### Requirement: The page is written only when it changes
The game SHALL NOT build the scoreboard's rows while the scoreboard is closed, and SHALL NOT rewrite the scoreboard, the player's count or their place while what they show is unchanged.

#### Scenario: The scoreboard is closed
- **WHEN** the scoreboard is folded shut
- **THEN** its rows are not built or written

#### Scenario: Open and unchanged
- **WHEN** the scoreboard is open and what it would show is what it shows
- **THEN** its elements are not replaced

#### Scenario: A line grows
- **WHEN** a line on the open scoreboard gathers an animal
- **THEN** the scoreboard shows the new count the next time it is looked over, every twelfth frame

