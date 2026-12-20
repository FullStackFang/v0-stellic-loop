# Adapters

`AGENTS.md` is the only place rules are written. An adapter is a pointer to it and nothing more: one line in a file, or one settings key. Checked on 2026-12-20; confirm against each agent's current documentation if in doubt.

| Agent | Reads `AGENTS.md` itself | Adapter, if needed | Project skills folder |
|---|---|---|---|
| Codex | yes | none | `.agents/skills/` |
| Claude Code | read it without an adapter in the first repository tried | if it does not, a `CLAUDE.md` whose only line is `@AGENTS.md` | `.claude/skills/` |
| Gemini CLI | no; reads `GEMINI.md` by default | in `.gemini/settings.json`: `{"context": {"fileName": ["AGENTS.md", "GEMINI.md"]}}` | `.gemini/skills/` or `.agents/skills/` |
| Cursor, GitHub Copilot, OpenCode | check its documentation | a one-line pointer in its own rules file | `.agents/skills/` |

Rules for adapters:

- If the adapter file already exists, add the pointer and change nothing else. If a settings file already exists, merge the one key.
- Never copy a rule into an adapter.
- Add an adapter only for an agent the repository already uses (its folder or config is present) or that the owner names.
