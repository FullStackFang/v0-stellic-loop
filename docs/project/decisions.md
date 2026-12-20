# Decisions

Record a decision only if at least one is true: it is hard to reverse, it would surprise someone new, or it was a real trade-off. Everything else belongs in the code or the spec.

When a decision is replaced, do not delete it: set its "Superseded by" line, so nobody acts on it.

## Where earlier decisions are recorded

- `openspec/changes/<name>/design.md` and `openspec/changes/archive/`: the decisions of each change.
- [openspec/live-checks.md](../../openspec/live-checks.md), "Decisions that became spec without a founder answer": five decisions waiting for the owner.
- [docs/emba-signing-custody.md](../emba-signing-custody.md): signing key custody, 2026-11-07.
- [docs/emba-provider-ownership-review.md](../emba-provider-ownership-review.md) and [docs/marketplace-exit.md](../marketplace-exit.md): keeping the Vercel Marketplace integrations, decided 2026-11-09; `marketplace-exit.md` is marked superseded.
- [DESIGN.md](../../DESIGN.md): the look of the app, settled 2026-11-12.

## Format (delete this section when the first entry is added)

### YYYY-MM-DD: {decision in one line}

- **Why:**
- **Rejected:** {the alternatives, and why each lost}
- **When it fails:** {for a new component, service or dependency: what happens and what the user sees}
- **Superseded by:** none
