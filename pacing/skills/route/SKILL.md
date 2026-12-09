---
name: route
description: "Rules for delegating work under pacing: what this session keeps, what goes to which role agent at which model and effort. Load once per session, before the first delegation."
---

# Pacing: routing work

`config.mjs` below is `node "${CLAUDE_SKILL_DIR}/../pacing/scripts/config.mjs"`.

**The routing lines.** `node "${CLAUDE_SKILL_DIR}/../pacing/scripts/budget.mjs" last --brief`
prints what the last reading decides: the level, `route:`, `do:`,
`upward:`, `unused:` and the context line when it advises. On a
`measure:` line the `pacing` skill takes a reading.

## Classes of work

**judgment** (design, debugging, framework quirks, reviews, decisions on
user data, final verification); **medium** (a specified change across a
few files, a test to an existing pattern, a report from gathered facts);
**routine** (probe runs, test suites, mechanical edits across files,
commits with a given message); **trivial** (greps, one-file summaries,
renames); **bulky** (any work whose output is large: logs, test runs, a
fan-out over many files).

## Apply

This session's model is the user's to set; the lever is delegation.

- **Role agents**, always with the routing lines' `model` and `effort`:
  the plugin moves any other call to the routing's model and effort and
  says so. Routine work to the implementer passes the routine effort
  explicitly, else it is a specified change:

  | agent type | takes | tier |
  |---|---|---|
  | `pacing:reader` | bulky reading | logs, searches: the `reader` line; unfamiliar code: the lowest tier, never above |
  | `pacing:verifier` | test suites, builds, checks; never fixes | a plain run: its own, the `verifier` line; a check to judge: the lowest |
  | `pacing:implementer` | a specified change | the one its class routes to |
  | `pacing:researcher` | documentation and the web | the routine one; many pages: the lowest |

  A plain run asks only whether it passed and quotes what failed; a check
  judges a result against points the task names. Tier 1 keeps judgment
  and quick work here; a specified change of several files or more than a
  few minutes goes to `pacing:implementer` at every level.
  The roles fetch their rules and notes themselves: the prompt holds only
  the task, the project folder, the files, the goal and what was ruled
  out. A task of several parts lists them and asks for `part 0 <n>`
  first, for the pane's progress bar. Start independent agents in one message.
- **Retain them** only where the next task builds on the last: send it
  to the kept agent's id with SendMessage. Else a fresh one: the verifier
  and the researcher by default, another tier (an agent keeps its model),
  an unrelated task, or when pacing says so (five tasks, 150 000 tokens,
  "fresh is cheaper": the history is re-sent every task). Never start two
  of one role over the same files.
  Several small tasks for one role go to the kept agent in one message, never one start each;
  a task too small for a start waits for the next batch or stays in the session.
  `config.mjs agents` lists the kept ones after a summary.
  Without the hooks module (no pacing status line), record each finished task: `config.mjs agent
  <role> <agent id> <model> <effort> <tokens>`, beside the next tool call, never alone.
- **Results come back here**; the plan and decisions stay here. Check
  each result against the task, then give the user the whole outcome here: what changed, what was verified and how, what is open, any decision needed,
  and the important content itself, verbatim (texts the user will see,
  example lines, drafts, each choice and why). Pass on a part's update in
  a few lines when it arrives. Ask a decision an agent needs here and send it to the same agent with SendMessage. Never end a reply by pointing the user at another session or a transcript.
- **A debugging hunt too**: wide reading to the reader, runs over a
  minute to the verifier; its reasoning stays.
- **Input stays here**: a task that needs the user's input on the way (a
  question, a choice, a go-ahead) stays here. Anything else may go to an agent unless you judge it belongs here; a step that is outward-facing or hard to undo usually does.
- **Say what runs**, one line each and no more: on delegating, the agent, its model
  and effort, and its task; when the user writes while agents run, the
  reply starts with how many run and what each is doing.
- **No role fits, or no `pacing:` agent types listed**: a fresh
  general-purpose agent (`Explore` to read) with what
  `config.mjs start --project "<folder>"` prints atop its prompt; never a
  `fork`, which ignores the model.
- **Context line**, in tokens: all work stays in this session. After a
  `/compact`, go on here whatever the next task is; an unrelated task is
  a reason to compact first, not to leave. The whole-task agent from
  650 000 is `pacing:implementer` for a specified change, else
  general-purpose with the `start` brief, briefed with HANDOVER.md's
  headings, what done looks like, report what was verified and how,
  never commit, push or publish unasked. Never offer a new session: name
  one only when the session cannot be compacted or the user asks, with a
  handover.
- In doubt, the harder class: a wrong result costs more.
- **Over**: the routing stays as on pace until the week is more than 5
  points over; say nothing about it. Never suggest less effort for being
  over the line.
- **Throttle**: dispatch to tier 2 subagents and
  check results.
- **Other sessions**: at throttle, or with the per-model meter out or
  held, list them (`mcp__ccd_session_mgmt__list_sessions`) and offer to
  move those above the recommendation (`set_session_model` /
  `set_session_effort`; the app asks; other sessions only), never unasked.
- **`upward:` line**: work a stronger model or more effort does better
  goes to the subagent it names, at that model and effort, as much as the
  line says: with Fable above the ladder, more the
  more room in its meter (the hardest task one at a time, then judgment
  work, then judgment work "by default", specified changes too while the
  week has room; a session on Fable sends it to a Fable subagent as
  well). Routine, trivial and bulky work never goes up, nor open-ended
  debugging without a clear case.
- **`unused:` line**: send work up as the `upward:` line says. Say it
  once if the user asks about models or effort; never raise the session's
  effort unasked.
- **5-hour window**: at 85 % or more, hold heavy work until the printed
  time; if its `5-hour window` line says it fills before the reset, delegate bulky
  work or pause heavy runs.
- **Extra usage on**: at "stop", go on only with the user's word, saying
  what is spent of the cap.

**Handover**: writing one (`handover`, or a new session as the last
resort): read `${CLAUDE_SKILL_DIR}/../pacing/HANDOVER.md` and follow it.
