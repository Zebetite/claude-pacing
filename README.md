# claude-pacing

**Get more done with Claude: faster, on fewer tokens, and with a week
that lasts.**

**Pacing hands your tasks out to subagents, each in a set role, and picks
the model and effort each task needs.** You ask Claude as usual. The
session keeps the plan and the decisions, and brings the results back to
you. **While the subagents work, your session stays free:** go on
talking to it and start other tasks at the same time, without waiting
for the first ones to finish. You don't start agents, pick models or
switch anything: it all runs by itself, so your tasks finish faster and
on fewer tokens.

- **The right role for each task.** A *reader* takes the bulky reading
  (logs, searches, unfamiliar code), an *implementer* makes the change, a
  *verifier* runs the tests and builds, a *researcher* looks things up.
  Each keeps notes per project and is reused for the next task of its
  kind, so a follow-up costs a fraction of a fresh start.
- **The right model for each job.** Opus 5.5 high runs the session.
  Fable 5.2 takes the hardest tasks as a subagent, more of them the more
  room its own meter has. Routine work goes to Opus 5.5 medium, bulky
  output to Sonnet 5.5, reading and plain test runs to Haiku 5.5.
- **Faster.** Independent parts of a task run side by side, your session
  takes the next task while the last one is still at work, and bulky
  output stays out of its context, so every turn stays quick.
- **Fewer tokens.** Easy work runs on cheaper models, kept agents are
  reused, and a large session is offered a compact at the right moment.
- **A week that lasts.** A day-by-day budget watches the weekly allowance:
  while there is room, the strong models do more; when the week runs
  fast, more work moves down the tiers, so it doesn't run out before the
  reset.

Everything is on view in a status line and a pane beside the chat. The
tiers, models and efforts are yours to change.

<p>
<img src="docs/images/pane-agents.png" width="260" alt="The pacing pane with sample figures: the week at 55% with 9h 30m left today, Fable 5.2 at 52% under its budget line, the 5-hour window at 46%, the context at 18%, five agents at work with their models and step bars (a Fable 5.2 high subagent among them), two with a box saying what they are doing or how they ended, and the background tasks with one agent's task list opened">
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
  `Budget: 2h 10m left · usage: Weekly 36% Fable 40%`: how long what
  today's budget still allows will last at your pace, then the weekly
  meters.
- **A pane beside the chat** in the desktop app (the pictures above): the
  week as a dial, the meters, the agents at work with a bar for their
  steps and a box of their main tasks, the session's context.
- **Short messages.** A toast when the budget gets far over its line or
  the week is nearly used, and now and then a row above the prompt that
  offers to compact a large session or, when Fable is out or far over its
  line, to switch model. Nothing is compacted or switched without your
  click.
- **Work handed to subagents.** Claude says in one line which agent it
  started, on which model, and for what, and gives you the result in the
  same session. Independent parts of a task go to several agents at once,
  so the work is done sooner.
- **Two settings written for you.** After a reading you ask for, the
  recommended model and effort for *new* sessions go into
  `~/.claude/settings.json` (on Windows also into the desktop app's
  default for new local sessions). `/pacing next off` turns that off.
  Everything else the plugin keeps is in `~/.claude/pacing`.

The plugin lives in [`pacing/`](pacing/); its [README](pacing/README.md)
has the details, its [GUIDE](pacing/skills/pacing/GUIDE.md) the rules.

## What it does

- **Tiers of models.** By default Opus 5.5 high runs the session, and
  Opus 5.5 medium and Sonnet 5.5 medium take work as subagents. Fable
  5.2 high sits above the ladder: it takes hard tasks as subagents, more
  of them the more room its own meter has, and none once that meter is
  over its line or used up. No session runs on it, so no switch is
  needed. The number of tiers and each tier's model and effort are yours
  to set (`/pacing set 1 fable high` puts Fable back on top).
- **A budget line for every day.** The weekly meter is compared with a
  budget line that steps up at midnight. Ahead of it, the top model does nearly
  everything; past it, more work moves down the tiers. The logged trend
  can raise the level before the meter gets there. Fable's meter is
  paced on the same budget line, and decides how much work goes to Fable.
- **A status line after every turn:**

  ```
  Budget: 2h 10m left · usage: Weekly 36% Fable 40%
  ```

  What is left under today's budget line, as the time it lasts at your
  pace (`Budget: 40m over` past the line), then the weekly meters. While
  subagents run, their count comes first (`⏳ 2 Subagents running`).
  `/pacing-status` gives it in words, with how this session's use splits
  over the models and what fills the session's context.
- **A pacing pane**, open beside the chat from the session's start and
  drawn as a ship's console: a reactor dial for the week, the time left
  today to stay on budget, the meters, the agents at work as small
  robots with their model, a bold bar of their steps and a box of their main
  tasks, the context and the models (`/pacing-pane` reopens it). Past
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
- **Role agents the session keeps.** A reader (Haiku 5.5 by default) for
  logs, searches and unfamiliar code, a verifier for tests and checks, an
  implementer for specified edits, and a researcher for documentation.
  Each leaves notes per project for the next agent of its role. Several
  run at once on independent parts of a task, so it is done sooner; never
  two on the same files, and the session gives you the combined result.
- **A long session kept affordable.** From 400 000 tokens a row offers
  to compact it; a handover is written only when a new session is the only way.
- **A start line in every new session** with the last reading. It asks
  you to switch model only when Fable is out until the reset.
- **A switch that knows what it costs.** A recommendation to change model
  says what it costs in a large session, since a new model stores it all
  again: compact first.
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

Then type `/pacing:pacing`. The first run creates `~/.claude/pacing` with
the default ladder and shows the guide; `/pacing:pacing setup` changes the
ladder, and the top tier is picked once in the session's model menu.

Updates: turn on auto-update for this marketplace under `/plugin` →
Marketplaces (it is off by default for marketplaces you add yourself), or
run `/plugin marketplace update claude-pacing` and `claude plugin update
pacing@claude-pacing`. A running session then shows a row above the prompt
that says to type `/reload-plugins` or open a new session, with **Not now**
(`/pacing reload off` puts a one-line toast in its place).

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
