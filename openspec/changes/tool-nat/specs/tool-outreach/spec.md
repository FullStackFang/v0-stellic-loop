## ADDED Requirements

### Requirement: Campaign kit job
The shelf SHALL offer the job Campaign kit. Its first screen SHALL ask what the campaign is for, offering the group's upcoming dated events and "something without a date", and SHALL show the last campaign's counts: opened the link, answered, came. Its second screen SHALL list the posts the recipe gives, each with its posting date, all optional posts off, and let the organizer leave posts out.

#### Scenario: A speaker event
- **WHEN** Nat picks the Nov 19 speaker event
- **THEN** the posts for a speaker event are listed in posting order with dates counted back from Nov 19, and Sold out and Thank you are offered but off

#### Scenario: No date
- **WHEN** Nat picks "something without a date" and types "recruiting for next year's roles"
- **THEN** statement posts are listed with no countdown posts

### Requirement: Recipes set which posts and when
Which posts a campaign has and their posting dates SHALL come from a fixed recipe per campaign kind and the event's start. The assistant SHALL NOT decide the number of posts or their dates.

#### Scenario: Dates follow the event
- **WHEN** the event starts Thu Nov 19 at 7:00pm
- **THEN** "7 days" is dated Nov 12, "3 days" Nov 16, "Tonight" the morning of Nov 19, "1 hour" 6:00pm and "We're live" 7:00pm

### Requirement: Every post is a graphic in a locked layout
Each post SHALL be drawn in one of the locked layouts (Series, Statement) in the group's brand kit, and SHALL be downloadable as a PNG at 1080×1080, 1920×1080, 2160×1080 and 1200×630. The picture on the board and the downloaded PNG SHALL come from the same component. A line break SHALL be written `|` and an accent `*word*`.

#### Scenario: Download
- **WHEN** Nat presses PNG on the "3 days" post with Wide chosen
- **THEN** a 1920×1080 PNG of that card downloads, matching the board

### Requirement: Facts come from the event, words from the assistant
Dates, times, places, links, the group's name and any speaker's name on a card or in a caption SHALL be filled from the event by code. The link SHALL be the event's registration link when it has one, else its public Loopd link. The assistant SHALL write only the free lines and SHALL be given no member's name, address or answer. A post that needs a fact the event lacks SHALL say which, and SHALL NOT be marked Ready until it is given.

#### Scenario: No link yet
- **WHEN** the event has no public link
- **THEN** each caption shows "Needs the event link" in place of the link and Mark it Ready is refused with that reason

### Requirement: A caption per channel, copied and never posted
Each post SHALL have a LinkedIn caption and a WhatsApp caption, editable, each with Copy, and Share to WhatsApp using `https://wa.me/?text=`. Loopd SHALL NOT post to any social network.

#### Scenario: Copy for LinkedIn
- **WHEN** Nat presses Copy with LinkedIn chosen
- **THEN** that caption with the full event link is on the clipboard and nothing is sent anywhere

### Requirement: The board and post states
The kit SHALL open on a board showing every post in posting order with its picture, date and state. Opening a post SHALL show its picture, its editable lines and its captions, and the picture SHALL follow the lines as they are typed. A post SHALL be Draft until a person marks it Ready, and Posted only when a person marks it so. Editing the lines of a Ready post SHALL return it to Draft. A post whose text runs off the card SHALL say so and SHALL NOT be marked Ready.

#### Scenario: Rendering is not approval
- **WHEN** a kit is made
- **THEN** every post is Draft and nothing has been sent or posted

#### Scenario: Too long
- **WHEN** Nat types a headline that runs past the card's edge
- **THEN** the post shows "Runs off the card" and Mark it Ready is refused

### Requirement: Brand kit per group
A group SHALL have one brand kit: logo (default: the group's picture), accent, paper and ink colours, the line under the group's name, and the voice in one line. Every card of the group SHALL use it. Changing it SHALL change every card not yet Posted.

#### Scenario: First kit
- **WHEN** a group with no brand kit opens Campaign kit
- **THEN** the cards use the group's picture and default colours, and Change brand is offered on the job's head

### Requirement: Members too, with a headcount
After the board the job SHALL offer, as an optional step, one email to members by their chosen way with their own answer links. Sending SHALL open a Get a headcount ask on the event closing at its start, unless one is open. Skipping SHALL send nothing.

#### Scenario: Replies become answers
- **WHEN** a member presses "I'm in" in the email
- **THEN** that is their answer on the event's headcount and Open now updates

#### Scenario: Not this time
- **WHEN** Nat presses "Not this time"
- **THEN** no email is sent, no headcount is opened and the board stays as it was
