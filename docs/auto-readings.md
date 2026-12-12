# Automatic readings after each turn (open item 8)

Status: built, tested and released in 0.8.0-beta. This file sits outside
the plugin folder, so it is not published.

## Goal

A reading used to need the session to call `get_usage` and run
`budget.mjs`, "after each big task". A session that forgets runs on a
stale level. The hooks module takes a reading after a turn by itself,
keeps `state.json` fresh for the next session's start line, and shows the
level in the status line.

## What was built

- `hooks/readings.json` names the module and holds an empty `hooks`
  block; `plugin.json` names that file (`"hooks": "./hooks/readings.json"`).
  `hooks/hooks.json` keeps only the SessionStart command hook, unchanged:
  every version loads it by itself, and the manifest only adds files.
- `hooks/readings.mjs`: on `session.measure`, once the weekly window
  (`seven_day`) moved a whole point or 30 min passed, it runs
  `node <$.plugin.root>/skills/pacing/scripts/budget.mjs --all .. --reset ..
  --source hook --five .. --five-reset ..`, and shows one toast when the
  level changes. The status line shows
  `Budget tokens: 850K · usage: Weekly 36% Fable 40%`
  (before 0.9.15: `Budget left: 850K · ...`; before 0.9.13: `Budget 77% · ...`; before 0.9.5: `77% of budget, 🟡Tier 1[80%] ⚪Tier 2[15%] 🟤Tier 4[5%], (36% Weekly, 40% Fable)`):
  the meter as a share of the line; the session's own use by tier, from
  every turn's tokens (`turn.complete`, subagents included) priced per
  model, in shares that add up to 100; the two meters. The status line is
  plain text, so the tiers are marked by emoji circles with no space
  before "Tier": gold, silver, bronze, brown (🟡 ⚪ 🟠 🟤), then purple,
  red, blue, green (🟣 🔴 🔵 🟢), and ⚫ for a model the ladder does not
  hold. An earlier version drew the line as a row above the prompt
  (`ui.render` on `AbovePrompt`), where the marks could take theme
  colours (tier 1 in the app's green for added lines); it was tried live,
  and the user preferred the status line. Nothing goes into the system prompt (a section that changed
  every turn would break the prompt cache). Any failure is swallowed.
- `budget.mjs --source hook`: carries the per-model figure (and the time
  it was read) over from the last reading of the same week; logs with
  `source: 'hook'`; logs only when the last reading is 30 min old, the
  meter moved a whole point, or the level or the per-model flag changed;
  never touches `settings.json` or the desktop app's preset; prints one
  JSON line. `log` marks such readings `(auto)`; the start line says
  "automatic".

## Tests

- `tests/auto.test.mjs` (node --test): the JSON line, the log and state,
  no setting changed, the carried figure, the thin log, `(auto)`, the start
  line.
- `hooks/readings.test.ts` (`claude plugin test pacing`, the engine's own
  kit): the arguments from the plugin folder, the status line, no run
  without a weekly window or before it moved a point, one toast on a new
  level, a failed run changing nothing.

## Live results (2026-11-15)

1. **Claude Code 2.1.154** (from before the engine), started with
   `--plugin-dir` in a throwaway home: it reads both hooks files,
   registers and runs the SessionStart hook, and reports no plugin error.
   Its hooks-file schema requires `hooks` and drops unknown keys, which is
   why `readings.json` carries `"hooks": {}`; without it, that version
   would record a load error for the file (the start hook still ran).
2. **Claude Code 2.1.325**, same way: the module loads ("events:
   session.measure"), the SessionStart hook runs beside it, and
   `session.measure` fires after the turn.
3. **A real desktop session** (a probe mod in the session's mods folder,
   running `budget.mjs --source hook --dry`): `rateLimits` held
   `five_hour` and `seven_day`, each with `resetsAt`; no per-model kind
   and no extra usage, as the types said. `$.plugin.root` is the module's
   plugin folder. `node` resolves on the engine's PATH (v22.14.0). The
   reading came back `ahead, 36 % / line 46.7 %`, the Fable figure carried
   from the night's reading. The desktop app showed the module's
   `$.ui.status` line (confirmed by the user).

## The per-model meter and the pause warning (after 0.8.5-beta, not released)

- **A side session's status line.** A session another session started
  leads with its own tier: `⚪T2 sub · under budget 77% · ...` (before 0.9.5:
  `⚪Tier 2 Sub Agent - 77% of budget, ...`).
  The tier is that of the model its main thread's last turn ran on
  (`⚫Other` off the ladder); before its first turn the line is the plain
  one. `budget.mjs --source hook` tells the module (`spawned` in its JSON
  line) from the desktop app's own record of the session:
  `<LOCALAPPDATA>/Claude-Data/<app>/claude-code-sessions/<a>/<b>/<id>.json`
  carries `spawnedFrom` on a session another one started, and the id is
  `CLAUDE_CODE_HOST_SESSION_ID` in the engine's environment. Checked
  against real records on 2026-11-15: two side sessions true, the top
  session false. It is the app's own file, not a documented interface,
  and seen on Windows only: anything missing reads as "not known" and the
  line stays the plain one.
  0.9.0-beta and 0.9.1-beta told a side session by
  `CLAUDE_CODE_CHILD_SESSION=1`, which was wrong: the engine sets that
  variable for every command it runs, in every session, and never in its
  own environment, so the label never showed.

- **The per-model meter, paced.** `budget.mjs` now draws the same line
  against the per-model meter and gives it a level by the same
  thresholds and its own trend (from readings that read it in full; a
  carried figure is left out of the slope). While tier 1 is that model,
  the worse level decides; at its "throttle" the session is told to move
  to the fallback tier ("held"). An automatic reading carries the figure
  over, as before: it is a lower bound, since a meter only rises, so its
  level can be too mild but never too strict. The JSON line adds
  `premiumLevel`, `premiumHeld`, `levelBy` and `premiumOfBudget`; the
  status line names the time of a carried figure (`40% Fable at 09:40`)
  and, when that meter decides, starts with its share
  (`110% of Fable budget`). A toast also marks a change of the held flag.
- **A warning after a pause.** `prompt.submit` fires before the turn
  starts. When the main thread's last turn (`turn.complete` without an
  `agentId`) ended an hour or more ago on `$.clock`, the last
  `session.measure` showed 300 000 tokens or more, and the prompt was
  typed (no `turnId`, not meta, not a slash command, not from a
  notification, schedule, peer or a plugin's own prompt), one
  `$.ui.toast` says the size, the idle time and that compacting or a
  handover first is cheaper. Once per pause: the pause is keyed by the
  end time of the last turn. The hook always returns `next(e)` with the
  prompt unchanged, and any error is swallowed.
- **What the API allows.** The toast shows before the request goes out,
  but nothing short of holding the prompt (`{ drop }`, which the task
  ruled out) keeps that turn from storing the session again. So the
  notice is honest about it: "this turn stores it all again. After a
  break, /compact first is cheaper." (before 0.9.9: "/compact or a handover first") The cache lifetime is
  not told to a module (`cache_ttl` reaches only model-switch hooks, and
  `prompt_cache_likely_expired` only a resumed session's SessionStart), so
  one hour is assumed. After a module reload or a resume the module has
  no last turn, so the first prompt is not warned.
- **Tests.** `readings.test.ts` under the kit's mocked clock: the toast
  before the turn and the prompt unchanged, once per pause, a new pause
  warned again, none under an hour or 300 000 tokens or before any turn,
  a subagent's turn not ending the pause, `/compact` not warned, a
  failing toast not stopping the prompt; the origin filter and the line
  as plain functions, since the kit raises a test's prompt with no
  origin. Not run live in a real session.

## Still open

- **Installed plugins:** 2.1.325's debug log says installed plugins'
  hooks modules are held for a rollout flag (`tengu_plugin_hooks_modules`).
  Until it is on for an account, the published plugin may not run the
  module; everything else works as before.
- **A day of use** (live test 6): the log grows by about two readings an
  hour at most, and the trend does not jump from the denser data. The
  trend takes the oldest reading of the last two days, so density should
  not move it; check with `/pacing log` and `/pacing week` after a day.

## Safe writes and the shared-checkout notice (after 0.9.1-beta, not released)

- **Safe writes** (`scripts/safe.mjs`). `config.json`, `state.json`, the
  notes files, the marks below, and the user's `settings.json` and the
  app's preset file are changed with `updateFile`: read, change, and
  write back only if the file is still what was read, the check and the
  rename under a lock file made with the exclusive flag (taken over
  after 10 s, waited for up to 5 s), the write itself to a temporary
  file renamed over the target (retried while Windows reports the target
  busy). A writer that loses the first, optimistic try makes the next
  ones holding the lock from read to write, so many writers queue up.
  The hooks module writes no file itself: it runs `budget.mjs`.
  `log.jsonl` and the agents log only grow by one appended line and are
  left as they were. `handover new` reserves its name with an exclusive
  marker; `handover done` tolerates a file another session moved.
- **Marks per project** (`paths.mjs`): `<data>/sessions/<project>.json`,
  an entry per session id (`since`, `t`, `live`). Written by `hook.mjs`
  at SessionStart, by every reading that is not `--dry` (`live` when the
  hooks module took it), removed by `hook.mjs end` at SessionEnd. The id
  is `CLAUDE_CODE_SESSION_ID` from the environment of the commands the
  engine runs, else `session_id` from the hook's input, read for 250 ms
  at most. Unknown id: no mark, no notice.
- **Not run live:** the SessionEnd hook in a real session, and whether
  the engine hands a SessionStart command hook `CLAUDE_CODE_SESSION_ID`
  in its environment (the hook's input is the fallback either way).

## A carried per-model figure (after 0.9.1-beta, not released)

- **The bug.** An automatic reading carries the per-model figure of the
  last full reading. On 2026-11-15 it read 71 % for about 15 hours while
  the real meter went to 90 %: the status line showed it as current
  (`71% Fable`), the level rested on it, and nothing asked for a new one.
- **Its age.** Past 30 min the status line says how old the figure is
  (`71% Fable 15h ago`); `log` marks it (`71 % (15 h old)`), the start
  line says it from an hour.
- **An estimate,** shown only: the figure plus what all models moved since
  it was read, times how the two meters moved against each other between
  this week's full readings (`est. 90%`; in the reported case the slope
  of 4.75 gave exactly the 90 % a full reading then found). Never used
  for a level, so it can neither raise nor lower one.
- **A full reading asked for** (`needFull` in the JSON line) while tier 1
  is the per-model model: no figure this week, the figure an hour old, or
  all models 2 points on since it was read; three hours while the model
  is held off tier 1. The module adds one block of context beside the
  user's next typed prompt (`prompt.submit`, `next({ ...e, context })`),
  marked as an automatic note, the prompt's own text untouched: once per
  stale figure, again after an hour if no full reading came. No tool call
  on any turn; the session takes the reading with the skill.
- **Not run live:** the context block in a real session. It rests on the
  engine attaching `context` after the prompt as its types document.

## A status line that fits the footer (0.9.5-beta)

- **The case.** A side session's line read `Tier 1 Sub Agent - 158% of
  Fable ...`: the desktop app draws the plugin's status in the composer's
  footer, beside the model and mode pickers and the turn's spinner, and
  cuts what does not fit with an ellipsis. About 32 characters were drawn
  there; a line of about 75 had fitted another time. `$.ui.status` takes
  text alone (its first 2 000 characters): it neither says the width nor
  takes a tooltip, so the line cannot choose a form by the room it gets.
- **Essentials first, short labels.** `🟡T1 sub · Fable held 158% · 🟡T1
  100% · week 50% Fable 90%`: a side session's tier, then the level with
  the budget share of the meter that decides it (`over 103%`, `Fable held
  158%`, `stop 120% wrap up`), then the tier split, then the meters, a
  carried figure with its age (`Fable 71% (15h old est 90%)`). The lead
  stays within 32 characters for every level, three-digit shares and
  `⚫Other`; the tests hold it there.
- **The whole line.** `/pacing-status`, a command the hooks module
  registers (it runs mid-turn too), prints the long form and what to do
  now. The `usage` report has the meters, the level and the advice.

## The per-model meter in the status line (after 0.9.5-beta, not released)

- The lead is the weekly meter's level and share (`over 103%`); the
  per-model meter shows only as its week's usage among the meters
  (`Fable 99%`). "Fable held 158%" was a share of its line and read as
  usage over 100 %. When that meter set the level, the lead is the share
  alone, without the level's word. `/pacing-status` follows the same rule.
- A side session shows no per-model meter at all: its line reads as its
  own use, and the figure is the session's that started it. This
  replaces the lead described in the section above.

## An offer to compact (0.9.7)

- **Three levels, one surface.** The band above the prompt, with
  **Compact now** and **Not now**: from 300 000 tokens at the end of a
  turn, one calm dim line; from 500 000, plainer words with what every
  turn sends again, in the warning colour; and for a session of 300 000 or
  more left idle, a warning 10 minutes before the cache lapses and again
  once it has. The band never interrupts and stays until answered or the
  next prompt.
- **Why not ask when the prompt is sent.** The engine refuses
  `$.session.compact` from a `prompt.submit` hook: "it would compact under
  the turn this hook is holding". Holding the prompt would mean dropping it
  and sending it again, which loses what came with it. The question
  dialog was left out too: it interrupts, and one raised while nobody is
  there resolves itself when the person is away. So the warning comes
  before the lapse, from timers (`$.clock.after`) set when a turn ends;
  any prompt ends them. The notice after a pause still shows when the row
  was never drawn for that pause.
- **Not nagging.** Once per level; again after another 100 000 tokens, or
  after a new pause. Never while a turn runs (`isWorking`), never over a
  subagent's transcript, and only once a person has typed in the session.
  A compaction the user or the engine runs starts the offers over.
- **The compaction.** `$.session.compact` with instructions to keep the
  goal, the decisions and why, the open items in order, the files and
  commands that matter, and what was ruled out. A toast gives the size
  before and after.
- **Off.** `/pacing compact off` writes `compactAsk: false`; the module
  reads config.json when an offer is due, so it applies at once. An engine
  without the band, the timers or compaction keeps the notice as before.

## One session for everything, running agents in view (0.9.9)

- **One session.** The context rule no longer sends the user to a new
  session: from 300 000 tokens compact and go on here, whatever the next
  task is; from 500 000 compact first, a task with a clear outcome goes
  whole to one fresh agent, and a new session is named only when the
  session cannot be compacted or the user asks. An agent's outcome is
  given to the user in the session; a task that needs the user's input
  stays there.
- **Running agents.** `agent.spawn` starts one (type, model; effort from
  the Agent call), its loop's `turn.complete` ends it, `$.agent.list()`
  settles the count, the main turn's end ends the foreground ones, and a
  new or resumed session starts with none. While any run the status line
  leads with them, the whole line within 33 characters in steps that never
  drop the count or the level; toasts on start, end and every 5 minutes
  (`/pacing notify off` quiets them); a row above the prompt for
  background agents. The engine reports an agent's tokens only when its
  run ends.
- **Detached sessions.** A side session the user detached to the top
  level keeps `spawnedFrom` in the app's record and gains
  `lineageDetached: true`; it now reads as a session of its own.
- **An estimate of progress.** By time only, since an agent's tokens come
  when its run ends: how long it has run against the median of that agent
  type's last 20 finished runs, kept in the plugin's `$.store`
  (`agentRuns`). Shown from three runs on as `~60%`, at most 95 % while it
  runs; a type without history shows none. The estimate takes the time's
  place in the 33-character line before it goes, and goes before the count
  or the level. What an agent is doing comes from its own latest tool call
  (`tool.call` with its `agentId`), shown as a word or two in the 5-minute
  toast, the row and `/pacing-status`.
- **"Budget 77%".** The line names the weekly meter's share of today's
  budget line as `Budget 77%` at every level, with no level word and no
  advice (over 100 % is over); the toast on a change of level keeps the
  words and the do: line. The characters freed go to the agents.
  `/pacing-status` reads `Budget 105%` too, its "Now:" line beneath.

## A fresh line at load (0.9.10)

- **The case.** A session detached to the top level, 0.9.9 installed,
  `/reload-plugins`: the line still said "T1 sub". budget.mjs answered
  `spawned: false`, but the status line kept what the module drew before
  until the next automatic reading (a whole point, or 30 minutes).
- **At load** (session start and every reload; a reload runs `register` and
  `session.start` again): with the meters the last response reported
  (`$.session.usage().rateLimits`), a full reading at once, which counts as
  the last one; with none yet (a new session), a dry run on the figures
  state.json keeps, which logs nothing, and the first `session.measure`
  takes the full reading without the wait (`last` is empty after a load).
  Started, never awaited: the session's start does not wait on it; any
  failure draws nothing new. A reading taken at load is no change of level
  for the toast.
- **No tiers in the compact line.** `Budget 77% · usage: Weekly 36% Fable
  40%`: the budget share, then the usage, the per-model figure after a
  comma. A side session leads with a plain `sub` (no tier; no per-model
  meter, as before). The tier split lives in `/pacing-status`'s long form.
  With agents running the 33-character rule holds: the count and the budget
  share always show, the usage only when it fits whole, the per-model
  figure going before the weekly one.
- **No age or estimate in the compact line.** The per-model figure shows
  as last read, `Fable 28%`, however old: a figure read beats a guess in a
  line with no room to say which it is. Its age and the estimate stay in
  `/pacing-status`, and a stale figure still brings the note that asks the
  session for a full reading. The usage reads `usage: Weekly 36% Fable 28%`.

## Faster, and side sessions in view (0.9.10)

- **At once.** An agent shows when the model's Agent call comes, as a
  provisional entry the spawn takes over (keeping its start time); a call
  that spawns nothing drops it when it ends. The few seconds seen live
  before the line showed an agent were the engine resolving and starting
  the agent before `agent.spawn`.
- **Every 5 seconds** while anything runs, the line and the band redrawn
  from what the module knows (no cost); the agents settled from
  `$.agent.list()` every 30 seconds; the timer stops when nothing runs.
- **Side sessions.** The engine lists no other sessions; the desktop app's
  own `list_sessions` tool does, with `isRunning` and `startedBy`. The
  module calls it like a tool (`$.tool.call`, no dialog): once at load
  (what already works shows, no toast), at a turn's end when the session
  has side sessions, every 15 seconds while one works, and for a minute
  after one was started or messaged. Never otherwise. The session records'
  own fields (`lastTurnEdgeAt`, `lastActivityAt`, `latestUserFrameAt`)
  only hint at working or idle, so they are not used. This session's id
  comes from `CLAUDE_CODE_HOST_SESSION_ID`, else from budget.mjs's JSON
  (`hostSessionId`). Anything missing or unreadable is none.
- **One count of Agents.** In-process agents and working side sessions are
  one count, as a sentence: `⏳ 1 Agent is running · Budget 77%` (33
  characters), `⏳ 2 Agents are running`, shrinking to `⏳ 2 Agents` and
  then the bare count; a single in-process agent keeps its role, time and
  estimate (`⏳ reader 3m ~60%`). The row and the 5-minute toast start the
  same way ("1 Agent is running in the background: …", "2 Agents are still
  running: …"). `/pacing-status` marks the side sessions. Checked live: the
  module reads `CLAUDE_CODE_HOST_SESSION_ID`, and `$.tool.call` reaches
  `list_sessions`, answering `text` (the rows as JSON) and `result` (an
  array of `{ type, text }`).
- **Each agent in full, primarily.** The user's form: name, time, step,
  estimate, `⏳ reader 3m searching ~60%`, each agent in turn,
  `⏳ reader 3m searching ~60%, ⏳ researcher 1m on the web`. Without room,
  for all at each step and from the right: the estimate, the step, the time,
  leaving the names alone (`⏳ reader, ⏳ researcher`: "are running" there
  was always longer than the times it replaced, so it could never show);
  with more than one, the count, `⏳ 2 Agents are running`; last the bare
  count, `⏳ 2 Agents`. "Agent" only for more than one, or a lone side session
  whose title does not fit. While agents run the whole line keeps within
  43 characters, the normal line's own widest
  (`Budget 999% · usage: Weekly 100% Fable 100%`); the usage gives way
  first, whole. 33 was what one screenshot showed before the app's
  ellipsis during a turn; the footer's room varies. Toasts name who else
  runs ("; reader is running", "; nothing else is running"), a count only
  for three or more.

## A new version reloads by itself (0.9.11)

- **The case.** The desktop app syncs installed plugins about every 20
  minutes and replaces the plugin's files in place. An open session ran
  the old module until someone typed `/reload-plugins`, and the user had to
  ask whether the version had arrived.
- **The look.** The module reads `.claude-plugin/plugin.json` under
  `$.plugin.root` at load (`session.start`, once per copy: the version it
  was loaded as), 2 seconds after each main-thread turn ends, and every 5
  minutes: one `$.fs.read`, no process, no model call. A manifest that does
  not read or names no version (half-written during a sync) is no change,
  and is read again at the next look.
- **The reload.** Another version on disk, in a session a person has typed
  in, with no turn running (`turn.start` to `turn.complete`), no survey up
  (the band's last `hasSurvey`) and no in-process subagent at work:
  `$.command.run({ command: 'reload-plugins' })`, once per version, from a
  timer, since the engine refuses the call inside a hook the turn waits
  on. A side session nobody types in is left alone: it loads the new
  version at its next start. `/pacing reload off` (`autoReload: false`)
  turns it off.
- **Who says so.** The copy that asked may be unloaded before its call
  answers, so it leaves a mark in `$.store` under `reload:<session id>`,
  and the copy the reload brings finds it at its load: `Pacing: updated to
  0.9.11 and reloaded.` The mark is deleted once said. A load with no
  mark (a new session, a reload the person typed) says nothing.
- **A copy that stays.** The engine's types say a reload starts changed
  modules only, so a version that left `readings.mjs` as it was keeps the
  copy running. 10 seconds after the command ran, the copy that asked
  looks once more: its own file on disk as it was loaded, it is the new
  version's code, says "updated" and counts as that version; its file
  changed and it still runs, the reload did not take: `Pacing 0.9.11 is
  installed: type /reload-plugins to load it.` The same line when the
  engine rejects the call, and when the command neither ran nor was
  refused in 10 minutes. Once per version.
- **No loop.** A fresh copy takes the version on disk as its own, and a
  copy that stays remembers the version it asked for: one attempt per
  version, whatever the reload did.
- **`$` goes to top-level functions only.** The loader refuses a hooks
  module that passes `$` to a function declared inside `register`, so the
  look and the run are top-level (`look($, rl)`, `runReload`), with the
  copy's memory in an object, as `st` is for the refresh.
- **Not checked live:** whether the engine accepts `/reload-plugins` from a
  module, and that `session.start` then runs in the new copy.

## The assignment and "is running" in the line (0.9.11)

- **The case.** With one agent running the line read `⏳ implementer 2m`
  with room to spare, and the toasts named neither the task nor that the
  agent runs. "Task" is both: the assignment (the short `description` the
  agent was started with) and what it is doing now (the step).
- **The order,** per agent: name, assignment, step, time, estimate. With a
  step, `⏳ implementer: Auto-reload on plugin update, editing 2m ~60% ·
  Budget 77%`; before one is known, `⏳ implementer is running: Auto-reload
  on plugin update 2m`. An agent without a description has no assignment
  part (`⏳ reader searching 3m ~60%`, `⏳ reader is running 3m`); a side
  session's title is its name (`⏳ Task s1 is running 5s`).
- **Without room,** for all agents at each step and from the right: the
  estimate; the step (the form becomes `name is running: assignment
  time`); the assignment, cut with `…` one character at a time down to 8
  and then gone (`⏳ implementer is running 2m`); the time and "is
  running", leaving the names (`⏳ reader, ⏳ implementer`); with more than
  one, `⏳ 2 Agents are running`, then `⏳ 2 Agents`; last the bare count.
  An assignment is never longer than 60 characters anywhere.
- **75 characters** while agents run (43 before): a line of 75 was seen
  whole in the app's footer, and a module cannot learn the room it has.
  The order stays agents, `Budget x%`, usage, so a cut by the app takes the
  least important end; the usage gives way first, and shows where what is
  left has room for it. Two agents with their assignments pass 75, so two
  read `⏳ implementer is running 2m, ⏳ reader is running 3m · Budget 77%`.
- **Toasts,** one line each, within 120 characters (80 before):
  `Pacing: implementer is running "Auto-reload on plugin update" on Fable
  5.2 high.`, with `; reader is also running.` when others run (two by
  name, a count from three on) and no tail when none does;
  `Pacing: implementer is done with "Auto-reload on plugin update" after
  3m, 41k tokens; nothing else is running.` or `; reader is still
  running.`; every 5 minutes `Pacing: still running: implementer
  "Auto-reload on plugin update", editing 12m ~60%.`, several joined by
  "; " while an assignment shows. A side session: `Pacing: side session
  Task s1 is running.`, and `… ended its turn after 35s; nothing else is
  running.`
- **The row and `/pacing-status`** use the line's form: `In the
  background: ⏳ implementer: Auto-reload on plugin update, editing 2m
  ~60%`.

## Every meter, read by the module itself (0.9.12)

- **The case.** An automatic reading had the two windows the engine hands a
  plugin, carried the per-model figure, and asked the session beside a
  prompt to take a full reading: a tool call with a long answer, on the
  session's whole history.
- **The tool.** `await $.tool.call({ tool: 'mcp__ccd_session_mgmt__get_usage' })`
  from a module answers with no dialog (seen live), as `{ text, result }`:
  `text` is JSON, `result` the tool's content as `{ type, text }` items.
  In it `plan.windows[]` (`label`, `percentUsed`, `resetsAt`),
  `plan.extraUsage` and `context` with its `categories[]`. `usageOf` reads
  it; the per-model window is the weekly one that names config.json's
  `premium`.
- **A full automatic reading.** Where the tool answers, budget.mjs gets
  what the skill's section 1 hands it: `--premium` (`-` where the plan has
  no such window), `--five`, `--context`, `--context-tokens`,
  `--categories`, the extra usage and `--session`, with `--source hook`.
  The log entry carries `full: true`; `/pacing log` says `(auto, full)`,
  the report from the last reading `(automatic, full)`. It sets no setting,
  like any automatic reading. budget.mjs sends no `needFull` for it, so
  `fullReadingAsk` is not sent. The thin log counts the per-model meter
  too: a whole point there is logged.
- **The fallback.** The tool absent, failing, or reading as nothing (a
  terminal session): the plain reading from the engine's two windows, the
  carried figure and the note beside the prompt as before. Figures
  budget.mjs refuses: the plain reading in the same go.
- **How often.** As before (a whole point of the weekly window, 30 minutes,
  the load), and once when a subagent's run ends if the last reading is 5
  minutes old (`AGENT_GAP`). At a load with no windows from the engine yet,
  the tool gives a logged reading at once.
- **Not checked live:** that the call draws no row in the transcript, and
  the shape of `resetsAt` beyond an ISO string (seconds and milliseconds
  since the epoch are converted).

## The module records, reports and shows (0.9.12)

- **Records.** When a run of pacing:reader, implementer, verifier or
  researcher ends by itself, the module runs `config.mjs agent <role> <id>
  <model> <effort> <tokens>`. The tokens are the engine list's `tokenCount`
  (the latest request's input and all its output, the notification's
  figure), asked as the run ends, else the last figure the refresh saw;
  the run's own usage is every request summed and is not used. The effort
  is the Agent call's, else the list's, else the session's
  (`CLAUDE_EFFORT`); a kept agent's is remembered by its id. Without a
  known model, effort or token count, and for a stopped run, there is no
  record. When the command's answer names a fresh agent, the next prompt
  that is no slash command (a task notification too) carries one hidden
  line, once: `Pacing (automatic note, not from the user): the next
  implementer task goes to a fresh agent (5 tasks or 150k tokens reached).
  Start a new agent of that role for it, not the kept one.` A fresh agent
  of that role starting first drops it.
- **Reports.** `/pacing-usage` (`budget.mjs last`; too old a reading: the
  module measures first), `/pacing-help` and `/pacing-guide` (`config.mjs
  help [full]`). A command's text is drawn as markdown (the `CommandOutput`
  site's `text`), so the usage report goes in a fenced code block and the
  help and the guide as they are. Each answer is `isTextDisplayOnly`: the
  session never reads it. None is `immediate`: a text answered mid-turn
  stays in the requests.
- **The panel.** `$.ui.open({ id: 'pacing-agents', title: 'Agents' })`, a
  `ui.render` hook on `Pane`; `panelLines` is its text. Auto opens at an
  agent's or a side session's start; a person's close holds for the
  session (heard as `ui.close` with origin `person`, and where a panel
  this copy saw drawn is gone from `$.ui.panes()`), kept in `$.store` under
  `panelClosed` by the session's id so a reload does not forget.
  `{ isPlaced: false }`: nothing more, and the next start asks again. No
  Box has a width.
- **Parts.** `config.mjs part <done> <total>` anywhere in an agent's Bash
  command sets its parts; a TodoWrite list serves where the agent said
  none. TaskCreate and TaskUpdate are not read.
- **The kit cannot raise a person's close:** its `$.ui` has no `close`. The
  tests cover the `$.ui.panes()` way; the `ui.close` hook is untested.

## A toast by its kind, a shorter line, the time left (0.9.12)

- **Icons.** `ToastOptions` is `timeoutMs` alone, so each toast leads with
  an emoji where "Pacing: " stood (the box is drawn under the plugin's
  name): ▶️ started, ✅ finished, ⏳ still running, ⚠️ over the line, 🔴
  stop or the model out, 🟢 within the line, 🔁 switched, ❌ did not
  happen, 🔄 updated, 📦 a version waiting, 🗜️ compacted, 💤 the pause.
  15 seconds (`TOAST_LONG`) for finished, a change of level, ❌, 📦, 🔄, 💤
  and "press Enter to switch"; the engine's 4 for the rest. The rows above
  the prompt lead with the same icons and keep their colours.
- **The line without the assignment.** The user: "the status line dont
  need task from agents, its to long. just keep it in toasts". Per agent:
  name, step, time, progress, `⏳ implementer editing 2m part 2 of 4`, or
  `⏳ implementer is running 2m`. What gives way: the progress, the step,
  the time, then the names, the count as a sentence, the bare count. Two
  agents fit whole in 75 characters. The toasts, the row above the prompt,
  the panel and `/pacing-status` keep the assignment.
- **The time left.** In the 5-minute toast and the panel's row: with parts
  said, the time so far per part done times the parts left; else the
  median of that kind's finished runs (three or more) less the time run.
  `about 8m left`, `under 1m left`; nothing without a basis or past the
  estimate. The start toast says the usual length, `, about 20m`. Each is
  the first thing to go at 120 characters.
- **Not checked live:** how the emoji draw in the app's toast box and in
  the band, and whether the terminal's notification bar names the plugin
  beside a toast.

## Budget left in tokens (0.9.13)

- **The text.** The user asked for `Budget left: 850K` (tokens, without the word)
  in place of `Budget 77%`, negative past the line (`Budget left: -120K`). From
  a million, M with one decimal (`1.2M`); under a thousand, `0K`. One
  helper (`budgetText`) for the status line and
  `/pacing-status`. Until a rate is learned, the points of the week:
  `Budget left: 5%`; `Budget left: -` only with no figure at all.
- **The rate.** Left in points is the line less the weekly meter; tokens
  are points times the tokens per point. The module sums every token of
  the session and its subagents (input, output, cache read and write) and
  hands budget.mjs what was spent since the last reading that ran
  (`--spent`). budget.mjs keeps `rate.json` beside the log:
  `{ reset, from, to, tokens, carried }`. A new week starts the baseline
  at its first reading (that reading's `--spent` dropped) and carries the
  week before's rate when its meter rose 5 points or more. The rate now:
  this week's from 5 points, else the carried one, else this week's from
  2 points. `--dry` writes nothing; a damaged file is an empty one.
- **It errs low.** Use by sessions without the plugin (another device,
  the web) raises the meter with no tokens counted, so the rate is too
  low and the figure shows less left than there is.
- **The width.** The budget part is longer (17 characters against 10), so
  while agents run the usage gives way sooner, and two agents with their
  progress no longer fit: `⏳ implementer editing 2m, ⏳ reader searching
  3m · Budget left: 850K`. `ofBudget` stays in the JSON for the
  levels and other code.

## A Reload button for a new version (0.9.13)

- **The row.** The user wanted a button instead of typing. Where the
  reload by itself did not replace this copy (refused, given up after 10
  minutes, or this copy still runs after it), the band above the prompt
  shows `📦 Pacing 0.9.13 is installed.` with `Reload` and `Not now`, in
  the calm Switch row's style, after the urgent switch, the offer to
  compact and the calm switch (one action row at a time). The toast "type
  /reload-plugins" is gone from those cases.
- **Reload.** The same run as by itself (`$.command.run`, the mark in the
  store, the look RELOAD_SETTLE later). Refused: `/reload-plugins` goes
  into the prompt box (`$.prompt.fill`) and a toast says
  `📦 Press Enter to reload.`; where the box cannot be filled, the old line
  to type it.
- **Not now** hides the row for that version (this copy's memory, like the
  Switch row's suggestions seen); the next version shows it again.
- **`/pacing reload off`**: nothing runs by itself, and the row shows at
  the first look that finds the new version.
- **Not checked live:** whether the app lets a button's press run
  `/reload-plugins` where it refuses the same call from a timer, and
  whether `$.prompt.fill` reaches the box in the desktop app and the
  terminal. The kit tests cover the row, both buttons, the fallback and
  the setting.

## The agents panel removed (0.9.13)

- **The user's decision:** the panel (the side bar) goes. Gone from the
  module: the `Pane` render hook, `$.ui.open` for `pacing-agents`,
  `panelLines`, `autoPanel` and the `pn` memory, the close note in the
  store (`panelClosed`), the `/pacing-agents` command, and the list of
  finished runs (`done`, `outcomeOf`), which only the panel showed.
- **The setting:** `/pacing panel auto|off` is no command any more. An
  older `config.json` that still holds `agentsPanel` loads without a word:
  checkConfig no longer looks at the key (models.mjs lists it in
  `RETIRED`).
- **What stays as it was:** the toasts, the status line, the row above the
  prompt and `/pacing-status`, which carry every detail the panel showed
  for running agents (the assignment, the step, the time, the progress,
  the time left, the model and effort).

## Running agents across a reload (0.9.13)

- **Seen live:** after `/reload-plugins` (0.9.11 to 0.9.12) during an
  implementer's run, the line and the toasts lost its role, step, time and
  task: the module's `agents` map starts over at a reload.
- **Kept:** what the line, the toasts and the row above the prompt need
  of each running subagent (type, assignment, model, effort, background,
  the time it started, step, parts, tokens) in `$.store` under
  `agents:<session id>`. This plugin has no types file, so the store is
  used the way the module already uses it (the reload mark, `agentRuns`).
  Written when an agent starts, takes a new step or part, or ends, and
  when the settle drops one; never on the 5-second refresh. The key goes
  when none runs.
- **Read back** at `session.start`: only the agents `$.agent.list()` still
  runs (none without the list), with their first start time, so the time
  and the estimate go on; the history for the estimate from `agentRuns`.
  The next progress toast comes 5 minutes after the reload. Side sessions
  are not kept: the poll at load finds them again.
- **Not checked live:** that a real reload keeps `$.store` and the
  session's id as the kit does, and that `$.agent.list()` answers at the
  new copy's `session.start`.

## The count alone in the line, the desktop app's width (0.9.13)

- **Seen live:** the desktop app cut the plugin's status at about 35
  visible characters (`⏳ implementer editing 5m, ⏳ impl…`): the 75 the
  line was kept within never showed there.
- **Decided:** the line shows only how many agents run, `⏳ 1 Subagent
  running`, `⏳ 2 Subagents running`, side sessions counted in; who they
  are, their step, time and progress stay in the toasts, the row above the
  prompt and `/pacing-status`. Where it does not fit, "running" goes
  (`⏳ 2 Subagents`), and with no room even for that the bare count
  (`⏳2`, beside a budget as long as `-12.3M`).
- **The room:** `$.session.surfaces()` (the engine has no
  `$.ui.surface()`): 34 when `desktop` or `mobile` is among the surfaces,
  75 for a terminal alone or where the engine does not say. Asked once and
  kept, asked again on `session.attach` and `session.detach`; an empty
  answer is asked again at the next measure. The order holds: the agents,
  the budget whole, then the usage only as far as it fits whole, the
  per-model figure first to go. With nothing running in the desktop app
  the line is `Budget left: 850K`.

## The Switch that read as a failure (0.9.13)

- **Seen live:** Switch ran `/model claude-opus-5-5` and `/effort high`
  and the session did switch, but the app's model menu still showed
  "Fable 5.2 High", and the module reads effort from `CLAUDE_EFFORT`,
  fixed at the session's start: the row would have offered the switch
  again.
- **Noted:** the module observes `command.run` for `model` and `effort`
  (the button's and the person's), lets them through, and keeps what one
  set that answered without an error in `$.store` under `switch:<session
  id>`. The effort stands for the session; the model until the next
  turn's usage names one. An alias (`/model opus`) is kept as the id the
  session reports, where that agrees.
- **After a press:** a read-back of `$.session.model()` that disagrees is
  read again after 2 s; a `/model` that answered without an error is
  trusted over it. The toast: `🔁 this session now runs on Opus 5.5 high;
  the model menu may still show Fable 5.2.` (the second clause only when
  the model changed).
- **Not checked live:** whether the module's own `$.command.run` passes
  through its own `command.run` hooks (the press notes what it set
  itself either way), and what an error from `/model` looks like
  (`exitCode` not 0 or `isError` is taken as one).

## The self-check and the savings as commands, what a task spent (0.9.13)

- **`/pacing-doctor`** runs `doctor.mjs` by `$.process.run` (it exits 1
  on a failed check, where `scriptOut` gives nothing) and shows its lines
  in a code block, for the person alone.
- **`/pacing-saved`** runs `saved.mjs --session <the session's model>`
  (`--detail` for `/pacing-saved detail`, its table in a code block);
  `saved.mjs` counts every project's records by default, as the weekly
  meter does, and `--project` narrows to one.
- **What a task spent:** the module passes the run's own usage, its
  requests summed, as `config.mjs agent ... --spent <in>,<out>,<read>,<write>`;
  the record keeps `spent`, which `saved.mjs` prices exactly. The record's
  `tokens` stays the agent's size at its last request.
- **`/pacing-status`** is for the person alone too (`isTextDisplayOnly`).

## The Reload row at once, nothing by itself (0.9.14)

- **Seen live:** the reload by itself never worked (0.9.11 to 0.9.12 and
  0.9.12 to 0.9.13): `$.command.run({ command: 'reload-plugins' })` from a
  timer neither resolved nor rejected, so nothing showed for the 10
  minutes RELOAD_GIVE_UP waited. Typed over a remote connection, the
  command answered `/reload-plugins isn't available over a remote
  connection in this session.`
- **The row at once.** The first look that sees another version (after a
  turn ends or on the 5-minute timer), in a session a person has typed in,
  shows `📦 Pacing <version> is installed.` with Reload and Not now. The
  attempt by itself is gone, and with it RELOAD_GIVE_UP and what only it
  read: the turn flag (and its `turn.start` hook), the survey flag and
  `rl.free`. The band still hides the row during a turn and under a survey.
- **Reload** races the command against RELOAD_WAIT (3 s). `/remote/i` in
  the answer's text or the error's message: `📦 Reload from the computer:
  /reload-plugins does not run over a remote connection.`, and the row
  again. Any other error (thrown, or `exitCode` not 0) or no answer:
  `/reload-plugins` in the prompt box and `📦 Press Enter to reload.`, the
  store mark kept for the reload that Enter runs. Ran: the settle look as
  before. One attempt at a time (`rl.pressed`).
- **`/pacing reload off`** (`autoReload: false`): no row; one toast per
  version, `📦 Pacing <version> is installed: type /reload-plugins to load
  it.`
- **The kit:** a `command.run` answer keeps only `text`, `exitCode` and
  `isTextDisplayOnly`, and a hook that throws reaches the module as "no
  implementation for command.run" with its message lost. So the remote
  refusal is tested in the answer (with and without `exitCode`), and as a
  thrown error only through `remoteRefused`.
- **Not checked live:** whether a button's press gets an answer from the
  command where the timer got none, the form the remote refusal takes for
  a module (an answer or an error), and whether `$.prompt.fill` reaches the
  box over a remote connection.

## Budget tokens, the usage always whole (0.9.15)

- **Seen live:** in the desktop app (0.9.13) the status line read only
  `Budget left: 850K`: LINE_MAX_NARROW (34) left no room for the usage.
  The user's screenshot showed the footer of a normal window has room for
  about 65 to 70 characters; the cut seen at about 35 was a narrow window.
- **The words.** `Budget left:` becomes `Budget tokens:` wherever the
  token figure shows (`Budget tokens: 850K`, `1.2M`, `-120K`, `0K`), in
  the status line and `/pacing-status`. Before a rate is learned the figure
  is points and reads `Budget: 5%`; with no figure `Budget: -`.
- **The width.** LINE_MAX_NARROW is 70 (LINE_MAX stays 75). The budget and
  the usage (`usage: Weekly 33% Fable 53%`, no per-model figure in a side
  session) always show whole and are never dropped. The agents' part takes
  what is left: `⏳ 2 Subagents running`, `⏳ 2 Subagents`, `⏳2`; where even
  `⏳2` does not fit it shows all the same and the line runs past the
  limit. A side session's `sub` still goes first only where it costs the
  agents' part no word.
- **Desktop, as drawn:** `Budget tokens: 850K · usage: Weekly 33% Fable
  53%`; `⏳ 1 Subagent · Budget tokens: 850K · usage: Weekly 33% Fable 53%`;
  `⏳ 2 Subagents · Budget tokens: -120K · usage: Weekly 33% Fable 53%`.

## Budget tokens in full-price tokens, a new version as words only, progress before time (0.9.16)

- **Seen live:** the status line's `Budget tokens` swung from 16.8M to
  125.1M within an hour. The module summed raw tokens (input, output,
  cache read, cache write) and budget.mjs learned raw tokens per point of
  the weekly meter. Most raw tokens are cache reads, which cost about a
  tenth of an input token, and a long session re-reads about 400K of them
  each turn, so the raw count tracked the meter (which weighs cost) poorly.
- **The rate in dollars.** readings.mjs `spentUsd` prices every usage it
  counts (the session's turns and its subagents', per model id) at the
  prices budget.mjs's JSON carries: input, output, cache read and cache
  write each at its own rate. A model the prices do not know counts at the
  session model's prices; with neither priced it is left out. The whole
  session is priced again at each turn, so a turn before the first reading
  (no prices yet) goes with the next one. The difference since the last
  reading that ran goes as `--spent-usd`, marked sent only on success.
- **rate.json v2.** `{ v: 2, reset, from, to, usd, carried }`; a file
  without `v: 2` (raw tokens per point, 0.9.15 and before) is an empty one,
  and `--spent` from an older module copy is taken and ignored. The rule is
  the same: this week's rate from a 5-point rise, else the carried one,
  else this week's from 2 points, now in dollars per point. The JSON says
  `usdPerPoint` (4 decimals) in place of `tokensPerPoint`.
- **Full-price tokens.** `left.tokens` = points left × dollars per point ÷
  the session model's input price per token (`--session`, else tier 1 of
  the ladder). Example, one turn on Opus 5.5 with 400K cache read, 5K input
  and 2K output: 407K raw tokens; $0.08 + $0.02 + $0.04 = $0.14; at $4 per
  million input that is 35K full-price tokens. The status line keeps its
  words (`Budget tokens: 850K`, `Budget: 5%` before a rate).
- **saved.mjs and the self-check** read the v2 file: points saved are the
  dollars saved ÷ dollars per point; doctor says `learned, $0.0123 per
  point, from 6 points this week` (two decimals from $1 up), and an older
  file `not learned yet (an older rate was dropped)`.
- **A new version, as words only.** Live, a Reload press filled the prompt
  and the typed `/reload-plugins` answered "/reload-plugins isn't available
  over a remote connection in this session." every time. So the row has no
  Reload button: `📦 Pacing 0.9.16 is installed: type /reload-plugins to
  load it, or open a new session.` and Not now. The plugin runs no command
  and fills no prompt; the press path (RELOAD_WAIT, the remote toast,
  `fillReload`, the settle look) and the store mark with its "🔄 updated to
  … and reloaded." toast are gone. `/pacing reload off`: no row, one toast
  per version with the same words. Doctor's fix for a newer copy: `type
  /reload-plugins or open a new session`.
- **Progress before time.** In the toasts, the row above the prompt and
  `/pacing-status` an agent reads `implementer "task", editing step 2 of
  4, 12m, about 5m left` (with an estimate, `editing ~60%, 12m`); without
  progress, `editing 12m` as before. What gives way first is unchanged.
  The user-visible `part 2 of 4` is now `step 2 of 4`; the command stays
  `config.mjs part <done> <total>`.

## An estimate before the rate is learned, Switch runs /model (0.9.17)

- **Seen live:** after the reload to 0.9.16 the status line read
  `Budget: 22%` for hours: rate.json started afresh at weekly 38 % with
  $0, and the first rate needs a 2-point rise.
- **The estimate.** estimate.mjs prices this week's local transcripts
  (`~/.claude/projects/**/*.jsonl`, subagents' included; each message id
  once; lines outside reset − 7 days … now left out) at the same four
  prices as readings.mjs `spentUsd`. Live: $249 over 2,399 responses in
  34 files, 2.4 s, $6.56 per point at 38 points.
- **When.** Only while no rate is learned (this week's 5 points, the
  carried one, this week's 2 points), from 2 points on the meter, at most
  once an hour; `--dry` uses a stored one only. rate.json keeps it as
  `estimate: { usd, points, at }`; a new week starts without it.
- **The words.** The JSON says `rateFrom` (`week`, `carried`, `early`,
  `estimate`); the status line marks an estimate `~`
  (`Budget tokens: ~36M`), and drops the mark once a rate is learned.
  Doctor: `estimated, $6.5632 per point, from this week's transcripts;
  learning it: 1 point so far`. saved.mjs uses the estimate the same way.
- **Errs low.** Use on another device or the web raises the meter without
  being in these files, so a point looks cheaper and less shows left.
- **Switch runs /model.** Seen live: a row offering another model ran
  `/effort` alone. The offer went by the last turn's own model, the press
  by `$.session.model()`, which already named the target while the turns
  ran on another. The offer now carries `from` (the model it saw) and the
  press goes by it: `/model` whenever the offer was for another model,
  then `/effort`.
- **Compact now says why.** Seen live: a press with no turn running was
  told `a compaction cannot start while a turn runs`: every rejection of
  `$.session.compact` got those words. Now the toast gives the engine's own
  reason (`❌ the compaction did not start: <reason>. /compact is in the
  box: press Enter to send it.`) and the box holds `/compact`.

## Compact now runs /compact in the desktop app (0.9.18)

- **Seen live (0.9.17):** the toast gave the engine's reason: `$.session.compact:
  not available in a headless (-p / SDK) session yet: compaction here runs
  inside a turn`. The desktop app runs Claude Code as an SDK session, so the
  direct call never works there, while a typed `/compact` does.
- **Now:** a refused `$.session.compact` is followed by `/compact` run as if
  typed (`$.command.run`, with the compaction instructions), toast
  `🗜️ compacting: /compact runs as soon as the session is free.` Only where
  that fails too does the toast give the reason and the box hold
  `/compact`. A reason that starts with the plugin's name loses it.

## One budget figure in every session (0.9.19)

- **Seen live:** two sessions side by side showed `Budget tokens: 28.9M`
  and `10.4M`. Three causes: each priced the dollars left at its own
  model's input price (a session on Fable 5.2 at $8 a million shows half
  the tokens of one on Opus 5.5 at $4); each kept the figure of its own
  last reading; and the rate learned from a 2-point rise swung while the
  sessions' spending caught up after a reload.
- **One unit.** `left.tokens` = points left × dollars per point ÷ the
  input price of tier 1 on the configured ladder (of the ladder in force
  when none is configured), whatever model the session runs.
- **The newest shared reading.** budget.mjs writes a reading's
  account-wide part to `line.json` (`t`, `all`, `line`, `ofBudget`,
  `usdPerPoint`, `rateFrom`, `left`, `premium`, `premiumAt`,
  `premiumOut`); an older reading never replaces a newer one and a dry one
  writes none. The JSON carries `t` too. Every minute (`SHARED_EVERY`)
  each session takes it in where it is newer than the reading it holds
  and redraws its status line; one without the per-model figure leaves
  the one held. The level, its toasts and the switch offers stay with the
  session's own readings.
- **A steadier rate.** The order is now this week's from 5 points, the
  carried one, the transcript estimate, and only then this week's from
  2 points (where no estimate can be had). doctor.mjs and saved.mjs follow
  the same order.

## Switch always runs /model, then /effort (0.9.20)

- **Seen live (0.9.19):** a press of Switch ran `/effort medium` alone; the
  turns went on running on Fable 5.2. The press ran `/model` only where the
  model the offer saw differed from the target, and the module's idea of
  the session's model (the last set, else the last turn's usage) had
  named the target.
- **Now:** every press runs `/model <target>` and then `/effort <target>`,
  whatever the module takes the session to run on. `/model` to the model
  the session already runs on does no harm, and `/effort` runs after it
  in case `/model` reset the effort. A failed run still fills the box with
  `/model <target>`.

## Budget tokens follows the spending (0.9.21)

- **Seen live:** "Budget tokens rarely change." The weekly meter moves in
  whole points, about $6.50 of use each (some 800K tokens at Fable 5.2's
  price), and the figure was points left × the rate: it stood still
  between two points, and readings came only on a point or every 30 min.
- **budget.mjs** takes off what every local session spent since the meter
  last moved, from their transcripts (`weekSpend` from the first logged
  reading at today's figure after one below it; a move is always logged),
  never more than one point's dollars, and not on a dry reading. It is in
  `left.sinceUsd` where above nothing; the reading and line.json carry
  `tokenUsd`, the dollars of one full-price token.
- **The status line**, between readings, takes off what this session spent
  since its reading came in (own or shared), at `tokenUsd` (`liveLeft`):
  the figure falls with each turn. The next reading starts over from
  budget.mjs's figure, which counts those turns too.
- **Readings every 10 minutes** while turns run (`MIN_GAP`, was 30), so the
  other sessions follow within minutes through line.json. The log still
  grows only on a move, a change of level or flag, or 30 minutes.

## Budget in time, room left over, a switch that knows its cost (0.9.21)

- **Budget in time.** A token count priced at tier 1's rate says little;
  the status line now shows the time what is left lasts: `Budget: 2h 10m
  left`, past the line `Budget: 40m over`, `~` before an estimated rate.
  budget.mjs learns the pace in the pass that counts the spending since
  the meter moved (`weekSpend`'s `marks`): the last hour's dollars over
  the time since the first response in it, where that is $0.50 over 15
  minutes or more, half and half with the pace held when that is under 6
  hours old. It is kept in rate.json's `pace` ({ usd, at }), into a new
  week too, and sent as `paceUsd` (in line.json as well). The module turns
  `left.tokens` into hours (`tokens × tokenUsd ÷ paceUsd`), after the
  session's own turns came off (`liveLeft`); `timeText` rounds to 5
  minutes under an hour, 10 from there, whole hours from 10, `24h+` past
  a day. No pace: `Budget tokens: 850K` as before. `/pacing-status`:
  `Budget: 2h 10m left (850K tokens, at $3.40 an hour)`.
- **Room left over.** At "ahead", where the trend (20 h or more of it)
  projects 10 points or more under 100 % at the reset, budget.mjs says
  `unused: at this pace about 18 % of the week goes unused at the reset,
  and it does not carry over: ...` (in `last --brief` too, for the route
  skill) and sends `unused` and `reset`. The module shows one toast per
  week and step of 10 points, `💡 at this pace about 18% of the week goes
  unused at the reset, ...`, across sessions by `$.store`'s `unused`, and
  a line in `/pacing-status`.
- **A switch that knows its cost.** Each model has its own cache: after a
  switch the next turn stores the whole session again at the new model's
  cache-write price (400K tokens to Opus 5.5: $2, a third of a point),
  and with cache reads at the same price on Fable 5.2 and Opus 5.5 that
  is paid back by output alone. From `SWITCH_LARGE` (200 000 tokens at the
  last measure) an offer that changes the model adds `A switch stores
  this session's 400k tokens again (about 20m of the budget): compact
  first.` (`costText`: time with a pace, else tokens, else nothing) and
  the row gains **Compact, then switch** (`pacing-compact-switch`): the
  compaction as Compact now runs it ($.session.compact, else `/compact`
  as if typed), then `/model` and `/effort`; a compaction that does not
  start fills `/compact` and leaves the model alone. Not where the model
  is out, nor for an effort alone.

## A press never waits for its command (0.9.22)

Live, in the desktop app: Compact now ran `/compact` (71 s for 310 000
tokens), Switch was pressed while it ran, and all that came was `pacing:
ui.press hook skipped: ran past its 10s budget`; no `/model` ever ran.
A press hook that has waited 10 s is dropped, and the command it queued
goes with it. `$.command.run` resolves when the command has run, not when
it is queued: `/compact` takes a minute by itself, and a `/model` queued
behind a turn or a compaction waits as long.

- **The press returns at once.** Compact now, Switch and Compact, then
  switch hide their row and hand their work to `later($, work)`: a
  `$.clock.after(0, ...)` timer, which no dispatch waits on (run directly
  where the engine has no timers). The work is what it was: `/model`, then
  `/effort`, the read-back and its toast; `$.session.compact`, else
  `/compact` as if typed (`typedCompact`), else `/compact` in the box.
- **A toast while it waits.** A queued command that has not run after
  `RUN_WAIT` (1.5 s) means the session is busy: `🔁 the switch to Opus 5.5
  high runs as soon as the session is free.` (`switchWaitText`), `🗜️
  compacting: /compact runs as soon as the session is free.`
  (`COMPACT_WAIT_TEXT`, before 0.9.22 shown only after the compaction had
  ended). A command that runs at once says nothing of waiting.
- **When it has run.** The switch toasts as before; a typed compaction
  ends with `🗜️ compacted.` (the sizes are known only to the direct call).

## Large results, a compaction pacing did not hear (0.9.23)

- **Large results flagged.** A tool result in the main thread of
  `BULKY_TOKENS` (10 000) tokens or more, estimated from the text the
  model reads at 4 characters a token, stays in the session: every later
  turn sends it again, and the compaction comes nearer. One toast per
  `BULKY_EVERY` (15 minutes) names the tool and the size, `🧱 that Read
  result was about 12k tokens; every later turn sends it again. Bulky
  reads cost less in the reader agent.`, and `/pacing-status` adds `Large
  results: 3 this session, about 62k tokens ...`. Subagents' results and
  an Agent call's answer are left out: the first never reach the session,
  the second is the delegation itself.
- **A compaction pacing did not hear.** Live, another plugin's
  `session.compact` hook runs first and skips pacing's, so a `/compact`
  the person types went unseen and the compaction row stood at the old
  size. Now a measure whose context is half or less of the last one, and
  50 000 tokens or more smaller (`compactedBetween`, `COMPACT_DROP`),
  starts the offers over as a heard compaction does: the row and the idle
  timers go, and a switch row that said "compact first" is offered again
  at the next turn's end at the new size. A `/clear` counts the same.
- **Releases in one command.** `scripts/release.mjs`: `test` runs the
  node tests, the kit tests and the strict validation at once and
  remembers the files they passed on; `release <version> --message <f>
  --notes <f>` bumps plugin.json, skips the checks when they passed on the
  same files, refuses CRLF in a file that was LF, commits, rebases on
  GitHub if it moved, pushes, tags and creates the GitHub release with the
  earlier changelog; `--dry` stops before the commit.

## What fills the context, and a pane (0.9.24)

- **The breakdown.** `$.session.usage({ breakdown: 'summary' })` gives
  the window by category as /context does, estimated locally (no
  request). Its Messages row does not say what in the conversation is
  large, so the module counts the main thread's tool results itself
  (`noteResult`: by tool, and the `RESULTS_TOP` five largest with
  `whatOf`: a file's name, a command's start), from the last compaction,
  heard or seen (`forget`), or the last load. The module's own calls
  (the usage tool, the sessions list) are left out. `contextLines`
  joins the two: the total against the window and the compaction point,
  Messages split into tool results and the rest, the fixed parts largest
  first (told apart by `kind`; Messages is found by its name, the only
  mark the engine gives it), the largest results. `/pacing-status` ends
  with them.
- **The pane.** `/pacing-pane` opens `PANE_ID` (`pacing`) with
  `$.ui.open`; a `ui.render` hook on `{ component: 'Pane', requestId:
  'pacing' }` draws /pacing-status's long form a row each (the first in
  bold with the level's icon), what to do, what goes unused, then the
  context lines and the large-results count, and a **Refresh** button
  (`later`, as every press). It redraws with the band (`redraw`), and
  the main thread's turn end measures the context again when
  `$.ui.panes()` has it open. A pane the engine does not place:
  `Pacing pane: not shown (<reason>).`

## A switch runs only what differs (0.9.25)

The user found a switch too many commands. Switch ran `/model` and
`/effort` on every press (0.9.20), because what the module took for the
session's model had been wrong. Now it keeps `here`, what the session runs
on by the latest of two facts: the model and effort the main thread's last
request carried (a `turn.step` hook, an async generator that only reads
`e.model` and `e.effort` and forwards the stream), and a `/model` or
`/effort` that ran since, pressed or typed. A press runs `/model` only
where the model differs and `/effort` only where the effort does; with
neither known to differ (nothing recorded yet), `/model` all the same. A
typed `/model` keeps the session's effort: in the engine the command sets
`mainLoopModel` alone (only the model picker sets `sessionEffort` too).
So a change of effort alone is one `/effort`, a change of model at the
same effort one `/model`, and Compact, then switch is two commands where
it was three. Before the session's first request, both run as before.

## The row says what the session runs on (0.9.26)

The user saw the row offer Fable 5.2 high while the app's model menu said
Fable 5.2 High, and took it for an offer of what was already set. The
session ran on Opus 5.5: a Switch had run `/model claude-opus-5-5`, which
changes the session but not the menu, and every request since carried
Opus 5.5. The offer was right; it only did not say what it saw. Now a
model offer names it first: `🔁 This session runs on Opus 5.5 high; this
week's budget suggests Fable 5.2 high.` (the model alone where the effort
is not known). The model and effort it names, and goes by, are the main
thread's last request's (`here`) before what was noted from a command or
`CLAUDE_EFFORT`, which stays at the effort the session started with.

## The pane redrawn as a console, and open by itself (0.9.27)

The user found the pane's rows of text bad to read and asked for graphics
in the manner of a film's head-up display, then of a ship's console.

- **Where it is drawn.** `pane.mjs`, a pure file `readings.mjs` imports:
  `paneView(table, model, { surface, placement, onRefresh })` returns the
  tree, and `readings.mjs` builds the model (`paneModel`). The drawings are
  `Svg` elements, which the desktop app, VS Code and mobile have; the
  terminal has none (its table may carry an `Svg` that draws nothing, so
  the view goes by `surface`) and gets the same figures as block
  characters. A minimized pane (`placement: 'widget'`) is the budget and
  the week's bar. An Svg cannot see the theme: its colours are fixed and
  every figure the person must read is a `Text` beside it, save the
  percentage inside the dial.
- **What the user chose, in order.** The reactor of four dials offered
  (`DIALS`; ring, gauge, reactor, level), redrawn flat and thin-lined, no
  glow. No "Now" box, no largest results, the context as one figure (all
  three stay in `/pacing-status`). The budget as time left today in plain
  words, never tokens or dollars. A colour run along the bars (`SWEEPS`)
  and an accent a section (`ACCENTS`). A drawn edge above and below the
  pane (`edgeSvg`) and, for each section, a frame of its own above and
  below with a light tint behind (`frameSvg`): the user disliked plain
  boxes. Agents as small animated robots (`robotSvg`). The order: week,
  agents, context, models.
- **Open by itself.** At `session.start` the module opens the pane unless
  `$.store` holds `paneClosed`, set when a person closes it (`ui.close`,
  origin `person`) and cleared by `/pacing-pane`. The agents panel of
  before it was removed in 0.9.13 at the user's word (see above); this one is
  the user's own ask.
- **Refresh** takes a reading of every meter as well as the context, so the
  per-model meter need not wait for a turn's end.
- **Not seen by the tests.** How the app spaces an Svg against a tinted
  Box, and whether SMIL animation runs in the pane: the user looked at a
  preview mod with sample figures while it was drawn.

## With the pane on show, fewer agent toasts (0.9.28)

The user's word: with the pane open the toasts are not needed. Asked which,
they chose the agent toasts. While the pacing pane is on show in full
(`paneShown`: listed by `$.ui.panes()` as shown and placed, and not drawn
as a widget), the started toast (an agent's and a side session's) and the
5-minute still-running toast are not raised: "Agents at work" says both.
The done toast stays, as the pane only lists what runs, and so do the
toasts about the level. Behind another tab, waiting undrawn or minimized,
the pane lists nothing and the toasts are as before.

## A hold on the per-model meter stays for the day (0.9.28)

The user's word: the Switch row sent the session off Fable and back too
often. The log of one day showed the hold (`premiumHeld`) come and go
seven times with the meter's figure barely moving: the meter's level
follows its trend, which swings between readings, and a session that has
left the model lets the trend fall, so the hold released and the session
was offered Fable again, used it, and was held again. Now `budget.mjs`
keeps a hold: a model held at the last logged reading stays held for the
rest of the day the hold began (`premiumHeldLine`, that day's budget
line, carried in the log) and after the line steps until its meter is
`HOLD_RELEASE` (5) points or more under the line by its figure alone.
That is two switches a day at most. The reading says so: "Fable 5.2 stays
held for now". Not changed: the calm offer of one step less effort at
"over", which still follows the level.

## Offers to compact come rarer (0.9.29)

The user's word: compacting comes up very often and is annoying. A
session of 300 000 tokens or more got the row at 300 000 and at every
further 100 000, and a warning row or toast at every pause of 50 minutes
or more, and a working day has several of those. Now `OFFER_STEP` is
250 000: between two compactions the size is offered at 300 000, 500 000
and 750 000. A pause is told once per such step too (`pauseDue`): the
row before the lapse and after it in one pause count as one, the notice
at the next prompt is the same telling, and the next pause is told only
when the session has grown by 250 000 tokens since. A compaction starts
all of it over, as before. Not changed: the sizes the levels start at,
the words, `/pacing compact off`, and what the session itself says of
its context in a reading.

## The pane opens with fresh figures, and a hold is not called "over" (0.9.30)

The user's word: when the pane opens it could refresh its data. Its first
draw since it opened (`paneDrawn`, reset when it closes) does what
Refresh does: the context at once, then a reading of every meter. A
reading under `PANE_FRESH` (a minute) old stands, so a session's start
does not take two. Later draws take nothing.

The user asked why the pane said "Over the budget line" with the week at
55 % of a 73 % line: Fable's own meter was at 83 % and Fable was held,
and the pane drew a hold as "over" without naming the meter. With the
week within its line and the model held by its own meter, the words are
now "Week within budget; Fable 5.2 held, its meter 10 points over the
line". The budget's words are "left to use today to stay on budget"
(were "and stay on budget"), the user's wording.

The user's word, next: do not mix the weekly meter and Fable's in the top
area. The top area (the dial, the time left, the level's words and
colour) is now the week alone: `budget.mjs` hands the module `weekLevel`,
the weekly meter's level before the per-model meter's, and the "held"
words above are gone from it. The per-model meter shows its state under
its own bar instead: its budget line is drawn loud (a thick amber line
with a `BUDGET 73%` tag and an arrow under it), and past the line the line and tag turn red and
pulse, the tag says `OVER +10`, the cells over the line turn red on a red
band, and the words under the bar say "10 points over its budget line
73%: held, kept for hard tasks" in bold red. A terminal draws the line as
┃. On the dial the week's budget line is white with a dark edge (the
user's word: a colour of its own, not the ring's), and on the bars the
line's tick is now a rect: a glow filter on a zero-wide line drew
nothing, so the weekly bar's tick had been missing. Both bars' arrows are larger, edged dark.

