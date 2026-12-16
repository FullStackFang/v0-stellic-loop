## Why

The ESAI lesson: one place to start, and every tool branches out from it and reports back to it. Loopd has an organizer Home (organizer-home, approved 2026-12-01) and a tools shelf (group-tools), but the shelf connects other apps rather than doing jobs, nothing a tool starts comes back to Home, and an organizer who signs in does not land there. The tools for Gladys, Nat and members (tool-gladys, tool-nat, tool-members) need one hub to plug into before they are built.

## What Changes

- **Home is where an organizer starts.** Signing in as an owner or organizer of one or more groups lands on that group's Home (the last one opened when there are several). Members still land where they do today.
- **Open now**, a new first section on Home: every open ask of the group, each with its progress ("6 of 8"), its closing time and one **bottleneck** line, the single thing most holding it up ("Waiting on 3 people", "2 short of 8", "2 maybes lapse tomorrow", "Needs a host"). One pill per row opens the ask.
- **Jobs on the shelf.** The shelf gets a first row of jobs: tools that each start an ask through a short guided flow (three to five plain questions, one per screen, then the finished ask to confirm). This change adds the job contract and one job, **Get a headcount**, built on the existing asks. tool-gladys, tool-nat and tool-members add the rest. The existing connector tiles stay below.
- **Your key tool.** One job pinned large on Home. Chosen by the organizer's answer to "What is your biggest headache?" on the setup step "Tools", changeable with one pill.
- **A next job.** When an ask closes or is met, Home offers one next job in one line ("Check people in at the door").
- **The group's event log starts here.** Every ask created, answer, reminder, lapse, close and met is appended to the existing event log (event-log), with its source (site, link, assistant). Nothing is ever edited. tool-gladys, tool-nat and tool-members log into the same place; club-field-study reads it.

## Capabilities

### New Capabilities
- `organizer-hub`: landing on Home, Open now and the bottleneck line, the job contract and Get a headcount, the key tool, the next job.

### Modified Capabilities
- `event-log`: asks, answers, reminders, lapses, closes and met asks of a group write events, with their source.

## Impact

- `lib/home/` (Open now, bottleneck, key tool, next job), `app/groups/[namespace]/home/page.tsx`, `lib/tools/shelf.ts` (a jobs row beside the connector tiles), sign-in landing.
- `lib/emba/team-asks.ts` gains a threshold (at least N) on an ask and a progress count, additive.
- One additive migration: an ask's threshold, the group's key tool, and the event types for asks. Localhost and production share one database, so it adds only.
- Mockup first: `public/demo/mockups-organizer-hub.html`, approved before any build.
