# Model pacing: the intro guide

`/pacing-doctor` shows the installed version in its first line.

<!-- help -->Claude plans have a weekly usage limit. Pacing lets you use better
models and still make the week last: your best model does the hard work,
and easier work goes to subagents on cheaper models. A day-by-day budget
decides how much moves down.<!-- /help --> While you are under it, nearly everything
stays on the best model; the further over it you go, the more goes to the
cheaper ones, so the week doesn't run out before the reset. You
choose how many tiers there are, and the model and effort of each.

The default ladder (a tier is one model with its effort; tier 1 runs the
session, the lower ones run as subagents):

| tier | model | takes |
|---|---|---|
| 1 | Opus 5.5 high | the session: judgment and quick work; implementer subagents: specified changes |
| 2 | Opus 5.5 medium | subagents: routine work |
| 3 | Sonnet 5.5 medium | subagents: bulky output (logs, test runs, many files) |
| + | Fable 5.2 high | subagents: hard tasks, more of them the more room Fable's meter has |

Fable sits above the ladder: its meter never moves a session on Opus,
and a session on Fable is told to move to Opus 5.5 high once Fable's
room ends (below). The plugin hands it work as subagents, by the room in
its own meter, and while that room is large it is also the default model for new sessions:

| Fable's meter | goes to Fable |
|---|---|
| 20 points or more under the budget line (once there, down to 15), or 10 under and set to go unused at the reset | judgment work with a clear deliverable, by default (the routing lines say so too), from a session on Fable as well; medium work too while the week itself is 10 points under its line or set to leave allowance unused; and while medium work goes to it, it is the default model for new sessions |
| more than 5 points under | judgment work with a clear deliverable (design, a hard bug with a clear case, a review, the final check of a large change) |
| within 5 points under, or not read yet | the hardest contained task, one at a time |
| over the line, or out | nothing; Opus 5.5 high takes what needs it, and xhigh only a very hard task |

In the week's first days the budget line is itself only a few points, so
the first row's distances shrink with it until the line reaches 40 %:
Fable's meter has free room while it is at half its line or less (7
points under on a first day's line of 13 %), and the week's 10 points are
a quarter of its line. From a line of 40 % on, the figures are the ones
in the table.

A specified change of several files or more than a few minutes goes to
an implementer subagent on tier 1 (Opus 5.5 high) until the week is more
than 5 points over its budget line, beside the session, so you can go on talking to the
session; a smaller one stays in the session. A Fable implementer costs the
week about 2 to 2.7 times what an Opus 5.5 high one does for the same change, so
it takes such changes only while the week itself has room (the first row).

Effort follows the room. Routine work goes to Opus 5.5 medium; while the
week's trend would leave 20 points or more unused at the reset, it runs
at high effort instead, on the same model, unless specified changes go
to Fable (the first row): routine work at high effort would be Opus 5.5
high, the implementer's own model. Nothing goes to xhigh as a
routine step up: xhigh is for a very hard task only.

The default for new sessions leaves Fable at once when specified changes
no longer go to it (its room below the first row of the table, or the
week without the room for medium work), its meter is over the line or out, or the week is more than 5 points
over its line or nearly used; from the next day when its meter is less
than 5 points under the line or the week is over its line at all. The
default moves onto Fable once a day at most; it may leave the same day,
when Fable's own meter catches up with its line. Once specified changes
go to Fable they stay there while the week is 7 points under its line
(less early in the week, as below) or its trend still leaves 5 points
unused, so one point on the meter does not move them off and back. In
the week's first days every such distance scales with the line, and is
3 points at least. A session that runs on Fable keeps
judgment and quick work and sends specified changes to an implementer on
Opus 5.5 high and routine work to Opus 5.5 medium; with the first row's
room its judgment work with a clear deliverable goes to a Fable subagent
beside it. Once the
default for new sessions has left Fable, such a session is told it belongs on Opus 5.5
high, with a toast from 20 points over the line. While the 5-hour window
is at 85 % or more nothing goes to Fable "by default", and the default
for new sessions does not move onto Fable.

Only while the weekly meter is within budget by its own distance from
the line (its trend takes no room from Fable): a
Fable subagent costs the week twice what Opus does per token. Open-ended
debugging stays in the session.

Before 0.9.66 Fable 5.2 high was tier 1. `/pacing set 1 fable high` puts
it back: then its meter is paced with the session's, and while it is used
up **Opus 5.5 high** takes tier 1 in its place (`/pacing fallback`
changes or removes that).

<!-- help -->
## Setup

Nothing to set up. The pane shows your budget; `/pacing setup` changes the models.
<!-- /help -->

<!-- help -->You can see your weekly budget in the status line too:
`Budget` is how long what today's budget still allows will last at your
pace. Once it reads `over`, work moves to
lower tiers. `/pacing-status` shows how much each model is used.<!-- /help -->

