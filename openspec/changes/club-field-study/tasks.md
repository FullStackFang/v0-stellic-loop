## 0. Before switching anything on

- [ ] 0.1 Founder gets IRB approval and supplies the consent and survey text.

## 1. Build (tests first)

- [ ] 1.1 Additive migration: consent rows, assignment rows, survey answers. Paste the SQL.
- [ ] 1.2 Assignment per ask, balanced per group, through people-graph's arm registry (not a second registry); nothing assigned with the flag off.
- [ ] 1.3 Invite version applied in the answer and invite views for every invitee of that ask.
- [ ] 1.4 Count replay events from `settle()`, no raw text.
- [ ] 1.5 Consent for pilot groups on member-control's join screen.
- [ ] 1.6 `scripts/research-export` to CSV: per-export ids, day-coarsened dates, no names, emails, group names or free text.
- [ ] 1.7 UCLA-3 at join and six weeks, consenting members only.

## 2. Check

- [ ] 2.1 Affected tests, `tsc --noEmit`; run the export on seed data and read the CSV for anything identifying. Commit only these files on main.
