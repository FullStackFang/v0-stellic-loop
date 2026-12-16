## 1. Mockup (stop for the founder's yes)

- [ ] 1.1 `public/demo/mockups-organizer-hub.html`: Home with Open now (three asks in different bottleneck states), the key tool, the jobs row over the connector tiles, the Get a headcount flow screen by screen, the next-job line. Phone and laptop, approved look, every pressable thing a pill.
- [ ] 1.2 Founder approves; fold any wording changes into the spec.

## 2. Data and log

- [ ] 2.1 Additive migration: `min_count` on asks, `emba_team_key_tool`, ask event types. Paste the SQL for the founder.
- [ ] 2.2 Test then write the bottleneck function (each case in D3, counts only).
- [ ] 2.3 Test then write ask events through the event-log writer from every ask path (site, link, assistant, email); no free text.

## 3. Hub

- [ ] 3.1 Open now in `lib/home/` and on Home; quiet without the column.
- [ ] 3.2 `JOBS` list and the shared guided-flow component; Get a headcount job.
- [ ] 3.3 Headache question on the Tools setup step; key tool pinned and changeable.
- [ ] 3.4 Next-job line after met or closed.
- [ ] 3.5 Sign-in landing for organizers (D6), `next` still wins.

## 4. Check

- [ ] 4.1 Run only the affected tests; `tsc --noEmit`.
- [ ] 4.2 Walk it on localhost: create a headcount, answer as two members, see the bottleneck change, see the log rows.
- [ ] 4.3 Commit only this change's files on main.