## Reloaded in one session, the row goes in the others (0.9.31)

The user's word: a reload in one window left the new-version row open in
the other sessions. `/reload-plugins` loads the new version in the
session it is typed in alone, and a reload tells a module nothing of
itself. So each copy notes the version it loaded as under its session id
in the store (`version:<id>`); a copy that finds an older version there
was loaded by a reload, and writes the version to `reloadedTo`
(`RELOADED`). Every other copy, at its next look (5 minutes, or 2
seconds after a turn), drops the row for that version, or does not raise
it. A new session notes its version and tells nothing. The other sessions
still run the older code until their own reload or a new session.

Reversed in 0.9.84: see "The reload row stays in every session until it
reloads".

## The pane after a reload: the reading, not "No reading yet" (0.9.32)

The user's word: after a reload the pane said "No reading yet" and they do
not want it without data. A reload starts the module over with no
reading; the pane, still open, was drawn at once, and the reading the
module takes at load came in after it without a redraw, while the pane's
own first-draw refresh gave up because that reading was running. Now
every reading taken in redraws the pane (at load, a measure's, the shared
one, `/pacing-usage`'s), and the load's ends with a redraw whatever it
found. While the load's reading is on its way (`loading`, or `running`)
the pane says "Reading the meters…" instead of "No reading yet".

The OVER tag on the per-model bar no longer pulses: the user's word, it
drew too much. It stays red.

## Pictures of the pane (0.9.33)

The user's word: demo pictures on GitHub, and on the organization's
plugin page. `scripts/pane-images.mjs` draws the pane with its own code
(`paneView`) and sample figures, laid out as HTML standing in for the
app's Box, Text, Button and Svg, shot with a headless Chrome or Edge and
cut to the pane's height: `docs/images/pane-agents.png` (Fable over its
line, three agents), `pane-within.png` and `pane-week-over.png`. The
library page shows only the manifest's description on its overview and
renders the plugin's README under Innehåll (Contents), so the plugin's
README has a section with the three pictures, linked from GitHub
(raw.githubusercontent.com) rather than shipped, so every install stays
as small as before.

