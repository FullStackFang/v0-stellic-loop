# A task, good and bad

## Good

### Task 2: Export one report as CSV

- **Goal:** A signed-in person can download the report they are viewing as a CSV file. (Spec: "Export", first scenario.)
- **Inputs:** the spec's "Export" section; the report page; the module that loads a report's rows; an existing download in the app to copy the response pattern from.
- **Constraints:** reuse the existing row loader, do not query the data a second way. Do not change the report page's layout beyond adding the one button. No new dependency.
- **Acceptance criteria:**
  - The report page shows an "Export CSV" button.
  - Pressing it downloads a file named `<report-name>-<date>.csv`.
  - The file has a header row and one row per report row, in the order shown on the page.
  - A value containing a comma, a quote or a line break is quoted correctly.
  - A person who cannot see the report gets the same refusal as on the page, and no file.
- **Verify:** `<single-file test command from AGENTS.md> <path to the export test file>`; expect every test to pass, including one named for a value with a comma and one for the refused case. `<type-check command from AGENTS.md>`; expect no errors. (In a real task, write the commands out in full.)
- **Depends on:** Task 1.

Why it works: it goes from button to file, so it can be checked on its own. The criteria are things a person can see. The constraints say what to reuse and what to leave alone.

## Bad

### Task 2: Backend for export

- **Goal:** Build the export backend.
- **Inputs:** the codebase.
- **Acceptance criteria:** Export works and is well tested.
- **Verify:** run the tests.

What is wrong:

- It is a layer, not a slice. Nothing a person can use exists when it is done.
- "The codebase" is not an input. The implementer has to rediscover everything.
- "Works" and "well tested" cannot be checked.
- "Run the tests" names no command and no expected result.
- No constraints, so the implementer is free to rebuild what already exists.