**What you will see.** A status line under the prompt after every turn;
in the desktop app, a pane beside the chat with the time left today, the
meters and the agents at work, in one of two layouts; a toast when the budget gets more than 5 points over its
line or the week is nearly used; now and then a row above the prompt that
offers to compact a large session or to switch to less effort, and for a
session on Fable a toast that recommends another model when Fable is out
or far over its line (nothing is compacted or switched without your click);
and one line from Claude when it hands work to a subagent. Work that
splits into independent parts goes to several agents at once, so it is
done sooner. The recommended model and effort for *new* sessions are
written into `~/.claude/settings.json` (on Windows also into the desktop
app's default for new local sessions), after a reading you ask for, and
after an automatic one when that default moves onto Fable or off it;
`/pacing next off` turns that off.

**The first run.** A new install starts quiet: the toasts about
subagents, the offers to compact and the nudge to hand work over are
off. The status line, the pane and the toast when Fable is out or far
over its line are as described here. `/pacing setup` turns the notices
on with one question (or `/pacing notify on`, `/pacing compact on` and
`/pacing nudge on`). In the first session the pane shows a welcome, first
in it, until you press **Got it** or the session ends:

    This week: 36 % used, the budget line is at 47 % today.
    Pacing hands work to subagents on cheaper models by itself, so the week lasts to its reset.
    Settings: /pacing setup. The guide: /pacing-guide.

Where no pane has shown it (a terminal, a view too narrow for the pane),
Claude says the same once, at the first session start that has a
reading. At the first reading with every meter the ladder is fitted to
your plan: one whose usage has no per-model meter (no "Weekly · Fable"
or similar line) gets `premium none`, and the welcome says so; one with
such a meter keeps Fable above the ladder. An install from before 0.9.91
keeps every setting it has and gets none of this.

**A few words first** (the whole list is under "Words used here"):

| word | means |
|---|---|
| budget line | how much of the week may be used by now; it steps up at midnight |
| within budget | the weekly meter is at or under the budget line: tier 1 keeps judgment and quick work; bulky reading, test runs and contained hard tasks still go to subagents |
| close to budget | up to 5 points past the line: the routing stays as it is |
| over budget | more than 5 and up to 10 points past it: nearly all work goes to cheaper models |
| far over budget | more than 10 points past it: routed as over budget |
| the week is nearly used | the weekly meter is at 95 % or more: wrap up |
| Fable held | Fable's own meter is well past its budget line: Opus 5.5 high takes tier 1 and Fable is kept for the hardest tasks |
| Fable out | Fable's own meter is at 100 %: used up until the weekly reset |

## The budget line and the levels

### What it watches

| meter | role |
|---|---|
| the weekly meter ("Weekly · all models") | paced: the budget line is drawn against it |
| the per-model meter ("Weekly · Fable"; `/pacing premium` names the model, `none` if the plan has no such meter) | paced on the same budget line while Fable runs tier 1; at 100 % every tier of that model leaves the ladder |
| the 5-hour window ("5-hour limit") | shared by all models; the report shows the pace inside the window and when it would be full; at 85 % it says to hold heavy work until the window resets |
| fixed overhead | what every turn sends again, whatever the work: tool definitions, the system prompt, skills. The report gives it in tokens and as a share of the session. When MCP tools are a large part of it, the report says that switching off the connectors you do not need saves that many tokens on every turn. Only you know which ones you need |
| extra usage | when the plan allows charges past 100 %, the report shows how much of the monthly cap is spent, and "the week is nearly used" becomes "going on is charged" |

The report also gives a **spend rate**: the percent per hour that would
reach 100 % exactly at the reset, and how much of today's budget is still
free. That is what "36 points under the line" is worth in practice.

### The budget line

The week has 7 days and ends at the reset. The last 24 hours weigh 1.5,
the other days 1, so a full day in the first six may use 13.3 % of the
week and the last day keeps 20 %. A calendar day's whole allowance counts
from midnight, so the budget line is a step that rises at midnight, not
at the hour of the reset. With a reset at noon it reads 6.7 % for the
half day the week starts with, 20 % from the first midnight, 33.3 % from
the next, and so on.

Each reading compares the weekly meter with the budget line. The level
that comes out decides where four classes of work (judgment, medium,
routine, trivial) go:

| level | meaning | judgment | medium | routine | trivial |
|---|---|---|---|---|---|
| within budget | at or under the budget line | tier 1 | tier 1, an implementer subagent | tier 2 | tier 1 |
| close to budget | up to 5 points over the budget line | tier 1 | tier 1, an implementer subagent | tier 2 | tier 1 |
| over budget | more than 5 and up to 10 points over | tier 2, the session itself only for what tier 2 would get wrong | tier 2 | tier 2 | tier 2 |
| far over budget | more than 10 points over | tier 2, the session itself only for what tier 2 would get wrong | tier 2 | tier 2 | tier 2 |
| the week is nearly used | the weekly meter at 95 % or more | wrap up | | | |
| Fable held (or whichever model the per-model meter belongs to) | that meter more than 5 points over the budget line, or its trend past 115 %, while Fable runs tier 1 | the fallback tier (Opus 5.5 high) takes tier 1 and Fable is kept for one contained hard task at a time; the weekly meter's level still decides the routing | | | |
| Fable out | that meter at 100 %, on top of any level | the model drops out of the ladder and the fallback tier takes tier 1; the weekly meter's level still decides the routing | | | |

Work steps down only once the weekly meter itself is more than 5 points
over its line: close to budget routes as within budget, and far over
budget as over budget. The level is the
meter's own distance from its line everywhere (the pane, a toast, the
start line, the report), in the same words by the same points: the trend
is a figure beside it. The
session itself is recommended a step down only from 20 points over, or
when the week is nearly used.

**The per-model meter.** A session on Fable draws on two meters at once.
Fable's meter can drain fast while the weekly meter is still well within budget:
one long session drained 11 points of it in under an hour. So that meter
is paced too, with the same budget line, the same thresholds and its own
trend. While Fable runs tier 1, the worse of the two levels decides the
routing, and the report says which meter set it. While Fable's own meter
is up to 5 points over the line, medium tasks go to subagents. More than
5 points over, Fable is held: the fallback tier takes tier 1, and what is left of Fable
goes to judgment work. The plugin does this through the subagents it
starts. Only when the session itself runs on Fable, and Fable is out or
held 20 points or more over its budget line, does it offer to switch the
session (see "The Switch row"). With Fable above the ladder (the
default) the meter decides only how much work goes to Fable subagents
(the table under the ladder); with Fable on a lower tier it is shown but
not acted on. `/pacing premium none` turns it off, with the rest of the
per-model handling, for a plan without such a meter.

**Close to budget** the work routes as within budget. Nothing more changes: the
session keeps its model and effort, and the plugin never suggests less
effort for being a little over.

**Room to spare.** While the weekly meter is within budget, work that
a stronger model or more effort does better (design, a hard bug with a
clear case, a review, the final check of a large change) may go to a
subagent above the session: to Fable as its meter allows (the table
under the ladder), otherwise the tier 1 model at high effort. xhigh is for
a very hard task only, never the routine step up.
Routine and bulky work never goes to a stronger model; while the week's
trend would leave 20 points or more unused at the reset, routine work
runs at high effort on its own tier's model (Opus 5.5 high in place of
Opus 5.5 medium), unless specified changes go to Fable. The session's
own effort stays as you set it.

**Small work and bulky work.** Trivial work (a grep, a rename, one file
summarised) stays in the session until the week is more than 5 points over its line: starting a subagent
costs more on the weekly meter than doing a grep in the session. Bulky
work is the exception at every level, however easy it is: log reading,
test-suite runs and a pass over many files go to the lowest tier. What a
subagent reads stays out of the session's context, which is sent again
on every later turn.

### The trend