## The pictures shipped in the plugin (0.9.34)

On the library page the README's pictures from raw.githubusercontent.com
showed as "Visa bild" boxes, and a click only offered to open the link in
a new tab: claude.ai loads no images from other sites there. The user
chose to ship them: `pacing/images/pane-*.png` (about 770 KB), linked
relatively from the plugin's README, and `scripts/pane-images.mjs` copies
them there. Whether the page draws images from the plugin's own files is
what this release tries.

## A reactor's glow in the dial, and fewer toasts (0.9.35)

The user's words, in turn: more colour in the meter at the top; less
gradient and more contrast; the gradient only on the bar for the
percentage; the colours round the core not changing with the figure, and
never the bar's own; the figure white with some small marks; and, of the
sketches, the reactor's glow. So in `reactorSvg` the data ring runs the
level's colour run (`SWEEPS`) from the top to the figure, with a glow;
the brackets, the inner ring and the core are in `FRAME`, greens that no
run takes, the same at every level; the figure and the inner ring's
square nodes are white (`FIGURE`); the core is a white heart fading out
through green, ten angled cells and a thin white rim, with a strip of
twelve cells under the figure lit by the week. `pacing/images` and
`docs/images` are drawn again with it.

The user's word, too: too many boxes popping up. While the pacing pane is
on show the toasts that an agent or a side session is done stay away, as
those that one started or still runs already did: the pane lists them,
and an agent's answer comes in the chat. With the pane hidden they come
as before.

## Fable's line like the week's while under it (0.9.36)

The user's words, in turn: Fable's budget line need not be orange while
under it, grey or white; then, make it like the weekly one. So `barSvg`
draws a `loud` bar loudly only past its line: under it the bar is the
week's own, a white tick with an arrow and no tag, and the words under it
are plain like the week's. Past the line nothing changed: the thick red
line, the `OVER +N` tag, the red cells and band, the red words.

## No "runs as soon as" toast for a compaction that starts at once (0.9.37)

The user's word: the message that the compaction soon runs need not show
when it starts right away. Compact now runs `/compact` as if typed
(`$.command.run`), which answers only once the compaction is over, a
minute on; the toast for a queued command came after `RUN_WAIT` (1.5 s)
without an answer, so it came every time. Now the module's hook on
`session.compact` calls the toast off as the session's compaction starts
(`compactWaited`), and the toast waits `COMPACT_RUN_WAIT` (4 s): it shows
only while the session is busy and the command really waits. The switch's
toast is as it was. Not tried live.

## The review's defects, and quieter offers (0.9.38)

Three readers went over the plugin (the hooks module, the scripts, what a
person reads) and their findings were checked against the code. What was
fixed:

