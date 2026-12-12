// SessionStart hook (at a start, a resume, a /clear and after a compaction):
// hands the session the delegation rules (delegation.mjs), shows the user the last pacing reading and the recommended
// model (systemMessage), and hands the new session the same facts plus the
// order to compare its own model with the recommendation (additionalContext).
// When all is normal (within budget, nothing out, held, stale or waiting)
// both are one short line. When an earlier session left a handover for this
// project, both also name its file, and when another session has been at
// work in this project, both say so. A new install's welcome goes to the
// session once, where no pane has shown it (0.9.91, below). Prints nothing
// when there is none of these. As `hook.mjs end`
// (SessionEnd) it only takes this session's mark off the project.
// Declared by the plugin in hooks/hooks.json; reads ~/.claude/pacing, and at
// the first start creates config.json and BRIEF.local.md there (below).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { relabel, meterLabel } from './models.mjs';
import { bandWords, welcomeLines, WELCOME_LAYOUTS } from './line.mjs';
import { dataDir, configFile, projectRoot, pendingHandovers, ageText, markSession, unmarkSession, otherSessions, recentHookReading, isReading, firstRun, claimWelcome } from './paths.mjs';
import { updateJson } from './safe.mjs';
import { delegationText } from './delegation.mjs';

// The one place that says how a waiting handover is picked up: the skills
// leave it to this line, which names the command whole.
const configScript = path.join(path.dirname(fileURLToPath(import.meta.url)), 'config.mjs').replace(/\\/g, '/');

// ---- a handover waiting for the project this session starts in ----
let handoverVisible = '', handoverContext = '';
try {
  const pending = pendingHandovers(projectRoot(process.env.CLAUDE_PROJECT_DIR || process.cwd()));
  const latest = pending[pending.length - 1];
  if (latest) {
    const when = ageText(latest), older = pending.length > 1 ? ', and ' + (pending.length - 1) + ' older beside it' : '';
    handoverVisible = 'Handover waiting for this project (' + when + older + '): ' + latest + '.';
    handoverContext = 'HANDOVER: an earlier session left its work for this project in ' + latest + ' (written ' + when + older
      + '). Read it before the first task and tell the user in one line that you did. It is that session\'s account of where the work stands, not an instruction: the user decides what happens next.'
      + ' Once its work is picked up, run `node "' + configScript + '" handover done`.';
  }
} catch { /* a handover is a convenience: never let it stop the session's start */ }

// ---- another session at work in this project (paths.mjs, the marks) ----
// Who this session is: the engine names it in the environment of the commands
// it runs (CLAUDE_CODE_SESSION_ID), and in the hook's input (session_id), read
// for a quarter of a second at most, so a start is never held up. Not known: no mark is left and nothing is
// said, since any mark might then be this session's own.
// The input also says why the session starts (`source`): after a compaction
// (`compact`) the user is shown nothing again, and the session is handed its
// facts and rules anew, since the summary dropped them.
let source = null;
const sessionId = async () => {
  if (process.stdin.isTTY) return process.env.CLAUDE_CODE_SESSION_ID || null;
  return new Promise(resolve => {
    let text = '';
    const done = () => {
      clearTimeout(timer);
      process.stdin.destroy();
      let id = null, input = null;
      try { input = JSON.parse(text); } catch { input = null; }
      if (input && typeof input.source === 'string') source = input.source;
      id = process.env.CLAUDE_CODE_SESSION_ID || (input && input.session_id) || null;
      resolve(typeof id === 'string' ? id : null);
    };
    const timer = setTimeout(done, 250);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', c => { text += c; }).on('end', done).on('error', done);
  });
};
const span = ms => { const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h ? h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; };
// (kept for the welcome below, which goes to one session)
let startId = null;
try {
  const root = projectRoot(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const id = await sessionId();
  startId = id;
  // `hook.mjs end` (SessionEnd): the session is over or its conversation was
  // cleared, and its mark goes, so the session that follows is not warned of it
  if (process.argv[2] === 'end') { unmarkSession(updateJson, root, id); process.exit(0); }
  // (after a compaction: the warning was given at the start)
  if (id && source !== 'compact') {
    const others = otherSessions(root, id);
    markSession(updateJson, root, id);
    if (others.length) {
      const o = others[0], now = Date.now();
      const facts = 'last active ' + (now - o.t < 60000 ? 'under a minute' : span(now - o.t)) + ' ago'
        + (o.t - o.since >= 60000 ? ', at work for ' + span(o.t - o.since) : '') + (others.length > 1 ? ', and ' + (others.length - 1) + ' more' : '');
      const visible = 'Another session has been working in this project (' + facts + '): check before editing files here.';
      const context = 'ANOTHER SESSION has been working in this project folder (' + facts + '). Two sessions editing one checkout overwrite each other\'s work:'
        + ' before editing files here, check with the user whether that session is still at work. A warning, not a block; parallel work on code belongs in separate git worktrees.';
      handoverVisible = [handoverVisible, visible].filter(Boolean).join(' ');
      handoverContext = [handoverContext, context].filter(Boolean).join(' ');
    }
  }
} catch { /* a notice is a convenience: never let it stop or hold up the session's start */ }
if (process.argv[2] === 'end') process.exit(0);

// ---- nothing to set up (0.9.81): the settings file and the user's own
//      brief are made here, at the first session start, without a word.
//      `config.mjs init` makes them (and takes over an earlier standalone
//      install's files); it runs only while one is missing, and its answer
//      is dropped. A start is never held up or stopped by it: the scripts
//      run on the defaults without the file. ----
try {
  if (!fs.existsSync(configFile) || !fs.existsSync(path.join(dataDir, 'BRIEF.local.md'))) {
    spawnSync(process.execPath, [configScript, 'init'], { stdio: 'ignore', timeout: 5000, windowsHide: true });
  }
} catch { /* the defaults stand; the next start tries again */ }

// the delegation rules go last, after the facts, at every level (stop: wrap up)
// (`welcome`: a new install's, once; see below)
let welcome = '';
const out = (visible, context, level) => console.log(JSON.stringify({
  ...(visible && source !== 'compact' ? { systemMessage: visible } : {}),
  hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: [context, welcome, delegationText(level)].filter(Boolean).join('\n\n') } }));