Every reading is logged. From the oldest reading of the last two days the
skill computes the burn rate and projects the meter at the reset, and
the report names the day the meter would hit 100 %. The weekly meter's
projection is a figure of its own: it moves no level (since 0.9.87; a
level it raised read "far over the budget line" in a toast while the
pane said within budget). It decides what goes unused (20 points or more:
routine work at high effort; 10 or more: room for Fable). The per-model
meter gets a trend of its own in the same way, from the readings that
include it, and that one does move its level: past 100 %, at least close
to budget; past 115 %, far over budget, which holds Fable (on
tier 1) or takes its room away, and the pane says so under Fable's bar.
A projection only counts once the readings span 20 hours or more, so that
they cover a night: a busy morning alone is shown as a trend but does not
count.

The first reading after a reset sums up the week before in one line:
where the meter ended, how much of the time went at each level, and
whether it crossed the budget line. `/pacing week` shows the same for the
last two weeks.

### What the plugin can and cannot change

A session cannot switch its own model, so tier 1 is always your choice in
the model menu. The plugin steers in three ways. It
delegates work to subagents on the lower tiers. It writes the recommended
model into settings.json for the terminal CLI and into the desktop app's
built-in preset for new local sessions. And when Fable is out, or held
far over its line, it recommends another model for this session: a toast
that names the model menu, or without the hooks module one line from the
session.
Otherwise you switch nothing: changes of model and effort go to the
subagents.

The app reads its preset only when it starts, so a model the plugin sets
while the app runs shows in the model menu after the next restart; until
then, pick it in the menu once. A preset of your own (one named per
project in the model menu) keeps its own model: the plugin sets only the
built-in one. The preset written is the one of the account this session
runs under; another account's on the same computer is left alone. On
macOS and Linux only `settings.json` is written, and `/pacing doctor`
says so.

Where `CLAUDE_CONFIG_DIR` moves Claude Code's folder, pacing follows it:
`settings.json` and the `pacing` folder are taken from there instead of
`~/.claude`.

Your *other* open sessions it can switch for you. When the week is far
over its budget line, or Fable is held or out, it offers to move them to
the recommended model; the app
asks you to confirm, and the change applies from each session's next
turn. A session that runs on a lower tier may hand one contained hard
task to a tier 1 subagent; open-ended debugging stays in the
conversation.

## The status line and the pane

### The status line

The plugin takes readings by itself (see "Automatic readings" below) and
shows the newest in the status line:

<!-- help -->
    Budget: 2h 10m left today · usage: Weekly 36% Fable 40%

That is what is left under today's budget line, as the time it lasts at
the last hour's pace (`Budget: 40m over today` past the line; a toast says when
it gets more than 5 points over), then the two weekly meters' usage. `/pacing-status` shows the whole
status line in words, with how this session's own use splits over the ladder's models
(`🟡Fable 5.2 high 80%`), subagents included.<!-- /help -->

The allowance does not carry over to the next week. While the week's
trend leaves some of it unused at the reset, today's time is no limit,
and the line says so: `Budget: 2h 10m today, room in the week` (past the
line, `Budget: 40m over today, room in the week`). Where the line has no
room for the words after "today", they are left out.

The budget and the usage always show whole, in the desktop app too,
whose footer has room for about 70 characters in a normal window (a
narrow window cuts the line sooner). Fable shows only as its usage among
the meters (`Fable 99%`), even when it sets the level. A session that
another session started (a side session in the desktop app) leads with
`sub` and shows only the weekly meter; the session that started it shows
Fable's:

    sub · Budget: 2h 10m left today · usage: Weekly 36%

**Old figures.** When three readings in a row fail (a damaged file in the
data folder, Node missing), the line leads with `⚠️ old figures`, the
pane says so, and one toast names `/pacing-doctor`. The figures shown are
then the last ones that came in.

**Budget in time.** What is left is counted in dollars and shown as the
time it lasts at your pace. Your pace is what the sessions on this
computer spent in the last hour, divided by the time since the first
response in that hour. An hour with under $0.50 spent or under 15
minutes of work says nothing, and the pace before it is kept, into the
next week too. Under an hour the time is rounded to 5 minutes, from
there to 10, and past a day it reads `24h+`.

**Budget in tokens.** Before any pace is known the line shows tokens
instead, `Budget tokens: 850K`: what is left, in full-price tokens of
tier 1's model, the same in every session whatever model it runs. Until
the plugin has learned what a point of the weekly meter costs, the
figure is an estimate marked `~`. With neither a pace nor a cost per
point, the line shows the points of the week that are left: `Budget: 5%`.
`/pacing-status` shows the time and the tokens together, with the pace:
`Budget: 2h 10m left today (850K tokens, at $3.40 an hour)`. How the cost per
point is learned, and how the figure falls between readings, is in
INTERNALS.md (`skills/pacing/INTERNALS.md` in the plugin, next to this
guide).

**`/pacing-status`** gives the status line in words, then this session's
use split over the ladder's models, subagents included, with a circle
for each tier: 🟡 ⚪ 🟠 🟤 for tiers 1 to 4, and ⚫ for a model the ladder
does not hold. It also lists the agents at work, counts the large tool
results, says what fills the context, and ends with the usage bars and
what each tier takes now (`/pacing-usage`, once a command of its own, is
another name for it). The split is an estimate;
how each model is counted is in INTERNALS.md.

### Automatic readings

Where Claude Code has hooks modules, the plugin takes a reading by itself
after a turn: when the weekly meter has moved a whole point, or 10
minutes after the last reading, and once when the plugin loads. In the
desktop app such a reading covers every meter, through the app's own
usage tool; it costs no model call and asks you nothing. In a terminal
session it has only the weekly meter and the 5-hour window, and carries
Fable's figure over from the last full reading; once that figure is old,
Claude is asked, once, to take a full reading. An automatic reading
changes the default model of new sessions only when they move on or off
Fable (the table under the ladder): onto it once a day at most; any other
change of it comes from a reading the session takes. On an older Claude Code the plugin works without them.
The details (when a carried figure counts as old, the marks in
the log) are in INTERNALS.md.

**A report without a new reading.** `/pacing usage` reports from the
last reading when it is fresh enough: at most 30 minutes old, from this
week, and not when the week is nearly used. It then says when the reading
was taken and what it lacks. `/pacing usage now` always reads the meters
afresh, and `/pacing-status` shows the usage bars without using the
model. The exact rules are in INTERNALS.md.

