## 1. Mockup (stop for the founder's yes)

- [ ] 1.1 `public/demo/mockups-member-control.html`: the join screen "What this group will see", My information (sources, per-group fields, assistants, who looked, download, delete with undo). Phone and laptop.
- [ ] 1.2 Founder approves; answers the two open questions (admin marks, deletion rule).

## 2. Data (tests first)

- [ ] 2.1 Additive migration: `person_grant`, `profile_view`, `deletion_request`; backfill grants equal to today's visibility. Paste the SQL.
- [ ] 2.2 `visibleFields(viewer, person, group)` with directory-by-community (D3); tests for inside and outside the community.
- [ ] 2.3 Sweep test: every organizer-facing read on the site and in the connector returns no ungranted field and no other-group membership.
- [ ] 2.4 Floor helper (3) used by Home, insights, condition totals, assistant tools; tests at 2 and 3.

## 3. Screens

- [ ] 3.1 Join screen with grants and, for pilot groups, consent.
- [ ] 3.2 My information: by source, per-group fields, assistants (from existing leases), standing conditions, who looked.
- [ ] 3.3 Download (extend `exportPersonalData` to every group), JSON and CSV.
- [ ] 3.4 Delete: hide, revoke, sign out; purge job at 30 days; undo on sign-in; delete now. Extend `deletePersonalData` and tombstones.
- [ ] 3.5 Profile views and roster exports write view rows.
- [ ] 3.6 Raw condition text purge at 90 days after close.

## 4. Check

- [ ] 4.1 The brief's tests: an organizer of one group cannot see a member's membership in another; delete removes personal details from every group.
- [ ] 4.2 Affected tests, `tsc --noEmit`, walk it on localhost, commit only these files on main.
