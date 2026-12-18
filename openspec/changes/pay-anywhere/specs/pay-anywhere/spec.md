## ADDED Requirements

### Requirement: One pasted line puts Loopd Pay on another site
A group whose Chip in is on SHALL be able to show Loopd Pay on any website by adding one script line that names the group. The line SHALL draw either a button where it is pasted or a corner button, and SHALL never throw an error into the other site's page.

#### Scenario: A button line
- **WHEN** a page carries the line with a group and button words
- **THEN** a pill with the Loopd Pay mark and those words is drawn where the line is, in the colour the line gives

#### Scenario: A corner line
- **WHEN** a page carries the line with a group, a corner and a short line of words
- **THEN** a round button with the Loopd Pay mark is fixed in that corner, with the words beside it

#### Scenario: A line with no group
- **WHEN** the line names no group
- **THEN** nothing is drawn and no error is thrown

#### Scenario: A colour that is not a colour
- **WHEN** the line's colour is not a six-digit hex colour
- **THEN** the button is drawn in Loopd blue

#### Scenario: The other site's styles
- **WHEN** the other site styles every button and link on its page
- **THEN** the Loopd Pay button and corner button look as they do on any other site

### Requirement: Giving happens over the other site
Pressing the button or the corner button SHALL open the giving window over the other site's page. The giver SHALL be able to give once or monthly, pay by card and see the thank-you without leaving that page.

#### Scenario: Opened on a laptop
- **WHEN** the corner button is pressed on a wide screen
- **THEN** the window opens above that corner, the corner button becomes a close button, and the line beside it is gone

#### Scenario: Opened on a phone
- **WHEN** either button is pressed on a narrow screen
- **THEN** the window comes up from below as a sheet over a dimmed page

#### Scenario: A gift given
- **WHEN** a giver picks an amount, continues, pays by card and Stripe says paid
- **THEN** the thank-you is shown in the window and the gift is recorded for the group exactly as one given on the group's page on Loopd

#### Scenario: Closed
- **WHEN** the giver presses the close button, Done, Escape, or the dimmed page on a phone
- **THEN** the window closes and the corner button and its line are back

#### Scenario: A button and a corner button on one page
- **WHEN** a page carries both lines for one group
- **THEN** both open the same single window

#### Scenario: The window does not change size
- **WHEN** the giver moves between giving, paying and the thank-you
- **THEN** the window stays the same size and nothing inside it scrolls

### Requirement: The button works without the script
The button SHALL be a link to the group's page on Loopd, so a giver can still give when the window cannot open.

#### Scenario: The window cannot load
- **WHEN** the other site forbids frames from Loopd
- **THEN** pressing the button opens the group's page on Loopd

### Requirement: The window says whose it is
The giving window on another site SHALL carry a "Loopd Pay" pill at its foot that opens the group's page on Loopd in a new tab.

#### Scenario: The pill is pressed
- **WHEN** the giver presses "Loopd Pay"
- **THEN** the group's page on Loopd opens in a new tab and the window stays as it was

### Requirement: The window page exists only for a group taking support
The page that holds the window SHALL be found only for a group whose Chip in is on and whose Stripe account can take payments, and SHALL not be indexed.

#### Scenario: Chip in is off
- **WHEN** the window page is asked for a group whose Chip in is off
- **THEN** it is not found

#### Scenario: No Stripe keys
- **WHEN** Loopd has no Stripe keys
- **THEN** the window page is not found

### Requirement: The page around the window is told only to close
The window SHALL send the page around it nothing but a request to close, and the script SHALL act on that request only when it comes from the window it opened, at Loopd's address.

#### Scenario: A message from somewhere else
- **WHEN** another frame or site posts a close message to the page
- **THEN** the window stays open

### Requirement: Organizers copy the code from Money
The group's Money page SHALL show its owners and organizers a "Put it on your site" card when Chip in is on, offering Button, Corner button, Link and QR code. Each SHALL show how it will look and give one thing to copy or save.

#### Scenario: The button's words and colour
- **WHEN** an organizer types the words and picks a colour
- **THEN** the preview shows that button and the code to copy carries those words and that colour

#### Scenario: The corner and its line
- **WHEN** an organizer picks Corner button, a corner and a line
- **THEN** the preview shows the round button in that corner with the line, and the code carries both

#### Scenario: Link
- **WHEN** an organizer picks Link
- **THEN** the group's giving address is shown with a pill that copies it

#### Scenario: QR code
- **WHEN** an organizer picks QR code
- **THEN** a QR code of the group's giving address is shown with a pill that saves it as a picture

#### Scenario: A member who does not run the group
- **WHEN** a member who is not an owner or organizer opens Money
- **THEN** the card is not shown

#### Scenario: Picking another kind
- **WHEN** an organizer moves between the four
- **THEN** the card keeps its height and nothing below it moves
