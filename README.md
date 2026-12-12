# claude-pacing

**Get more done with Claude: faster, on fewer tokens, and with a week
that lasts.**

**You ask Claude as usual, and pacing does the rest.** It plans the work
and hands each task to a subagent in the role that fits
it, on the model and effort that task needs. While the subagents work,
the session stays free: you can go on talking to it and start the next
task without waiting. As each task finishes, its result comes back to
you in the same chat. There are no agents to start, models to pick or
settings to switch, and your work gets done sooner on fewer tokens.

- **The right role for each task.** A *reader* takes the bulky reading
  (logs, searches, unfamiliar code), an *implementer* makes the change, a
  *verifier* runs the tests and builds, a *researcher* looks things up.
  Each keeps notes per project, so the next agent of its role starts
  with what the last one learned. An agent is kept only while the next
  task builds on its last; otherwise a fresh one is cheaper.
- **The right model for each job.** Fable 5.2 takes the hardest tasks
  as a subagent, more of them the more room its own meter has; while
  that room is large and the week is ahead, it runs the session too.
  Otherwise Opus 5.5 high runs the session. Routine work goes to Opus
  5.5 medium, bulky output and unfamiliar code to Sonnet 5.5, logs,
  searches and plain test runs to Haiku 5.5.
- **Faster.** Independent parts of a task run side by side, your session
  takes the next task while the last one is still at work, and bulky
  output stays out of its context, so every turn stays quick.
- **Fewer tokens.** Easy work runs on cheaper models, an agent is kept
  only where that costs less than a fresh one, and a large session is
  offered a compact at the right moment.
- **A week that lasts.** A day-by-day budget watches the weekly allowance:
  while there is room, the strong models do more; when the week runs
  fast, more work moves down the tiers, so it doesn't run out before the
  reset.

Everything is on view in a status line and a pane beside the chat. The
tiers, models and efforts are yours to change.

<p>
<img src="docs/images/pane-agents.png" width="260" alt="The pacing pane with sample figures: the week at 55% with 9h 30m left today, Fable 5.2 at 52% under its budget line, the 5-hour window at 46%, the context at 18%, five agents at work with their models and step bars (a Fable 5.2 high subagent among them), and the background tasks with one agent's task list opened">
<img src="docs/images/pane-within.png" width="260" alt="The pacing pane with sample figures: the week at 38% with 14h left today, Fable 5.2 at 44% under its budget line of 57%, the 5-hour window at 18%, the context at 10% with the auto-compact window, two agents at work with their models and step bars">
<img src="docs/images/pane-week-over.png" width="260" alt="The pacing pane with the week over its budget line: the week at 77% against a line of 73%, 4 points over it, 1h 40m over today's budget, Fable 5.2 at 68% under its line, the 5-hour window at 71%, the context at 31% with a Compact button, two agents at work with their models and step bars">
</p>

The pacing pane, with sample figures.

## Who it is for

Anyone on a Claude plan with weekly usage limits who
runs into them, or wants a stronger model without running out. It does
most in the Claude desktop app, where it reads every usage meter by
itself and shows the pane. In a plain terminal session it has the weekly
meter and the 5-hour window, and carries the per-model figure over from
the last full reading.

It needs Node.js 18 or later on the PATH of the shell Claude Code uses.

## What you will see after installing

