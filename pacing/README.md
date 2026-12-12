# pacing — a Claude plugin that paces the weekly allowance

**Get more done with Claude: faster, on fewer tokens, and with a week
that lasts.**

**You ask Claude as usual, and pacing does the rest.** It plans the work
and hands each task to a subagent in the role that fits
it (reader, implementer, verifier or researcher), on the model and
effort that task needs. While the subagents work, the session stays
free: you can go on talking to it and start the next task without
waiting. As each task finishes, its result comes back to you in the
same chat. There are no agents to start, models to pick or settings to
switch, and your work gets done sooner on fewer tokens.

Fable 5.2 takes the hardest tasks while its meter has room, and the
session itself while that room is large and the week is ahead; otherwise
Opus 5.5 runs the session. Routine work goes to Opus 5.5 medium, bulky
output and unfamiliar code to Sonnet, logs, searches and plain test runs
to Haiku. Independent parts run side by side, bulky output stays out of
your context, and an agent is kept only where that costs less than a
fresh one. A day-by-day budget moves more work to cheaper models only
when the week runs fast, so it lasts until the reset. The tiers are
yours to change.

**Who it is for:** anyone on a Claude plan with
weekly usage limits. It does most in the Claude desktop app, where it
reads every usage meter by itself and shows a pane beside the chat; a
plain terminal session has the weekly meter and the 5-hour window. It
needs Node.js 18 or later.

**What you will see after installing:**