### The pane

A pane beside the chat, in one of two layouts (below). It opens by itself
when a session starts, as soon as the app shows the session, and again
when the app has dropped it while you were away (a light look every 10
seconds). Close it and it stays closed, in later sessions too, and the
look stops, until you type `/pacing-pane`. From the top:

- **The headline**: the time you have left to use today and stay on
  budget, an estimate at your pace, as a big figure ("9h 30m"), never in
  tokens or dollars. Beside it a chip says where the week stands against
  its budget line, by its points over it, in a colour from green to red:
  "Within budget", "Close to budget · +3" (1 to 5 over), "Over budget · +8"
  (to 10), "Far over budget · +13", or "The week is nearly used". Under
  them "Est. left today" (past the line, "Est. over today"); while the
  week's trend leaves room unused, it says so: "Est. left today · room in
  the week". Both layouts draw it so.
- **This week**: the weekly meter with its budget line, the per-model
  meter with its own, and the 5-hour window: when it resets, and when it
  would be full first at your pace.
- **Context**: how full the session's context is and where it compacts
  by itself ("183k, compacts at 300k"), its bar measured against that
  point; with auto-compact left to Claude Code, its own point where known,
  and with it off, the size alone. From 300 000 tokens a **Compact**
  button. `/pacing autocompact` sets the point (see Commands). The
  terminal shows the words and the command instead.
- **Agents at work**: each running agent as a small robot with its task
  (a check mark in its place once it is done);
  a click anywhere on its words or its time opens its
  transcript: in the terminal in the main view, in
  the desktop app in a pane of its own, "Agent transcript", with the task it
  was given, what it said and each tool it called, which follows the agent
  while it runs. In the desktop app the whole agent lights under the
  pointer, and a card above the agents shows what it was asked in full,
  then its work as the app's own view of an agent tells it, a line each,
  the oldest first, ten at most: what it said ("Now the tests."), and
  between, each run of tool calls dimmed ("Ran 6 commands, 1 failed"), the
  lines its edits added and took out beside it in green and red
  ("+56 −67"); the call under way last in the agent's colour ("Running
  node tests").
  An agent keeps its colour and its robot until it is gone from the
  pane, whatever ends above it. Right under the words a bold bar in
  the agent's colour: a segment per step it reports, or the time it has
  run against its estimate. Then its model and effort (↑ or ↓ when
  stronger or weaker than the session's). Nothing is shown of its
  output: the card and the transcript say what it is doing. A finished
  agent stays a minute with its check mark and how long it ran. Long
  words, paths and links wrap inside the pane.
- **Background tasks**: folded to one row, "▸ Background tasks · 2
  running"; press it to open the section and again to fold it. Inside,
  each running agent's own task list, folded to one row ("▸ update tests
  · 8 tasks, 3 done"), which a press opens (✓ done, ▸ under way, ○ to
  do); then shells, monitors and workflows running in the background, how
  long each has run, and for a minute after one ends, how it ended.
- **Models this session**: the share each model took. Hidden unless you
  turn it on: `/pacing models on` (`/pacing models off` hides it again).