- **A status line** under the prompt after every turn, such as
  `Budget: 2h 10m left today · usage: Weekly 36% Fable 40%`: how long what
  today's budget still allows will last at your pace (`Budget: 2h 10m
  today, room in the week` while the week's trend leaves some of it
  unused), then the weekly meters.
- **A pane beside the chat** in the desktop app (the pictures above): the
  time left today, the meters, the agents at work with a bar for their
  steps, the session's context and where it compacts, in a Sci Fi or a
  Modern layout. A click on
  an agent opens its transcript in a pane of its own.
- **Short messages.** A toast when the budget gets more than 5 points
  over its line or the week is nearly used, and now and then a row above the prompt that
  offers to compact a large session or to switch to less effort. A
  session that runs on Fable gets a toast that recommends Opus 5.5 high
  when Fable is out, or 20 points or more over its line. Nothing is
  compacted or switched without your click.
- **Work handed to subagents.** Claude says in one line which agent it
  started, on which model, and for what, and gives you the result in the
  same session. Independent parts of a task go to several agents at once,
  so the work is done sooner.
- **Two settings written for you.** The recommended model and effort
  for *new* sessions go into `~/.claude/settings.json` (on Windows also
  into the desktop app's default for new local sessions): after a
  reading you ask for, and after one the plugin takes by itself when
  that default moves onto Fable or off it. `/pacing next off` turns
  that off.
  Everything else the plugin keeps is in `~/.claude/pacing`.

The plugin lives in [`pacing/`](pacing/); its [README](pacing/README.md)
has the details, its [GUIDE](pacing/skills/pacing/GUIDE.md) the rules.

## What it does

- **Tiers of models.** By default the ladder is Opus 5.5 high, Opus 5.5
  medium and Sonnet 5.5 medium, with Fable 5.2 high above it. Fable
  takes hard tasks as subagents, more of them the more room its own
  meter has, and none once that meter is over its line or used up. With
  free room (its meter 20 points or more under its line, less in the
  week's first days while the line is under 40 %, or 10 under
  and set to go unused at the reset), judgment work with a clear
  deliverable goes to a Fable subagent by default.
- **Fable or Opus for the session.** While Fable's meter has that free
  room and the week has room too (10 points under its line, or set to
  leave allowance unused), so that specified changes go to Fable, Fable
  5.2 high is the default for new sessions; otherwise it is Opus 5.5
  high. The default moves onto Fable once a day at most and leaves it as
  soon as that ends; once on, specified changes stay with Fable while the
  week is 7 points under its line or its trend still leaves 5 unused, so
  one point on the meter does not move them off and back. A session on
  Fable is told to move to Opus 5.5 high when Fable's room ends, with a
  toast from 20 points over its line.
- **Work handed out.** The session keeps judgment and quick work. A
  specified change of several files or more than a few minutes goes to
  an implementer subagent at every level: on Opus 5.5 high, and on
  Fable only while the week itself has 10 points of room or allowance
  set to go unused. Routine work goes to Opus 5.5 medium, and at high
  effort while the week's trend would leave 20 points or more unused
  and specified changes stay on Opus;
  xhigh is for a very hard task only, never a routine step up. The number of
  tiers and each tier's model and effort are yours to set (`/pacing set
  1 fable high` brings back the older ladder with Fable as tier 1).
- **A budget line for every day.** The weekly meter is compared with a
  budget line that steps up at midnight. Up to 5 points past it, the
  routing stays as it is; further past it, nearly all work moves down
  the tiers. The level is the meter's own distance from the line, in the
  pane, the toasts and the reports alike; the logged trend is a figure
  beside it. Fable's meter is paced on the same budget line, with its own
  trend, and decides how much work goes to Fable.
- **A status line after every turn:**

  ```
  Budget: 2h 10m left today · usage: Weekly 36% Fable 40%
  ```

  What is left under today's budget line, as the time it lasts at your
  pace (`Budget: 40m over today` past the line; `room in the week` after
  it while the week's trend leaves some of the week unused), then the
  weekly meters. While
  subagents run, their count comes first (`⏳ 2 Subagents running`).
  `/pacing-status` gives it in words, with how this session's use splits
  over the models and what fills the session's context.
- **A pacing pane**, open beside the chat from the session's start and
  in one of two layouts: Sci Fi, drawn as a ship's console (the
  default), or Modern, flat sections and solid bars (`/pacing layout
  modern`, or a button in the welcome). It shows the time left today to
  stay on budget, the meters, the agents at work as small robots (a check
  mark once done) with their model and a bold bar of their steps, the
  background tasks folded to one row, the context and where it compacts,
  and the models. A click on an agent opens its
  transcript: in the terminal in the main view, in the desktop app in an
  "Agent transcript" pane that follows the agent while it runs.
  `/pacing-pane` reopens the pane; with no view of the session attached
  yet, it waits and opens when one is. Past
  its budget line, Fable's own meter gets an `OVER` tag; on every bar
  the stretch over the line blends to yellow by 5 points over, then
  orange and red the further over (Fable's meter is yellow only at 20
  points over, red from 80); the context bar turns from green to red
  past 300k tokens. The pane comes from readings the plugin
  takes by itself after a turn, on a Claude Code version with hooks
  modules; older versions run the rest of the plugin as before. The
  pictures at the top are drawn by the pane's own code with sample
  figures (`node scripts/pane-images.mjs` makes them again); the desktop
  app's type and spacing differ a little.
- **Four role agents.** A reader for logs and searches (Haiku 5.5 by
  default) and for unfamiliar code (the lowest tier, never above it), a
  verifier for tests and checks, an implementer for specified edits, and
  a researcher for documentation. The plugin holds each to the routing's
  model and effort: a call that asks another is moved to it before the
  agent starts (in auto mode, where Claude Code refuses a changed call,
  the call is refused with the model and effort to send it with, and the
  session sends it again). A session over 150k tokens of context that in one turn
  edits 6 files or makes 15 edits itself is told once to hand such a
  change to the implementer, which keeps its context small; one that
  reads over 20 000 characters of output in one result (50 000 in all)
  or runs a command for over a minute, to hand that to the reader or the
  verifier at less cost
  (`/pacing enforce off` turns both off). Each
  leaves notes per project for the next agent of its role. An agent is kept while the next task builds on
  its last, and replaced after five tasks or 150 000 tokens; the
  verifier and the researcher start fresh by default, and so does any
  role whose records show that fresh is cheaper. Several
  run at once on independent parts of a task, so it is done sooner; never
  two on the same files, and the session gives you the combined result.
- **A long session kept affordable.** From 400 000 tokens a row offers
  to compact it; a handover is written only when a new session is the only way.
- **A quiet start line.** "Pacing: within budget." when all is normal;
  the last reading in full only when something needs saying. It asks
  you to switch model only when Fable is out until the reset.
- **A switch that knows what it costs.** A session on Fable is
  recommended Opus 5.5 high when Fable's room ends. The recommendation
  says what the change costs in a large session, since a new model
  stores it all again: compact first.
- **Room left over.** The pane and `/pacing-status` say when the week
  would end with allowance unused: it does not carry over.
- **Weekly summaries** with `/pacing week`.

## Install

This repository is a Claude Code plugin marketplace with one plugin. In a
Claude Code session:

```
/plugin marketplace add Zebetite/claude-pacing
/plugin install pacing@claude-pacing
```

Nothing to set up: the first session start creates `~/.claude/pacing`
with the default ladder. The pane shows your budget, `/pacing-help` the
five commands you need, and `/pacing:pacing setup` changes the models.

**First run.** A new install starts quiet: no toasts about subagents, no
offers to compact, no nudge to hand work over (`/pacing:pacing setup`
turns them on with one question); the status line, the pane and the
toast when Fable is out or far over its line stay. In the first session
the pane shows a welcome once, with the week's figure: "This week: 36 %
used, the budget line is at 47 % today." At the first reading the ladder
is fitted to your plan: `premium none` where its usage has no per-model
meter. An install from before 0.9.91 keeps every setting it has.

Updates: turn on auto-update for this marketplace under `/plugin` →
Marketplaces (it is off by default for marketplaces you add yourself), or
run `/plugin marketplace update claude-pacing` and `claude plugin update
pacing@claude-pacing`. A running session then shows a row above the prompt
that says to type `/reload-plugins` or open a new session, with **Not now**.

The plugin reads the weekly meters on your plan's usage card. If the card
has no meter for one model (no "Weekly · Fable" or similar line), run
`/pacing:pacing premium none` once.

## Tests

`npm test` (or `node --test tests/*.test.mjs`) in this folder runs the
tests in `tests/`.
They need nothing installed. Each script runs in a child process whose
home folder is a new temp folder, so the tests never read or change your
own `~/.claude`. The `tests/` folder is outside the plugin and is not
published with it.

The hooks module for automatic readings has its own test, which runs
under Claude Code's test kit: `claude plugin test pacing`.

## Releases

Each release is a commit that bumps `version` in
`pacing/.claude-plugin/plugin.json`; the marketplace entry carries no
version of its own, so that number is the one users see.

## Licence

MIT, see [LICENSE](LICENSE).
