## 1. Mockup (stop for the founder's yes)

- [x] 1.1 `public/demo/mockups-organizer-hub.html`: Home with Open now (three asks in different bottleneck states), the key tool, the jobs row over the connector tiles, the Get a headcount flow screen by screen, the next-job line. Phone and laptop, approved look, every pressable thing a pill.
- [x] 1.2 Founder approves; fold any wording changes into the spec. Approved 2026-12-16: the page inside the frame of `public/demo/mockups-organizer-hub-b6.html` and the A1 icon set of `public/demo/mockups-organizer-icons.html` (design D8, D9). B6's one sidebar is its own change, not this one.

## 2. Data and log

- [x] 2.1 Additive migration: `min_count` on asks, `emba_team_key_tool`, ask event types. Paste the SQL for the founder.
- [x] 2.2 Test then write the bottleneck function (each case in D3, counts only).
- [x] 2.3 Test then write ask events through the event-log writer from every ask path (site, link, assistant, email); no free text.

## 3. Hub

- [x] 3.1 Open now in `lib/home/` and on Home; quiet without the column.
- [x] 3.2 `JOBS` list and the shared guided-flow component; Get a headcount job.
- [x] 3.3 Headache question on the Tools setup step; key tool pinned and changeable.
- [x] 3.4 Next-job line after met or closed.
- [x] 3.5 Sign-in landing for organizers (D6), `next` still wins.

## 4. Check

- [x] 4.1 Run only the affected tests; `tsc --noEmit`.
- [ ] 4.2 Walk it on localhost: create a headcount, answer as two members, see the bottleneck change, see the log rows.
- [ ] 4.3 Commit only this change's files on main.
