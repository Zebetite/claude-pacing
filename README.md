# claude-pacing

**Pacing is a Claude Code plugin that hands each task to a subagent on
the model it needs, and paces your weekly plan with a daily budget line
so the week lasts until the reset.**

| Sci Fi (the default) | Modern |
|---|---|
| <img src="docs/images/scifi-agents.png" width="340" alt="The pacing pane in the Sci Fi layout, with sample figures: 9h 30m left today, within budget; the week at 55% against a budget line of 73%, Fable 5.2 at 52%, the 5-hour window at 46%, the context at 183k, five agents at work with their models and step bars, and one agent's task list in the background tasks"> | <img src="docs/images/modern-agents.png" width="340" alt="The same sample in the Modern layout: 9h 30m left today, within budget; the week at 55% against a line of 73%, Fable 5.2 at 52%, the 5-hour window at 46%, the context at 183k of 750k, five agents at work with their models and step bars"> |
| Within budget: 9h 30m left today, five agents at work. | The same figures, drawn flat. |
| <img src="docs/images/scifi-week-over.png" width="340" alt="The Sci Fi layout with the week over its budget line, with sample figures: 1h 40m over today, close to budget at 4 points over; the week at 77% against a line of 73%, Fable 5.2 at 68% and kept for hard tasks, the 5-hour window at 71%, the context at 312k, two agents at work"> | <img src="docs/images/modern-week-over.png" width="340" alt="The same sample in the Modern layout: 1h 40m over today, close to budget at 4 points over; the week at 77% against a line of 73%, Fable 5.2 at 68%, the 5-hour window at 71%, the context at 312k, two agents at work"> |
| Close to budget: the week 4 points over its line. | The same figures, drawn flat. |

The pictures are drawn by the pane's own code with sample figures.

## What it does

- **Hands work to subagents on the right model.** You ask Claude as
  usual. A *reader* takes logs, searches and unfamiliar code, an
  *implementer* makes specified changes, a *verifier* runs tests and
  builds, a *researcher* looks things up. Each runs on the model and
  effort its task needs, and independent parts run side by side. The
  session stays free while they work, and their results come back to
  the same chat.
- **Paces the weekly plan.** A budget line says how much of the week
  may be used by now; it steps up at midnight. While you are under it,
  the strong models do more. Once you are well over it, most work moves
  to cheaper models, so the week does not run out before the reset.
- **Shows it all in a pane.** In the desktop app a pane beside the chat
  shows the time left today, the weekly meters, the context and the
  agents at work, in a Sci Fi or a Modern layout. A status line after
  every turn gives the same in one line:

  ```
  Budget: 2h 10m left today · usage: Weekly 36% Fable 40%
  ```

- **Quiet by default.** A new install shows no toasts about subagents,
  and pacing never offers to compact: `/compact` is yours to type. You
  get a toast when the budget gets more than 5 points over its line or
  the week is nearly used. Nothing is switched without your click.

## Install

This repository is a plugin marketplace. In a Claude Code session:

```
/plugin marketplace add Zebetite/claude-pacing
/plugin install pacing@claude-pacing
```

Members of the organization that publishes it can also add it from the
organization library
([pacing](https://claude.ai/customize/plugins/plugin_01AqcaqNavX5Wrc7JesKwf4P)):

```
/plugin install pacing@claudeai-organization-library
```

It needs Node.js 18 or later on the PATH of the shell Claude Code uses.
It does most in the Claude desktop app, where it reads every usage meter
by itself and shows the pane. In a plain terminal it has the weekly meter
and the 5-hour window.

## The first run

Nothing to set up: the first session start creates `~/.claude/pacing`
with the default models. In the first session the pane shows a welcome
with the week's figure:

<img src="docs/images/scifi-welcome.png" width="340" alt="A new install's welcome in the Sci Fi layout, with sample figures: this week 38 % used, the budget line at 57 % today, the Layout buttons Sci Fi and Modern, and Got it; under it 14h left today, within budget">

- Pick a layout with its buttons, or later with
  `/pacing:pacing layout modern` or `/pacing:pacing layout scifi`.
- `/pacing:pacing setup` changes the models and turns the notices on
  with one question.
- `/pacing-guide` shows the whole guide; `/pacing-help` the five
  commands you need.

At the first reading the models are fitted to your plan: a plan whose
usage card has no per-model meter (no "Weekly · Fable" line) gets
`premium none`.

## How it decides

Each reading compares the weekly meter with today's budget line. The
distance sets the band, in the same words in the pane, the toasts and
the reports:

| band | the weekly meter | the work |
|---|---|---|
| within budget | at or under the line | as usual: the session keeps judgment and quick work |
| close to budget | up to 5 points over | no change |
| over budget | 5 to 10 points over | nearly all work goes to cheaper models |
| far over budget | more than 10 points over | as over budget |
| the week is nearly used | at 95 % or more | wrap up |

By default the session runs on Opus 5.5 high, routine work goes to Opus
5.5 medium, and bulky work to Sonnet 5.5 or Haiku 5.5. Fable 5.2 takes
hard tasks as subagents, more of them the more room its own meter has
under the same budget line, and none once that meter is over it. The
models, efforts and number of tiers are yours to change.

**The figures are estimates.** The meters come from your plan's usage
card. The time left today is what today's budget still allows, at your
recent pace. What the agents saved is priced from the tokens they used.
In a terminal the per-model figure is carried over from the last full
reading.

## Settings written for you

The recommended model and effort for *new* sessions go into
`~/.claude/settings.json` (on Windows also into the desktop app's
default for new local sessions). `/pacing:pacing next off` turns that
off. Everything else pacing keeps is in `~/.claude/pacing`.

## Updates

Turn on auto-update for this marketplace under `/plugin` → Marketplaces
(it is off by default for marketplaces you add yourself), or run
`/plugin marketplace update claude-pacing` and
`claude plugin update pacing@claude-pacing`. A running session then
shows a row that says to type `/reload-plugins` or open a new session.

## More detail

- [The plugin's README](pacing/README.md): what is in the plugin, file
  by file.
- [The guide](pacing/skills/pacing/GUIDE.md): every rule, band and
  command (also `/pacing-guide` in a session).
- [The design log](docs/auto-readings.md): why each part works as it
  does, release by release.

## Tests

`npm test` (or `node --test tests/*.test.mjs`) runs the tests in
`tests/`. They need nothing installed, and each script runs with a new
temp folder as its home, so your own `~/.claude` is never touched. The
hooks module has its own test under Claude Code's test kit:
`claude plugin test pacing`. `node scripts/pane-images.mjs` draws the
pictures above again.

## Releases

Each release is a commit that bumps `version` in
`pacing/.claude-plugin/plugin.json`; the marketplace entry carries no
version of its own.

## Licence

MIT, see [LICENSE](LICENSE).