**One reading at a time, in one place.** "Take a reading and apply it" was
written out five times in `readings.mjs` (the load, a measure, an agent's
end, the pane's Refresh, `/pacing-usage`), each setting and clearing the
`running` flag by hand; the copies had drifted, and a measure's `finally`
cleared a flag another reading had set, so two could run at once and hand
`budget.mjs` the same dollars twice. Now `takeReading($, rd, …)` sets and
clears `rd.running` alone, and the four plain copies call it. The load
keeps its own way (a dry run where nothing can be logged) and a measure
that comes while it is in flight waits for it (`rd.loadFlight`), then
decides.

**Readings that fail are said.** A failed run of `budget.mjs` left the
status line as it was, with no sign. `rd.health` counts failures in a row
(an exit code, a timeout, an answer that does not parse); at `FAIL_SAY`
(3) the line leads with `⚠️ old figures`, the pane's first note says so,
and one toast names `/pacing-doctor` with the script's last line. A
reading that comes clears it. A reset that has passed (below) is not
counted: the engine holds the last response's windows, so that is what it
names between the weekly reset and the next response.

**A /clear or a resume starts over.** No `session.start` fires for one;
the process goes on under a new session id. The module now hooks
`session.end`: for `clear` and `resume` the conversation's memory (its
size, the pause, the offers, the switch seen, each model's tokens) starts
over, and what is kept in the store under the session's id is written
again at the next prompt. For every ending the session's own keys
(`version:`, `switch:`, `agents:`) are deleted, and once a day at a load
the `version:` keys other sessions left under older versions go too
(`pruneKeys`): the store had gained one per session for good.

**Smaller ones in the module.** Someone having typed stays so
(`attended`): a notification's prompt turned it off, and the row before
the cache lapses never came for the hour away it was made for. A
compaction keeps the side sessions in the line (they are not in the
engine's list, and the next poll announced each again). The "done"
toast's count is the agent's size where the refresh saw one, not the
run's usage summed. The side sessions' first poll is asked again once the
load's reading has named the session.

**The scripts** (an implementer agent; 21 new node tests). `withLock`
checks its wait and sleeps on every round, and a folder that refuses the
lock file is an error after ten tries (it spun at full CPU for good);
a stale lock is taken over by a rename, and the wait (15 s) outlasts the
stale age (10 s). The `state.json` write is in a try like the others. A
reading whose `--reset` has passed or lies over 7 days ahead is refused
before anything is drawn, logged or set (it drew a 100 % or a 0 % line
and moved the settings by it). The pass over the transcripts at every
automatic reading goes on from a checkpoint per file (`scan.json`)
instead of reading each whole: about a second down to 45 ms here.
`apply` keeps `--project` and `--replace`; `init` copies a legacy file
only where none is; `config.mjs` no longer writes a repaired config back
from commands that only read or record; `log -5`, `week -1` and an
unknown command are answered in words.

**The user's words, too.** The offers to compact start at 400 000 tokens
and urge from 650 000 (they were 300 000 and 500 000: "seems early and
will message people very fast"), in the module, `budget.mjs`'s context
line, the route skill and the guide; the notice after a pause stays at
300 000. The toast after a large tool result is gone ("don't need
messages about tokens used"); `/pacing-status` still counts them.

Not done: the model price table (its cache-read prices are 2.5 %, 5 % and
10 % of input by model, not checked against the price list),
`CLAUDE_CONFIG_DIR` and the app's preset per account, splitting
`budget.mjs`, the docs' first screen. Not tried live: a /clear, a failing
reading, and the notification case.

## The docs' first screen (0.9.39)

From the review: a newcomer could not tell in a minute what the plugin is
for, whom it is for, or what happens after install; the opening stood in
four places in odd English ("custom set"), and the write to
`~/.claude/settings.json` sat in a table further down. Now one opening
paragraph stands on the GitHub front page, in the plugin's README and at
the top of the guide (the short help takes its first three sentences);
under it, who it is for, that it needs Node.js 18, and what shows after
installing, with the two settings written and `/pacing next off`. The
pane's pictures lead the front page, the guide has a short word table
near its top, and the plugin's description is new (the same in the
marketplace entry, which `release.mjs` now commits: `.claude-plugin` was
not in its `git add`). "Meter is full" reads "used up": a newcomer took
"full" for room left. Still as it was: the rest of the guide's order, the
rules said twice across the skill and agent files, the other front-page
bullets.

## Colours by how far over, and the 5-hour window in the pane (0.9.40)

The user's word: a figure a point or two over its line need not shout.
A text (the time left today, the level's words, a meter's figure, the
per-model meter's words) keeps its normal colour up to 5 points over its
budget line; from there it runs yellow, orange, red, red by 30 points
over (`pane.mjs` OVER_CALM, OVER_RED, overShade). The week nearly used
(95 % or more) stays red. A bar keeps its normal colours up to its line;
each cell past it runs yellow, orange, red by how far past the line it
stands, and the dial's ring and strip do the same. The per-model meter's
`OVER +N` tag, its line and band take the shade of how far over it is,
no longer red at one point over.

Under the per-model meter the pane now has the 5-hour window, a bar with
no line: when it resets, when it would be full first at this pace, and
from 85 % that heavy work waits for the reset. `budget.mjs` gives the
hooks module `five`, `fiveReset` and `fiveFull` for it.

The same release has the rest of the review's items: the pane's
background tasks, a click on an agent opening its transcript, the dial
that no longer jumps at a redraw, the Compact button in the Context
section from 300 000 tokens, `CLAUDE_CONFIG_DIR` followed, and the
guide's account of agents running in parallel.

Pacing now sets where Claude Code compacts a session by itself. The user
wants 750 000 tokens. `config.json` keeps it as `autoCompact`: a token
count from 100k to 1M, `auto` (Claude Code's own) or `off` (left alone);
`/pacing autocompact` sets it. At a session's start, after a `/model`
and at a main turn's end when the model or the setting changed, the
hooks module reads the context breakdown (`autocompactSource`,
`rawMaxTokens`) and runs `/autocompact` only where Claude Code has
another value. Claude Code keeps the value per model, which is why a
model change checks again. A window set by
`CLAUDE_CODE_AUTO_COMPACT_WINDOW` wins over the settings, so it is left
as it is. A success says nothing; a failure is one toast per load. The
pane's Context section shows the value, with − and + (50k a step) and
Auto; a press saves it through `config.mjs` and runs `/autocompact`.

Fewer messages, and no switch steps but rarely (the user's words: do not
suggest lowering the effort for being a little over; bother the user as
little as possible; model and effort are the plugin's to handle through
subagents, a switch only sometimes). The effort step is gone: no
`effort:` line, no `effortStep`, no Switch row for less effort, and none
for another model or effort than recommended. The Switch row now comes
only while the session runs on Fable and Fable is out, or held 20 points
or more over its line (`HELD_SWITCH_AT`). A level toast comes only when
the level gets worse, to far over budget or to stop, and not where that
row says it already; going just over, coming back under, Fable held or
let back bring none. The toast is short: the change and one step
(`levelToastText`), where it held the whole `do:` line and was cut off.
The room-left-over toast is gone (the pane and `/pacing-status` keep the
note). The session's start line asks for a switch only when Fable is out.

## The tests on GitHub, and handover done on Windows (0.9.41)

The first GitHub run of the tests (0.9.40) failed in three ways. A Node
22 that strips types took the hooks module's kit tests
(`readings.test.ts`), which need Claude Code's test kit; the workflow,
`npm test` and `release.mjs` now run `tests/*.test.mjs` only. On Node 18
`readFileSync` goes through `fs.readSync`, so the estimate test counted
the read of `scan.json` as transcript bytes; it now counts reads on the
transcripts' own file descriptors. And on Windows three sessions filing
the same handover away at once all said "picked up": a rename did not
refuse the later two. `handover done` now claims the file with a hard
link into `done/` (made once, EEXIST for the rest), with a rename where
links are not supported.

## Tidy-ups (0.9.42)

A Switch press after a reload sent a `/effort` the session already had:
the press compared the target with the effort in the module's memory,
which a reload empties. It now goes by that effort or else the one kept
in `$.store` (`ss.effort`), as `effortNow` does. The texts no toast can
show any longer are gone: the level steps for ahead, on pace and over
(a level toast comes only on a rise to throttle or stop) and the unused
toast's `UNUSED_STEP` and `unusedText`, which nothing called. And for a
model whose context window is smaller than the auto-compact setting
(200k against 750k), Claude Code keeps the value set but measures against
the window, so the breakdown never showed the setting and `/autocompact`
ran again at every start. The check now compares with the smaller of the
setting and the model's window (`context.window` of `$.session.usage`),
so once set it finds nothing to do.

## Subagents above the session (0.9.42)

The user wants subagents on a higher model or effort than the session
where the budget has room and the work gains from it. Until now the
`upward:` line came only while Fable was held, or for a session below
tier 1, and never named an effort above the ladder's. Now, while the
weekly meter is ahead or on pace and the per-model meter is too (neither
out nor held), `budget.mjs` names a subagent above the session: the tier
1 model one effort step above the higher of the session's effort (its
tier's) and tier 1's, two steps where the `unused:` line says allowance
would go unused, at most max; none where the session runs there already.
The held line stays as it was. Without room the line for a session below
tier 1 comes only while the week is ahead or on pace; over, at throttle
or at stop nothing goes up. The route skill sends work a stronger model
or more effort does better to the subagent named, with its model and
effort on the Agent call; routine, trivial and bulky work and open-ended
debugging stay down, and the session's own effort is never raised.

## The agents' rows: step bars, model tags, output (0.9.42)

Each agent's row in "Agents at work" now has its model as a small tag,
with ↑ or ↓ where it is stronger or weaker than the session's model (by
the reading's prices; none where they are the same or a price is not
known), and under it a bar: a segment for each step the agent reported
(the ones done lit, the one at work half lit, the rest dark), or with no
steps one thin bar of the time it has run against its estimate
(`leftOf`), or none. The model left the row's words for the tag.

Under the bar, a small dim box shows what the agent is doing or has just
produced (the user's word: show a subagent's output where the pane has
room): its last three lines, each cut at the pane's width. The engine
hands the module what it needs and nothing is read from a transcript:
each step's visible text (the `turn.step` response's `answer`, for a
subagent's loop by `agentId`), each tool call with its result
(`tool.call`, a line such as "Bash npm test → # pass 448", "Read
pane.mjs → 737 lines", "Edit readings.mjs → saved"; the call that says a
step is left out, the bar shows it), and at the end the report it handed
back (`turn.complete`'s `answer`). A finished subagent's row stays
`TASK_DONE_FOR` (a minute) with ✓ done, ✗ failed or ■ stopped and the
first three lines of its report, its markdown marks left out. To keep the
pane calm only the two agents with the newest output show the box. A
press on a row still opens the agent's transcript; it does not fold the
box, since a Button's press gets no `$` to redraw with and the row's
press is taken. The lines live in the module's memory: a reload starts
them empty.

The words beside the dial follow the weekly meter's own points over its
budget line, not the level. Live, the week stood at 23 % against a line
of 20 % at throttle (the trend projected 144 % at the reset, and Fable was
18 over), and the pane said "Far over the budget line" (the user's word:
it is only over by 3). Now on or under the line it says "Within budget",
over by up to 5 points "Over the budget line · +3", past that "Far over
the budget line · +8", and the week nearly used "The week is nearly
used". Their colour keeps its rule (normal up to 5 over); the level, the
routing and the toasts are as they were.

The large-results texts are gone (the user's word: not needed; the plugin
offers compacting when the session is large). `/pacing-status` no longer
says "Large results: ..." or "Largest results: ...", and its Messages row
gives the plain total without the split into tool results by tool. The
counting that fed them (`BULKY_TOKENS`, `tokensOfText`, `toolLabel`,
`bulkyStatus`, `newResults`, `noteResult`, `whatOf`, `RESULTS_TOP`, and
its part of the `tool.call` hook) went with them. The offers to compact at
400k and 650k, the pane's Compact button from 300k and the auto-compact
setting are as they were.

The pane's auto-compact row has a toggle for Claude Code's own
auto-compact in place of its Auto button (the user's word: an enable
button makes it clearer): "☐ Let Claude Code decide" beside the value and
its − and +; pressed, the setting is `auto`, and the row shows only
"☑ Let Claude Code decide" and the dim note "It compacts near the end of
the window." Pressed again, it returns to the last token count the
setting held (kept in `$.store` as `autoCompactLast`, else 750k), saves
it and runs `/autocompact` with it. With `/pacing autocompact off` the
row stays hidden, as before.

A press on an agent's row opens its transcript in the terminal only: live
in the desktop app it gave "the agent's transcript did not open: no main
view here.", so the desktop draws the row as text, and after an engine
deny that says it draws no main view the terminal's rows are text too
until the module loads again.

## Auto-compact off in the pane (0.9.43)

With `/pacing autocompact off` the pane's Context section no longer drops
the auto-compact row: it shows one dim caption line, "Auto-compact: pacing
leaves it alone (/pacing autocompact 750k or auto turns it back on)", with no buttons,
on the desktop and the terminal alike (the user's word: show a dim line
when autocompact is off). The `auto` and token-count rows are as they
were.

## Background tasks wrap (0.9.44)

A background task's description in the pane was cut at the pane's edge
("Wait for pacing 0.9.42 to be insta…", seen live): it now wraps onto
further lines, as the agents' rows do since 0.9.42.

## The auto-compact switch (0.9.44)

The pane's auto-compact rows were too cramped (the user's word, from a
screenshot: "Auto-compact at 750k [−] [+]" with "☐ Let Claude Code
decide" as a button under it). The Context section now shows a row "Use
Claude Auto Compact" with an iPhone-style switch at its right end: a plain
Button holding a Text track, grey (#9ca3af) with the knob left when off,
green (#22c55e) with the knob right when on; the terminal draws it as
"○ off" or "◉ on". While off, "Compact at 750k" with − and + follows on a
row of its own; while on, the dim note "It compacts near the end of the
window." stays under the switch. The rows keep a line of space between
them and above them. The key and the press are as before.

## The agents' rows: a call's description, a kept agent's next task (0.9.44)

Seen live: an implementer's row read its first task ("Dim line for
auto-c…") while it worked on its third, and its output box held three
lines like `Bash cd /x/pacing; F="C:/User…`, cut before any outcome.
A shell call's line now names the call's `description` ("Bash Run all
checks → ok validation, 3 s"), else the command without its leading
`cd <dir> &&`, `cd <dir>;` and `VAR=...;` (`commandWhat`). And a
SendMessage from the main thread with a `summary`, to an agent the module
knows (by the id its spawn answered, or the `name` its Agent call gave),
makes that summary the row's task: at once for a running agent, and for
an idle one when the resumed run's spawn comes. An unknown recipient
changes nothing.

## The switch drawn, at the section's bottom (0.9.44)

The user's words: move the Claude switch to the bottom of the Context
section, and make it look better (a picture of an iPhone switch). The
limit row with − and + now comes first and the switch last. Where Svg
draws, the switch is a picture (`switchSvg`): a pill, blue `#3b82f6` with
the white knob right when on, grey `#4b5563` with it left when off, and a
plain Button with blank text laid over it (`position: 'absolute'`, the
picture's 46 × 26) takes the press, since a Button holds only text. The
terminal keeps `◉ on` / `○ off`; a surface without Svg the text track.

## Fable's own colours (0.9.44)

The user's words: Fable is used more freely than the week, so the pane
should not alert to too much use with strong signs; Fable gets another
gradient, normal to 20% over, then yellow to 40% over, orange to 60% and
red at 80%.

- **A second scale.** `pane.mjs` keeps OVER_CALM 5 and OVER_RED 30
  (`overShade`, `overText`) for the weekly meter, the dial and the level
  words, and adds PREM_CALM 20, PREM_YELLOW 40 and PREM_RED 80
  (`premShade`, `premText`) for the per-model meter, the one with
  `loud`. Both run along OVER_RUN through one helper (`runAt`).
- **The stops.** Up to 20 points over: no colour of the run (`premText`
  is null). Over 20 to 40: YELLOW. 40 to 60: yellow to ORANGE, orange at
  60. 60 to 80: orange to red, `#f43f5e` from 80.
- **Calm means normal.** Up to 20 over the loud bar's cells past the line
  keep the bar's own sweep; the line, its arrow, the `OVER +N` tag and
  the band are drawn in HUD; the figure keeps its sweep colour and the
  note is the plain dim caption without the ▲. From 20 over each takes
  `premText`, the cells by how far past the line each stands, the rest by
  the meter's own points over.
- **Colour only.** Levels, holding, routing, toasts and the Switch row
  are unchanged.

**Agents at work, inside the pane, main tasks, bold bars.** The user's
words: test the agents window so it does not break outside the pane,
the messages show the main point and not all detailed calls; then: not
much text under agents, just main tasks; and progress bars matter more
than text, so make them more visible.

- **Nothing past the pane.** Every Box in the section has `minWidth: 0`
  (the panel, the row, the words' column, the output box, which is also
  `overflow: 'hidden'`). The words wrap, and `breakable(s)` puts a
  zero-width space after / \ . _ ? & = - and every `BREAK_AT` (24)
  letters in a run of more than 24 without a space, so a path, a URL or
  a long word wraps too; the Button's label keeps the plain text and the
  terminal gets none. The model tag and the output lines are cut with an
  ellipsis. Background tasks' text is made breakable as well.
- **A stress picture.** `node scripts/pane-images.mjs --stress <file>`
  draws a 360 px pane of agents with long tasks, tags, paths, URLs and a
  200-letter word on a red ground, so anything that spills shows; the
  README pictures are not touched. The script's HTML Box no longer sets
  `min-width: 0` on every box: it maps `minWidth` and `overflow`, so a
  box that would not give way in the app does not in the picture.
- **Main tasks only.** The box (`meaningOf` in readings.mjs, from
  tool.call) holds at most `OUT_MAIN` (2) lines of at most
  `OUT_MAIN_CHARS` (60), newest first, one per kind: the files changed
  (`changedLine`: "Changing readings.mjs and pane.mjs", the newest two by
  name, "and N more") and the last test, check, build or lint run
  (`runKind` by the call's description, else its command; plain reads
  and listings such as grep, ls, git diff are none; `runLine`: "Tests:
  455 pass", the largest pass count in the output, or "Checks failed: 2
  fail"). Step texts, reads, searches and other commands are not shown;
  with no main task there is no box. A finished run keeps `finishedOut`:
  "Done: " with its report's first clause (a leading "Done." left out),
  then its newest main task ("Changed …"). outLine, actionLine and
  noteOut are no longer drawn (kept, tested).
- **Bold step bars.** `stepsSvg` is twice as tall (`STEPS_H` 24): the
  steps done in the agent's colour, the one at work at 0.55, the rest a
  track in the colour at 0.14 with an edge at 0.45; the time bar is 15
  high on the same track. It stands right under the words, above the
  model tag and the box. The terminal draws it in full blocks in the
  agent's colour (two cells a step up to 12 steps: `████▓▓░░`; the time
  as 24 cells). The step count stays in the row's words.

## Compact at the figure shown (0.9.44)

The pane's "Compact at 750k" was a little high: Claude Code compacts a
buffer short of the window `/autocompact` gives it (a 400k window
compacted at 92 %, near 368k). The user wants the pane's numbers kept as
the point the session compacts at, so pacing now gives `/autocompact` the
figure plus that buffer: 750k runs `/autocompact 783000`. The buffer is
the breakdown's own "Autocompact buffer" row (`autoCompactBuffer`), else
33 000 (`AUTO_COMPACT_BUFFER`); the window is no more than 1M
(`autoCompactWindow`), so 1M and anything within the buffer of it compact
a little sooner. `autoCompactHas` compares the window with the figure
plus the buffer. config.json, `/pacing autocompact` and the pane's − and +
keep the figure itself; a refused run's toast names the command that ran.

## The switch as text, the context against the compact point (0.9.45)

Live in 0.9.44 the switch drew wrong: the desktop draws a Button's label
over its children, so "Use Claude Auto Compact: off" ran past the pane,
and the Svg laid under the Button stretched the row. The switch is now a
Button with no label holding one Text, a track in blue (on) or grey (off)
with its knob, and no Svg or absolute Box. Its caption wraps.

The Context section's figure reads against the point the session
compacts at where a window was set (`autocompactSource` 'settings':
"167k of 400k" under "Compact at 400k"), since pacing now sets the window
a buffer above the figure; with Claude Code's own window it reads
against the window as before.

## The switch drawn again, a blank Button over it (0.9.46)

Live in 0.9.45 the desktop dropped the Text's backgroundColor inside the
Button, so the switch was a white dot. It is the drawn pill again (an Svg,
blue with the knob right when on, grey with it left when off), with a
Button laid over it that has no label (the desktop draws a label over its
children) and six blank characters as its text, both clipped to the pill
(`overflow: 'hidden'`). The text pill stays for a surface without Svg.

The Context section's bar measures against the model's own window again
(the user's word: 1M stays 1M), not the point it compacts at as 0.9.45
had it: `breakdownNow` adds the usage's `context.window` as
`modelWindow`, and the figure reads "198k of 1M" with the auto-compact
window set at 433k. Without it, the breakdown's window as before.

## Tidy-ups (0.9.47)

- **Old output helpers gone.** `actionLine`, `callWhat` and `noteOut`
  (a line per call, the last three) were no longer drawn since the box
  shows main tasks; they and their tests are removed. `outLine`,
  `reportLines`, `commandWhat` and `resultLine` stay: the main tasks use
  them.
- **No guessed ok.** A test, check, build or lint run that did not fail
  says ok only where its output says so (a pass count, "fail 0", ok,
  success, ✓) or is empty, as a linter's success is; output that says
  neither reads "Tests: finished".
- **Zero-width breaks kept.** Long words in the pane's wrapping texts
  carry invisible break points so they wrap; text copied from the pane
  carries them too. Without them a long path or URL runs past the pane,
  so they stay.

## Calm up to 5 over, on the bars and the dial too (0.9.48)

The user's word: keep the weekly colours for the bars and the texts while
the week is up to 5 points over budget, then start yellow. The texts did
so already (`overText`, OVER_CALM 5); the bar's and the dial's cells ran
yellow from the line itself. Now:

- **Cells.** `barSvg` (the week's, not the loud per-model bar, which has
  PREM_CALM) and the reactor's ring and strip shade a cell past the line
  with `overText`, so up to OVER_CALM points past it keeps its own
  colour, and the run starts at yellow after that. A cell is judged by
  where its lit part ends (the figure, for the last, partly lit cell), so
  a week 5 over shows no yellow even where the last cell's middle stands
  past 65 on a line at 60.
- **The dial's colour run.** The ring, gauge and level dials took the
  level's colour, yellow at 'over' from the first point over. They take
  the week's own colour up to 5 points over and the level's past that
  (`dialColor`); 'stop' stays red. The reactor, the default, kept its own
  colour already.

## No auto-compact switch; blends from the line; the context warms from 300k (0.9.49)

- **The switch is gone.** The user's word: remove Claude Auto Compact from
  the pane. The Use Claude Auto Compact row, its drawn pill and its
  overlay Button (0.9.44 to 0.9.46) are removed, with what only it used:
  the model's `note` and `back`, the count kept in `$.store` as
  `autoCompactLast` to toggle back to, and `AUTO_COMPACT_OWN_NOTE`. The
  pane keeps "Compact at 750k" with − and +. Claude Code's own
  auto-compact, set by `/autocompact auto` or `/pacing autocompact auto`,
  is one dim line (`AUTO_COMPACT_OWN_TEXT`, saying how to set pacing's
  window again) with no buttons, as 'off' is.
- **Smaller − and +.** A Button has no size prop, so on the desktop each
  holds a caption-size Text and no label (a desktop draws a label in
  place of the children, seen live in 0.9.44); the terminal keeps its
  label.
- **Blends from the line.** The user's word: instead of switching to
  yellow at 5 (the week) or 20 points over (Fable), start blending to
  yellow at the budget line. `overText(by, base)` and `premText(by, base)`
  take the normal colour they blend from: null on or under the line, a
  blend from `base` to yellow up to OVER_CALM (PREM_CALM), the old run
  past it; without a `base` the old none-up-to-the-calm-point holds (the
  ring, gauge and level dials' `dialColor` keep it). The bar's cells blend
  from their own sweep colour, the reactor's ring and strip the same, its
  OVER LINE word and the loud bar's line and tag from HUD, the figure
  from its sweep colour, the big figure from the level's cyan, the level
  words from SUCCESS_HEX (they are 'success' on the line, a theme token
  that cannot be blended) and Fable's words from DIM_HEX, bold with ▲ only
  past PREM_CALM.
- **The context warms from 300k.** The user's word: from about 300k
  tokens the context blends to yellow, then orange, then red at the max.
  The model gives the pane `tokens` and `max` (the bar's end, the
  model's window). `contextWarmAt(max)` is where on the bar 300k stands
  (none for a window no larger); `barSvg` takes it as `warm`: cells up to
  it the context's green, past it `contextShade` along green, yellow,
  orange, red by where each stands (the last cell, at 98.6%, all but
  red). The figure and the terminal's text bar take `contextTone` at the
  figure. It replaces the bar's switch to yellow at 50%. Every cell of
  the blend keeps CONTEXT_KEEP (30%) of the green (the user's word: keep
  the base colour somewhat all the way), so its end is a green-tinted red
  (#ba6b70), not #f43f5e.
- **30% of the base kept in every shade.** After a before/after preview
  (drawn by the pane's own code), the user's word: keep 30% of the base
  colour in the weekly and Fable shades too, as in the context bar.
  `kept(shade, base)` blends OVER_KEEP (0.3) of `base` into the shade;
  `overText` and `premText` apply it whenever they are given a base, in
  the blend up to the calm point and in the run past it. So the cells
  keep 30% of their own sweep colour, the figure of its sweep colour, the
  level words of SUCCESS_HEX, Fable's words of DIM_HEX, the band behind
  Fable's cells and the dial's OVER LINE word of HUD. Without a base
  (`dialColor`, the old callers) the pure run holds.
- **The budget line white, always.** The user's word: keep the budget
  line white all the time, #EEEEEE. BUDGET_LINE is #eeeeee and draws every
  line: the weekly bar's tick and arrow, the reactor's pointer, the ring,
  gauge and level dials' marks, and Fable's loud line, its OVER tag and
  arrow (they took the shade of how far over before). Only the band behind
  the cells over Fable's line keeps that shade.

## The row says Auto Compact at (0.9.50)

The user's word: say "Auto Compact at x". The pane's auto-compact row reads
"Auto Compact at 750k" (`autoCompactText`), not "Compact at 750k", so it
says whose compaction the figure sets now that the switch for Claude
Code's own is gone. The − and + and the dim lines for 'auto' and 'off'
are as they were.

Smaller buttons, room above Compact; "Close to budget" (also 0.9.50):

- **Smaller still.** The user's word: Compact, − and + smaller, Refresh the
  same, and room above Compact. 0.9.49's caption text in the − and + was
  not small enough; `small()` puts a footnote-size Text (the smallest
  there is) in a Button with no label, for Compact, Refresh, − and +, and
  the Compact row has a line above it (`marginTop: 1`). A desktop draws
  its native button round the text, so its padding is the app's.
- **Close to budget.** The user's word: instead of saying over budget at
  once, say close to budget for the first 5 points over. The pane's words
  read "Close to budget · +3" up to 5 points over the line (were "Over the
  budget line · +3"), "Far over the budget line · +6" past that; the
  level 'over' (budget.mjs: over the line by up to 5) is "close to budget"
  in the level toast's words too (`PHRASE`).

The pane's context value follows the session (also 0.9.50). It showed 378k
while Claude Code compacted at 400k (its record: 399 833 tokens), and kept the
old size after a compaction that ran mid-turn: the bar was drawn from a full
breakdown, taken only at a turn's end or on Refresh. Now every request's
measure moves it (`contextAt`: the last breakdown at the measured total). A
compaction, by Claude Code itself, a typed /compact or the pane's Compact,
first shows the size it compacts at, with Compacting… on the button, and
then the size after; a `precompute` (a summary made ahead, nothing
installed) changes nothing. /pacing-status still waits for a real breakdown.
`node scripts/pane-images.mjs --html <file> [--before <pane.mjs>]` draws the
samples side by side to one page, to see a layout change.

## Small buttons that are small; an agent's figures in their own places (0.9.51)

The user's word: the row says Auto Compact, but the buttons are not small.
0.9.50's small button was a Button holding a footnote-size Text. The
desktop app's stylesheet shows why that did nothing: its own button is
2rem high with 0.75rem at each side and draws the label at body size,
whatever Text it holds, and it has no size to ask for (and `footnote`,
0.8125rem, is larger than `caption`, 0.75rem). The one smaller button a
plugin can draw there is a `plain` one: a line high, 0.375rem at each
side, no outline. So `small()` now draws a plain Button with its label in
a Box that draws the outline (`borderStyle: 'round'`, the dim colour at
`SMALL_EDGE`): about 22 px high where the app's own is 32, for Compact,
Refresh, − and +. The label stays at body size; nothing a plugin passes
changes that. The terminal is as it was.

The user's word: a subagent's % progress can be next to its progress bar
instead of in the text, and the time in a more static place, so it does
not jump around when the text changes. On a desktop an agent's row now
has:

- its words without either figure (`words`: "reader: read the logs,
  searching"),
- its bar with the progress at the bar's right end (`prog`, from
  `progFigure`: "2/4" for the steps it said, else "~60%" by time), padded
  to `PROG_CELLS` characters in the mono face so every row's bar ends at
  one place,
- the tag's line with the time run at its right end (`time`); a figure
  without a bar (an estimate the run has passed) goes before the time, and
  a row without a tag (a side session) has the time alone, at the right.

`paneNow` hands the three beside the row's `text`, which the terminal
still draws whole, as does a row given without them. A finished run's row
is as it was: its words no longer change.

## The pane waits for a surface (0.9.52)

Seen at 0.9.51, twice in the transcript: "pacing ui.open: no-surface: no
surface is attached ($.session.surfaces() is empty)". The pane is opened
at a session's start, and the desktop app attaches its page after the
start; an open with no surface attached answers `no-surface`, and the
engine says so. Nothing was broken (the engine keeps such a pane and
seats it when a surface attaches), but the line is noise.

`openPane` now asks `$.session.surfaces()` first. With none attached it
opens nothing and waits (`paneDue`); the `session.attach` hook opens the
pane once a surface is listed, and so does the next prompt, should a
surface have attached without that event. Closed by the person (`PANE_CLOSED`), it
is opened neither at the start nor at an attach. An engine without
`$.session.surfaces` opens at the start as before, and /pacing-pane opens
it whenever asked. A run that never has a surface (`claude -p`, the SDK)
never opens one, and says nothing.

## What a review found (0.9.53)

A review of the hooks module and the pane's drawing (four readers, each
finding checked against the code and the engine's types, then written as a
test that fails on 0.9.52) found twelve defects. Fixed:

- **A waiting agent is at work** (`AT_WORK`). `liveAgents` took only
  `pending` and `running` for running; a background agent `waiting` on its
  own background work, a plan's approval or an agent it started was
  dropped from the line and the pane, and its end got no toast and no
  record.
- **A compaction pacing hears** (`session.compact`) now also ends the
  pause timers and lets go of a switch row that said "compact first", as a
  compaction seen at a measure did. The timers held the old size and
  raised "This session is 450k tokens…" 50 and 60 minutes after "Compact,
  then switch"; the switch row came up at the old size once the compact
  offer was gone, and a press compacted again.
- **A poll of the side sessions that fails is no news** (`sessionList`).
  A tool call that fails or is refused resolves, and its answer has no
  list; read as an empty list it said every side session had ended.
- **Loud a whole point past the line** (`overBy`). The per-model bar went
  loud past its line by any amount and wrote "OVER +0" above words that
  said it was not over; the tag is now from the figure itself (104
  against 90 is +14, though the bar ends at 100).
- **One failure a reading.** With the app's usage tool a reading runs
  budget.mjs twice, and both failing counted two: the toast came a reading
  early and said "4 tries" after two.
- **An agent given its next task within its done row's minute** has one
  row (its done row goes as it starts again: two rows of one id were two
  Buttons with one key), and its later run's done row is no longer taken
  by the earlier run's timer.
- **The tick stops by one rule** (`idleAt`): not while a side session
  just started is watched for. Stopped as the last agent ended, that side
  session was never seen.
- **The arrows stay inside the drawing** (`arrowLeft`): on the week's
  last day the line is at 100 and the right half of its arrow was cut off.
- **The progress toast** is not sent for a list that emptied while it
  was built ("still running: .").
- **Compact, then switch, skipped**: a compaction another plugin's hook
  skips is said, and nothing is switched; typed in its place, the switch
  could run on the session as it was.
- A comment said the usage tool is asked every 30 minutes; it is
  `MIN_GAP`, 10.

Not covered by a test of its own: the progress toast's race, and the tick
at each of its three stops (the rule itself is).

The pane's buttons are the app's own again (also 0.9.53). 0.9.51's small
button, a `plain` Button in a Box that drew its outline, came out larger
in the app than the button it replaced: in a pane the app draws a plain
button as large as its own, and the outline's Box adds its padding round
it. Reading the app's stylesheet had said otherwise, three times. So the
user was shown nine ways to draw Compact, − and + side by side in a
sample pane in the app (the app's own button, plain ones with and without
an outline, outlines cut to one and two cells, small text, links in a
line of text), and chose the app's own. `small()` draws
`Button({ key, label, variant: 'secondary' })` on every surface; the line
of room above Compact stays. Nothing a plugin passes makes that button
smaller.

## What five suspicions came to (0.9.54)

The review before 0.9.53 left five suspicions it could not confirm. Read
against the module and the engine's types, four are real and the fifth is
likely; each has a test that fails on 0.9.53.

A workflow's agents stay. `$.agent.list()` does not name them ("a
workflow's are not", its own words), and pacing let go of every agent the
list does not name: at the next settle (`SETTLE_EVERY`, 30 seconds), at
the main turn's end, which comes at once since the Workflow call answers
at once, and at a compaction. So a workflow's agents left the line and
the pane within half a minute, and their end got no toast, no done row
and no record. An agent whose spawn carries `workflow` is now marked so
and counted as a background agent; the list says nothing of it, it goes
at its own turn's end, or after `STALE_AGENT` (two hours) where that end
is never heard (a run stopped). It is kept across a reload by the same
rule, and its row has nothing to press: the engine has no transcript of
it to show.

The size after a compaction is the compaction's own. The `session.compact`
hook read the context's breakdown after `next(e)`; a hook above may still
rewrite the messages on the way up, so the engine installs them once
every hook has answered, and the breakdown read there can be the old
conversation's. The pane then showed the old size until the next request.
Where the result gives `tokensAfter`, the bar's total is that figure
(`contextAt`); the parts follow at the turn's end. Whether the engine
does answer with the old breakdown there is not seen live; the figure is
right either way.

A terminal draws the week's budget line. Only the per-model bar had its
`┃` (since 0.9.30), and a terminal has no dial to show the week's, so the
week's line was drawn nowhere. Every bar with a line draws it now, the
minimized form's too.

A precompute calls off nothing. The hook called off the toast of a queued
`/compact` ("runs as soon as the session is free") at any compaction
event of the session, a precompute included, which compacts nothing: the
queued one still waited, unsaid.

"Compact, then switch" is one compaction. Its press did not take the
claim the two Compact buttons share (`claimCompact`), so the pane's
Compact pressed while its `/compact` waited queued a second one. The
press takes the claim, the pane says Compacting… from the press on, and
`compactThenSwitch` lets it go once the compaction has ended, before the
switch.

## The switch row leads with its target (0.9.55)

The row for a held Fable read "Fable 5.2's meter is over its budget line.
Switch to Opus 5.5 medium; Fable stays for hard tasks.": Fable first and
last, the target in the middle. The user took it for an offer of Fable
medium, pressed Switch and was told the session runs on Opus. Both rows
now lead with what the press does: "Switch to Opus 5.5 medium: Fable
5.2's meter is over its budget line. Fable stays for hard tasks." and
"Switch this session to Opus 5.5 high: Fable 5.2 is out until the reset."

## A model is recommended, effort is switched; the session steps down late (0.9.56)

Live in the desktop app: a press on Switch ran `/model claude-opus-5-5`,
which answered "Set model to Opus 5.5", the toast said the session now
runs on Opus 5.5, and every reply after it, 57 of them, ran on Fable 5.2.
The app sends its own model menu's model with every turn; only the effort
took. The app also refuses a session's change of its own model through
its session tools. So a plugin cannot switch the model there, and said it
had.

The user's word: the Switch button is for effort alone; another model is
a recommendation in a toast, not too often. `switchOffer` marks the two
model offers (Fable out; Fable held 20 points or more over its line)
`say`, with words that name the model menu ("Pick Opus 5.5 high in the
model menu: Fable 5.2 is out until the reset."), and the turn's end
toasts them: once per suggestion, and no two within `MODEL_SAY_GAP` (two
hours). In a large session the toast keeps "A switch stores this
session's 400k tokens again: compact first."; "Compact, then switch" is
gone with the press it belonged to (`compactThenSwitch`, its button and
its claim). The row with Switch and Not now is the new kind `effort`: the
session on the recommended model at more effort than recommended ("Switch
to medium effort: the week is 22 points over its budget line."); the
press runs `/effort` alone, as `runSwitch` always ran only what differs.

The user's second word: at 3 points over the week the session was told
to step down to Opus 5.5 medium; it is mainly Fable that runs the week
fast, so keep Opus 5.5 high unless the week is 20 points over. The
session's tier (`sessionTier` in `line.mjs`: the recommendation, the next
session's default, the desktop preset) was tier 2 at any "throttle",
which the trend alone can raise. It is now tier 1, and tier 2 only from
`SESSION_DOWN` (20) points over the weekly line, or at "stop". The
routing of delegated work still goes by the level. This also ends an
advice line that named two efforts at once ("this session belongs on
Opus 5.5 high now" and "the next session belongs on Opus 5.5 medium").

The start line, `budget.mjs`'s advice, the skill and the guide no longer
say that the Switch row offers a model: the hooks module tells the user
itself, in a toast.

## Exactly 20 is 20 (0.9.57)

GitHub CI failed on 0.9.56: on its clock the line test's "20 points over"
came out a hair under 20 in floating point, so `sessionTier` stayed on
tier 1. The rule allows for it (`delta >= SESSION_DOWN - 1e-9`). The
symbolic-link test of `safe.test.mjs`, which Windows here skips, still
read at 30 % and expected the step down; it reads at 45 %.

## Two possible bugs, checked (0.9.58)

"Models this session" named Fable's spend after Opus. With Fable held,
the ladder in force puts the fallback, Opus 5.5 high, at tier 1, while
`tierMaps` lets Fable keep its configured place, also tier 1; `tierMix`
summed by tier number and `tierName` named tier 1 by the ladder. The pane
said "Opus 5.5 high 100%" for a session whose every reply ran on Fable.
`tierMix` now takes `tierNames`: a model whose place the ladder gave
another model is a row of its own (`m:<id>`), named by itself, after the
ladder's places and before Other. Without names (an older `budget.mjs`)
it sums by tier as before.

The level toast gave way, on the held or spent per-model model, to the
toast that recommends another model. That one says nothing of the week:
at "stop" a session on Fable held heard neither that the week was nearly
used nor, where the two-hour gap held the recommendation back, anything
at all. "Stop" is now always said, and its words lead the toast's step
before the held model's. At "throttle" the level toast still gives way:
where the recommendation is held back, the user was told to pick the
model within two hours, and nothing more is said.

## Subagents wait until 5 points over (0.9.59)

The user's word: subagents can wait until 5 points over. The level went to
"over" at any point over the line, where medium work left the session for
tier 2, and the trend alone could raise it to "throttle" at 3 points over
(live: "throttle (raised by the trend)" at +3), where every class went to
tier 2. `pace` now routes by `routeLevel`: the weekly meter's own distance
from its line, not the level the trend raised. Within 5 points over the
work routes as "on pace" (routine to tier 2, the rest on tier 1); past 5,
as "throttle". The level itself, its colour, words and toasts, is as it
was. Where the per-model meter sets the level, and at "stop", the routing
goes by the level as before.

`budget.mjs`'s sheet, its routing lines, its `do:` note and its
explanation follow `routeLevel` (the explanation says "but work routes as
on pace until the week is more than 5 points over its line" where the
two differ), and the JSON carries it for the hooks module, whose level
toast says nothing of where work goes when a trend alone raised it. With
0.9.56's rule for the session itself (a step down only from 20 points
over), a week a few points over changes neither.

## One piece of advice in two hours (0.9.60)

The user's word: hold back the level toast as well. 0.9.56 kept the toast
that recommends another model to one in two hours (`MODEL_SAY_GAP`), but
the level toast ("over -> throttle") had no gap of its own, and where it
gave way to a model recommendation that the gap held back, neither came.
Both now keep one gap (`rd.said.at`): a level toast to "throttle" is held
back within two hours of either toast, and sets the time when said; the
model toast reads and sets the same time. "stop" is said at once and does
not move the gap. The pane and the status line show the level meanwhile.

The agent row's step at work is a lit border with a glow over the dim
track (`stepsSvg`); half filled, it read as a step done (the user: "looks
like 1/4?" at 0/4). Four tests the earlier releases lacked: an effort
press where the session's model cannot be learned runs `/effort` alone and
fills `/effort` where it cannot run; no "still running" toast for a list
that emptied while the tick waited; the tick runs on while a side session
just started is watched for; and the shared gap, driven through the
module. The test helpers no longer throw in their toast handlers.

## A release to test the uploads copy (0.9.61)

No change to the plugin. Each publish has made a new personal copy on
claude.ai ("My uploads"), which the desktop app loads beside the
organization's copy until it is removed. The 0.9.60 copy was turned off
instead of removed; this release shows whether a publish with
`replace: true` updates that copy and leaves it off, or makes a new one
that is on.

## The effort press never waits on a read (0.9.62)

A Switch press learned the model the session ran on before (for its toast
alone) by `$.session.model()` inside the press's own try, where the row
did not say it: a read that failed sent the press to filling the box
instead of running `/effort`. The read is now a try of its own; failing,
the model before is unknown and the press goes on. Today's rows always
say it (an effort row exists only on a known model), so nothing a user
saw changes.

## The pane's buttons dim at rest (0.9.63)

The user's word: make the buttons a little less visible by another colour.
The app's button has no size and no colour a plugin can set; it has
`dimColor`, the label dim at rest and at full strength under the pointer
or the focus. Compact, −, + and Refresh (`small()`) now pass it.

## What goes unused is no longer shown (0.9.64)

The user's word: remove the text about what goes unused at this pace. The
pane's note and the `Unused:` line of `/pacing-status` are gone. The
`unused:` routing line of `budget.mjs` stays: the model reads it to route
harder work upward, and the user never sees it.

## Compaction heard, the pane placed, shorter bar notes (0.9.65)

An organization's plugin ("cc-plugin-sec-default") sits ahead of pacing and
passes `session.compact` on past it, so pacing's hook never runs there. Two
things hung on it:

- The toast that a queued /compact waits was called off by that hook, so it
  showed over a compaction already under way. Now it is armed only while a
  turn runs (`pr.working`, set at a typed prompt, cleared at the main
  `turn.complete`), and a turn's end calls it off.
- The pane's context after a compaction. Now `afterCompaction` reads the
  breakdown again: after a typed /compact a press ran, and
  `COMPACTED_READ_AFTER` (1.5 s) after a `session.append` row at the
  `compaction` door of the main conversation.

The pane: an unasked `$.ui.open` is drawn only from 144 columns (110 once
the person opened it). `openPane` now reads the answer; undrawn for width
(`paneTooNarrow`), it is opened again at the person's next prompt, which
the engine places at any width (a notification's prompt does not).

The 5-hour bar drops "full in X at this pace". The per-model bar's note
says only what changes, naming the model: held, or used up until the weekly
reset; nothing on, under or a little over its line (the bar shows that).

## Opus on top, Fable as subagents, a tidier pane (0.9.66)

The default ladder is Opus 5.5 high, Opus 5.5 medium, Sonnet 5.5 medium
(models.mjs `defaults`). Fable 5.2 stays the per-model meter (`premium`) but
off the ladder (line.mjs `premOff`): it sets no level and holds nothing, and
runs as a subagent at tier 1's effort (`premUp`) while not out. `premRoomOf`
grades how freely, only while the week is ahead or on pace: 'free' (20 points
or more under its line, or its trend leaves UNUSED_MIN unused), 'judgment'
(ahead), 'hard' (on pace or no figure), null (over, throttle, out). budget.mjs
draws a `+` row in the sheet and an upward line by that grade; `tierMaps`
gives it a tier after the others (`above`) so its subagents' share is its
own. The automatic reading asks for its figure at 3 h (needFull), and `last`
the same (premWhy).

Compaction is heard at `command.run` for `compact`, not at `session.compact`
or `session.append`, which an organization's plugin passes on past pacing
(the engine named each skip at every compaction). Auto-compaction is seen at
the next measure (`compactedBetween`). A press's own /compact is read by its
caller (`pr.compacting`).

The pane: Context above Agents at work, Background tasks under them, Models
this session last and only with `paneModels` (`/pacing models on`). Refresh
only while `staleIn` says so (REFRESH_STALE 15 min, PREM_STALE 1 h), with one
redraw set for the moment it turns stale. Each agent's own task list
(`todoOf`, from TodoWrite, TaskCreate by its result's id, TaskUpdate) folds to
one row in Background tasks (`st.todoOpen`); its task under way leads its box
(`nowLine`, `boxOf`), and run results are sentences (`runLine`). An agent
with no effort on its Agent call takes the session's, marked inherited, which
the engine's list may correct.

## Screenshots and READMEs for the new ladder (0.9.67)

`scripts/pane-images.mjs` draws the samples as a fresh pane on the default
ladder: no Models this session (`mix: []`), no Refresh (`onRefresh: null`),
the session on Opus 5.5 high, Fable's bar without a note under its line.
Both READMEs describe Fable 5.2 above the ladder as subagents.

## The intros say what pacing does (0.9.68)

Both READMEs open with what a new reader needs first: pacing hands tasks
out to subagents in set roles and picks each task's model and effort,
while the session keeps the plan. The plugin description in
`plugin.json` and the marketplace entry says the same (474 characters;
`tests/docs.test.mjs` holds it to 500 and the two copies equal).

## Claude, not Claude Code, in the opening texts (0.9.69)

The titles, the opening lines, "Who it is for", the marketplace's own
description and the GitHub About say "Claude" so that readers who do not
write code are not put off. "Claude Code" stays where the exact product
matters: installing, the Node.js PATH, hooks-module versions, the test kit.

## The session stays free while subagents work (0.9.70)

Both READMEs say what a new reader may not expect: while subagents work,
the session takes new messages, so other tasks can start without waiting
for the first ones to finish.

## One intro in the order things happen (0.9.71)

The READMEs' opening paragraph follows the work: you ask Claude as usual,
pacing plans the work and hands each task to a subagent in the role and on
the model it needs, the session stays free meanwhile, and each result
comes back in the same chat.

## The delegation rules in every turn (0.9.72)

A long session started no subagent for two weeks: the session-start line
said to load `pacing:route` "before the first delegation", so a session
that never thought of delegating never loaded the rules, and each
compaction or resume took even that line away. The hooks module now
answers `prompt.compose` with a section of its own, `pacing:delegation`,
appended last on the `session` side whenever the request offers the Agent
tool (not for a teammate's render). `delegationText` builds it from the
reading: the level, `route` (the routing in one line, as `--brief` prints
it) and `upward` (the model above the ladder, its meter and the room
`premRoomOf` grades). It holds no figures, so the text changes only with
the level or the room, and the conversation behind it stays in the prompt
cache. At "stop" it says wrap up.

At "ahead" the `do:` line no longer says the session does nearly
everything: it keeps judgment and quick work and still hands out bulky
reading, test and build runs and the contained hard tasks the upward line
names.

## The delegation rules with the start line (0.9.73)

The `prompt.compose` section of 0.9.72 never reached a session here: after
the reload the engine said pacing's "prompt.compose hook was skipped", as
the organization's plugin ("cc-plugin-sec-default") ahead of pacing passes
that event on past it, as it does `session.compact` and `session.append`.
The rules now go with the classic SessionStart hook, which no hooks module
stands in front of: `hook.mjs` appends `delegationText` (`scripts/delegation.mjs`)
to its `additionalContext` at every start, with no reading as well, and
`hooks.json` adds `compact` to its matcher, so the facts and the rules are
handed again after each compaction. There the user is shown nothing again
(no `systemMessage`), and the warning of another session is not repeated.
The text names no routing (the `pacing:route` skill gives it, from
`budget.mjs last --brief`) and holds no figures; at "stop" it says wrap up.
The hooks module's section and the hook JSON's `route` and `upward` are
gone. It works in a terminal too, where no hooks module runs.

## A debugging hunt hands out its legwork (0.9.74)

With 0.9.73 the rules reached CloudMe Web at its resume, and it still started
no subagent through a half-hour debugging hunt: probe scripts of a minute and
more, and long chains of greps and `sed` reads, all run in the session.
"Kept here: … an open debugging hunt" covered the lot. Now the session keeps
the hunt's reasoning, and `delegationText` adds a line: runs over a minute
go to `pacing:verifier`, reads across many files or of a long log to
`pacing:reader`, each with the exact question, while the session weighs the
last result. The route skill's "Every level" bullet and the guide say the
same. The upward line's "an open debugging hunt stays here" is unchanged: it
is about the hunt itself going to the model above the ladder.

## A brief of several parts asks for them (0.9.75)

A verifier on Haiku 5.5, briefed to run three suites one after another, said
no part, and the pane drew no progress bar beside it: `stepBarOf` has the
parts (`config.mjs part`) or an estimate from three runs of its type, and a
verifier's runs vary too much for the estimate. The parts rule is in every
role's start-up text (BRIEF.md), but a smaller model can pass it by. Now the
session puts it in the task itself: `delegationText` and the route skill
say a brief of several parts lists them and asks for `part 0 <n>` first,
then each one done. The route skill stays at 1100 words.

## A long command said, a background run running (0.9.76)

The user's words: the agents' box said only "The tests ran", and did not
change for other commands. A verifier had started a 13-minute suite with
`run_in_background`: the call answered at once, its output gave no counts,
and `runLine` said "ran". Now a run started in the background (the call's
`run_in_background`, the result's `backgroundTaskId`, or "running in
background" in its text) is "Running the tests…", and the agent keeps the
run's kind (`a.going`) until a later output of its own gives a pass or fail
count (`settledLine`: the agent reading the log), which says how it came
out. The module never hears the end itself: a subagent's task notification
goes to the subagent.

Calls that are no main task still leave the box alone, but one that runs
long says what it does: `doingOf` takes a shell call's description (not a
background start, not a `part` call), `boxOf(a, now)` draws it as the first
line once it has run `DOING_AFTER` (10 s), and the hook draws again at that
moment and when the call answers. An agent's own task list (nowLine) still
comes first. Neither `doing` nor `going` is kept across a reload.

## Fable and Opus subagents used while the week has room (0.9.77)

The user's words: "plugin has rarely used any fable this week, seems like a
missed opportunity", with the week at 11 % against a 73 % line, Fable's
meter at 6 %, and about 84 % of the week set to go unused; and "also more
opus 5.5 high can be used in subagents when there is weekly room and fable
is over". Fable was above the ladder (0.9.66), never a session's model, and
the upward line only said work "may go" to it, so sessions kept it.

- New sessions move onto Fable 5.2 high at 'free' room in its meter while
  the week is "ahead" and the 5-hour window is under 85 % (`premNextOf`,
  the log's `premiumNext`). They leave by figures alone, never by a level a
  trend raised (a review's sequence went on and off four times in a day
  with the meter 30 points under its line): at once with the meter over
  its line or out, the week more than 5 points over or at "stop"; from the
  next day with the meter less than 5 points under (`NEXT_KEEP`) or the
  week over its line. One move a calendar day, told by the budget line the
  log carries from the reading that moved (`premiumNextLine`), as the hold.
  `nextTier` is what `next session:`, the state's `next`, the auto JSON's
  `recommend` and the defaults go by; `sessionTier` still routes the work.
- An automatic reading writes settings.json and the desktop preset only
  where new sessions move on or off Fable (`nextMoved`: logged, with
  `premiumNext` other than the last entry's); any other change still comes
  from a reading the session takes.
- At 'free' room the upward line says judgment work with a clear
  deliverable goes to a Fable subagent "by default", and names the kinds
  (`upJudgment`). Medium work goes there too only while the week itself
  has room (`premMediumOf`: an `unused:` line, or the week `WEEK_FREE` = 20
  points under its line; `upMedium`): a Fable implementer averaged 366k
  tokens a run against 184k on Opus 5.5 high, at twice the price. With
  less room the line says the specified change stays with
  pacing:implementer on tier 1.
- Fable's room goes by the week's own distance from its line
  (`premRoomOf` takes `paced(delta)`, or "stop"), not a level the trend
  raised: the week 2 points under its line with Fable 39 under read "not
  now: the week is over its budget line". The sheet's "not now" row says
  what is true: the week over its line by its figure, the meter over its
  line, or the meter set to pass 100 % before the reset.
- 'free' has a band: entered at `PREM_FREE` = 20 points under by the
  figure, or `PREM_FREE_TREND` = 10 under with an unused trend (a trend
  alone no longer does); once a logged reading had it (the log's
  `premiumFree`, which also makes an automatic reading log), it stays
  down to `PREM_FREE_KEEP` = 15.
- A specified change on tier 1 is pacing:implementer's at every level
  below throttle (`handedOut`), and routine work goes to tier 2 at "ahead"
  too (`ROUTES`), so "ahead" and "on pace" route alike and differ by the
  upward line. The routing rows, the tier sheet and `--brief`'s `route:`
  say "subagent: pacing:implementer" for that class; `tierOneWork` is
  gone. `do:` is built from the same rows (who takes a specified change,
  routine work, the reading and the runs) and names the upward line only
  when one is printed. The size floor (several files, or more than a few
  minutes) is in `do:`, the route skill and the short rules.
- "By default" is said where the class is routed too: the judgment and
  medium routing lines, the tier sheet, `do:` and `--brief`'s `route:`.
  Not while the 5-hour window is at 85 % or more (`FIVE_HOLD`): then "may".
- A session on Fable above the ladder (`sessionOff`: `--session` names the
  per-model meter's model) keeps judgment and trivial work; a specified
  change goes to pacing:implementer on tier 1 and routine work to tier 2.
  At 'free' room its judgment work with a clear deliverable goes to a
  Fable subagent beside it, and the upward line says so; with less room
  there is no upward line. Once new sessions have left Fable (`leaveWhy`: its meter over its
  line, or the week over), `do:` says the session belongs on tier 1; the
  auto JSON's `premiumOff` lets `switchOffer` say it in the held toast from
  20 points over. While sessions run on Fable (`premNext`, or this one
  does) `needFull` asks after an hour or 2 points, as with Fable on tier 1.
- The state's `nextOnLadder` is the ladder's tier while `next` is Fable:
  saved.mjs takes it as the session's model.
- The short rules (delegation.mjs) and the route skill say to follow the
  upward line as a rule, not now and then.
- Effort above the session (`above()`): at most xhigh, never under the
  effort it starts from; max is named only where tier 1 itself is on max.
- The reader: logs and searches on its own model (Haiku 5.5 medium),
  unfamiliar code on the lowest tier and never above it; the `reader`
  row, the sheet's `r` row, `route:` and the bulky row say so (readers
  were started on Opus 5.5 high at 142k tokens a run against 46k on
  Sonnet 5.5 medium).
- Kept agents (`config.mjs agent` / `agents`): the verifier and the
  researcher start fresh by default (`FRESH_ROLES`), and any role where
  its recorded averages for that model and effort show a fresh run
  cheaper (`cheaperFresh`: one fresh run, three resumed, a tenth dearer):
  "the next verifier task goes to a fresh agent (...; keep this one only
  for a task that builds on its last)", which the hooks module hands on
  as it stands (`freshOf`). `agents` adds a "fresh is cheaper" line per
  role and model.
- The verifier (agents/verifier.md) may put a long run in the background
  but waits for it, and never ends its turn while a command it started
  runs (a Haiku verifier lost a report that way).

## An agent's transcript from its row, on the desktop too (0.9.77)

The user's words: "could you add so you can click on an agent and it opens
its session". A press on an agent's row asked the engine for the main view
(`$.ui.view`), which the desktop app refused (0.9.42: "no main view here";
now "no press in an app that switches views"), so the desktop drew the rows
as text. Now every surface draws them as Buttons: the press tries the main
view first, and where it is refused opens pacing's own pane, "Agent
transcript" (agentview.mjs). It reads what the session holds for the agent
(`$.session.messages({ agentId, last: 40 })`): the task, what it said, each
tool call in a few words (its description, path, pattern, query or URL).
The agent's tool calls and its turn's end read it again, at most once per
`AGENT_READ_GAP` (1.5 s), and `$.agent.list()` gives its status and model.
Once a surface said it switches views itself, the press goes straight to the
pane. A pane that cannot be placed is one toast, as a refused view was.

## /pacing-pane waits for a view (0.9.77)

Seen live after `/reload-plugins`: "/pacing-pane" answered "Pacing pane: not
shown (no-surface: no surface is attached ($.session.surfaces() is
empty))". The pane opened at a session's start already waits for a surface
(0.9.52); the command did not. Now, with no surface listed, or an open that
answers `no-surface`, the command sets `paneDue` and says so
(`PANE_WAIT_TEXT`): the `session.attach` hook or the next prompt opens the
pane once a view of the session is attached.

## The docs say what 0.9.77 does (0.9.78)

The user's words: "adjust docs and about if needed after the 10 changes". A
read of the user-facing docs found them still saying Opus always runs the
session, that only a reading the session takes writes the default model,
that kept agents are always reused, and nothing of the clickable agent rows
or of `/pacing-pane` waiting. Both READMEs, GUIDE.md, SKILL.md, INTERNALS.md
and the plugin's description (plugin.json and marketplace.json, which
docs.test keeps equal) now say what 0.9.77 does. The GitHub repository's
About text names no session model and stays as it was.

## Routing enforced for role agents (0.9.79)

The user's words: "make the plugin enforce the routing model for agents".
The session had started a `pacing:implementer` on Opus 5.5 high while the
reading routed specified changes to a Fable 5.2 high implementer (Fable 78
points under its line, the upward line saying "by default"). The routing
lines, the route skill and the delegation rules all said so; advice alone
was not followed.

- **The rows.** `budget.mjs --source hook` answers `routing` beside the
  rest: `specified` (a specified change: the model above the ladder while
  `upMedium`, else the tier medium work routes to), `routine`, `lowest`,
  `reader`, `verifier` (their own lines, else the lowest tier), each
  `{ model, label, effort }`, with `labels` and `at`, the reading's time.
  `line.mjs roleRouting` builds them from what `pace()` gave, and `do:`
  names the implementer's and routine work's models from the same rows, so
  the two cannot differ. None at "stop" or with no model left.
- **The decision.** `readings.mjs enforcedOf(role, model, effort, routing)`
  answers null for a call left alone, else `{ model, effort, why }`. The
  implementer: the `specified` row, or the `routine` row where the call
  names that effort itself; anything else, a model with no effort too, goes
  to `specified`. The reader: its own line or the lowest tier. The
  verifier: its own line (a plain run) or the lowest tier (a check to
  judge). The researcher: the routine tier or the lowest (many pages). A
  call outside its two rows goes to the row on the model it asked for, else
  to the one for the harder task: the lowest tier for the reader and the
  verifier (never above it), the routine tier for the researcher.
- **Left out.** A call with no model runs on the agent file's
  (`AGENT_MODEL`: Haiku for the reader and the verifier, the session's for
  the other two; tests/enforce.test.mjs holds it to `agents/*.md`), one
  with no effort at the session's, and is compared like any other.
- **The rewrite.** The `tool.call` hook for `Agent` passes
  `next({ ...e, model, effort })`: the engine lets a hook change a tool's
  arguments (only `tool`, `tool_use_id` and `agentId` are reserved). The
  session reads one line after the call's result (the result's `context`,
  which the user never sees): "Pacing (automatic note, not from the user):
  the implementer runs on Fable 5.2 high, the routing's model for a
  specified change (the call asked Opus 5.5 high)." The user gets a toast:
  "🔁 implementer moved to Fable 5.2 high, as the routing says (asked: Opus
  5.5 high)". The agent's row and its started toast show what it runs on.
- **Not held.** With no routing `ROUTING_FRESH` (an hour) young: a session
  that works takes a reading every ten minutes at most, and one resumed
  after a night takes one at its first request; the routing's own `at`
  counts, since another session's shared reading carries figures and no
  routing. At "stop". For agent types other than `pacing:<role>`, for a
  subagent's own Agent calls (`e.agentId`), and with `/pacing enforce off`
  (`enforceRouting` in config.json, on by default; the doctor's settings
  line names it). A failure in the check leaves the call as it was asked.
- **The rules text.** The route skill says the plugin moves a role agent's
  call to the routing's model and effort, and that routine work to the
  implementer passes the routine effort explicitly.

## The whole agent opens its transcript (0.9.80)

The user's words, after a click on an agent in 0.9.79: "the pane opened and
shows the transcript. but you should probably be able to click entire agent
and not just text line." Only the agent's words were a Button; its model,
its figures and its output box were text, and a click on them did nothing.

- **Every text is a Button.** `Button` is the one thing a press lands on,
  and it holds strings and `Text` only ("any other element is refused", the
  engine's types). So in pane.mjs each text of the row is a `plain` Button
  of its own with the same press (`part`), holding the Text it was, so it
  is drawn as before: the model's tag, the progress figure at the bar's
  end, the time, and each line of the output box (dim, small, mono, cut
  with an ellipsis, inside the round box). The terminal: the steps' line
  and each `│` output line.
- **The keys.** The words keep `pacing-agent-<id>`; the parts add a suffix:
  `-prog`, `-tag`, `-time`, `-out-<n>` (the line's place in the box), and
  `-steps` on the terminal.
- **What a press does not land on.** The robot and the step bar are
  drawings (`Svg`), which no Button may hold, and the room between the
  parts is the row's Box: a click there does nothing.
- **One card under the pointer.** On a desktop the row's Box has a key
  (`pacing-agent-box-<id>`), which makes it a hover scope, and
  `hover: { backgroundColor }`: the agent's own colour at `AGENT_HOVER`
  (0.16, the section's own tint is 0.09) lies under the whole row while the
  pointer is anywhere over it, the robot and the bar included.
- **Only where a press can open one.** A row with an id, drawn with
  `onAgent`. A side session's row and a row drawn without `onAgent` are as
  they were: text, no key, no hover.
- **Not seen in the app yet.** The kit's tests press the time's and an
  output line's Button and the pane opens. How the desktop app draws a
  plain Button round a small, dim, cut Text (its height, its padding, the
  ellipsis) is to be looked at in the app: `scripts/pane-images.mjs` draws
  its rows without `onAgent`, as text.

## A hover card with the agent's whole task (0.9.81)

The user's words: "add hover tooltip to agents to see their full text of
current task". A row shows the agent's description cut at `TASK_MAX` (60
characters), and the brief it was given was not kept at all.

- **What is kept.** An agent's record has `brief`: the opening of its
  prompt, whitespace folded, cut at `FULL_MAX` (800 characters) with "…"
  (`briefOf`). The row of its Agent call has it at once, and the record at
  its spawn. A follow-up by SendMessage is the task from then on: its
  `summary` was the description already, and its `message` is now the
  brief, for an agent that runs and for one the engine resumes
  (`nextBrief`, beside `nextTask`). The store keeps it with the agent
  (`KEPT`), so a reload does not lose it: a few running agents, each 800
  characters at most, gone when the agent is.
- **What the pane gets.** `full` on a row (`fullOf`): `task`, the
  description whole; `brief`; `step`, what it is doing now (none on a done
  row). Null for a side session, whose row says its whole title already,
  and for a row with neither.
- **The card.** A Box drawn `display: 'none'` with
  `hover: { scope, display: 'flex' }`; the row's Box has the same `scope`
  in its own hover, beside its background. The two are one hover group:
  the pointer anywhere over the row reveals the card. It holds the task in
  bold, the brief at caption size and "▸ editing" in the agent's colour,
  each wrapping. A round border in the agent's colour (`CARD_EDGE`) on a
  solid fill (`CARD_FILL`: the output box's `OUT_FILL` lets what is under
  it through), with text colours of its own (`CARD_TEXT`, `CARD_DIM`),
  since the fill is dark whatever the theme.
- **The scope.** One to 64 characters, no control characters, the types
  say. `pacing-agent-<id>`; an id too long for that, or with such a
  character, is hashed; a row without an id (the row of an Agent call not
  yet spawned, a workflow's agent) is `pacing-agent-row-<place>`. A scope
  needs no keyed Box, so those rows have a card too.
- **Where it is, and why not under the row.** The brief asked for a card
  under its row. It is placed (`position: 'absolute'`, so no row moves),
  and all the cards hang in one Box without height right under the
  heading, each from that Box's bottom upward (`bottom: 0`, `left: 0`,
  `right: 0`): the card lies over the heading and the section above the
  agents, directly above the first row. Four reasons, the first three from
  the engine's types:
  - a placed Box is "painted over those before it", and no more is
    promised: a card under its row would lie on the rows after it;
  - "the pointer on it is on its parent": a card over another agent keeps
    that agent from the pointer and from a press, a release after the whole
    row was made to open the transcript;
  - it is "clipped, pointer and paint, by the region its site is in": a
    card under the last row is cut where the pane ends;
  - an offset is a whole number of cells from the parent's edge, and a
    row's height is not known: a card cannot be hung under it.
  The other way the types offer, a card in the flow (`display: 'none'`
  under the words, shown by the hover), was not taken: every row under it
  would move down and up again as the pointer crosses the list.
- **The terminal** has no pointer over a row: no card, no scope.
- **Not seen in the app yet.** The kit draws the tree and takes it (its
  tests read the card and its scope from the tree as drawn). How the app
  draws it is to be looked at there: that the card shows over the section
  above, and how far the row's own light and the card's follow the pointer.
  `node scripts/pane-images.mjs --html <file>` shows it under the pointer
  (style rules that stand in for the hover groups) and draws one sample with
  a card shown.

## An agent keeps its colour (0.9.81)

The user's words: "do agent switch color when one is finished, please keep
same colors". pane.mjs coloured a row by its place
(`PALETTE[i % PALETTE.length]`, `robotSvg(c, i)`), so as an agent ended,
or its done row left after its minute, every row under it took the colour
and the robot of the row above.

- **A slot each.** An agent takes a slot as its first row appears: the
  lowest no agent still shown has (`freeSlot`), a running one or one in its
  minute after it ended (`slotNow`). A side session and the row of an Agent
  call not yet spawned take one too.
- **It stays the agent's.** The record keeps it; the done row is drawn from
  the record. The row of an Agent call hands its slot to the agent spawned
  for it. An agent given its next task while its done row shows keeps that
  row's slot. The store keeps it (`KEPT`), so a reload changes no colour;
  an agent kept by an older version takes the next free one.
- **The pane draws by it.** `slot` on a row: the colour is
  `PALETTE[slot % PALETTE.length]` and the robot `robotSvg(c, slot)`, for
  the tag, the bar, the figures, the output box's edge, the row's light and
  its card. A row without one goes by its place, as before (the preview's
  samples). With more agents at once than the palette has colours, a
  colour comes round again; the robots still differ.
- **The transcript pane** is in its agent's colour too (`slot` on what
  `agentTranscriptView` is given, kept after the row is gone); it was the
  section's pink for every agent.
- **The palette's values** are as they were.

## Review changes (0.9.81)

A review of the whole plugin, whose proposals the user approved in these
words: "do A, B and C but 10. dont use xhigh unless very hard task".
The scripts, skills and docs first, then the hooks module.

- **One record per agent run.** The hooks module records every finished
  task of a role agent (`config.mjs agent … --spent`), and the route skill
  told the session to record it by hand as well: 30 of 95 rows in a
  project's `agents/<project>.jsonl` were such copies, each counted as a
  resumed task. `config.mjs agent` without `--spent`, for an agent with a
  row under 10 minutes old, answers `already recorded: <role> <id> (a
  record of it is under 10 min old); nothing written`. A record with
  `--spent` is always written: a kept agent's next task can end within the
  minute, and the log has such pairs. The copies already in a file are
  left there and left out of every count (`paths.mjs agentRuns`: a row
  without `spent` within 10 minutes of one with it, for the same id): the
  five tasks, "fresh is cheaper", `/pacing agents` and `/pacing saved`.
  The route skill no longer asks for the record.
- **Nothing to set up.** The start hook creates `config.json` and
  `BRIEF.local.md` at the first session start (`hook.mjs` runs `config.mjs
  init` while one is missing, its answer dropped). The `first run:` line
  of the report and SKILL.md's rule about it are gone, and `init` no longer
  prints the short help. The short help says "Nothing to set up. The pane
  shows your budget; `/pacing setup` changes the models." SETUP.md asks
  first: Keep the defaults, Change the models, Change auto-compact; its
  last step, which told the user to pick tier 1 in the model menu, is
  gone (the plugin never suggests a switch).
- **One set of budget words, the pane's.** Within budget (the levels
  "ahead" and "on pace"), close to budget ("over"), far over the budget
  line ("throttle"), the week is nearly used ("stop"): `line.mjs
  LEVEL_WORDS`. The report's sheet and paragraph, the week in sum (where
  "ahead" and "on pace" are one share), the start line the user sees,
  SKILL.md's example and the guide say them. The level names stay in the
  config, the log, the `Weekly used … -> <level>` line the hooks module
  parses, and the lines the session routes by. In the same pass the
  paragraph's "so undefined", where Fable on tier 1 set the level to
  "over", got its words.
- **Five commands in the help.** `/pacing-pane`, `/pacing-status`,
  `/pacing-saved`, `/pacing-doctor`, `/pacing setup`; the rest work as
  before and are in the guide's table. `/pacing-usage` is another name
  for `/pacing-status`, unlisted. Removed: `/pacing version` (the
  doctor's first line has it), `/pacing log` (`budget.mjs log` stays as
  a script command) and the `reload on|off` setting (`autoReload` is a
  retired key: an older config.json loads without a word).
- **A quiet start line.** With a fresh reading within budget, a model to
  recommend, nothing out, held or carried over for an hour, no handover
  and no other session, the user sees "Pacing: within budget." and the
  session is handed "Pacing: within budget. Recommended model: <model
  effort>. Do not tell the user to switch model or effort: …". Anything
  else is said in full, as before. The delegation rules follow either way.
- **Effort follows the room.** While the week's trend leaves 20 points or
  more unused (`ROUTINE_ROOM`), routine work keeps its tier's model and
  runs at high effort where the tier's own is lower (`pace`:
  `routineTier`, `routineUp`): Opus 5.5 high in place of Opus 5.5 medium
  on the default ladder, never tier 1's model on another ladder. The
  sheet, the routing rows, `route:`, `do:` and the rows the hooks module
  holds role agents to (`roleRouting`) say the same.
- **xhigh only for a very hard task.** The upward line named the tier 1
  model one effort step up, two where allowance went unused: with tier 1
  at high, xhigh for every design and review. It names high now, never
  under the effort it starts from, and ends "xhigh only for a very hard
  task with a clear deliverable (an Opus 5.5 xhigh subagent), never as
  the routine step up"; with tier 1 at high and nothing above the
  session, that is the whole line. The route skill says it in one
  sentence. An implementer call that itself names xhigh on the routing's
  model for a specified change is left as it is by the enforcement.
- **What a Fable implementer costs.** About 1.8 times an Opus 5.5 high
  one ($7.11 against $3.91 a run in the logged runs), not "about four
  times" as 0.9.77 took it. `WEEK_FREE`, the room the week itself needs
  before a specified change goes to Fable, is 10 points (it was 20).

In the hooks module (readings.mjs, pane.mjs):

- **The toast that a role agent was moved to the routing's model** comes
  only while the pane is hidden; the session's hidden line as before.
- **Agent colours** without amber and pink: teal (#0d9488) and indigo
  (#6366f1) in their place.
- **The small box under an agent's row** ("265 tests passed") is gone, the
  user's words: "these bubbles", "it only shows nothing to see info". The
  hover card and the transcript pane say what an agent is doing.
- **Two toasts dropped:** the one every 5 minutes while an agent runs, and
  the one after a pause ("its cache has lapsed"), which came once the turn
  that pays was under way.
- **One budget vocabulary in toasts**, the pane's. The toast that the
  week is nearly used gives one step: "Wrap up." or "Past 100% it is
  charged to extra usage."
- **`/pacing-usage` is `/pacing-status`**, which ends with the usage bars
  of `budget.mjs last`; `/pacing-usage` is left out of the listings.
- **The new-version notice is always the row above the prompt**; the
  toast in its place went with the `reload` setting.
- **A session on another model is told when Fable has free room**, once a
  day at most and not with `/pacing switch off`: "💡 Fable has room this
  week: a switch to Fable 5.2 high for this session uses it."

## The hover card shows the task, not the housekeeping (0.9.82)

The user's words, after using the card: "agent tooltip dont need all the
info about files added and other non important stuff in the beginning.
show everything after that." The card had the brief's opening, folded to
one line and cut at 800 characters, and a session's brief opens with
rules and plumbing: the task itself came after the cut.

- **What is kept.** `cardTextOf(prompt)` in readings.mjs, pure, run once
  as the brief comes (the Agent call, its spawn, a SendMessage
  follow-up): the record's `brief` and the store hold the cleaned text,
  `CARD_MAX` (1600 characters) at most, "…" past it.
- **The housekeeping** is one list of patterns, `HOUSEKEEPING`, each read
  against a sentence without the emphasis or quote it opens with; a
  sentence that matches is left out wherever it stands, and a line with
  nothing left goes with it. Today: the orientation sentence
  ("<Project> plugin, repo <path> (plugin <path>), released …"), the
  parts instruction (anything naming `config.mjs" part` or "This brief
  has N parts"), "Never commit…", "Do not commit…", "Commit nothing",
  "No version bump", "Read-only…", "Plain run…", "Read …BRIEF.md first…",
  "Your files only:…", "Files:…", "Another implementer works at the same
  time…" and "Report … under N words…". A new kind is a new line in that
  list. A brief of nothing else is shown whole: a card is never empty of
  a brief that was given.
- **A list of files.** A "Your files only:" or "Files:" line takes the
  bullets and indented lines right under it along (`CARD_FILES`), up to
  the next numbered part, heading or blank line.
- **No marks of emphasis or code.** `**x**` and `*x*` are x and a
  backtick goes (`cardPlain`); a glob's star and "2 * 3" stay.
- **Paths** are cut to the file's name, a `:line` after it kept
  (`X:\pacing\pacing\hooks\readings.mjs:1405` is `readings.mjs:1405`):
  one from a drive, `~` or a dot whatever it ends in; any other only
  when it ends in a file's extension, so "and/or", a link and
  `/pacing-status` stay as written.
- **Lines.** A numbered part, a bullet or a heading opens a line, a blank
  line ends one, and any other line goes on with the one before it (a
  brief wrapped by hand reads as written). `fullOf` hands the text on
  with its line breaks, and the card draws a Text to a line.
- **The card's room.** The card grows upward from just above the list
  (`bottom: 0`) and is cut where the pane ends. The types give a Box no
  greatest height (`height`, `minHeight` and `overflow` only), and a
  Text `maxLines`. So the brief has `CARD_ROWS` (24) rows at most
  (`cardLines` in pane.mjs): each line's Text has a `maxLines` of its
  own, the rows it needs at `CARD_COLS` (52) letters a row, and their
  sum never passes `CARD_ROWS` whatever the pane's width; the line the
  rows end in says "…". Measured in the preview page (a 368 px pane,
  three meters above the agents): 560 px from the pane's top to the
  list; a card of 1600 characters in twelve parts was 655 px without the
  rows. With them a long paragraph, fourteen parts and sixty bullets are
  each 460 px.
- **Not seen in the app yet.** The app's own caption size and row height
  decide how tall 24 rows are there, and a pane scrolled so that the
  list is near its top cuts any card. `node scripts/pane-images.mjs
  --html <file>` draws the sample card from a brief with the
  housekeeping (`BRIEF_SAMPLE`), with `maxLines` as a line clamp.
- **Tests.** tests/card.test.mjs (the cleaning with a session's brief
  and a follow-up, each pattern, paths, lines, the cap, `cardLines`);
  the kit's tests check the card as drawn and that the store keeps the
  cleaned text.

## Fable free from the week's first day (0.9.82)

`premRoomOf` gave 'free' at absolute distances under the line: 20 points
(`PREM_FREE`), 15 once there (`PREM_FREE_KEEP`), 10 with an unused trend
(`PREM_FREE_TREND`). Right after the weekly reset the line itself is
about 14 %, so no meter could be 20 points under it, and its trend is
still too short to help: Fable was held at 'judgment' or 'hard' for about
two days of every week, unused.

- **Scaled to the line** (the user's choice). Until the line reaches
  `FULL_LINE` = 40, each threshold is `line / FULL_LINE` of itself, so
  the meter is 'free' while it keeps the same share under its line: half
  of it by the figure, three eighths once there, a quarter with an unused
  trend. On a line of 13.3 that is 6.7, 5 and 3.3 points under; on 26.7,
  13.3, 10 and 6.7; from 40 on, 20, 15 and 10 as before, to the bit.
- **The week's own room for medium work** (`premMediumOf`, `WEEK_FREE`
  = 10) scales the same way against the week's line: a quarter of it
  under, 3.3 points on the first day.
- **One line.** Both meters are paced on the same budget line, so `pace`
  hands `budget` to both functions as `line`. With no line figure, 0 or
  less, the thresholds stand as they are: a missing line must not make
  everything free.
- **What follows from it.** 'free' is also what moves the default for new
  sessions onto Fable (`premNextOf`, with the week "ahead"), so that can
  now come in the first days too. `NEXT_KEEP` and the levels' own 5
  points (`paced`) are not scaled.
- **What a Fable implementer costs.** About 2 to 2.7 times an Opus 5.5
  high one in the logged runs, not the 1.8 times 0.9.81 took it for.
  `WEEK_FREE` stays 10, the user's word.
- **Tests.** tests/line.test.mjs: the first day with Fable barely used,
  the same share at each line under 40, every case from 40 on and with no
  line figure against the answers without one, and `pace` two hours into
  the week.

## A nudge when the session does an agent's work itself (0.9.83)

A long-lived session on Opus 5.5 high (a large context, compacted often)
wrote and edited scripts itself all day: 4 Writes, 6 Edits and 39 shell
commands, with no subagent since the morning, although the routing sends
a specified change of several files or more than a few minutes to
`pacing:implementer`, bulky reading to `pacing:reader` and runs to
`pacing:verifier`. The hold of 0.9.79 acts only once the session starts
an agent; a session that starts none was told nothing. First the edits
were counted; then, before the release, the output the session reads and
its long runs as well.

- **What is counted.** Three things the main thread does itself, in the
  `tool.call` hook that watches every call, once the call is answered
  (`workNote`). A subagent's call carries `agentId` and is not counted,
  nor is a call that was refused.
- **Edits.** The `Write`, `Edit` and `NotebookEdit` calls
  (`EDIT_TOOLS`) that ran (not failed), on every file but Claude's own,
  told by the path alone (`workFile`: slashes either way, any case): not
  one with a `.claude` folder in it (memory, pacing's notes, a project's
  settings), nor the app's data (a `Claude-Data` folder,
  AppData/Roaming/Claude). Everything else counts, wherever it lies. The
  first rule was "inside the session's directory" (`$.session.root()`);
  replayed on two real sessions it never fired, since both were started
  in one folder and edit a sibling of it, likely an added directory, and
  the hooks API lists no added directories. A temp folder counts too:
  one of those sessions wrote its probe scripts in its scratchpad (24
  edits), work an implementer could do. `NUDGE_FILES` (3) files or
  `NUDGE_EDITS` (5) edits in the turn.
- **Bulky output.** The length of each result's text as the model reads
  it: `text` on what `next(e)` resolves to, which the engine sets
  whatever the tool, so a string's length and nothing stringified. Read,
  Bash, PowerShell, Grep, Glob, WebFetch, an MCP tool, a failed call's
  error text. One result over `NUDGE_OUT` (20 000) characters, or the
  turn's results over `NUDGE_TURN_OUT` (50 000) in all. Not counted
  (`NOT_READING`): what is no reading to hand over, an agent's or a
  workflow's report, a skill's text, a tool search; and the module's own
  reads of the usage and the sessions, which pass the same hook.
- **A long run.** A `Bash` or `PowerShell` call (`SHELL_TOOLS`) without
  `run_in_background` that took over `NUDGE_RUN` (60 seconds), timed
  around `next(e)` with `$.clock.now()`; the longest of the turn is
  named, in whole minutes. `next(e)` at `tool.call` holds the permission
  prompt as well as the tool, so a call the person was asked about counts
  the wait for the answer too. The run alone could be timed at
  `tool.run`, but engines before 2.1.330 do not have that event and a
  module that hooks it does not load there (tried on 2.1.325: "tool.run"
  is not an event), so it is not used.
- **A turn.** The count starts over at every prompt that starts a turn
  (`prompt.submit`; a notification's prompt too, a slash command not).
- **The line.** The call that reaches a count gets one line after its
  result (the result's `context`, which the user never sees), built by
  `workNudge` from what the count has reached (`nudgeBy`): what the
  session did, a clause each in the order reading, runs, edits, then
  where each of those goes, on the model and effort of the routing's row
  for it (`reader`, `verifier`, `specified`); only what applies is
  named. For edits alone: "Pacing (automatic note, not from the user):
  this turn the session itself made 4 edits. A specified change of
  several files or more than a few minutes goes to pacing:implementer on
  Fable 5.2 high, so it runs beside the session at less cost. Unless it
  needs the user's input on the way, hand that work over." For all
  three: "… this turn the session itself read 74k characters of output,
  ran a 3-minute command and made 4 edits. Bulky reading (files, logs,
  searches) goes to pacing:reader on Haiku 5.5 medium, a run over a
  minute (tests, probes, builds) to pacing:verifier on Haiku 5.5 medium
  and a specified change of several files or more than a few minutes to
  pacing:implementer on Fable 5.2 high, so they run beside the session
  at less cost. …" The call itself is never refused or changed, and
  there is no toast.
- **How often.** Once a turn, and not again within `NUDGE_GAP` (30
  minutes) in the session: the time it was last said is kept in the
  copy's memory and in the store under the session's id
  (`nudge:<id>`, dropped with the session's other keys when it ends), so
  a reload does not say it again.
- **Not said.** Where the hold moves nothing: with no routing
  `ROUTING_FRESH` young, at "stop" (wrap up, nothing is handed over),
  and with `/pacing enforce off`. The count goes on meanwhile, and the
  session's next call gets the line once those hold, naming all the turn
  has reached by then. A failure in the check leaves the call's result
  as it was.
- **What it costs.** A call below the counts is an addition, a look at
  its path or at its text's length, and for a foreground shell call the
  clock before and after; the engine is asked nothing else. From the
  call that reaches a count: the clock and the setting (config.json as
  kept for `CONFIG_FRESH`), and the store only when the line is due. No
  file is read for it.
- **Tests.** The kit's tests. Edits: the third file and once a turn,
  five edits of one file, a sibling folder's file and a scratchpad
  script counted, what is not counted, a prompt starting the count over,
  the 30 minutes in memory and in the store, and no line with the
  setting off, no reading, an old routing or "stop". Output: one result
  of 20 001 characters and not of 20 000, each kind of tool, a failed
  call, 50 001 in the turn and not 50 000, and what is not counted (a
  subagent's results, a refused call, an agent's report, a skill, a tool
  search, the module's own reads). Runs: 60 001 ms and not 60 000, a
  background run, a subagent's run, another tool that took as long.
  Several: one call that reaches two counts, and all three once the 30
  minutes have passed; the wording of each (`workNudge`, `nudgeBy`).

## The hover card lists the agent's steps (0.9.83)

The user's word: "agent tooltip should not have current text but should
for example show this", with a picture of the desktop app's own list of
an agent's steps: one row per step, the oldest at the top, the one under
way last ("Read readings.test.ts (3112–3231)", "Editing readings.mjs").
The card showed the agent's brief, cleaned (0.9.82). Now it shows what
the agent has done.

- **A step.** `stepLabel(e, under)` in readings.mjs, pure: a short label
  from a tool call's input alone, nothing read or asked for it. A shell
  call (Bash, PowerShell): its `description`, else the start of its
  command. Read: "Read <file name> (<first>–<last line>)" where the call
  has an offset and a limit ("(1–50)" with a limit alone, "(from 1812)"
  with an offset alone), else "Read <file name>". Edit and NotebookEdit:
  "Edited <file name>"; Write: "Wrote <file name>"; while it is the
  latest call (`under`) "Editing" and "Writing". Grep: "Searched for
  <pattern>". Glob: "Listed <pattern>". WebFetch: the link's host;
  WebSearch: the query. Agent: its description; SendMessage: its summary.
  Anything else, and a call without that input, says `stepOf`'s word
  ("planning", "a tool"). A file is named without its folders, a label is
  one line, `STEP_MAX` (80) characters at most.
- **No part report.** A shell call that runs pacing's
  `config.mjs part <done> <total>` (see the parts an agent says) is no
  step: with no description, or one that says the part and no more
  ("Report part 1 of 3"), its label is the rest of the command it is
  joined to ("npm test"), and none where it stands alone, so the list
  stays as it was and the card never shows it. A description that says
  more is the step as written.
- **The list.** `stepsWith(steps, label)`: the list after one more call,
  the last `STEPS_KEPT` (12), the oldest dropped; the same label twice
  running is one step (three edits of one file are "Edited readings.mjs"
  once). Built in the general `tool.call` hook where a known agent's
  call already sets its step and its parts: `steps` on the agent's
  record, and `stepNow`, the latest call's label under way. The main
  session's own calls, and those of an agent the module does not know (an
  agent's own subagent), add nothing. A draw is asked for when the list
  or the label under way changed.
- **Memory only.** The list is not among what the store keeps (`KEPT`),
  so nothing of it is written anywhere, and a reload starts it again (the
  card then says the description and the kept step's word until the next
  call). A kept agent sent its next task by SendMessage has a new record
  at its spawn, so a new list; one sent a task while it runs keeps its
  list and takes the new description.
- **What the pane gets.** `fullOf` gives a row's `full` as `task`,
  `steps` (oldest first, the last one as `stepNow`) and `step`. A run
  that ended has every step as done ("Edited", not "Editing") and no
  `step`.
- **The card** (pane.mjs): the description bold as before, then a
  caption Text to a step, `maxLines` 1 each, those done in `CARD_DIM`,
  the last one in the agent's colour after "▸ " where the row has a step
  under way; a done row's are all dim. With no step yet: the description
  and "▸ <the step's word>" as before. Twelve rows of one line and the
  description: the card needs no row budget any more.
- **Gone.** The brief is shown nowhere else, so what kept and cleaned it
  went: `cardTextOf`, `HOUSEKEEPING`, `CARD_MAX` and their helpers in
  readings.mjs, `brief` on an agent's record and in the store,
  `nextBrief`; `cardLines`, `CARD_ROWS` and `CARD_COLS` in pane.mjs;
  tests/card.test.mjs. A SendMessage's summary is still the row's and the
  card's description.
- **Tests.** The kit's tests: a label for each kind of tool, a part
  report left out, twelve
  kept with the oldest dropped, a repeat said once, the card as drawn
  (the steps in order, the last in the agent's colour, a done row all
  dim, no brief), and in a session: the session's own calls add nothing,
  the store keeps no step, a resumed agent starts a new list.
  scripts/pane-images.mjs draws its sample card with a list of steps
  (`STEPS_SAMPLE`).

## The reload row stays in every session until it reloads (0.9.84)

The user's word: "if you need to run reload plugin in every session when
new version is installed it should keep the toast about reload in other
sessions when running reload in one session and not close others." This
undoes 0.9.31.

- **Why the earlier rule went.** `/reload-plugins` loads the new version
  only in the session it is typed in. Dropping the row in the others
  left them on the old code with nothing to say so.
- **Now.** Each session keeps its row until it runs the new version
  itself (its own `/reload-plugins`, or a new session), or until
  **Not now** is pressed there (for that version only). The look every
  5 minutes raises the row in an idle session too, so a session left in
  the background shows it when the person comes back.
- **Gone.** `noteLoaded`, `reloadedElsewhere` and `RELOADED`: no copy
  writes `version:<id>` or `reloadedTo` any more. `pruneKeys`, once a
  day at a load, deletes every `version:` key and `reloadedTo` that
  earlier versions left (a session still on one may write them again
  until it reloads); `session.end` still deletes the session's own
  `version:` key.
- **Tests.** The kit's: a reload in another session leaves the row at
  every look, and Not now still hides it; the session's own reload (a
  copy loaded as the new version) has no row and writes nothing; the
  daily pass deletes the old keys and leaves the others.

## New sessions on Fable only while it takes specified changes (0.9.84)

The user's word: "it contradicts itself". With Fable's meter on pace the
routing sent a specified change to Opus 5.5 high, yet said "next session:
Fable 5.2 high (room in Fable 5.2's meter)": new sessions, once on Fable,
left only by the meter's figures (over its line, or the week far over),
and moved onto it at 'free' room even while the week lacked the room for
specified changes to go there.

- **On and off with premMedium.** A whole session on Fable costs more
  than a Fable implementer, so `premNextOf` takes `premMedium` (Fable
  takes specified changes: 'free' room in its meter and the week 10
  points under its line or set to leave allowance unused) in place of
  `premRoom === 'free'` on both sides: moving on needs it (with the week
  "ahead", the 5-hour window under 85 % and not the day of another
  move), and a default already on Fable leaves at once without it, on
  the day of the move too. 'free' keeps its band (`wasFree`, down to 15
  points under) and its early-week scaling, so the default does not come
  and go around one figure; a move back on waits for the next day.
- **A trend too.** The room is null while the meter's own level is
  "throttle" or "over", a level its trend can raise; the routing then
  sends Fable nothing, so new sessions now leave it there as well, which
  0.9.77 did not do ("never by a trend").
- **Tests.** tests/line.test.mjs: without premMedium no move on, and a
  default on Fable is off at once, on the day of the move too; with it,
  kept. tests/budget.test.mjs: Fable 40 points under with the week 9
  under says "next session: Opus 5.5 high", 20 under says Fable; the
  automatic reading's sequence keeps Fable through its band and leaves
  at 8 points under; a trend-raised "throttle" leaves at once.

## The hover card reads like the app's agent view (0.9.84)

The user's word, with a picture of the app's own view of an agent:
"agent tooltip should show this". The card listed a label for each call
(0.9.83); it now tells the agent's work as that view does, oldest first:

    Ran a command, read readings.mjs
    Now the tests.
    Ran 6 commands, 1 failed  +56 −67
    Now docs edits.
    Ran 2 commands
    Now run both checks.
    Running node tests and kit tests

- **What the agent said.** Each of its steps' visible text, the
  `turn.step` response's `answer` for its `agentId` (the hook already
  forwarded the stream; it now reads the answer it returns): the first
  line with words, markdown marks left out (`saidOf`), in `CARD_TEXT`.
  Nothing is read for the card: no `$.session.messages`, so no refresh
  to throttle and nothing on a terminal, which draws no card.
- **Runs of calls.** The calls between two messages are one row
  (`feedCall`, `callsWith`, `callsText`), each kind in the order it
  first came: "ran a command" / "ran N commands", "read <file>" / "read
  N files", "edited <file>" / "edited N files", "searched for <pattern>"
  / "searched for N patterns", "fetched <host>" / "fetched N pages",
  "used <tool>" / "used N tools"; the first word capitalised, then ", N
  failed" (a result with `isError` or `deny`). Beside it, in
  `CARD_ADD` and `CARD_DEL`, the lines its edits added and took out:
  an Edit's new_string and old_string, a Write's content as added; a
  failed edit counts none. In `CARD_DIM`; the words give way to the
  figures at a narrow width (a row Box, the words' Box `flexShrink` 1).
- **The call under way.** From the tool.call hook until its result
  comes back, in the agent's colour, last (`underText`): a shell call's
  description itself, a common leading verb in its -ing form (`ingOf`:
  "Run the tests" is "Running the tests"; any other word as it is), else
  "Running <command>"; "Reading <file>", "Editing <file>",
  "Writing <file>", "Searching for <pattern>", "Fetching <host>",
  "Using <tool>". A run that ended has none.
- **Kept.** `CARD_ROWS` (10) rows, newest last, in the agent's record in
  memory (`feed`, `under`), not in the store; a resumed agent starts a
  new list. A part report alone is no call. `stepLabel`, `stepsWith` and
  `STEPS_KEPT` went; `fullOf` gives `{ task, rows }`.
- **Tests.** The kit's: the words of a call under way and of a run
  (grouping, counts, failures, lines), the first line of a message, the
  rows kept, the card as drawn (colours, the figures' row, one line each,
  no card on the terminal), and in a session: the session's own calls
  and steps add nothing, a held call shows under way and then joins its
  run, no messages are read, the store keeps none of it.
  scripts/pane-images.mjs draws the picture's card (`CARD_SAMPLE`).

## The pane on returning to a session (0.9.85)

The user's words: "pane loaded several times ... happened when i entered
the session when being away for a while"; "another session did not open
the pane at all and was gone", entering a session whose process had
stopped; and later "it did however now open pane when revisiting
session, but not when i came back to app".

- **One draw for a burst.** `redraw($)` asks for one
  `$.ui.invalidate('ui.render')` `REDRAW_AFTER` (200 ms) later, unless
  one is already due: a reading, the context, a surface attaching and the
  stale timer, all at once on a return, are one repaint. `redraw($, true)`
  draws at once, for the band's and the pane's presses only. A timer that
  never fired (an engine without timers) is not waited on past 1 s.
- **A pane coming back.** Every `ui.close` started the pane's first-draw
  refresh over, so each return took the context and a reading and redrew
  for each. `paneBack(now, drawnAt, stale)`: a first draw within
  `PANE_BACK` (10 minutes) of the pane's last draw draws what is held
  ('held'), and takes figures anew only where the held reading is stale
  (`staleIn` 0: 'stale'); later, as before ('open').
- **A pane that waits, asked for again.** `openPane` sets `paneDue` with
  no surface listed, a view too narrow, or (new) an open answering
  no-surface. Where the app attached its view before the module was
  loaded no `session.attach` comes, so it waited for the next prompt.
  `retryPane`: from a session's start or a reload, every
  `PANE_RETRY_EVERY` (3 s) for `PANE_RETRY_FOR` (2 minutes), until it is
  placed or the person closed it.
- **A pane the app dropped.** The engine raises nothing when the app
  comes back to the foreground: the types have no focus, visibility or
  resume event (`ui.focus` is a pane's focus ring), and a view that
  stayed attached raises no `session.attach`. So `reopenPane` runs at
  each `session.attach` and every `PANE_WATCH_EVERY` (10 s,
  `watchPane`): one `$.ui.panes()` call; only a pacing pane gone from
  the list is opened again. One still listed, shown or not, placed or not
  (the side panel hidden, a view too narrow), is left: never against the
  person. The look stops while no surface is attached (`st.noView`, from
  the open's and the attach's and detach's ask of the surfaces) and starts
  again with one that attaches. `PANE_CLOSED` (the person's close) holds
  everywhere: `openPane` asks it first.
- **An old key.** `pruneKeys` also deletes `panelClosed`, the closed
  mark under the name earlier versions gave it.
- **Tests.** The kit's: a burst of three redraws is one invalidate
  `REDRAW_AFTER` later; `paneBack`'s three answers; a view detaching and
  attaching and the pane drawn again take no reading and no context and
  draw at most twice; a waiting pane opened by the timer with no attach,
  tried for `PANE_RETRY_FOR` at most, never after the person's close; a
  dropped pane opened at the next look and at an attach, a listed one
  (hidden, undrawn) left, none after the person's close, no look while
  no surface is attached. The load test that waited 50 ms for the
  reading's redraw now advances a mock clock by `REDRAW_AFTER`. The kit
  raises no `ui.close`, so the return after a close is tested through
  `paneBack`.

## The My Uploads copy stays quiet (0.9.86)

Each publish to the organization library also puts a "My Uploads" copy of
pacing on the user's claude.ai shelf, switched on. The desktop app syncs
it and loads it beside the organization library copy, so two copies ran
in one session: two of every hook, toast, status line and start line. The
user removed it by hand after every publish; there is no fix upstream
(anthropics/claude-code#95157). The user's word: "Yes, build it".

- **Which copy this is.** `hooks/copy.mjs`, with no I/O of its own:
  `quietCopy(root, io)` reads `manifest.json` beside the copy's folder
  (the app keeps each synced plugin in `rpm/<org>/<account>/<plugin id>/`
  and names each there: `marketplaceKind` `org_library` is the
  organization library copy, anything else is not). A copy whose entry is
  not the organization's, or whose entry in the app's own list
  (`plugin-list/<org uuid>/<account uuid>/plugins.json`, `id`
  `pacing@My Uploads`) comes from My Uploads, is quiet while the manifest
  names an organization library copy of the same name that the list has
  `enabled`; where no list can be read, the manifest alone decides.
  Everything else runs as before: one copy, a `--plugin-dir` copy (no
  manifest beside it, or one that does not name it), the organization
  copy itself (one read), a file that cannot be read.
- **No plugin list in the engine.** `$.plugin` is a name and a folder;
  `provenance` is only on `plugin.register`, which a module hears for
  the plugins loading after it, not for itself. So the app's files are
  read.
- **The hooks module.** `quietNow($)`, at the top of every hook in
  `register`, asks once per load (the first hook's promise is kept) and
  logs the reason once to the debug log (`$.ui.log`, `to: 'debug'`). A
  quiet copy passes every event straight to `next(e)`: no command is
  registered, no reading taken, no line, pane, toast or answer to
  `/pacing-status`.
- **The command hooks.** `hook.mjs` (SessionStart and SessionEnd) asks
  the same of its own plugin folder (three up from the script) before
  anything else, and exits with nothing printed and nothing written: no
  start line, no session mark, no `config.mjs init`.
- **Tests.** `tests/copy.test.mjs` on a fake profile folder: the
  organization copy alone; both copies (the uploads one quiet, the
  organization one not); the uploads copy alone; a `--plugin-dir` copy;
  manifests that cannot be read; the organization copy off in the app's
  list, or not in it; no list; the list's provenance; and `hook.mjs` run
  from each copy. The kit's: a My Uploads copy registers no command,
  takes no reading, sets no line, shows no toast, answers no command and
  logs one debug line; the organization copy on the same files works as
  before.

## Review fixes (0.9.87)

A review of 0.9.86 found places where two parts of the plugin said or
did different things, and some dead weight.

- **The route line names the implementer the routing holds.** With
  Fable's room for specified changes (`upMedium`), `budget.mjs last
  --brief` said `medium -> Opus 5.5 high (pacing:implementer)` and then
  `do: ... pacing:implementer on Fable 5.2 high`: `routeParts` ignored
  `upMedium`. It now says `medium -> Fable 5.2 high (pacing:implementer)`,
  and the upward part `judgment with a clear deliverable -> Fable 5.2
  high subagent`.
- **Routine work is not raised while specified changes go to Fable.**
  Routine work at high effort ("20 points or more unused") is Opus 5.5
  high on the default ladder, and `enforcedOf` lets an implementer
  through on the routine row when it names that effort: an implementer on
  Opus 5.5 high passed exactly when specified changes belonged on Fable.
  `line.mjs pace` now leaves routine work at its tier's effort while
  `premMedium` holds and the 5-hour window is under `FIVE_HOLD` (the
  routing's own `upMedium`, less the session-on-Fable case, which pace
  does not know). The rows, do:, the route line and the hold agree, and
  `enforcedOf` is unchanged.
- **Fable's specified changes have a band.** `premMediumOf` counted
  `unused`, the week's projection, with no band: one point on the meter
  moved the projection from 88 to 90.5 %, `unused` went null and new
  sessions came off Fable and back. Once a logged reading had it (the
  log's new `premiumMedium`, beside `premiumFree`), it stays while the
  week is `WEEK_FREE_KEEP` (7) points under its line or its trend still
  leaves `UNUSED_KEEP` (5) unused. The meter's side keeps premRoom's band:
  when Fable's own meter catches up with its line the move off stands (10
  Dec, replayed: on 14:30 at Fable 0 against a line of 6.7, off 15:37 at
  4, back 00:40 on the next day's line of 20: right as it is, one move
  off and one on in a day, decided in the review). The docs said "once a day at
  most" for both directions; they now say onto Fable once a day, off it
  when the figures say so.
- **A floor under the early-week thresholds.** On the first day of a week
  that resets at noon the line is 6.7, and 20, 15 and 10 points scaled to
  3.3, 2.5 and 1.7 on meters that move in whole points. Every scaled
  threshold is now `SCALE_FLOOR` (3) points at least. The "next day" leg
  of `premNextOf` stays: it is reached early in the week, where 'free'
  asks less than `NEXT_KEEP` points.
- **One level in every word.** A projection past 100 % raised the weekly
  level, so the toast and the start line said "far over the budget line"
  while the pane said "Within budget"; the raised level routed nothing.
  The weekly meter's level is now its own distance from its line (or
  "stop") everywhere, and the trend is a figure beside it. The per-model
  meter keeps its trend floor (`floorOf`): it holds Fable on a Fable-top
  ladder and takes its room away, protection rather than noise (decided
  in the review). Its words now agree too: where its level is above what
  its bar shows, the pane says so under Fable's bar, in the toast's words
  ("Fable is far over the budget line by its trend: it runs past 100%
  before the reset.").
- **The edit nudge is for a big change in a large session.** The user:
  "should nudge not nudge to implementer when low calls then?" The edit
  leg now needs 6 files or 15 edits in one turn (`NUDGE_FILES`,
  `NUDGE_EDITS`) and the session's context over `NUDGE_CONTEXT` (150k
  tokens, the figure the module holds from `session.measure`; none known,
  no edit line). Its sentence says "a change this size runs beside the
  session and keeps its context small"; reading and runs keep "at less
  cost".
- **The morning start line.** A reading from before midnight was
  "stale", and the session was told to run the pacing skill with `usage`
  before its first big task (two calls, about 2.6k tokens), though the
  hooks module takes a reading at its load. Where the module runs
  (`moduleRuns`), a stale reading now gives one short line ("Pacing: the
  last reading is from before midnight; a new one comes by itself.") and
  the hidden context says the module takes the reading: take none.
- **The pane's look stops at a close.** The 10-second look for a pane the
  app dropped kept asking `$.ui.panes()` after the person closed the
  pane. It stops at the close (and at its first look after a close in an
  earlier session), and `/pacing-pane` starts it again.
- **Dead code.** `compactAskOf` (readings.mjs) and the ring, gauge and
  power-level dials (`ringSvg`, `gaugeSvg`, `levelSvg` in pane.mjs) were
  reached by tests alone; `DIALS` keeps the reactor.
- **Stale words.** models.mjs named `editNote` (now `workNote`); line.mjs
  said a cache read costs a tenth of an input token (the price table:
  0.05 on Opus 5.5 and Sonnet 5.5, 0.025 on Fable 5.2, 0.1 on Haiku 5.5);
  `last` printed "carried over" for a per-model figure the reading itself
  had read; the plugin's description sent routine work to Sonnet and Haiku
  (it goes to Opus 5.5 medium).
- **The store forgets sessions that are gone.** `pruneKeys` deleted only
  `version:` keys. Once a day it now also deletes the `switch:`,
  `agents:`, `tasks:`, `room:` and `nudge:` keys of any other session
  whose keys all carry times older than `PRUNE_AFTER` (3 days; `keyTime`).
  The engine lists no sessions to a module, so the times are what it has:
  `switch:` now keeps its `at`, and one kept before has the prune's time
  put on it.

## The quiet copy is withdrawn (0.9.88)

The rule of 0.9.86 silenced pacing altogether. In a session with both
copies loaded ("Reloaded: 12 plugins"), pacing did nothing: no commands
(`/pacing-pane` unknown, no `pacing-*` in `availableCommandNames`), no
notes, no status line.

- **The app runs one pacing per name.** In 114 session starts since 20
  November, pacing's SessionStart hook never ran twice: the engine loads
  one hooks module and one set of command hooks per plugin name, and it
  may pick the My Uploads copy. 0.9.86 then made that one quiet, and no
  other copy ran in its place.
- **No copy is quiet.** Each publish leaves a My Uploads copy of the same
  version, so running it is harmless: it is the same pacing. It need not
  be removed.
- **Removed.** `hooks/copy.mjs`, `quietNow` and its line at the top of
  every hook in readings.mjs (each hook's body is as in 0.9.85, with the
  0.9.87 changes kept), the early exit in `hook.mjs`, `tests/copy.test.mjs`
  and the kit's two tests of the quiet copy. GUIDE.md and the plugin's
  README say the one fact instead.

## Headline, split and a rule for live suites (0.9.89)

A review found the headline arguing with the room note: the status line
said "Budget: 1h 40m left" while the same reading said about a fifth of
the week would go unused at the reset, and the allowance does not carry
over. A figure that reads as a limit was the wrong message then.

- **Today's figure, and no limit while there is room.** The time is
  today's: `Budget: 1h 40m left today`, past the line `Budget: 40m over
  today`. While the reading's `unused` is set (the week's trend leaves
  some of it unused at the reset), it does not read as a limit: `Budget:
  1h 40m today, room in the week`, past the line `Budget: 40m over today,
  room in the week` (`~` before an estimate as before). The tokens and
  points forms are unchanged. `/pacing-status`:
  `Budget: 1h 40m today (850K tokens, at $3.40 an hour), room in the
  week`. The pane says the same under its figure: "left to use today;
  room in the week", "over today's budget; room in the week".
- **No figure of what goes unused.** The user's word of 0.9.64 stands:
  neither the line, the pane nor `/pacing-status` says how much goes
  unused; "room in the week" is all.
- **Where the line has no room.** The clause is the first to give way:
  past the line's room (`LINE_MAX`, `LINE_MAX_NARROW`), or where it would
  cost `sub` or the agents' part a word; "today" stays. In the desktop
  footer's cut while a turn runs (`HEAD_MAX`) it is the tail the cut
  takes. `unused` comes from the session's own reading: line.json does not
  carry it, and a shared reading taken in keeps it.
- **readings.mjs split.** At 4,100 lines it is now the wiring alone
  (`register`) and its parts sit in files beside it, each importing only
  those before it: `common.mjs` (icons, figures and times in words,
  budgetText, the level's toast, widths, redraw), `meters.mjs` (pacing's
  files, the toggles, the readings), `card.mjs` (an agent's hover card and
  progress), `switch.mjs` (model and effort, the switch offer and press),
  `agents.mjs` (agents and side sessions, the tick, the routing held, the
  record, background tasks), `compact.mjs` (the offer to compact, the
  context, auto-compact, the compaction presses), `panes.mjs` (paneModel,
  opening and watching the pane, an agent's transcript), `nudge.mjs`,
  `status.mjs` (the status line, its long form, the shared reading) and
  `commands.mjs` (/pacing-status). A cycle would let a file read a
  constant another has not set yet (`COMPACT_WAIT_TEXT` reads `ICON` at
  load). readings.mjs re-exports every name it exported before, so the
  tests and scripts/pane-images.mjs import from it unchanged; readings.json
  still names the one module. Comments that only told a change's history
  (which version did what before) went where this log holds it.
- **A rule for live suites.** An implementer took 46 minutes, 24 of them
  in full runs of a suite against a live site, 85 to 160 seconds each,
  seven times or more, while a second agent drove the same site. The
  implementer now re-runs only the failing tests or the failing part of a
  suite while fixing, and the full suite once at the end; a suite against
  a live site or service runs in full no more than needed
  (agents/implementer.md). The route skill and BRIEF.md's rules for every
  subagent: never two agents driving the same live site, service or device
  at once.

## No toast to switch to Fable (0.9.90)

The user's words, after the toast "💡 Fable has room this week: a switch
to Fable 5.2 high for this session uses it.": "there was a toast about
switching to fable, though all those were gone". It was the one offer
left that asked for a switch onto Fable (0.9.81: said to a session on
another model while Fable, above the ladder, had free room, once a day).

- **Gone.** `switchOffer` (switch.mjs) answers nothing for a session below
  the model above the ladder while that model has room: no toast and no
  row. `roomDue`, `dayOf` and the day kept in the copy's memory went with
  it. Fable's room is used as before, without a switch: hard tasks go to
  Fable subagents, and new sessions start on it.
- **What stays.** The two toasts for a session that runs on Fable: Fable
  out until the reset, and Fable held 20 points or more over its line
  ("Pick Opus 5.5 high in the model menu: …"). The Switch row for less
  effort.
- **The `room:<id>` keys** that 0.9.81 to 0.9.89 kept in the store are
  deleted as `version:` keys are: at a session's end, and all of them once
  a day at a load, this session's own too (`pruneKeys`; `keyTime` reads no
  day any more).
- **Docs.** The 💡 row is out of GUIDE.md's table of toasts, and "The
  Switch row" says no toast and no row offers a switch to Fable. `ICON.room`
  is kept, with no toast that leads with it.

## Enforcement asks instead of rewriting in auto mode (0.9.90)

A role agent's call outside the routing was rewritten at `tool.call`
(`next({ ...e, model, effort })`, since 0.9.79). In auto mode the engine
refused the rewritten call, twice in one session: "The server-side auto
mode classifier gave no verdict for Agent: a hook changed this call's
input after auto mode reviewed it ... issue the Agent call once more with
exactly that input". The user saw a failed call, and the session had to
work out what to send.

- **Why.** In auto mode the classifier reviews the model's call before any
  hook hears it. A hook that changes the input afterwards leaves a call
  the review does not cover, so the engine runs neither. No hook can
  rewrite an Agent call there.
- **How a hook learns the mode.** No event carries it (`tool.call`,
  `prompt.submit` and `session.start` do not; `permission_mode` is on the
  classic events' input only, `permissionMode` on `agent.spawn`). The
  engine holds it as state:
  `$.state.get({ plugin: 'engine', key: 'mode' })` answers `{ value,
  version }`, the value as settings spell it (`default`, `acceptEdits`,
  `plan`, `auto`, `dontAsk`, `bypassPermissions`), `undefined` where
  the host serves none (types written by Claude Code 2.1.345; the 2.1.330
  types have no such value). `modeNow` (agents.mjs) reads it, only for a
  call that is outside the routing; `plugin validate` lists it as "state
  reads: engine.mode".
- **Asked for, not rewritten.** In `auto`, in a mode this version does not
  know and where the mode cannot be read, the hook answers `{ deny }` and
  nothing runs: "Pacing (automatic, not from the user): send this
  pacing:implementer call again with model "fable" and effort "high", the
  routing's model for a specified change (the call asked Opus 5.5 high);
  nothing else changes." (`enforcedAsk`). The model and effort are the
  values the Agent tool takes, so the session's next call carries them.
  In `default`, `acceptEdits`, `bypassPermissions`, `dontAsk` and `plan`
  (`REWRITE_MODES`) the rewrite stays as it was.
- **No loop.** The call sent as the refusal says is one `enforcedOf`
  leaves alone, for every role, model and effort (tests/enforce.test.mjs
  runs them all). The hook checks it too: where the corrected call would
  not pass, nothing is refused and the call goes as asked.
- **One toast.** The refusal shows none. "🔁 implementer moved to Fable
  5.2 high, as the routing says (asked: Opus 5.5 high)" comes once, as the
  corrected call of that role runs within five minutes (`ASK_FRESH`), under
  the rules it had: only where the call's own choice changed, the agents'
  toasts on, the pane not in view. That call gets no hidden line: the
  refusal has told the session. A call with no effort named is asked for
  too (in the other modes it is filled in), with no toast.
- **What it costs.** In auto mode the user still sees one refused call
  before the agent starts, with pacing's own line in place of the engine's.
  A session that names the routing's model and effort, as the route skill
  says, sees none.

## First run: quiet, fitted and welcomed (0.9.91)

A new user should keep pacing after the first day. The tools people keep
(ccusage, Claude-Code-Usage-Monitor) lead with one line and a number,
label their estimates, show the weekly limit and its reset, and stay
light and quiet. So a new install says less, fits itself, and says once
what it does. An install with a `config.json` from before sees no change.

- **One flag.** `first-run.json` in the data folder, written by
  config.mjs as it creates `config.json` where there was none (`fresh`,
  in `mutate`: show, json, init, or a setting on a folder without one),
  before the config itself and with the exclusive flag, so it is written
  once and whoever finds the config finds the flag. A config taken over
  from the standalone skill, or one that no longer parses, is no new
  install. It holds `at`, and what the install was given: `fitted`
  (`none` or `kept`) and `welcome` (`session`, `by`, `at`, `done`).
  hook.mjs reads it (paths.mjs `firstRun`), the hooks module does
  (meters.mjs `lookFirst`), and `config.mjs first` says how it stands.
- **Quiet defaults, in the file.** A new `config.json` is written with
  `agentNotices`, `compactAsk` and the new `workNudge` false (models.mjs
  `newInstall`). The defaults for a key a file lacks stay on, so an older
  config reads as before. The Switch row and the toast when the per-model
  meter's model is out or held are as they were, and so are the status
  line and the pane.
- **`nudge on|off`.** The line that tells a session doing an agent's work
  itself to hand it over had no setting of its own: `enforce off` stopped
  it with the hold. `workNudge` (nudge.mjs `workNote` asks `nudgeOn`)
  turns it off alone; `reset` keeps an off. `/pacing setup` asks one more
  question, only while a notice is off: turn the notices on, or keep them
  off (`notify on + compact on + nudge on`).
- **A ladder fitted to the plan.** At a new install's first reading with
  every meter (the app's usage tool answered), `usageOf` says whether the
  plan has any `Weekly · <model>` window (`perModel`), and `fitLadder`
  runs `config.mjs first fit none` or `keep` before budget.mjs: `none`
  sets `premium none`, unless the user already named a model for the
  meter. The flag notes it, so it happens once per install, whichever
  session reads first, and a later `premium fable` stands. In a terminal
  without that tool the skill's own rule stays (`premium none` once).
- **The welcome.** Three lines, the first one a number: "This week: N %
  used, the budget line is at M % today.", "Pacing hands work to
  subagents on cheaper models by itself, so the week lasts to its
  reset.", "Settings: /pacing setup. The guide: /pacing-guide."; after a
  fit to `none` one more, "This plan has no per-model weekly meter, so
  pacing runs without one (premium none)." (line.mjs `welcomeLines` and
  panes.mjs `welcomeLines`: two copies, since the hooks import nothing
  from the scripts; tests/welcome.test.mjs holds them equal).
- **One session's, said once.** The first session whose pane draws in
  full with a reading asks `config.mjs first welcome <session id> pane`
  ("welcome: yours" or "welcome: taken", decided under the file's lock)
  and draws the block first in the pane, above the headline and the meters,
  until **Got it** (`first done`) or its end; a reload of that session
  finds its id in the flag and shows it on. Where no pane has claimed it
  (a terminal, no hooks module, a view too narrow), hook.mjs claims it at
  a start that has a fresh reading and hands the session the lines to
  pass on in one short paragraph; not after a compaction. The claim is
  the same either way, so a pane and a start never both say it.
- **The start hook and the module start together.** The module's first
  look may come before hook.mjs has made the two files. With a
  `config.json` and no flag the install is an old one: settled at once,
  one read that finds no file, never asked again. With neither, the look
  is made again `FIRST_LOOKS` times `FIRST_LOOK_AGAIN` apart, then at a
  reading and at a main turn's end.
- **The status line is light already.** It is text the module hands the
  engine (`$.ui.status`), not a command the engine runs: no process per
  refresh. A refresh (every 5 s, only while agents or side sessions run)
  draws from the reading and the token counts in memory (`lineNow`).
  Readings are the one process (budget.mjs): when the weekly meter moved
  a point, after 10 minutes of work, at load, at the pane's Refresh and
  after an agent's run. Nothing was changed there.

## Sci Fi and Modern layouts (0.9.91)

The user: "graphics should be a choice when first installing and a
setting you can change. let the user choose between current one and the
one redesign you made with shown examples. a few changes to current
design i like the same as redesign. smaller robot in agents with check
mark when done. background tasks collapsed with small refresh text. auto
compact settings not in layout and text saying when it compacts." And:
"call them Sci Fi and Modern layout modes".

- **One model, two drawings.** panes.mjs `paneModel` builds the figures
  once; pane.mjs `paneView` draws Sci Fi, modern.mjs `modernView` draws
  Modern. modern.mjs imports pane.mjs alone; what both draw alike lives
  in pane.mjs (`kitOf`, `welcomeRows`, `compactRow`, `agentKit`,
  `tasksRows`), so an agent's row presses, hovers and opens its card the
  same in both. readings.mjs picks the drawing by panes.mjs `layoutOf`.
- **The setting.** `layout`, `scifi` or `modern`, in `config.json`;
  missing (every config from before) or unknown, Sci Fi. `config.mjs
  layout scifi|modern` sets it, `show` says it ("pane layout: Sci Fi"),
  `reset` keeps it. `/pacing setup` asks it with a preview of each.
- **Chosen at the first run.** The welcome in the pane has a **Sci Fi**
  and a **Modern** button under its lines, the layout drawn marked
  (`✓ Sci Fi`) from the start, not only after a press. A press draws the
  pane in it at once (`st.layoutNow`) and marks it (`✓ Modern`), then
  runs `config.mjs layout`; once that has written it, config.json alone decides. A write
  that fails is a toast that says the command; the pick stays drawn in
  this session. The start line's welcome says the two exist.
- **Sci Fi, changed as the user liked in the redesign.** The reactor dial
  is gone ("remove reactor dial in scifi"), and the headline is arranged
  as Modern's ("make top text above weekly usage about est left today in
  sci fi look just like modern"): the figure left, white in the mono face,
  the level's chip beside it, "Est. left today · room in the week" under
  them, under the HUD's upper edge with the ruler below; the centred
  figure, "Est. left to use today to stay on budget" and "● Within
  budget" went. The robot is 24 px
  (was 36) and a finished agent has a check mark in its place, its words
  without "✓ done". Background tasks fold to one row, "Background tasks
  · N running", that a press opens; N counts the tasks that run and the
  agents' task lists not done. Refresh is small text at that row's end,
  or at the pane's end without tasks.
- **Sci Fi's context sits back.** "change context frame color in sci fi
  to more bland so it does not pop out as much": the Context section's
  frame, tint and heading (and the transcript pane's, the same accent)
  are a muted teal, #64bba9 (was #34d399); its bar a softer green,
  #51bc94 (`CONTEXT_FILL`), blending to yellow, orange and red past 300k
  as before. A slate (#94a3b8) and a dull green (#6ea58f) first were too
  bland ("make context not as bland, something in the middle of before"):
  each is now the midpoint of that and the green before.
- **No auto-compact switch in the pane.** The −, + and Auto buttons are
  gone; `/pacing autocompact` sets it. The context says where it
  compacts, "183k, compacts at 300k", and its bar measures against that
  point (`compactPointOf`): the setting, no further than the model window
  less its buffer; with `auto`, Claude Code's own threshold from the
  breakdown; off or not known, the size alone and no bar.
- **"Est." under the figure.** The time is an estimate at your pace: the
  words under it say so ("Est. left today"), the
  figure stays bare ("dont put Est. at numbers, just under in text"), and
  the "~" at it is gone.
- **The headline's words and colour by the week's points.** Within
  budget; close to budget, 1 to 5 over; over budget, to 10; far over
  budget, past 10; the week nearly used. The colour is one scale by the
  points, linear between its stops ("close to budget should be a
  gradient from normal color to next amber", "so 5-10 is amber to orange
  gradient and 10+ orange to red gradient"): green on the line, amber at
  5, orange at 10, red from 20 and at stop (pane.mjs `toneShade`), in
  the level's chip in both layouts; the figure stays white.
- **Modern.** No frames, brackets or dots: sections parted by hairlines.
  The big figure with a chip, "Est. left today · room in the week" under
  it. Weekly, Fable and the 5-hour window as solid rounded bars, 8 px,
  with a labelled tick at the line; under each "line 73 % today" (Fable's
  state beside it: takes hard tasks, held, out until Thu) and the reset
  ("resets Thu 12:00", "resets in 2h 10m"). One accent for the week,
  Fable its own, the 5-hour neutral; green to red only for the level. The
  context with "compacts at 300k" and "117k left" (the user's word: "x left"). Agents as in Sci Fi
  with a thin progress bar and "model effort · what it does now".
- **Nothing past the pane.** Both layouts keep every Box able to shrink
  and long words breakable; a test draws Modern with long words, paths
  and tags at 360 px. `scripts/pane-images.mjs --html` draws every sample
  in both layouts side by side.
- **The toast and the start line in the pane's bands.** The user's
  word ("Yes, same bands"): the level's toast and the start line say the
  headline's words by the points over the line, close to budget 1 to 5,
  over budget to 10, far over budget past 10 (were close to budget to 5,
  far over the budget line past it). The points are those of the meter
  that set the level. One definition in the hooks (common.mjs `bandOf`,
  the pane's too) and its copy in line.mjs for the start line, held equal
  by tests/docs.test.mjs. The status line says no level; the routing
  levels and what is a toast keep theirs.
- **The report and the guide's tables in the bands too.** The user's
  word ("Yes, bands there too"): the `/pacing` report (the tier sheet's
  heading, the sentence under it, the Fable row's "not now", the week in
  sum's time by level) and the guide's two level tables say the same
  words by the same points; "far over the budget line" for anything past
  5 is gone from them. line.mjs `wordsOf(level, over)`: the band by the
  points where they give that level; a level they do not give (the
  per-model meter's trend raised it) or one said without points, by the
  level alone, over as close to budget and throttle as over budget. The
  levels, the routing, the `do:` lines and what is a toast stay.

## Taller bars in Sci Fi (0.9.92)

The user: "make "budget line 33%" a little smaller". Caption is already the
smallest Text size the app's panes have, so the words could not shrink; the
user then: "perhaps make progressbars a little bigger". pane.mjs `BAR_CH` and
`BAR_H`: the Sci Fi bars' cells 18 high in a 38 drawing (from 14 in 34), for
the meters, the loud per-model bar and the context. Modern is unchanged.

## Taller bars in Modern (0.9.93)

The user: "yes make modern bars a little taller". modern.mjs `BAR_H`: the
solid bars 10 px high (from 8), for the meters, the context and the
transcript's shares. Then: "make agent modern bars taller": the agents'
thin bars 8 px (`THIN_H`, from 4; "make them 8px").

The user: "make a public README with screenshots of both layouts". README.md
rewritten as the repository's front page: the pitch and Sci Fi and Modern
side by side first, then what it does, install (the marketplace for
everyone, the organization library for its members), the first run, how it
decides. scripts/pane-images.mjs writes `<layout>-<sample>.png`
(scifi-agents, modern-agents, scifi-week-over, modern-week-over,
scifi-welcome) to docs/images and pacing/images; the pane-*.png pictures are
gone.

The user: "remove the compact button". The pane's Compact, and its
"Compacting…" while one ran, are gone from both layouts: pane.mjs
`compactRow`, panes.mjs `PANE_COMPACT_AT` and the model's `compact` (and
its `tokens` and `compacting`), the pane's `onCompact` and the
`compactingNow` flag in readings.mjs. The offer to compact is the band's
row alone (Compact now, `/pacing compact on|off`), which still runs
compact.mjs `compactNow` one at a time (`claimCompact`). The Context
section still says the size and where it compacts, read again before and
after a typed /compact, and follows the engine's own compaction at the
next measure.

## A smaller level chip, ASCII setup previews (0.9.94)

The user: "make green box much smaller". The headline's level chip lost its
rounded edge in both layouts: a dot and the words in a caption, in the
level's colour. And the layout previews in `/pacing setup` "looks broken
layout": box-drawing and block characters are of uneven width in the app's
preview font, so SETUP.md draws them in plain ASCII (a docs test keeps it).

And "modern context bar seems taller than other weekly and 5 hour. make
other bars above same as context": the budget line's label sat in the
bar's own drawing, so the scaled bar fell between pixels and looked
thinner. Every Modern bar is now one shape, W by BAR_H, with the label
drawn apart above it (modern.mjs `lineLabelSvg`).

## No offer to compact (0.9.95)

The user: "remove compact now". 0.9.93 took the pane's Compact button
away; now the band's offer goes too, and with it every way pacing had of
starting a compaction itself.

- **No row above the prompt.** The suggest row from 400 000 tokens, the
  urge row from 650 000 and the now row before and after the cache lapses
  of an idle session are gone, with their Compact now and Not now
  (readings.mjs `offer`, `offered`, `offerAnswered`, `nowDrawn` and the
  pause's timers; compact.mjs `offerLevel`, `offerDue`, `pauseDue`,
  `offerText`, `nowText`, `LAPSE_LEAD`; common.mjs `CACHE_TTL`). The band
  keeps the Switch row, the new-version row and the background agents'
  row.
- **No press path.** compact.mjs `compactNow`, the typed fallback and its
  refused-reason toast (`compactFailedText`), `compactedText`,
  `COMPACT_INSTRUCTIONS`, and the "runs as soon as the session is free"
  toast of a queued /compact (switch.mjs `COMPACT_WAIT_TEXT`,
  `COMPACT_RUN_WAIT`) are gone. A /compact the person types still shows
  in the pane: the size it compacts at, then the size after it
  (`afterCompaction`), and a compaction pacing does not hear still shows
  at the next measure (`compactedBetween`).
- **No setting.** `compactAsk` is retired (models.mjs `RETIRED`): an
  older config.json keeps it, ignored and never named by the doctor.
  `/pacing compact on` and `off` answer one line, "pacing no longer
  offers to compact (0.9.95): compact on and compact off change nothing;
  type /compact when you want to compact.", and write nothing; an apply
  run that holds one (an older setup) prints that line and goes on. A new
  install's quiet settings are `agentNotices` and `workNudge`, and setup's
  notices question writes `notify on + nudge on`.
- **What stays.** The auto-compact window (`/pacing autocompact`), the
  pane's context bar with its colour from 300 000 tokens (it never read
  the setting), and the advice the session itself is given (budget.mjs
  and the route skill: compact at the next natural break from 400 000
  tokens), which is text for the session and not a row.

And "resets Thu 12:00 make text smaller": caption is already the smallest
text size, so the user chose shorter words. Modern's Weekly and Fable 5.2
rows say the day and hour alone ("Thu 12:00"); the 5-hour row keeps
"resets in 2h 10m", which says what it is.
