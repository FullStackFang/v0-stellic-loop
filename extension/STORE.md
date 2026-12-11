# Chrome Web Store listing (draft, for the founder)

Publishing is the founder's step. Nothing here has been submitted.

## Before submitting

- Icons: the store needs a 128×128 icon (and the manifest should list 16, 48 and 128). None are in the folder yet.
- Screenshots: 1280×800, at least one. The four states of `public/demo/mockups-six-adds.html` section 3, on real pages.
- Remove `http://localhost:3000/*` from `host_permissions` and from the connect content script's `matches` in `manifest.json` for the store build.
- Visibility: publish as **Unlisted** for the pilot (openspec events-across-cornell); students get the link from Loopd.
- Google Calendar: the OAuth client for the extension's id (`key` in `manifest.json`) replaces `REPLACE_WITH_CHROME_EXTENSION_CLIENT_ID` in `oauth2.client_id`, with the pilot's students as test users.
- Luma's and Eventbrite's terms on extensions that draw over their pages have not been read (design, Open Questions).

## Listing

**Name:** Loopd

**Short description (132 characters at most):**
See who you know is going, right on Luma, Posh, Eventbrite and CampusGroups event pages. Say I'm in and go together.

**Description:**
Found an event on Luma, Posh, Eventbrite or CampusGroups? Loopd shows you, on the event page itself, which people you know from your school are going, and how many other students are.

- I'm in, Maybe or Can't. Maybe: pick up to three people you'd go with, and you're both in when one of them says yes. Nobody sees you picked them unless they do.
- After I'm in, bring someone: copy your link, or tell the people who said Maybe.
- New event? I'm in adds it to your campus's list in Loopd.
- Open the side panel for this week across your school's campuses, three picks for you, and Go with: you go once enough people are in at your own number.
- Standing rules ("talks on Tuesdays if 3 go, when I'm free") are read by Chrome's built-in model, on your laptop.
- Connect Google Calendar and busy times drop out of your picks. The calendar is read on your laptop only.

Loopd never registers you on the other site. It sends Loopd only the address of event pages you open, the room and picture of events open to everyone, what you press (I’m in, Maybe, Can’t, Go with, Not for me), the people you pick under Maybe once you press Send (a friend not on Loopd as a first name and email, emailed once and deleted if they don’t answer) and which events match your rules. Never your calendar, your rules, members-only events or anything from other pages. On a CampusGroups event page you are signed in to, it reads the room and the event picture; members-only events stay in the extension, for you alone.

If you let it read your events (on Loopd's Connect page), it also sends the events you are going to on Luma, and a code for each guest that names no one, so Loopd can show you the people you know who keep going to things with you. Guests' names, pictures and profiles never leave your browser. Hide any event from Loopd with one press.

Needs a Loopd account with a school email.

**Category:** Social & Communication

## Privacy answers

**Single purpose:** Show, on event pages of Luma, Posh, Eventbrite and CampusGroups, which people the user knows on Loopd are going, and let them join.

**Permissions, and why:**
- `storage`: keeps the extension's own Loopd token, your rules and the members-only events you saw, on this computer.
- `sidePanel`: the week, picks and rules open beside the page from the toolbar button on Chrome's own pages, where nothing else may draw.
- `activeTab` and `scripting`: when you press the toolbar button, Loopd floats over the tab you are on. Only that tab, only on that press; nothing is read from the page.
- `identity`: asks Google for read-only free/busy on your calendar when you press Connect calendar.
- Host access to `www.googleapis.com`: to ask Google Calendar for free/busy, from the extension only.
- Host access to `lu.ma`, `luma.com`, `posh.vip`, `eventbrite.com` and `*.campusgroups.com`: to draw the card on their event pages, and Loopd floating over the page when you press the toolbar button there.
- Host access to `getloopdin.social`: to ask Loopd about the event page, and to receive the token when the user presses Connect.

**Remote code:** No. All code is in the package.

**Data collected (Chrome's form):**
- Web history: **yes, limited**: the address of the event page the user is on, only on single event pages of the four sites, sent to Loopd to look the event up. It is not stored by the lookup.
- Website content: **yes, limited**: the room and the event picture's address shown on a CampusGroups event page, sent only when Loopd lists the event as open to everyone.
- User activity: **yes, limited**: I'm in, Maybe, Can't, Go with and Not for me presses, the people picked under Maybe (Loopd's own handles), and the ids of events matching the user's rules (never the rules). With the user's consent on Loopd's Connect page (openspec browser-agent-cross-service): the Luma events the user is going to (title, time, place, host, their own status) and whether they went.
- Website content, with that consent: **yes, limited**: for each guest a Luma event page shows the user, a SHA-256 hash of the guest's Luma profile id, which Loopd keys again with a secret before keeping it. Never a guest's name, picture, handle or profile link.
- Authentication information: **yes**: the extension's own token, issued by Loopd, kept in extension storage. It can only look up an event, say I'm in, Maybe or Can't, and leave.
- Personally identifiable information: **yes, limited** (openspec im-in-if): a friend's first name and email address, typed by the user under Maybe and sent only when they press Send, used to email that friend once about that event, and deleted if the friend does not answer. At most ten a day.
- Health, financial, personal communications, location: **no** (guest codes are pseudonymous: covered by the consent, removable at getloopdin.social/remove-me, deleted with the account). Calendar free/busy is read on the laptop and never leaves it.

**Certifications:** Data is not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used to determine creditworthiness or for lending.

**Privacy policy URL:** https://www.getloopdin.social/privacy (should gain one paragraph on the extension before submitting).