**Refresh**, small text at the end of the Background tasks row (at the
pane's end when there are none), shows only while a figure is stale: no reading yet, readings
failing, the last reading 15 minutes old, or Fable's carried-over figure
an hour old. Otherwise the pane follows every request, every compaction
and your other sessions' readings by itself.

The headline chip's colour follows the week's points over its line, in both
layouts: green on the line, amber at 5 points over, orange at 10, red
from 20 and when the week is nearly used, blending between them. The
colours of the meters say how far over a budget line you are. From the line the
weekly bar, its figure and its words blend from their normal
colours to yellow, yellow at 5 points over; past that they run on to
orange and red, red by 30 points over (on a bar, each cell by how far
past the line it stands). Fable's meter is used more freely than the
week, so it has a calmer scale: its bar, line, `OVER` tag, figure and
words blend to yellow at 20 points over, stay yellow up to 40, turn
orange by 60 and red by 80. Every shade keeps 30% of the normal colour
it started from, so the yellows, oranges and reds stay a little
softer. The budget line itself stays white
(#EEEEEE) however far over. The context section's frame is a muted teal,
so it sits back; its bar is a softer green up to 300k tokens,
then blends to yellow, orange and red at its end, with some of its green
kept all the way.

While the pane is on show, the toasts that an agent started or is done
stay away, since the pane lists the agents.

The pane measures the context again after each of your turns.
**Refresh** does that at once and takes a new reading of every meter
too. In a terminal the pane has the same figures as rows of blocks,
without the drawings.

**Two layouts.** The same figures, drawn two ways; pick one in the
welcome's **Sci Fi** and **Modern** buttons, in `/pacing setup`, or with
`/pacing layout scifi` and `/pacing layout modern`:

- **Sci Fi** (the default): a ship's console, each section in a HUD
  frame of its own colour, segmented bars, headings in capitals.
- **Modern**: flat sections parted by hairlines; the big figure with a
  small chip in the level's colour; solid rounded bars with a labelled
  tick at the budget line, and under each the line today ("line 73 %
  today", Fable's state beside it) and its reset ("resets Thu 12:00");
  the context's bar with "compacts at 300k" and "117k left".

### Toasts and rows

Every toast of the plugin leads with one icon for its kind, since a toast
has no colour of its own:

| icon | says |
|---|---|
| ▶️ | an agent or a side session started |
| ✅ | one finished |
| ⏳ | still running: the row of an agent that works on in the background |
| ⚠️ | the weekly meter, or Fable's, got more than 5 points over its budget line |
| 🔴 | the week is nearly used, or Fable is out until the reset |
| 🔁 | the session's model or effort was switched |
| ❌ | something did not happen: a switch that did not take, a compaction that did not run |
| 📦 | a new version waits for `/reload-plugins` |
| 🗜️ | the session was compacted |
| 💤 | the session's cache lapsed in a pause |

A start, a switch and a compaction stay 4 seconds; the
others stay 15, and holding the pointer over a toast keeps it. A row
above the prompt leads with the same icon as the toast for the same
matter. One row shows at a time: a switch away from a model that is out
or held first, then the offer to compact, then the new-version row.

A level toast comes only when the level gets worse, to more than 5
points over the budget line or to the week nearly used. It says the pane's bands, by the
points over the line of the meter that set the level: close to budget (1
to 5), over budget (to 10), far over budget (past 10). Going
just over, coming back under, and Fable held or let
back bring no toast: the status line and the pane show them. Where the
session runs on Fable, the toast that recommends another model says it
instead. A level toast and a model recommendation keep two hours between
them, whichever came first; only the week nearly used is said at once,
with one step: "Wrap up.", or "Past 100% it is charged to extra usage." What goes unused at the reset is not
shown; it only lets the plugin route harder work upward.

### The Switch row

The plugin moves work to subagents on the right models by itself, so you
seldom switch anything.

**Another model is recommended in a toast**, never switched by a press:
in the desktop app the model menu alone sets a session's model. It comes
only when the session runs on Fable and Fable is out, or held 20 points
or more over its budget line, as in `🔴 Pick Opus 5.5 high in the model
menu: Fable 5.2 is out until the reset.` (`⚠️` when Fable is held). Each
recommendation is said once, and no two within two hours. No toast and
no row offers a switch to Fable: while Fable has room, hard tasks go to
Fable subagents by themselves.

**Less effort is offered in a row above the prompt**, with **Switch** and
**Not now**: when the session runs on the recommended model at more
effort than recommended, as in `🔁 Switch to medium effort: the week is
22 points over its budget line.` The plugin recommends a step down for
the session itself only from 20 points over the weekly line, or when the
week is nearly used; a week a little over changes where delegated work
goes, not your session. Switch runs `/effort` for this session only, and
a toast then says what the session runs on. Where the command cannot run,
the prompt box is filled with it for you to send. The plugin remembers
the effort last set, pressed or typed, so a switch already made is not
offered again. It never switches without your press, it offers each
suggestion once, and Not now holds until the recommendation changes.

In a session of 200 000 tokens or more, a change of model is expensive:
each model keeps its own cache, so the next turn stores the whole session
again at the new model's price. The toast then says so, with what it
costs of the budget (`A switch stores this session's 400k tokens again
(about 20m of the budget): compact first.`), so that the switch stores
only the summary. Pressed while the session is busy, a switch of effort
or a compaction runs as soon as the session is free, and a toast says so.
`/pacing switch off` turns both the toast and the row off.

## The role agents and delegation

**One session for everything.** You give every prompt in the main
session, and everything comes back to it. An agent's answer returns to
the session, which tells you the whole outcome there: what changed, what
was verified and how, what is open, and any decision it needs. You never
open an agent's transcript or another session to learn it. A decision an
agent needs is asked there and passed on to the same agent. For work in
several parts, an agent sends the session a short update when each part
is done, and the session passes it on to you at once, with the texts you
will see, example lines, drafts and the choices made, word for word.

The work that leaves the session goes to four agents the plugin brings,
each with its own instructions and tools:

| agent | does | may change files |
|---|---|---|
| reader | searches, logs, test output, unfamiliar code; reports conclusions, not dumps | no |
| verifier | runs tests, builds and checks; reports what passed and failed, never fixes | no |
| implementer | makes a change the session specified | yes |
| researcher | documentation and the web, with sources | no |

**Several at once.** Independent parts of a task go to different agents
at the same time: the reader searches while the verifier runs the tests,
or two parts of a change in different files are made side by side. Work
that splits this way is done sooner. Two agents never work on the same
files. The session keeps the plan, checks each result, and gives you the
combined outcome.

**Which model each runs on.** Each call gets the model and effort of the
tier its work routes to at the current level. The reader is the
exception: finding and summing up asks less than any other work, so it
reads logs and searches on a model of its own, **Haiku 5.5 medium** by
default, at every level. Unfamiliar code asks more: that it reads on the
lowest tier (Sonnet 5.5 medium), and never above it. `/pacing reader
sonnet medium` gives it another model; `/pacing reader ladder` makes it
follow the lowest tier for everything. The verifier has the
same for a plain run (run the suite, quote what failed): Haiku 5.5 medium
by default, `/pacing verifier ...` to change it. A check that judges a
result against points the task names (does the change do what was asked,
is the case covered) stays on the lowest tier.

**Held to the routing.** The session names the model and effort when it
starts a role agent, and the plugin checks them against the routing of
the last reading. A call that asks anything else is moved to the
routing's model and effort before the agent starts; the session is told
in a line you do not see, and while the pane is hidden a toast says so
(`🔁 implementer moved to Fable 5.2 high, as the routing says (asked:
Opus 5.5 high)`). A call for xhigh on the routing's own model is left as
it is: the session's choice for a very hard task.

In auto mode Claude Code reviews a call before the plugin hears it, and
refuses one that was changed after the review. So there the plugin
changes nothing: it refuses the call with one line that names the model
and effort to send it with, and the session sends it again so. You see
one refused call, then the agent starts, and the toast comes then. The
same holds where the plugin cannot tell which permission mode the
session is in.
What each may run on:

| agent | runs on |
|---|---|
| implementer | what a specified change routes to (Fable 5.2 high while Fable's meter and the week have room, else tier 1; tier 2 once the week is more than 5 points over its line); what routine work runs on too, when the session names that effort itself |
| reader | its own model, or the lowest tier for unfamiliar code, never above it |
| verifier | its own model for a plain run, or the lowest tier for a check to judge |
| researcher | the routine tier, or the lowest for many pages |

Nothing is moved without a reading from the last hour, when the week is nearly used, for
agents that are not role agents, or for an agent another agent starts.
`/pacing enforce off` leaves every call as the session made it.

**When the session does the work by itself.** That check acts only once
the session starts an agent. So the plugin also counts three things the
session does itself in one turn:

- its edits, in whatever folder the files are, a temp folder too; only
  Claude's own files are left out (anything in a `.claude` folder, and
  the app's data): a big change alone, the sixth file or the fifteenth
  edit, and only while the session's context is over 150k tokens (a
  smaller change, or a smaller session, costs less done in the session
  than an agent's start);
- the output it reads, whatever the tool (a file, a log, a search, a web
  page, a connector's answer): one result over 20 000 characters, or
  over 50 000 in the turn. An agent's report, a skill's text and a tool
  search are not counted;
- a long run: a shell command not started in the background that took
  over a minute, the wait for your permission included where it asked.

At the first of these it tells the session, in a line you do not see,
what it did itself and where that work goes: bulky reading to the
reader and runs over a minute to the verifier, which run beside the
session at less cost; a specified change of several files to the
implementer, since a change that size runs beside the session and keeps
its context small; each on the model and effort the routing gives it;
and to hand that work over unless it needs your input
on the way. Only what applies is named. The call itself is never stopped
or changed. The line comes once a turn at most and not again within 30
minutes, never for an agent's own calls, and not with `/pacing enforce
off` or `/pacing nudge off` (a new install starts with the nudge off).

**Seeing them work.** While agents run, the status line leads with how
many, and still shows the budget and the usage: `⏳ 2 Subagents ·
Budget: 2h 10m left today · usage: Weekly 36% Fable 40%`. Side sessions that
this session started are counted too (in the desktop app, which says
which sessions are working). The line keeps within 75 characters in a terminal and 70
in the desktop app: only the agents' part makes room, down to the bare
count (`⏳2 · …`), which shows even if the line then runs longer. Who the
agents are, what each is doing, for how long and how far it has come are
in the toasts, the row above the prompt, the pane and `/pacing-status`.
An agent shows the moment the session calls it, and a reload of the
plugins keeps a running agent as it was. An agent that works on in the
background after the turn ends gets a row above the prompt, under the
offer to compact: `In the background: ⏳ implementer: Auto-reload on
plugin update, editing step 2 of 4, 2m`. The session also says in one
line which agent it started, on which model and effort, and for what.

**Progress.** A role agent with a task in several parts says each part it
has finished, and its entry then shows `step 2 of 4` before its time. For
an agent that does not, once its kind has finished three runs, a rough
percentage such as `~60%` shows instead. It comes from how long that kind
of agent usually takes, not from the work done, and stays at 95 % or
below until the agent ends. What the agent is doing now comes from its
latest tool call (`reading`, `searching`, `editing`).

**Toasts about agents.** One when an agent starts (`▶️ implementer is
running "Auto-reload on plugin update" on Fable 5.2 high.`) and one when it
ends (`✅ implementer is done with "Auto-reload on plugin update" after
3m, 41k tokens; nothing else is running.`); none while it runs. The time
left, where the pane or the row shows one, is a rough
estimate, from the time per finished part or from how long that kind of
agent usually takes; without either, or once the agent has run past the
estimate, no figure is given. While the pane is on show these toasts stay
away. `/pacing notify off` turns them off; the status line and the row
stay.

**Small tasks go in batches.** Every start has a cost of its own. So
several small tasks for one role go to the kept agent in one message,
and a task too small to be worth a start waits for the next batch or
stays in the session.

**They are kept where the next task builds on the last.** A kept agent
still knows what it read, but its whole history is sent again with
every task, and the recorded runs show that a resumed task is often no
cheaper than a fresh one (a verifier 24k tokens fresh against 61k
resumed). So the verifier and the researcher start fresh by default, and
any role does where its own recorded averages say "fresh is cheaper";
the reader and the implementer are kept while the next task builds on
what they read or changed. What an agent remembers can go stale, so a
kept agent checks any figure it quotes from an earlier task again before
it reports it. An agent is also replaced when its work moves to another
tier, when a task has nothing to do with what it knows, or when it has
grown long (five tasks or 150 000 tokens). Each finished task is
recorded with the agent's id, model and tokens, so the session can find
its agents again after its own history was summarised. `/pacing agents`
shows them, and what each role has cost per model, fresh against
resumed, with a line for each role where fresh is the cheaper one.

**What they learn outlasts the session.** An agent ends with its session,
so each role keeps a notes file per project: where things live, how the
tests run and how long they take, a trap to avoid. A new agent gets its
file with its first call, adds a line when it learns something lasting,
and replaces a line that is no longer true. The files are plain text in
`~/.claude/pacing/notes/<project>/`, yours to read, edit or delete;
`/pacing notes` shows where they are for the project at hand.

**Their rules.** Each agent starts with one call that prints its standing
rules (never touch another folder, never commit unasked, never delete,
report failures word for word), its notes, and your own additions and
the block for the project from `~/.claude/pacing/BRIEF.local.md`. That
file is created empty at the first session start; it is yours to fill, and updates
never touch it. So the rules do not depend on the session remembering
them. The project's own CLAUDE.md rules come first. The few rules that
must hold even if that call fails (never commit, push or publish unasked;
the read-only agents change nothing) are in each agent's own
instructions.

## The session's own context

Every turn sends the whole conversation again, so a long session makes
each later turn expensive, whatever model runs it. While you keep
working, the history is read back cheaply; after a pause it has to be
stored again in full, so a long session costs most right after a break.

The skill goes by the session's size in tokens, not by its share of the
window, since a window can be large or small:

| size | what the skill advises |
|---|---|
| under 400 000 tokens | nothing |
| from 400 000 | compact the conversation at the next natural break (`/compact`), then go on in this session, whatever the next task is: the work stays and every later turn sends less. A task unrelated to the session's work is a reason to compact first, not to leave |
| from 650 000 | compact first if that has not been done; a next task with a clear outcome goes whole to one fresh agent, without asking you, and its outcome comes back here. A new session is never offered: the session names one only when it cannot be compacted or you ask for one, and writes a handover then |

**An offer to compact.** When a turn ends in a session of 400 000 tokens
or more, a row above the prompt says how large it is, with **Compact
now** and **Not now**. From 650 000 tokens the row is in the warning
colour and says what each turn sends again. It never interrupts, and it
comes again only after the session has grown by another 250 000 tokens:
at 400 000, 650 000 and 900 000 between two compactions. Left idle, the
row turns to the warning colour 10 minutes before the cache lapses, and
again once it has: compacting then costs less than the next turn storing
it all again. Each size gets one warning about a pause: the next pause at
about the same size brings no row and no toast. Compact now keeps the goal, the
decisions and why, the open items, the files and commands that matter,
and what was ruled out; one line then gives the size before and after.
`/pacing compact off` turns the row off. A compaction you type yourself,
or a `/clear`, ends the row too: the plugin sees the session's size fall
by half or more. A `/clear` or a resume also starts the plugin's memory
of the conversation over: its size, the pause, the offers made.

**After a pause.** Nothing is said when you send a prompt after a long
pause: Claude Code lets no plugin compact while a prompt waits to be
sent, which is why the offer to compact warns before the cache lapses.

**A whole task to one agent.** From 650 000 tokens every step the session
takes itself costs a turn of its full size. So the session writes a brief
like a handover (the goal, where things stand, the decisions, the files
and commands, what was ruled out, and what done looks like), starts one
fresh agent with it and reads only its report: two turns of the large
session, not one per step. The agent runs on the model the task's class
routes to, never below tier 2, and on the fallback tier (Opus 5.5 high)
for judgment work; for a specified change it is the implementer. It
reports what it verified and how, and never commits, pushes or publishes
unless the brief says so. The limits: you cannot steer it midway, it
reports once, each question you ask about its work afterwards is still a
full-size turn of the large session, and it works alone, starting no
agents of its own.

**Bulky reading.** Bulky reading (logs, test output, many files) goes to
the reader agent for the same reason: what the agent reads never enters
the session's context. When the session grows large anyway, the plugin
offers to compact it (the offer to compact above, the pane's Compact
button).

**What fills the context.** `/pacing-status` ends with the session's
context: the total against the window and the point where it compacts by
itself; the conversation's total; and the fixed parts (system prompt,
tools, memory files, skills), as in

    Context: 183k of 1M (18%); it compacts by itself at 967k
      Messages 160k
      System tools 15k · Memory files 4k · System prompt 3k

The categories are Claude Code's own estimate, as `/context` shows them.

**When a new session is the only way.** The plugin never offers one: a
session that cannot be compacted, or your own wish to start afresh, is
the only reason. `/pacing handover` then has the session write down
where the work stands: the goal, what is done and what is verified, the
decisions and their reasons, the open items in order, the files and
commands that matter, and what was ruled out. The next session you start
in the same project is told about that file in its start line and reads
it before its first task, so moving on no longer means starting from
nothing. The handover is the earlier session's account, not an order:
you decide what the new session does. `/pacing handover done` files it
away once the work is picked up; nothing is deleted.

**Two sessions in one folder.** Two sessions editing the same project
folder overwrite each other's work. So each session leaves a mark for the
project when it starts and at each reading, and a new session's start
line says when another one has been at work there, how long ago and for
how long, and tells Claude to check with you before editing files. It is
a warning, never a block. A mark counts for 45 minutes when the plugin's
automatic readings keep it fresh (they come at least every 10 minutes
while a session works), and for 2 hours otherwise; a session that ends
takes its mark with it. Where Claude Code does not give the session an
id, no mark is left and nothing is said. The plugin does not lock or
track your source files: Claude's edit tool already refuses a file that
changed since it was read, and parallel work on code belongs in separate
git worktrees.

The plugin's own files (the settings, the last reading, the agents'
notes) can be written by several sessions at once without one losing the
other's change.

## Limits

- Claude Code does not tell a plugin how long the cache lives: an hour is
  assumed, for the notice after a pause and the warning before the cache
  lapses.
- In a terminal session the plugin cannot read the per-model meter by
  itself: it carries Fable's figure over from the last full reading. That
  figure can only have risen since, so a level that rests on it may be
  too mild until the next full reading.
- Use the plugin does not see (another device, the web) moves the meters
  with nothing counted, so the budget shows less left than there is.
- Claude Code names each turn's model but not its effort, so the split by
  model in `/pacing-status` is an estimate.
- The time left for an agent and its percentage are rough estimates from
  earlier runs, not a measure of the work.

## Commands

Installed as a plugin, the skill answers to `/pacing:pacing` (plugin
name, colon, skill name); `/pacing` below stands for that. Typing "usage"
in plain words works too. The rules for delegating work are a second,
smaller skill, `/pacing:route`, which Claude loads by itself before it
first hands work to a subagent; a plain report never loads them. A short
form of those rules comes with the start line of every session, and
again after each compaction, so a compacted or resumed session still
hands work out. A debugging hunt stays in the session, but its legwork
goes out: runs over a minute to the verifier, reads across many files or
of long logs to the reader. Where
Claude Code has hooks modules, the commands with a hyphen answer at
once, without using the model: `/pacing-pane`, `/pacing-status`
(`/pacing-usage` is another name for it), `/pacing-saved`,
`/pacing-doctor`, `/pacing-help` (the short help) and `/pacing-guide`
(this guide).

<!-- help -->
The commands you need:

| command | what it does |
|---|---|
| `/pacing-pane` | opens the pane again after you closed it |
| `/pacing-status` | the budget in words, what to do now, the usage bars, the agents at work and the context |
| `/pacing-saved` | what handing work to cheaper models saved this week |
| `/pacing-doctor` | checks that pacing works here; its first line has the installed version |
| `/pacing setup` | changes the models |
<!-- /help -->

Every other command works as before; the whole list:

| command | what it does |
|---|---|
| `/pacing`, `/pacing usage`, or just typing "usage" | reports the level, the trend and the routing; from the last reading when it is fresh enough (see "A report without a new reading"), else from new readings of the meters |
| `/pacing usage now` | always reads the meters afresh |
| `/pacing help` | the short help: what it does, the status line, the five commands you need (also on "usage help") |
| `/pacing help full` | points to `/pacing-guide`, which shows this whole guide without using the model; where Claude Code lacks that command, the guide itself (also on "usage help full") |
| `/pacing setup` | asks whether to keep the defaults, change the models (how many tiers, each one's model and effort, the next-session switch) or change auto-compact, and while a notice is off whether to turn the notices on; writes config.json |
| `/pacing set 2 opus xhigh` | changes one tier (models fable, opus, sonnet, haiku; efforts low, medium, high, xhigh, max) |
| `/pacing add haiku low` | adds a tier at the bottom (up to six) |
| `/pacing remove 3` | drops a tier (two must remain) |
| `/pacing reset` | back to the default three tiers |
| `/pacing weight 2` | how much the last day before the reset weighs against the others (1 to 3; 1.5 by default) |
| `/pacing week` | the last two weeks in sum: where the meter ended, the share of the time at each level, and whether it crossed the budget line |
| `/pacing next on`, `/pacing next off` | lets the skill set, or stop setting, the default model of new sessions |
| `/pacing switch on`, `/pacing switch off` | turns the Switch row on (the default) or off |
| `/pacing enforce on`, `/pacing enforce off` | holds a role agent to the routing's model and effort (the default), or leaves each call as the session made it; off also stops the line that tells a session that makes a big change in a large context, reads bulky output or runs a long command itself to hand that work to the implementer, the reader or the verifier |
| `/pacing nudge on`, `/pacing nudge off` | turns that line alone on (the default; off in a new install) or off: what tells a session that does an agent's work itself to hand it over; the hold on role agents stays as `enforce` has it |
| `/pacing models on`, `/pacing models off` | shows or hides the pane's Models this session (hidden by default) |
| `/pacing layout scifi`, `/pacing layout modern` | how the side pane is drawn: Sci Fi (HUD frames and segmented bars; the default) or Modern (flat sections and solid bars). The pane redraws in it at the turn's end; a pick in the welcome redraws it at once |
| `/pacing notify on`, `/pacing notify off` | turns the toasts about running subagents on (the default; off in a new install) or off: when one starts and when one ends; the status line and the row above the prompt still show them |
| `/pacing compact on`, `/pacing compact off` | turns the offer to compact on (the default; off in a new install) or off: a row above the prompt with Compact now from 400 000 tokens, in the warning colour from 650 000, and a warning before the cache of an idle session lapses |
| `/pacing autocompact 750k`, `/pacing autocompact auto`, `/pacing autocompact off` | where Claude Code compacts a session by itself: pacing sets its `/autocompact` at each session start and when the model changes, so the session compacts at this figure (Claude Code compacts a buffer of about 33k short of the window it is given, so pacing gives it that much more; 750k by default; 100k to 1M, as 750000, 750k or 0.75M). auto: Claude Code's own default (the pane then shows one dim line saying so, with no − or +). off: pacing leaves `/autocompact` alone, and the pane shows one dim line saying so |
| `/pacing premium opus`, `/pacing premium none` | names the model the plan's per-model meter belongs to (Fable by default), or says the plan has none |
| `/pacing fallback opus high`, `/pacing fallback none` | the tier that takes the top place while that meter is used up (Opus 5.5 high by default); none lets the remaining tiers move up |
| `/pacing reader haiku medium`, `/pacing reader ladder` | the model the reader agent reads on (Haiku 5.5 medium by default), or the lowest tier |
| `/pacing verifier haiku medium`, `/pacing verifier ladder` | the model the verifier runs plain test runs on (Haiku 5.5 medium by default), or the lowest tier |
| `/pacing notes` | where the role agents' notes for this project are, and how long each is |
| `/pacing agents` | the role agents this project's session keeps, and their tokens by role and model |
| `/pacing handover` | the session writes a handover for the next session of this project |
| `/pacing handover done` | files the waiting handover away once its work is picked up |
| `/pacing doctor` | checks that pacing works here, a line each: the version, the hooks module, the last reading, the per-model meter, the week, the settings, the token rate, the agent records, the folders, and what new sessions start on; each problem with one step to fix it |
| `/pacing saved` | what delegating to agents on cheaper models saved this week, against the session's model; `saved detail` adds a table by role and model |

Your files live in `~/.claude/pacing`: the configuration in `config.json`,
the readings in `log.jsonl`, the last one in `state.json`, your subagent
rules in `BRIEF.local.md`. A plugin update replaces the plugin's own
folder and leaves that one alone. If `config.json` is edited by hand into
something the commands would not write, the value in question falls back
to its default and the report says which; a file that no longer parses
is set aside as `config.json.damaged`. The first session start creates
the configuration from the defaults, with the notices off (or takes over
the files of an earlier standalone install of this skill) without a
word: nothing is set up by hand. `first-run.json` beside it marks a new
install, and notes its welcome and the ladder's fit (see "The first
run").

**A new version.** The desktop app installs a new version of the plugin
in the background, and an open session keeps the old one until you type
`/reload-plugins` or open a new session. A row above the prompt then says
`📦 Pacing 0.9.16 is installed: type /reload-plugins to load it, or open a new session.`
with **Not now** (for that version only). Each session keeps the row
until it runs the new version itself: a reload in one session leaves it
in the others. The plugin runs nothing and
puts nothing in the prompt box. How the plugin looks for a new version is
in INTERNALS.md.
The app runs one pacing per name, so a My Uploads copy of the same
version (a publish to the organization library leaves one) does no harm
and need not be removed.

## Words used here

Each thing has one name in the guide and in everything the plugin shows:

| word | means |
|---|---|
| weekly meter | the plan's "Weekly · all models" meter; `Weekly` in the status line. The budget line is drawn against it |
| per-model meter | the plan's weekly meter for one model (`/pacing premium` names it, Fable by default), called by that model: `Fable` in the status line, "Fable's meter" in a sentence |
| 5-hour window | the plan's "5-hour limit", shared by all models |
| budget, budget line | the share of the week the days so far may use, drawn as a line that steps up at midnight. `Budget` is how long what is still under it lasts at the last hour's pace (`Budget: 2h 10m left today`; `Budget: 2h 10m today, room in the week` while the week's trend leaves some of the week unused); `Budget tokens`, shown until a pace is known, is the same in full-price tokens of tier 1's model (`~` while it is estimated); `Budget: 5%` is the same in points |
| level | where the weekly meter stands against the budget line. The pane, the toasts, the start line, the report and the tables here say it in bands by the points over the line: within budget, close to budget (up to 5 points over), over budget (more than 5, up to 10), far over budget (more than 10), the week is nearly used (95 % or more). The log, the settings and the lines Claude routes by keep the older names: ahead and on pace (within budget), over (close to budget), throttle (over budget, and far over budget from more than 10 points over), stop (the week is nearly used). The per-model meter's model is "held" or "out" |
| reading | one look at the meters, logged; "full" when it has the per-model meter, "automatic" when the plugin took it. One is taken, never "measured" |
| tier, ladder | a tier is one model with its effort; the ladder is the tiers in order, tier 1 on top. A model is named with its effort, `Opus 5.5 high` |
| session's model | the model and effort this session runs on |
| Subagents | the count of what runs for this session: `⏳ 2 Subagents running`, `3 Subagents are still running` |
| agent | one of them by name, as the toasts give it: `implementer is running …` |
| role agent | one of the four the plugin brings: reader, verifier, implementer, researcher |
| side session | a session this one started in the desktop app; its status line leads with `sub`, and it counts among the Subagents |
| status line | the plugin's line in the footer |
| row | a line above the prompt with buttons, named by what it offers: the Switch row, the offer to compact, the new-version row; a button by its label, **Switch** |
| toast | a message that shows for a few seconds and goes |
