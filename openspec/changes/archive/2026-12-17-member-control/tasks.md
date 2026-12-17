## 1. Mockup (stop for the founder's yes)

- [x] 1.1 `public/demo/mockups-member-control.html`: the join screen "What this group will see", My information (sources, per-group fields, assistants, who looked, download, delete with undo). Phone and laptop.
- [x] 1.2 Founder approves; answers the two open questions (admin marks, deletion rule). Layout and content approved 2026-12-17, look to be redone later. The two questions were not answered; built on the defaults: admin marks (pull, note) stay admin-only and are not in My information or the download; deletion as drawn (hidden at once, purged at 30 days, undone by signing in, plus Erase now).

## 2. Data (tests first)

- [x] 2.1 Additive migration: `person_grant`, `profile_view`, `deletion_request`; backfill grants equal to today's visibility. Paste the SQL.
- [x] 2.2 `visibleFields(viewer, person, group)` with directory-by-community (D3); tests for inside and outside the community.
- [x] 2.3 Sweep test: every organizer-facing read on the site and in the connector returns no ungranted field and no other-group membership.
- [x] 2.4 Floor helper (3) used by Home, insights, condition totals, assistant tools; tests at 2 and 3.

## 3. Screens

- [x] 3.1 Join screen with grants and, for pilot groups, consent.
- [x] 3.2 My information: by source, per-group fields, assistants (from existing leases), standing conditions, who looked.
- [x] 3.3 Download (extend `exportPersonalData` to every group), JSON and CSV.
- [x] 3.4 Delete: hide, revoke, sign out; purge job at 30 days; undo on sign-in; delete now. Extend `deletePersonalData` and tombstones.
- [x] 3.5 Profile views and roster exports write view rows.
- [x] 3.6 Raw condition text purge at 90 days after close.

## 4. Check

- [x] 4.1 The brief's tests: an organizer of one group cannot see a member's membership in another; delete removes personal details from every group.
- [ ] 4.2 Affected tests, `tsc --noEmit`, walk it on localhost, commit only these files on main. Tests and tsc done; the localhost walk waits for the migration (the pages read the new tables).
