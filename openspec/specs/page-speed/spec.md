# page-speed Specification

## Purpose
TBD - created by archiving change loop-faster-pages. Update Purpose after archive.
## Requirements
### Requirement: A page view checks sign-in and lists groups once
Within one page view under `/groups`, the site SHALL check who is signed in once and SHALL list that person's groups once, however many parts of the page (the side menu, the page itself) need them. An action SHALL check sign-in afresh every time and SHALL NOT reuse a result from a page view.

#### Scenario: A group page with a side menu
- **WHEN** a signed-in member opens a group's page
- **THEN** the side menu and the page are drawn from one sign-in check and one listing of the member's groups

#### Scenario: The connections page
- **WHEN** a signed-in member opens the connections page
- **THEN** the side menu and the page's list of groups come from one listing

#### Scenario: An action after a page view
- **WHEN** a member submits a form on a page
- **THEN** the action checks the member's sign-in again before doing anything

### Requirement: On the site, listing groups costs the same for many groups as for one
For a person signed in to the site, listing the groups they can open SHALL take a number of database statements that does not grow with the number of groups. It SHALL make the same access checks for every group as it makes for one, and SHALL record a read of every group listed. For an assistant, the listing SHALL make the same access and consent checks as before; its cost MAY grow with the number of groups.

#### Scenario: A person in four groups and a person in one
- **WHEN** each person's groups are listed on the site
- **THEN** both listings take the same number of statements, and each listed group has its own read record

#### Scenario: A group the person lost access to
- **WHEN** a person's role in one of their groups is revoked and their groups are listed
- **THEN** that group is not in the list

#### Scenario: The same group id under another organization
- **WHEN** access to several groups is checked at once and one is named with an organization it does not belong to
- **THEN** the check fails

### Requirement: Showing a list costs the same for many items as for one
Building the view of a list of records, asks or interested people SHALL take a number of database statements that does not grow with the number of items: at most three for a list of records and at most three for a list of asks. The view returned to the site and to an assistant SHALL hold the same fields and values as before this change. Where the order of people was not stated before, it SHALL be stated and the same on every run.

#### Scenario: Twenty records and one record
- **WHEN** a team with twenty current decisions and a team with one are each read
- **THEN** both reads take the same number of statements

#### Scenario: An assistant reads the team's state
- **WHEN** an assistant calls a team tool before and after this change on the same data
- **THEN** the answers hold the same fields and values

#### Scenario: A name never reaches an assistant
- **WHEN** an assistant reads a list that names people
- **THEN** each person is shown by handle only, as before

### Requirement: The team page reads only what it shows
The team page SHALL make the reads its header needs and the reads its chosen tab needs, and SHALL NOT make a read that only another tab needs. A read that does not run SHALL NOT be recorded.

#### Scenario: The decisions tab
- **WHEN** a member opens a team page on its decisions tab
- **THEN** the page does not list asks, read the brief's history, read the member's own saves, or list upcoming or archived events

#### Scenario: The tab bar's counts
- **WHEN** a member opens any tab
- **THEN** the tab bar shows the same counts as before, including the number of open asks

#### Scenario: Switching to the asks tab
- **WHEN** the member chooses the asks tab
- **THEN** the page lists the asks and shows them

#### Scenario: A member who is not a manager
- **WHEN** a member who is neither owner nor organizer opens any tab
- **THEN** the page shows no editing controls and no archived events, exactly as before

### Requirement: A group page does not wait for the group listing before it reads
A group page SHALL start its reads once its address says which group is meant, without waiting for the listing of the person's groups. It SHALL show the group only when that listing holds it, and every read SHALL still check the person's access itself.

#### Scenario: A member opens a team page
- **WHEN** a member opens a team page
- **THEN** the page's reads and the listing of the member's groups run side by side

#### Scenario: A person outside the group opens its address
- **WHEN** a signed-in person who cannot open the group opens its team page
- **THEN** every read is refused, the page says the group is unavailable, and no read of the group is recorded