- a status line under the prompt after every turn, such as
  `Budget: 2h 10m left today · usage: Weekly 36% Fable 40%`: how long what
  today's budget still allows will last at your pace (`Budget: 2h 10m
  today, room in the week` while the week's trend leaves some of it
  unused), then the weekly meters;
- the pacing pane beside the chat, in the desktop app; a click on an
  agent there opens its transcript in a pane of its own;
- a toast when the budget gets more than 5 points over its line or the
  week is nearly used, and now and then a row above the prompt that offers to compact a
  large session or to switch to less effort; a session that runs on
  Fable gets a toast that recommends Opus 5.5 high when Fable is out, or
  20 points or more over its line (nothing is compacted or switched
  without your click);
- one line from Claude when it hands work to a subagent, saying which
  agent, which model and what for, and the result in the same session;
  independent parts of a task go to several agents at once, so the work
  is done sooner;
- two settings written for you: the recommended model and effort for
  *new* sessions go into `~/.claude/settings.json` (on Windows also into
  the desktop app's default for new local sessions), after a reading you
  ask for, and after one the plugin takes by itself when that default
  moves onto Fable or off it. `/pacing next off` turns that off.

The default tiers are Opus 5.5 high, Opus 5.5 medium and Sonnet 5.5
medium, with Fable 5.2 high above them. More hard tasks go to Fable
subagents the more room its own meter has, none once that meter is over
its line or used up. While it has free room (20 points or more under its
line, less in the week's first days while the line is under 40 %,
or 10 under and set to go unused at the reset), judgment work with
a clear deliverable goes to a Fable subagent by default, and while
specified changes go there too (the week 10 points under its line or
set to leave allowance unused), Fable 5.2 high is the default for new
sessions; otherwise that is Opus 5.5 high. The default moves onto Fable
once a day at most and leaves it as soon as that ends (specified changes
stay with Fable while the week is 7 points under its line or its trend
still leaves 5 unused), and a session on Fable is
told to move to Opus 5.5 high when Fable's room ends. A specified change
of several files or more than a few minutes goes to an implementer
subagent at every level (on Fable only while the week itself has 10
points of room or allowance set to go unused), routine work to Opus 5.5
medium, at high effort while the week's trend would leave 20 points or
more unused and specified changes stay on Opus. Nothing goes to xhigh as a routine step up: that is for a
very hard task only. The reader takes logs and searches on Haiku and unfamiliar code
on the lowest tier, never above it. A role agent the session starts on
another model or effort than the routing gives it is moved to the
routing's before it starts (`/pacing enforce off` turns
that off; a toast says so while the pane is hidden). In auto mode, where
Claude Code refuses a call changed after its review, the call is refused
with the model and effort to send it with, and the session sends it
again. A session over 150k tokens of context that in one turn edits 6 files or makes 15 edits itself gets one note to hand such a change to the implementer (it keeps the session's context small); one that reads over 20 000 characters of output in one result (50 000 in all) or runs a command for over a minute, to hand that to the reader or the verifier at less cost (also off with `enforce off`). The budget line is drawn against the
weekly meter ("Weekly · all models") and against Fable's meter. `skills/pacing/GUIDE.md` explains the
rules; `skills/pacing/SKILL.md` (reports and settings) and
`skills/route/SKILL.md` (delegating work) are what Claude follows.

## The pacing pane

Open beside the chat from the session's start (`/pacing-pane` reopens
it; with no view of the session attached yet, it waits and opens when
one is): the time left today to stay on budget, the
meters, the agents at work with their model and a bold bar of their steps,
the context and where it compacts, and the models, in one of two layouts:
Sci Fi (HUD frames, the default) or Modern (flat sections and solid bars),
picked in the welcome or with `/pacing layout scifi|modern`. A click on an agent
opens its transcript: in the terminal in the main view, in the desktop
app in an "Agent transcript" pane that follows the agent while it runs.
Sample figures
(on the organization library's page, open them under `images/` in the
file list: the page shows a README's pictures as their descriptions):

![The pacing pane in the Sci Fi layout: 9h 30m left today, within budget; the week at 55% against a budget line of 73%, Fable 5.2 at 52%, five agents at work with step bars (a Fable 5.2 high subagent among them), and one agent's task list in the background tasks](images/scifi-agents.png)

![The same in the Modern layout: 9h 30m left today, within budget; the week at 55%, Fable 5.2 at 52%, the context at 183k of 750k, five agents at work with step bars](images/modern-agents.png)

![The Sci Fi layout with the week over its budget line: 1h 40m over today, close to budget at 4 points over; the week at 77% against a line of 73%, Fable 5.2 at 68% and held for hard tasks, the context at 312k, two agents at work](images/scifi-week-over.png)

![The same in the Modern layout: 1h 40m over today, close to budget at 4 points over; the week at 77%, Fable 5.2 at 68%, the context at 312k, two agents at work](images/modern-week-over.png)

![A new install's welcome in the Sci Fi layout: this week 38 % used against a budget line of 57 % today, the Sci Fi and Modern layout buttons, and Got it](images/scifi-welcome.png)

## What is in the plugin

| path | what |
|---|---|
| `.claude-plugin/plugin.json` | the manifest: name `pacing`, the version |
| `skills/pacing/SKILL.md` | the skill for reports and settings, invoked as `/pacing:pacing` (or by typing "usage") |
| `skills/route/SKILL.md` | the rules for delegating work, which Claude loads once per session before its first delegation (`/pacing:route`) |
| `skills/pacing/GUIDE.md`, `BRIEF.md` | the user guide, and the standing brief for subagents, which `config.mjs start` prints for each agent with its notes and the user's own rules |
| `skills/pacing/INTERNALS.md` | how it works inside: the automatic readings in detail, how the budget in tokens is learned, when a report reuses the last reading, how `/pacing-status` splits use by model, how a new version is found. Nothing loads it automatically |
| `skills/pacing/SETUP.md`, `HANDOVER.md` | the steps for `setup` and for writing a handover, read only when needed so that `SKILL.md` stays short |
| `agents/*.md` | the four role agents the session delegates to: `reader`, `verifier`, `implementer`, `researcher`. One is kept while the next task builds on its last; the verifier and the researcher start fresh by default |
| `skills/pacing/scripts/*.mjs` | `budget.mjs` (the rule), `config.mjs` (the ladder), `hook.mjs` (session start), `models.mjs` (the model table), `line.mjs` (the budget line, the pace and the trends, without files), `paths.mjs` (every path: Claude Code's folder, the data folder, a project's notes and handovers, the desktop app's files), `safe.mjs` (writes that several sessions can make at once without losing one), `doctor.mjs` (the self-check: is pacing working here, and what to do if not), `saved.mjs` (what handing work to agents on cheaper models saved this week), `estimate.mjs` (what this week's local sessions cost, from their transcripts: the first "Budget tokens" figure before the rate is learned) |
| `hooks/hooks.json` | a SessionStart hook that creates the user's files at the first start (nothing is set up by hand), says "Pacing: within budget." when all is normal, one short line for a stale reading where the hooks module takes the next one by itself, and the last reading in full when something needs saying (over the line, Fable out or held, a stale reading without the module, a handover), hands the session the delegation rules in short (again after each compaction), and says when another session has been at work in the project; a SessionEnd hook that takes this session's mark off the project |
| `hooks/readings.json`, `readings.mjs` | automatic readings after a turn, a status line with what is left of the budget and the weekly meters' usage (both always whole) and how many subagents run (that part shrinks to keep the line within 70 characters in the desktop app), the reports `/pacing-status` (also as `/pacing-usage`), `/pacing-doctor` and `/pacing-saved` without a model call, through a hooks module, on a Claude Code version that has them; an older one reads the file's empty `hooks` block and skips the module. `readings.mjs` registers the hooks; the parts are in the files beside it, each importing only those before it: `common.mjs`, `meters.mjs`, `card.mjs`, `switch.mjs`, `agents.mjs`, `compact.mjs`, `panes.mjs`, `nudge.mjs`, `status.mjs`, `commands.mjs`, and the drawings in `pane.mjs` (the Sci Fi layout and what both layouts share), `modern.mjs` (the Modern layout) and `agentview.mjs`. `readings.test.ts` tests it (`claude plugin test`) |

The scripts run with `node` (Node.js 18 or later), which must be on the
PATH of the shell Claude Code uses.

## Install

From the marketplace this plugin is published in:

```
/plugin marketplace add Zebetite/claude-pacing
/plugin install pacing@claude-pacing
```

From an organisation's plugin library on claude.ai: Claude Code sessions
signed in with the claude.ai account pick the plugin up at start (it shows
as `pacing@synced` under `/plugin` → Installed); new versions arrive the
same way, and a running session says so in a row above the prompt: type
`/reload-plugins` or open a new session. To try a local copy for one
session: `claude --plugin-dir <this folder>`.
The app runs one pacing per name, so a My Uploads copy of the same
version (a publish to the organization library leaves one) does no harm
and need not be removed.

Nothing to set up: the first session start creates the data folder with
the default ladder, and takes over the files of an earlier standalone
install of this skill (`~/.claude/skills/pacing`) if there is one. The
pane shows your budget; `/pacing:pacing setup` changes the models.

**First run.** A new install (no `config.json` in the data folder
before) starts quiet: the toasts about subagents, the offers to compact
and the nudge to hand work over are off (`notify`, `compact`, `nudge`;
`/pacing:pacing setup` turns them on with one question), and the status
line, the pane and the toast when Fable is out or far over its line
stay. In its first session the pane shows a welcome once, until **Got
it**: "This week: 36 % used, the budget line is at 47 % today." and two
lines on what pacing does and where the settings are; where no pane has
shown it, Claude says the same once at a session start. At the first
reading in the desktop app the ladder is fitted to the plan: `premium
none` where its usage has no per-model meter (no "Weekly · Fable" or
similar line). Elsewhere run `/pacing:pacing premium none` once on such
a plan; on a plan that meters another model, name it (`premium opus`).
An install from before 0.9.91 keeps every setting it has.

## What is written where

Everything the user owns lives in `~/.claude/pacing`, outside the plugin
folder, which an update replaces:

| file | what |
|---|---|
| `config.json` | the ladder, the last-day weight, the per-model meter and its fallback, the reader's model, the next-session switch and the other settings (`compact`, `notify`, `switch`, `enforce`, `nudge`, `autocompact`) |
| `log.jsonl`, `state.json` | the readings, and the last one for the hook |
| `first-run.json` | marks a new install (written once, as `config.json` is created where there was none), and notes its welcome and the ladder's fit |
| `line.json` | the newest reading's account-wide part (meters, budget line, what is left, the rate), which every session's status line takes in |
| `rate.json`, `scan.json` | what a point of the weekly meter costs, as learned from the week's sessions, and where the last pass over each session's transcript left off, so the next one reads only what was added |
| `BRIEF.local.md` | the user's own rules for subagents (never part of the plugin) |
| `notes/<project>/<role>.md` | what each role agent learned about a project, a line per fact, for the next agent of that role |
| `agents/<project>.jsonl` | each task a role agent finished, recorded by the plugin once: role, agent id, model, effort, tokens, what it spent |
| `handover/<project>/*.md` | what a long session left for the next one; those picked up are kept in `done/` |

With the next-session switch on, the skill also writes the recommended
model into `~/.claude/settings.json` (`model`, `effortLevel`) and, on
Windows, into the desktop app's built-in preset for new local sessions:
after a reading you ask for, and after an automatic one when that
default moves onto Fable (once a day at most) or off it.
On macOS and Linux the preset is not touched; the session start line says
when to change the model menu by hand.

## Coming from the standalone skill

If `~/.claude/skills/pacing` is still installed next to the plugin, both
load (`/pacing` and `/pacing:pacing`) and two session-start hooks fire.
Once the plugin works, take the old hook out: in `~/.claude/settings.json`,
remove the `SessionStart` entry that mentions `skills/pacing` (an old copy
that has the command does it with `node
~/.claude/skills/pacing/scripts/config.mjs hook off`). Then delete that
folder.

## Remove

Remove the plugin in `/plugin`; delete `~/.claude/pacing` if the readings
and the local brief are not wanted either.

## Licence

MIT, see [LICENSE](LICENSE).