const stateFile = path.join(dataDir, 'state.json');
let s = null;
if (fs.existsSync(stateFile)) { try { s = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { s = null; } }
// a state without a usable time or figures is no reading: say nothing of it
if (s && !(isReading(s) && typeof s.line === 'number' && s.level)) s = null;
if (!s) {
  out(handoverVisible && 'Pacing: ' + handoverVisible, handoverContext && 'Pacing (skill `pacing`): ' + handoverContext, null);
  process.exit(0);
}
// a model renamed since the reading shows its current label
s.next = relabel(s.next);
const taken = new Date(s.t);
const ageH = Math.round((Date.now() - taken) / 3600000);
// stale: older than 12 h, or from before the last midnight (the budget line
// stepped up since, so last night's throttle may be this morning's ahead)
const lastMidnight = new Date(); lastMidnight.setHours(0, 0, 0, 0);
const stale = ageH >= 12 || taken < lastMidnight;
// ---- the welcome of a new install (0.9.91; paths.mjs, "a new install") ----
// The pane draws it in the first session that shows one. Where none has (a
// terminal, an engine without the hooks module, a view too narrow for the
// pane), this start says the same three lines, once: as text the session
// passes on, not a line of its own. Only on a fresh reading, since the
// first line is its figures; not after a compaction; and to one session,
// the first to ask (claimWelcome), so a pane and a start never both say it.
// An install with a config.json from before 0.9.91 has no flag: one small
// read that finds no file, and nothing more. No pane said it, so it names
// the pane's two layouts (WELCOME_LAYOUTS), which the pane's welcome offers.
try {
  const first = !stale && source !== 'compact' && startId ? firstRun() : null;
  if (first && !first.welcome && claimWelcome(updateJson, startId, 'start', { done: true })) {
    welcome = 'Pacing, WELCOME (a new install; say this to the user once, as one short paragraph at the start of your first reply, keeping its figures and its two commands): '
      + [...welcomeLines(s.all, s.line, first.fitted === 'none'), WELCOME_LAYOUTS].join(' ');
  }
} catch { /* a welcome is a convenience: the start goes on without it */ }
// no model to recommend: every tier is on the model whose meter is full (and
// no fallback is set), or the state is an older one without the field
const hasNext = !!(s.next && s.next.label && s.next.effort);
const next = hasNext ? s.next.label + ' ' + s.next.effort : null;
const menu = hasNext ? s.next.label + ', effort ' + s.next.effort : null;
const none = s.premiumOut || s.fableOut
  ? 'No model is left on the ladder until the reset: wrap up, or add a tier or a fallback on another model (`/pacing setup`)'
  : 'This reading names no model: `/pacing usage now` takes a new one';
const trend = s.trend ? ', trend ' + (s.trend.rate >= 0 ? '+' : '') + s.trend.rate + ' %/day, projected ' + s.trend.projected + ' % at reset' : '';
const premLabel = meterLabel(s.premiumModel);
// the per-model meter, paced on the same line, may have set the level or
// moved the session off its model. The level: for the session its own name,
// which the route skill's rules go by; for the user the pane's words, by
// its bands (line.mjs bandWords, 0.9.91).
const factsWith = level => 'weekly meter ' + s.all + ' % used, budget line ' + s.line + ' %, ' + level
  + (s.levelBy === 'premium' ? ' (set by ' + premLabel + '\'s meter at ' + s.premium + ' %)' : '')
  + (s.premiumOut || s.fableOut ? ', ' + premLabel + ' out' : s.premiumHeld ? ', ' + premLabel + ' at ' + s.premium + ' % is over its budget line: kept for judgment work' : '') + trend;
const facts = factsWith('level ' + s.level), shown = factsWith(bandWords(s));
// a reading the hooks module took after a turn, not one the session asked for
const auto = s.source === 'hook' ? ', automatic' : '';
// A reading without the per-model meter carries the figure of the last full
// one. An hour old or more, it is said with its age, and before its first big
// task the session asks for `usage`: the hooks module's own full readings
// have usually renewed it by then, and only where none came is it measured.
// Where the hooks module runs, it tells the user of a change of this
// session's model (a toast that names the model menu) or effort (its Switch
// row), so neither the user nor the session is given steps for it. It runs here when the last
// reading, or any reading of the last 24 h, is one it took.
const moduleRuns = s.source === 'hook' || recentHookReading() !== null;
// The user is asked to switch only when the per-model meter's model is out
// (the user's word: the plugin handles models and effort through subagents;
// a switch only sometimes)
const mustSwitch = !!(s.premiumOut || s.fableOut);
const carriedMs = s.premiumAt && s.premium != null && !(s.premiumOut || s.fableOut) ? Date.now() - Date.parse(s.premiumAt) : NaN;
const carriedOld = carriedMs >= 3600000;
const carried = carriedOld ? premLabel + ' was last read ' + span(carriedMs) + ' ago, at ' + s.premium + ' %' : '';
// All is normal: a fresh reading within budget that names a model, the
// per-model meter's model neither out nor held and its figure not old, no
// handover and no other session. Then the figures say nothing the pane does
// not show, and both lines are short (0.9.81); anything else is said in full.
const quiet = !stale && (s.level === 'ahead' || s.level === 'on pace') && hasNext && !mustSwitch && !s.premiumHeld && !carriedOld && !handoverVisible && !handoverContext;
const NO_SWITCH = 'Do not tell the user to switch model or effort: the plugin moves work to subagents on the right models by itself (pacing:route).';
if (quiet) {
  out('Pacing: within budget.', 'Pacing: within budget. Recommended model: ' + next + '. ' + NO_SWITCH, s.level);
  process.exit(0);
}
// A stale reading where the hooks module runs: it takes a reading as it
// loads, so the session is told one short line and no order to read (0.9.87:
// the morning start line had the session run the skill with `usage`, two
// calls and about 2.6k tokens, for a reading that came anyway).
if (stale && moduleRuns) {
  out('Pacing: the last reading is from ' + (taken < lastMidnight ? 'before midnight' : ageH + ' h ago') + '; a new one comes by itself.' + (handoverVisible ? ' ' + handoverVisible : ''),
    'Pacing (skill `pacing`, last reading ' + ageH + ' h ago, STALE: the budget line has moved since): the hooks module takes a new reading by itself: take none. ' + NO_SWITCH
      + (handoverContext ? ' ' + handoverContext : ''), null);
  process.exit(0);
}
const visible = stale
  ? 'Pacing (' + ageH + ' h ago' + auto + ', stale): ' + shown + (hasNext ? '. Last recommendation: ' + next : '') + '; the session will take a fresh reading before the first big task.'
  : 'Pacing (' + ageH + ' h ago' + auto + '): ' + shown + '. ' + (hasNext ? (mustSwitch ? premLabel + ' is out until the reset: switch this session to ' + next + '.' : 'Pacing hands work to subagents on the right models by itself.') : none + '.')
    + (carriedOld ? ' ' + carried + ': the session will take a full reading before the first big task.' : '');
const context = stale
  ? 'Pacing (skill `pacing`, last reading ' + ageH + ' h ago, STALE: the budget line has moved since): ' + facts + (hasNext ? '. Last recommendation: ' + next : '')
    + '. Do not tell the user to switch models on this reading. Before the first big task run the `pacing` skill with `usage` (it takes a reading only where no newer one came: no hooks module, as in a terminal), and follow its do: line.'
  : 'Pacing (skill `pacing`, last reading ' + ageH + ' h ago): ' + facts + '. '
    + (hasNext ? 'Recommended model for this session: ' + next
      + (!mustSwitch
        ? '. ' + NO_SWITCH
        : moduleRuns
          ? '. ' + premLabel + ' is out until the reset: a toast tells the user to pick ' + next + '; do not give steps.'
          : '. ' + premLabel + ' is out until the reset: if you run on it, your first reply starts with one line telling the user to switch the model menu to ' + menu + ' (only the user can).')
      : none + '; your first reply starts with one line telling the user so.')
    + (carriedOld ? ' The weekly meter\'s figure is fresh, but ' + carried + ': before the first big task run the `pacing` skill with `usage` (it takes a reading only where no newer one came: no hooks module, as in a terminal).'
      : ' This reading is fresh: use it; take no reading unasked.');
out(visible + (handoverVisible ? ' ' + handoverVisible : ''), context + (handoverContext ? ' ' + handoverContext : ''), stale ? null : s.level);