### Requirement: Access checks and read records are kept
Every read that runs SHALL make the same checks of the person, the sign-in and the role, inside its own transaction, as it made before this change. Within one transaction, a check of the same person and the same group that has already been made, and whose rows that transaction holds locked, MAY stand for the rest of that transaction; it SHALL NOT stand for any other transaction or request. On the site, the listing of a member's own groups SHALL check the person and their roles once, with those rows locked until the listing commits. Every read by an assistant that recorded a `plan:read` before this change SHALL still record it. A member's own view of their groups on the site (the listing, a group's team reads, and a team write that saves nothing) SHALL NOT be recorded as a `plan:read`; every other record, the site's included, SHALL be kept.

#### Scenario: Access removed while a page is open
- **WHEN** an owner removes a member and the member then opens a tab
- **THEN** the member is shown that the group is unavailable

#### Scenario: An assistant's read is recorded
- **WHEN** an assistant reads a team's state or brief
- **THEN** each has a `plan:read` record naming the group

#### Scenario: A member's own view is not recorded
- **WHEN** a member opens their team page on the site
- **THEN** no `plan:read` record is written for it

#### Scenario: The site lists groups with one check
- **WHEN** a member's groups are listed on the site
- **THEN** their roles are checked once, under lock, and a role revoked before the listing leaves that group out

#### Scenario: A check does not outlive its transaction
- **WHEN** a member's role is revoked between two reads of the same group made in separate transactions
- **THEN** the second read is refused

### Requirement: A group page answers a tap
Opening a group page from another page under `/groups` SHALL show a loading state until the page is ready.

#### Scenario: Opening a team page from the side menu
- **WHEN** a member taps a team in the side menu
- **THEN** a loading state appears in the page's place, and the side menu stays

### Requirement: Production runs beside the database
The site's server functions SHALL run in the region of the database.

#### Scenario: A deploy
- **WHEN** the site is deployed
- **THEN** its functions run in Portland (`pdx1`), where the database is

### Requirement: The cost of a page view is measured and held
The repository SHALL hold a read-only script that reports the number of statements and the time of each of a page view's reads against the configured database, and tests that fail when a list or the site's group listing costs more statements for more items.

#### Scenario: Measuring
- **WHEN** the script is run
- **THEN** it prints statements and time per read, and leaves the database unchanged

#### Scenario: A change that brings back a per-item query
- **WHEN** a list builder is changed to run one statement per item
- **THEN** a test fails

### Requirement: A known account is identified without a transaction
For a request from an account the site already knows, with nothing about the person to write, the site SHALL identify the person with one database statement and SHALL take no lock. That statement SHALL refuse an account whose sign-in was revoked and a person who deleted their data, exactly as before. An account not yet known, or one whose name is still to be filled in, SHALL be enrolled under the same locks as before. The checks made with the sign-in provider SHALL be unchanged.

#### Scenario: A member opens a page
- **WHEN** a member who has signed in before opens any page
- **THEN** the person is identified by one statement, and no row is locked or written to do it

#### Scenario: A first sign-in
- **WHEN** an account the site has never seen opens a page
- **THEN** the person is created under the account's lock, once, as before

#### Scenario: A revoked sign-in
- **WHEN** an account's sign-in has been revoked and it opens a page
- **THEN** nobody is signed in

#### Scenario: A person who deleted their data
- **WHEN** a person who deleted their data opens a page with the same account
- **THEN** nobody is signed in

### Requirement: The counters use the page view's groups
On the site, the "On you" counters SHALL take the person's groups from the listing the page view already made and SHALL NOT list them again. What the counters show SHALL be unchanged. For an assistant, the listing and its consent checks SHALL be made as before.

#### Scenario: A page with a bar
- **WHEN** a signed-in member loads a page with the bar
- **THEN** the member's groups are listed once for the bar, the page and the counters together

#### Scenario: A group lost since the listing
- **WHEN** a member's role in a group is revoked after the listing and before the counters read that group
- **THEN** that group's read is refused and it adds nothing to the counters

### Requirement: The account card is read on its own
A bar that is not on the week page SHALL read only what its account card shows, and SHALL NOT read or send the week's events, places or other people's pictures. The card SHALL show what it showed before. If its read fails, the bar SHALL fall back to the plain card as before.

#### Scenario: A groups page
- **WHEN** a signed-in member loads a groups page
- **THEN** the account card shows their face, plan, level, colours and links, and no event of the week is read for it

#### Scenario: The card cannot be read
- **WHEN** the account card's read fails
- **THEN** the bar shows the plain card with the colours, the links and the way out

### Requirement: The Assistants page reads together
The Assistants page SHALL start the reads it needs together and SHALL read the person's grants, the grants ended by a removed group and the clock in one transaction with one check of the person and one `lease:list` record.

#### Scenario: A member with Ink+ opens Assistants
- **WHEN** the page is opened
- **THEN** its grants are read in one transaction and recorded once

#### Scenario: A member without Ink+
- **WHEN** the page is opened
- **THEN** the page shows only that Assistants come with Ink+, and no grant is read

### Requirement: The app's font is one compressed file
Every page of the app SHALL load the Archivo font as a single WOFF2 file of at most 190 kB, holding the same weight range (100 to 900) and width range (62% to 125%) as before. A page SHALL NOT fetch a second copy of the font, from the app or from another site, including inside a frame the page shows.

#### Scenario: A first visit to any page
- **WHEN** a visitor with an empty cache opens a page
- **THEN** exactly one font file is downloaded, it is WOFF2, and it is at most 190 kB

#### Scenario: The Ink page and the organizers page
- **WHEN** a visitor opens `/c/ink` or `/organizers`
- **THEN** the framed page draws its text with the app's font file and no request is made to a font host outside the app

#### Scenario: Wide and condensed text
- **WHEN** a page draws a wide headline and a condensed label
- **THEN** both are drawn in Archivo at their own widths, as before

### Requirement: Animal faces are served as WebP
Every animal face from the app's own set SHALL be served as a WebP picture of the same pixel size as its PNG, with its transparent ground kept. Every PNG in the set SHALL have a WebP made from its current drawing.

#### Scenario: A face on a page
- **WHEN** a page draws a person's animal from the set
- **THEN** the picture's address ends in `.webp`

#### Scenario: A face is redrawn
- **WHEN** a PNG in the set is replaced and its WebP is not made again
- **THEN** a test fails and names the face

#### Scenario: A person's own animal
- **WHEN** a person has their own animal drawn from one of the set
- **THEN** the drawing still starts from that animal's PNG

### Requirement: Terms and Privacy are the same for everyone and are not rendered per visit
The Terms and Privacy pages SHALL be built once and served without rendering on each request. They SHALL NOT read who is signed in and SHALL NOT load sign-in scripts.

#### Scenario: Two visitors open Terms
- **WHEN** a signed-out visitor and a signed-in member each open `/terms`
- **THEN** both receive the same page, and it is served from the cache in front of the app

#### Scenario: Scripts on a legal page
- **WHEN** a visitor opens `/privacy`
- **THEN** no script from the sign-in provider is requested

### Requirement: The signed-out pitch reads its example tickets at most once a minute
The data behind the front door's example tickets (each school's event and reward words) SHALL be read from the database at most once in any minute, however many visitors open the front door. That data SHALL hold no person's name, picture or count of friends. Whether a visitor is signed in SHALL still be checked on every request.

#### Scenario: Many visitors in one minute
- **WHEN** twenty signed-out visitors open `/` within a minute
- **THEN** the schools' weeks and rewards are read once

#### Scenario: A signed-in member opens the front door
- **WHEN** a member with a campus opens `/` while the pitch's data is being kept
- **THEN** they are sent on to their campus, as before

#### Scenario: An event is cancelled
- **WHEN** the event on a school's example ticket is cancelled
- **THEN** the pitch stops showing it within a minute

