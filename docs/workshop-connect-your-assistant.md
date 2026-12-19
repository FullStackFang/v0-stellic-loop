# Workshop: connect your assistant to your club

One page for the room. About ten minutes, laptops open, signed in to Loopd.

## 1. Connect Loopd once

1. On Loopd, open **Assistants** from the side panel (or go to `/groups/connections`).
2. Press **Copy** beside the Team tools URL.
3. In Claude: Customize → Connectors → Add → Custom → Web. Paste the URL and sign in with your Loopd account.
4. Back on Loopd, under **2 Give access**, choose Claude, choose your club and pick **Read and write**. Press **Grant 30-day access**.

Read is enough for looking. Answering for you needs Read and write. The grant covers every group inside the club and ends after 30 days unless you renew it.

## 2. Try it: say what is on for you

Ask Claude:

> What does the AI club need from me this week?

Claude calls `list_open_asks` and lists every open ask across your groups, soonest closing first. Headcounts are marked.

## 3. Try it: answer with a condition

> Put me in for build night if Maya's going.

Claude calls `answer_ask`. **Nothing is counted yet.** Loopd reads your words and Claude shows you what it read, for example "@aiclub/maya going". Say yes, or correct it:

> Make it at least four people, and drop the Maya part.

Claude calls `confirm_conditions`. Your yes now counts whenever its conditions hold, and Claude tells you where you stand: "Counted once @aiclub/maya is in." Loopd counts again every time someone answers.

Conditions Loopd checks: the fewest people, the most it costs, a named member going, and a time. Anything else you say is kept for the organizer, who sees only that "1 condition needs you", never your words.

## 4. Try it: suggest something

> Suggest a Claude Code study hall Thursday at 6, needs at least 4.

Claude calls `propose_session`. It becomes a headcount everyone in the club can answer, marked **Needs a host** until someone offers on the ask's page.

## 5. Where do I stand?

> Where do I stand on everything?

Claude calls `my_status`: your answer, your own conditions, and whether you are counted, for each open headcount. Only ever yours.

## What the organizer sees

Totals only: how many are counted out of how many said yes, and lines such as "3 people need at least 8". Never what anyone typed and never whose condition is whose. Organizers' assistants get the same.

## Not a member yet?

Any assistant can read what an official club has on, with no sign-in: `GET /api/on/<club>` (for example `/api/on/aiclub`). It returns events with their time, place and how many are going, open headcounts with how many are counted, and a link to join each. No names.

## If something goes wrong

- **Claude says it cannot reach the group.** Check the grant on the Assistants page. It may have ended or be Read only.
- **A maybe disappeared.** A maybe turns into a no 24 hours before the headcount closes. You get one email 12 hours before that.
- **Nothing counted after answering.** You have not confirmed the reading yet. Ask Claude to confirm it.
