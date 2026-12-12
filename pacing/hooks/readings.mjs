import { agentTranscriptView, paneView } from './pane.mjs';
import { modernView } from './modern.mjs';
import { AGENT_PANE_ID, agentStatusText } from './agentview.mjs';
import { ICON, TOAST_LONG, levelIcon, CACHE_TTL, unattended, PANE_ID, levelStepText, levelToastText, LEVEL_RANK, levelToastDue, REDRAW_AFTER, redraw, idOf, tierMix, spentUsd, ASK_AGAIN, fullReadingAsk, HEAD_MAX, levelPhrase, tokensText, timeText, ROOM_CLAUSE, budgetText, budgetWords, costText, LINE_MAX, LINE_MAX_NARROW, NARROW, lineMaxOf, MSG_MAX, REFRESH_EVERY, SETTLE_EVERY, POLL_EVERY, WATCH_FOR, chars, roleOf, modelLabel, dur, runOn, paneShown, HELD_SWITCH_AT, MODEL_SAY_GAP, heldFar } from './common.mjs';
import { CONFIG_FRESH, configStale, configOf, compactAskOn, readingArgv, storedReading, USAGE_TOOL, AGENT_GAP, textsOf, usageOf, limitsNow, runReading, FAIL_SAY, readingsFail, failedText, FAILED_NOTE, staleLine, takeReading, noticesOn, switchOn, enforceOn, FIRST_LOOKS, FIRST_LOOK_AGAIN, firstMemory, firstOf, firstArgv, lookFirst } from './meters.mjs';
import { RUNS_KEPT, RUNS_NEEDED, EST_CAP, median, estimateOf, keepRuns, stepOf, CARD_ROWS, STEP_MAX, SAID_MAX, ingOf, underText, callsWith, callsText, saidOf, feedCall, feedSaid, partOf, todoOf, partText, progFigure } from './card.mjs';
import { effortNow, keepSwitch, restoreSwitch, commandFailed, noteSet, EFFORT_ORDER, SWITCH_LARGE, switchOffer, READ_BACK_LAG, later, RUN_WAIT, COMPACT_RUN_WAIT, switchWaitText, COMPACT_WAIT_TEXT, switchedText, runSwitch } from './switch.mjs';
import { leftOf, usualText, TASK_MAX, TASK_MIN, taskOf, FULL_MAX, briefOf, fullOf, detail, countText, runningText, subagentsText, agentPart, startedText, doneText, backgroundText, AT_WORK, liveAgents, settleAgents, freeSlot, keepUnder, keptAgents, keepAgents, restoreAgents, SESSIONS_TOOL, sessionList, sessionRows, workingSessions, startedBy, shortTitle, sessionStartedText, sessionDoneText, startTick, idleAt, stopTickOf, redrawLine, pollSessions, roleFor, shortModel, ROUTING_FRESH, AGENT_MODEL, pacingRole, enforcedOf, enforcedNote, enforcedToast, REWRITE_MODES, ASK_FRESH, modeNow, enforcedAsk, spentOf, recordArgv, freshOf, freshNote, recordAgent, TASK_DONE_FOR, TASK_EVERY, taskStarted, taskEnded, taskRows, noteTask, endTask, restoreTasks } from './agents.mjs';
import { SUGGEST_AT, URGE_AT, OFFER_STEP, COMPACT_INSTRUCTIONS, offerLevel, COMPACT_DROP, compactedBetween, offerDue, pauseDue, offerText, LAPSE_LEAD, nowText, compactedText, compactFailedText, contextLines, breakdownNow, contextAt, AUTO_COMPACT_DEFAULT, AUTO_COMPACT_MIN, AUTO_COMPACT_MAX, autoCompactOf, AUTO_COMPACT_BUFFER, autoCompactBuffer, autoCompactWindow, autoCompactHas, autoCompactFailedText, autoCompactCheck, compactNow, afterCompaction } from './compact.mjs';
import { PANE_FRESH, PANE_BACK, paneBack, REFRESH_STALE, PREM_STALE, staleIn, PANE_TITLE, PANE_WAIT_TEXT, PANE_CLOSED, closedByPerson, PANE_COMPACT_AT, compactPointOf, resetDayText, FIVE_HOLD, TONE_WORDS, modelIdOf, modelArrow, finishedText, finishedWords, stepBarOf, paneModel, layoutArgv, layoutOf, pickLayout, learnSurfaces, openPane, paneTooNarrow, PANE_RETRY_EVERY, PANE_RETRY_FOR, retryPane, PANE_WATCH_EVERY, reopenPane, stopPaneWatch, watchPane, viewDeniedText, av, followAgent, openAgent, AGENT_PANE_TITLE, WELCOME_FITTED, welcomeLines, welcomeOf, welcomeFree, claimWelcome, endWelcome } from './panes.mjs';
import { EDIT_TOOLS, SHELL_TOOLS, NUDGE_FILES, NUDGE_EDITS, NUDGE_CONTEXT, NUDGE_OUT, NUDGE_TURN_OUT, NUDGE_RUN, NUDGE_GAP, workFile, turnCount, nudgeBy, workNudge, workNote } from './nudge.mjs';
import { statusText, tierName, fullText, lineOf, SHARED_EVERY, liveLeft, sharedOf, takeShared } from './status.mjs';
import { scriptOut, measureWhy, usageText, statusAnswer } from './commands.mjs';

// Automatic readings: after a turn, the engine hands this module the session's
// rate-limit windows (session.measure). When the weekly all-models window
// moved a whole point, or 10 min passed, it runs budget.mjs --source hook,
// which logs the reading, keeps state.json fresh for the next session's start
// line, and answers in one JSON line. The status line shows the result, each
// tier marked by a coloured circle, and a change of level one toast:
//
//   Budget tokens: 850K, 🟡Tier 1[80%] ⚪Tier 2[15%] 🟤Tier 4[5%], (36% Weekly, 40% Fable)
//
// The tier shares are this session's own use: every turn's tokens, the
// subagents' included (turn.complete), priced per model and summed by the
// tier each model holds on the ladder. An estimate: the weekly meter weighs
// models as the prices do, but is not counted in dollars.
//
// Declared in readings.json, a hooks file of its own beside hooks.json, so an
// engine that does not know modules can lose this file and still run the
// SessionStart hook. Nothing goes into the system prompt: a section that
// changed every turn would break the prompt cache. The per-model meter
// (Weekly · Fable) and extra usage are not in what the engine hands a plugin:
// the module reads them itself through the desktop app's usage tool (see
// "every meter, read by the module itself"), and where that tool does not
// answer budget.mjs carries the per-model figure over from the last reading.
//
// A warning after a pause: a long session costs most right after a break.
// Once the prompt cache has expired, the next turn stores the whole history
// again at the write price. When the user submits a prompt after such a pause
// and the session holds 300 000 tokens or more, one toast says so, once per
// pause. It shows as the prompt is submitted, before the request goes out.
// Where the engine has the question dialog and the offers are on, the dialog
// takes its place and offers to compact first (see "an offer to compact"):
// the prompt waits for the answer and then goes on exactly as typed.
//
// This file registers the hooks and holds the wiring; the parts live in
// the files it imports (each says at its top what it holds; common.mjs
// gives the order they import one another in), and it exports every name
// it exported before they moved there (0.9.89).

// a reading at least this often while turns run: each takes off what every
// local session spent since the meter last moved (budget.mjs), so "Budget
// tokens" in every session follows the spending within minutes
const MIN_GAP = 10 * 60 * 1000;

// ---- a new version: the new-version row ----
// The desktop app syncs installed plugins about every 20 minutes and
// replaces this plugin's files in place; an open session runs the old code
// until /reload-plugins. The module says so:
//   it knows the version it was loaded as (plugin.json, read at load) and
//   reads the file again RELOAD_AFTER_TURN after a turn ends and every
//   RELOAD_CHECK_EVERY: one $.fs.read, no process, no model call;
//   another version there, in a session a person has typed in: a row above
//   the prompt at once, "📦 Pacing 0.9.16 is installed: type /reload-plugins
//   to load it, or open a new session." with Not now, once per version (the
//   band hides it during a turn and under a survey).
// Nothing runs /reload-plugins from here, and nothing fills the prompt: run
// from a timer the command never answered live (0.9.11 to 0.9.13), and a
// Reload button (0.9.14, 0.9.15) met "/reload-plugins isn't available over
// a remote connection in this session." on every press there. The person
// types it, or opens a new session, which loads the new version.
// The row stays until this copy is replaced or Not now is pressed (that
// version only; the next one shows it again).
// A manifest that does not read or names no version (half-written during a
// sync) is no change, and is read again at the next look. A side session
// nobody types in is left alone: it loads the new version at its next start.
// Always the row: the setting autoReload is read no more.
export const RELOAD_CHECK_EVERY = 5 * 60 * 1000;
export const RELOAD_AFTER_TURN = 2 * 1000;
// the version a manifest's text names, or null
export const versionOf = text => { try { const v = JSON.parse(text).version; return typeof v === 'string' && v ? v : null; } catch { return null; } };
export const reloadText = version => ICON.waiting + ' Pacing ' + version + ' is installed: type /reload-plugins to load it, or open a new session.';
// the version plugin.json names now; null when unreadable
async function versionOnDisk($) { try { return versionOf(await $.fs.read($.plugin.root + '/.claude-plugin/plugin.json')); } catch { return null; } }
// The row stays in every session until that session itself runs on the new
// version (its own /reload-plugins, or a new session), or Not now is pressed
// there (the user's word, 0.9.84): /reload-plugins loads the new version
// only in the session it is typed in, so a reload in one session drops no
// other session's row.
// The store's keys under a session's id (the model and effort last set, its
// running agents, its background tasks, its nudge; `version:` from 0.9.31
// to 0.9.83, `room:` from 0.9.81 to 0.9.89): nothing deleted them, so the
// store gained one or more per session for good. An ending session's go
// (session.end). Once a day at a load: every `version:` and `room:` key
// and the `reloadedTo` key earlier versions left (a session still on one
// may write them again until it reloads), and the pane's old `panelClosed`
// (0.9.85).
// And (0.9.87) the other keys of a session that ended without session.end
// (a closed app, a crash): a session whose keys all carry a time older than
// PRUNE_AFTER (keyTime: the nudge's time, the newest
// start or end in its agents or tasks, the switch's `at`) loses them all;
// never this session's own. The engine lists no sessions to a module, so
// their times are all it has: a switch: key kept before 0.9.87 has none,
// and is given the prune's time, to go PRUNE_AFTER later if nothing renews it.
export const PRUNED = 'prunedAt';
export const PRUNE_EVERY = 24 * 3600000;
export const PRUNE_AFTER = 3 * 24 * 3600000;
// a session key's newest time (ms), or null where it carries none
export const keyTime = (prefix, v) => {
  const n = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  if (prefix === 'nudge:') return n(v);
  if (prefix === 'switch:') return v && typeof v === 'object' ? n(v.at) : null;
  if (Array.isArray(v)) { const ts = v.flatMap(x => (x && typeof x === 'object' ? [n(x.startedAt), n(x.endedAt)] : [])).filter(t => t !== null); return ts.length ? Math.max(...ts) : null; }
  return null;
};
// the day of a toast that is no more (0.9.81 to 0.9.89: the model above the
// ladder has room); its keys go as `version:` keys do
const ROOM_OLD = 'room:';
const SESSION_KEYS = ['version:', 'switch:', 'agents:', 'tasks:', ROOM_OLD, 'nudge:'];
const RELOADED_OLD = 'reloadedTo';
// the pane's closed mark under the name earlier versions gave it (PANE_CLOSED now)
const PANEL_CLOSED_OLD = 'panelClosed';
async function dropKeys($, id) {
  if (!id) return;
  for (const k of SESSION_KEYS) { try { await $.store.delete(k + id); } catch { /* no store */ } }
}
async function pruneKeys($) {
  try {
    const now = await $.clock.now();
    const at = await $.store.get(PRUNED);
    if (typeof at === 'number' && now - at < PRUNE_EVERY) return;
    const keys = await $.store.keys();
    // each other session's newest time, -Infinity while none of its keys has one
    const newest = new Map();
    let me = null;
    try { me = await $.session.id(); } catch { me = null; }
    for (const key of keys) {
      if (key.startsWith('version:') || key.startsWith(ROOM_OLD) || key === RELOADED_OLD || key === PANEL_CLOSED_OLD) { await $.store.delete(key); continue; }
      const prefix = SESSION_KEYS.find(p => key.startsWith(p));
      const id = prefix ? key.slice(prefix.length) : null;
      if (!id || id === me) continue;
      const v = await $.store.get(key);
      let t = keyTime(prefix, v);
      if (t === null && prefix === 'switch:' && v && typeof v === 'object') { await $.store.set(key, { ...v, at: now }); t = now; }
      newest.set(id, Math.max(newest.has(id) ? newest.get(id) : -Infinity, t === null ? -Infinity : t));
    }
    for (const [id, t] of newest) if (now - t > PRUNE_AFTER) await dropKeys($, id);
    await $.store.set(PRUNED, now);
  } catch { /* an engine without keys(): they stay */ }
}
// one look at the version on disk; `rl` is the copy's memory (see register).
// Never throws: a look is a convenience, and the next one tries again.
async function look($, rl) {
  if (rl.looking) return;
  rl.looking = true;
  try {
    const disk = await versionOnDisk($);
    if (!disk) return;
    // this copy's first look: what it was loaded as
    if (rl.loaded === null) { rl.loaded = disk; await pruneKeys($); return; }
    if (disk === rl.loaded || disk === rl.acted || !rl.typed()) return;
    rl.acted = disk;
    // the row for this version, unless Not now was pressed for it; a reload
    // in another session leaves it (0.9.84)
    if (rl.dismissed.has(disk)) return;
    rl.row = disk;
    redraw($);
  } catch { /* the next look */ } finally { rl.looking = false; }
}
// One look at whether this is a new install (meters.mjs, "a new install"),
// into the copy's memory `fi`: at a session's start, and where neither
// config.json nor the flag is there yet, again `left` times,
// FIRST_LOOK_AGAIN apart (the start hook may still be making them). A new
// install found: the pane is drawn again, to ask for its welcome. An
// install from before settles at the first look and is never asked again.
async function firstLook($, fi, left = FIRST_LOOKS) {
  if (fi.settled && !fi.run) return;
  const had = fi.run;
  await lookFirst($, fi);
  if (fi.run && !had) redraw($);
  if (!fi.settled && left > 0) {
    try { $.clock.after(FIRST_LOOK_AGAIN, () => { firstLook($, fi, left - 1).catch(() => { /* the next look */ }); }); } catch { /* no timers: a reading, or a turn's end */ }
  }
}
/** @type {import('claude-code').Register} */
export const register = on => {
  // this module's memory, for this session; a reload starts it over, and
  // budget.mjs keeps the log thin across sessions and reloads by itself
  // tokens per model id: the session's own turns, and its subagents'
  const tokens = {};
  const agentTokens = {};
  // all of them in one sum, in dollars (spentUsd), and how much of it a
  // reading has handed budget.mjs
  const spend = { total: 0, sent: 0 };
  let last = null;
  let reading = null;
  // what this session had spent when the reading came in: what it spent
  // since comes off the reading's "Budget tokens" (liveLeft)
  let liveFrom = 0;
  // what was said of the allowance going unused (sayUnused)
  const un = { said: null };
  // the context lines for /pacing-status and the pane: a fresh breakdown
  // where the engine gave one, else the last
  const ctxText = bd => {
    if (bd) ctxNow = bd;
    const l = contextLines(bd || (ctxNow && !ctxNow.measured ? ctxNow : null));
    return l.length ? '\n' + l.join('\n') : '';
  };
  // (the session's dollars priced again at the reading's prices first: turns
  // before any reading were priced at none)
  const hold = j => {
    reading = j;
    try { spend.total = spentUsd(tokens, agentTokens, reading.prices, sessionModel); } catch { /* as it stood */ }
    liveFrom = spend.total;
  };
  // the newest shared reading (see "the newest shared reading"): its timer,
  // and what takeShared reads and writes
  let sharedTimer = null;
  // (a newer reading another session wrote is fresh figures: the mark goes)
  const sh = { held: () => reading, take: j => { hold({ ...reading, ...j }); rd.health.fails = 0; }, lineNow: now => lineNow(now) };
  // what takeReading reads and writes: whether a reading runs now, and how
  // the readings go (see FAIL_SAY)
  // (said.at: when the last advice toast came, a level or a model: MODEL_SAY_GAP)
  // (fi: what the module knows of a new install, see firstLook; a reading
  // fits its ladder, the pane shows its welcome)
  const fi = firstMemory();
  const rd = { running: false, loadFlight: null, health: { fails: 0, why: '', told: false }, spend, un, said: { at: -Infinity }, first: fi,
    session: () => sessionModel, held: () => reading, hold: j => hold(j), setLast: v => { last = v; } };
  // the status line with the mark in front while the readings fail
  const marked = text => (text && readingsFail(rd.health) ? staleLine(text, st.max) : text);
  // the reading at load on its way (the pane says so)
  let loading = false;
  // for the row at a pause: when the main thread's last turn ended (a
  // subagent's turn keeps only its own cache warm), and the session's size
  // at the last measure
  let lastTurnAt = null;
  let contextTokens = null;
  // the request for a full reading: which figure it was made for, and when
  let askedFor = null;
  let askedAt = 0;
  // a session another session started is told by budget.mjs (`spawned`, from
  // the desktop app's own record of the session). The model it runs on: its
  // main thread's last turn.
  let sessionModel = null;
  // the session's model and effort as last set by /model and /effort (see
  // "the session's model and effort as last set"): the model until the next
  // turn's usage names one
  const ss = { model: null, effort: null };
  // What the session runs on now, by the latest of two facts: the model and
  // effort the main thread's last request carried (turn.step), and a /model
  // or /effort that ran since, pressed or typed. Switch runs only the
  // command whose part differs, so a switch of effort alone is one command
  // (a typed /model keeps the session's effort: the engine sets the model
  // alone). Unknown before the first request: both run, as before.
  const here = { model: null, effort: null };
  const modelNow = () => ss.model || sessionModel;
  // the offer to compact: the one in the band ({ level, tokens }) or null, the
  // size at each level's last offer, and whether a person has typed here
  let offer = null;
  // the pane drawn since it last opened: its first draw takes fresh figures;
  // and when it was last drawn (PANE_BACK)
  let paneDrawn = false;
  let paneDrawnAt = -Infinity;
  let offered = {};
  let attended = false;
  // a /clear or a resume gave the process a new session id: what is kept in
  // the store under the id is written again at the next prompt
  let rekey = false;
  // the pause's timers
  let timers = [];
  const clearTimers = () => { for (const t of timers) { try { t.cancel(); } catch { /* gone */ } } timers = []; };
  // the last breakdown of the context (see "what fills the session's context")
  let ctxNow = null;
  const forget = () => { offer = null; offered = {}; ctxNow = null; };
  // a compaction (the engine's, a typed /compact or the pane's) under way:
  // the pane's Compact reads Compacting…
  let compactingNow = false;
  // what afterCompaction resets and sets: the offers and pause timers, and
  // the context the pane draws
  const cs = { reset: () => { forget(); clearTimers(); },
    take: bd => { ctxNow = bd; if (typeof bd.totalTokens === 'number') contextTokens = bd.totalTokens; } };
  // what a press's work reads and writes (see "what the band's buttons do");
  // `waited` calls off the toast that a queued /compact waits, set while one
  // is queued; `compacting`: a compaction the band's or the pane's button
  // asked for is under way (claimCompact; compactNow clears it)
  // working: whether a turn of the session runs (prompt.submit to
  // turn.complete), for the toast that /compact waits (typedCompact)
  const pr = { ss, here, waited: null, compacting: false, working: false,
    compacted: v => { offer = null; offered = {}; if (typeof v === 'number') { contextTokens = v; ctxNow = contextAt(ctxNow, v); } } };
  // Claude Code's auto-compact window (see "Claude Code's auto-compact
  // window"): what its check reads and writes
  const ac = { on: false, due: false, model: null, want: null, told: false, busy: false };
  // one compaction at a time: whether this press may start one
  const claimCompact = () => (pr.compacting ? false : (pr.compacting = true));
  // the background tasks (see "background tasks"): by id, their write to the
  // store, and the slow timer that draws their times again
  const tasks = new Map();
  const tk = { tasks, timer: null, kept: { prefix: 'tasks:', busy: null, due: false, list: () => [...tasks.values()] } };
  // the switch the band offers now, and every suggestion offered already
  let sw = null;
  const switchSeen = new Set();
  // what the session did itself this turn (see "a nudge when the session
  // does an agent's work itself"): its edits, the output it read, its
  // longest run, whether the line was said in it; and when the line was
  // last said
  const ed = { ...turnCount(), saidAt: null };
  // the session's own subagents and side sessions now running, by id; the
  // effort each Agent call asked for, by its tool call. `st` holds what the
  // refresh (top-level tick) reads and writes: the timer, when the agents were
  // last settled and the side sessions polled, how long side sessions are
  // watched for after one was started or messaged.
  const agents = new Map();
  const efforts = new Map();
  // the effort each agent runs at, by its id: a kept agent's later tasks come
  // by SendMessage, with no Agent call to say it
  const keptEffort = new Map();
  // A kept agent's next task comes by SendMessage from the main thread: its
  // `summary` is the task the row shows, in place of the first Agent call's
  // description. `to` names the agent by its id or by the name its Agent
  // call gave (names: by id and by name, the id); a recipient the module does not
  // know is left alone. nextTask: the summary by id, until the resumed run's
  // spawn takes it.
  const names = new Map();
  const nextTask = new Map();
  // a role whose next task goes to a fresh agent: the line for the session,
  // by role, until the next prompt carries it
  const fresh = new Map();
  const runningAgents = () => [...agents.values()].sort((x, y) => x.startedAt - y.startedAt);
  // subagents whose run ended, by id: their row stays in the pane
  // TASK_DONE_FOR with how it ended and the first lines of the report
  // ({ a, endedAt, state, out }); the module's memory alone
  const finished = new Map();
  // the lowest slot no agent still shown has: not a running one, not one in
  // its minute after it ended
  const slotNow = now => freeSlot([...[...agents.values()].map(a => a.slot),
    ...[...finished.values()].filter(f => now - f.endedAt < TASK_DONE_FOR).map(f => f.a.slot)]);
  // the status line as it stands, with the agents when any run
  const lineNow = now => {
    const list = runningAgents();
    if (reading) return marked(lineOf(liveLeft(reading, spend.total - liveFrom), sessionModel, tokens, agentTokens, now, false, list, st.max));
    return list.length ? agentPart(list, now, st.max) : undefined;
  };
  // (kept, stepMoved: the write of the agents to the store, see keepAgents)
  // (tasksOpen: Background tasks open; layoutNow: the layout pressed in
  // the welcome, see pickLayout)
  const st = { agents, todoOpen: new Set(), tasksOpen: false, layoutNow: null, timer: null, settledAt: 0, polledAt: 0, watchUntil: 0, host: null, children: 0, quiet: false, watchSince: 0, max: LINE_MAX, surfaces: null,
    kept: { prefix: 'agents:', busy: null, due: false, list: () => keptAgents(st) }, stepMoved: false,
    list: runningAgents, lineNow, reading: () => reading, slot: slotNow };
  const stopTick = () => stopTickOf(st);

  // the new-version row (see "a new version"): what the looks read and
  // write. The version this copy was loaded as, the version last offered,
  // the timers, the version the row offers (null: none),
  // the versions Not now dismissed and whether a person has typed in this
  // session.
  const rl = { loaded: null, acted: null, looking: false, timer: null, afterTurn: null, row: null, dismissed: new Set(),
    typed: () => attended };

  // An Agent call: its effort, which agent.spawn does not carry, and the
  // agent in the line at once, before the engine resolves and spawns it (a
  // few seconds), as a provisional entry the spawn takes over; dropped when
  // the call ends with no spawn.
  // A role agent's call from the main thread is held to the routing first
  // (see "the routing held for role agents"): rewritten where it asks
  // another model or effort, with a hidden line for the session after the
  // call's result, and a toast while pacing's pane is not in view (0.9.81,
  // as the agents' other toasts: `/pacing notify off` quiets it).
  // In auto mode, and where the mode cannot be read, the call is refused
  // with the model and effort to send it with (0.9.90, see "the routing
  // asked for, not rewritten, in auto mode"); `asks` holds, by role, what
  // was asked for and the toast due once the corrected call runs.
  const asks = new Map();
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    const key = 'call:' + (e.tool_use_id || '');
    let moved = null;
    try {
      const role = e.agentId ? null : pacingRole(e.subagent_type);
      if (role && reading && reading.routing && reading.level !== 'stop' && await enforceOn($)) {
        const now = await $.clock.now(), age = now - Date.parse(reading.routing.at);
        if (age >= 0 && age < ROUTING_FRESH) {
          const routing = { ...reading.routing, session: { model: here.model || modelNow(), effort: here.effort || await effortNow($, ss) } };
          const asked = { model: e.model, effort: e.effort };
          const x = enforcedOf(role, e.model, e.effort, routing);
          const due = asks.get(role);
          asks.delete(role);
          if (x) {
            // the toast only where the call's own choice changes: another model, or an
            // effort it named; an effort it left out, filled in, is the session's line only
            const ran = shortModel(asked.model) || (AGENT_MODEL[role] === 'inherit' ? shortModel(routing.session.model) : AGENT_MODEL[role]);
            const toast = ran !== x.model || (asked.effort && asked.effort !== x.effort) ? enforcedToast(role, x, asked, routing) : null;
            if (REWRITE_MODES.includes(await modeNow($))) {
              e = { ...e, model: x.model, effort: x.effort };
              moved = enforcedNote(role, x, asked, routing);
              if (toast && (await noticesOn($)) && !(await paneShown($, st))) $.ui.toast(toast);
            } else if (!enforcedOf(role, x.model, x.effort, routing)) {
              // asked for only where the corrected call passes as it is: never a second refusal of it
              asks.set(role, { model: x.model, effort: x.effort, toast, at: now });
              return { deny: enforcedAsk(role, x, asked, routing) };
            }
          } else if (due && due.toast && now - due.at < ASK_FRESH && shortModel(e.model) === due.model && e.effort === due.effort
            && (await noticesOn($)) && !(await paneShown($, st))) $.ui.toast(due.toast);
        }
      }
    } catch { /* the call goes as it was asked */ }
    try {
      if (e.effort && e.tool_use_id) efforts.set(e.tool_use_id, e.effort);
      if (!e.agentId && e.tool_use_id) {
        const now = await $.clock.now();
        agents.set(key, { id: key, provisional: true, type: e.subagent_type || 'general-purpose', description: e.description,
          model: e.model, effort: e.effort, background: !!e.run_in_background, startedAt: now, runs: [], step: null, slot: slotNow(now) });
        startTick($, st);
        $.ui.status(lineNow(now));
        redraw($);
      }
    } catch { /* the spawn shows it */ }
    try {
      const r = await next(e);
      return moved && r && !r.deny ? { ...r, context: [...(r.context ?? []), moved] } : r;
    } finally {
      if (agents.has(key)) {
        agents.delete(key);
        try { $.ui.status(lineNow(await $.clock.now())); } catch { /* the next refresh */ }
      }
    }
  });

  // what a running agent is doing: its latest tool call, the card's rows
  // (see "an agent's work": the call under way while it runs, then its run
  // of calls), and the parts it says it has finished (see "real progress").
  // The main thread's own calls, and those of an agent's own subagents, add
  // no step. A side session started or messaged from the main thread: watch
  // the side sessions for a minute, from the next refresh on.
  on('tool.call', async ($, e, next) => {
    // this call among the agent's calls under way (a part report is none)
    let under = null;
    try {
      if (e.agentId && agents.has(e.agentId)) {
        const a = agents.get(e.agentId), step = stepOf(e.tool), part = partOf(e, a.part || null), text = underText(e);
        const stepped = step !== a.step, parted = part !== (a.part || null);
        a.step = step;
        a.part = part;
        if (text) { under = { text }; a.under = [...(Array.isArray(a.under) ? a.under : []), under]; }
        if (stepped || parted || under) redraw($);
        // a part said is kept at once; a step alone at the next refresh (keepAgents)
        if (parted) keepAgents($, st); else if (stepped) st.stepMoved = true;
      }
    } catch { /* no step known */ }
    if (e.agentId) {
      // a subagent's call: once it has run, the card's run of calls; its
      // task list (todoOf), and its parts from it where it said none
      let r, threw = false;
      try { r = await next(e); } catch (err) { threw = true; throw err; } finally {
        try {
          const a = agents.get(e.agentId);
          if (a) {
            const feed = feedCall(a.feed, e, threw ? { isError: true } : r);
            const left = under && Array.isArray(a.under) ? a.under.filter(u => u !== under) : a.under;
            if (feed !== a.feed || left !== a.under) { a.feed = feed; a.under = left; redraw($); }
          }
        } catch { /* the card as it was */ }
      }
      try {
        const a = agents.get(e.agentId);
        const todo = a ? todoOf(a.todo, e, r) : null;
        if (todo) {
          a.todo = todo;
          if (!(a.part && a.part.said) && todo.length) a.part = { done: todo.filter(t => t.status === 'completed').length, total: todo.length };
          redraw($);
        }
      } catch { /* not shown */ }
      // an agent whose transcript is in pacing's pane: that pane follows it
      if (e.agentId === av.id) followAgent($, e.agentId);
      return r;
    }
    // a task sent to a kept agent: its summary is the row's task from now on
    if (e.tool === 'SendMessage' && typeof e.summary === 'string' && e.summary.trim()) {
      try {
        const to = String(e.to || ''), id = agents.has(to) ? to : names.get(to);
        if (id) {
          nextTask.set(id, e.summary.trim());
          const a = agents.get(id);
          if (a) { a.description = e.summary.trim(); keepAgents($, st); redraw($); }
        }
      } catch { /* the first task's words stay */ }
    }
    // the session's own call: a foreground shell call is timed, and what it
    // did is counted once it is answered: its edits, the output it reads,
    // its long runs. The call that reaches a count gets a hidden line after
    // its result (see "a nudge when the session does an agent's work
    // itself"); the call is never refused or changed
    let began = null;
    if (SHELL_TOOLS.includes(e.tool) && !e.run_in_background) {
      try { began = await $.clock.now(); } catch { /* not timed */ }
    }
    const r = await next(e);
    let nudge = null;
    try { nudge = await workNote($, ed, e, r, began, reading, typeof contextTokens === 'number' ? contextTokens : null); } catch { /* no line */ }
    // a background task this call started, or one a TaskStop ended
    try {
      const task = taskStarted(e, r);
      if (task) noteTask($, tk, task, await $.clock.now());
      else if (e.tool === 'TaskStop' && r && !r.deny && !r.isError) {
        const id = (r.result && r.result.task_id) || e.task_id || e.shell_id;
        if (tasks.has(id)) endTask($, tk, id, 'stopped', await $.clock.now());
      }
    } catch { /* not listed */ }
    const toSession = e.tool === 'mcp__ccd_session__start_session' || e.tool === 'mcp__ccd_session_mgmt__send_message'
      || (e.tool === 'SendMessage' && /^local_/.test(String(e.to || '')));
    if (toSession) {
      try {
        st.watchSince = await $.clock.now();
        st.watchUntil = st.watchSince + WATCH_FOR;
        st.polledAt = 0;
        startTick($, st);
      } catch { /* no watch */ }
    }
    return nudge ? { ...r, context: [...(r.context ?? []), nudge] } : r;
  });

  // a subagent of the main thread starts (or a kept one is sent its next task)
  on('agent.spawn', async ($, e, next) => {
    const r = await next(e);
    try {
      if (r && r.agentId && !e.parentAgentId && !e.isTeammate) {
        const now = await $.clock.now();
        const type = e.subagentType || 'general-purpose';
        // the provisional entry of its Agent call, if any: the time it was first shown
        const early = agents.get('call:' + (e.tool_use_id || ''));
        if (early) agents.delete(early.id);
        const a = { id: r.agentId, type, description: nextTask.get(r.agentId) || e.description, model: r.model || e.model || e.parentModel,
          effort: efforts.get(e.tool_use_id) || keptEffort.get(r.agentId), background: !!e.background || !!e.workflow, startedAt: early ? early.startedAt : now, runs: [], step: null };
        // its colour and robot: those of its row so far (its done row, where it
        // is given its next task; the row of its Agent call), else the next free
        const was = finished.get(r.agentId);
        a.slot = was && typeof was.a.slot === 'number' ? was.a.slot : early && typeof early.slot === 'number' ? early.slot : slotNow(now);
        // a workflow script's agent: its run goes on after the main turn (the
        // Workflow call answers at once), and no list names it (settleAgents)
        if (e.workflow) a.workflow = true;
        efforts.delete(e.tool_use_id);
        nextTask.delete(r.agentId);
        names.set(r.agentId, r.agentId);
        if (e.name) names.set(e.name, r.agentId);
        if (a.effort) keptEffort.set(a.id, a.effort);
        // Agent called with no effort, and none kept for its id: it runs at
        // the session's (the role agents set none of their own), and its
        // card named the model alone, "Opus 5.5" (the user's word, 0.9.66:
        // "cant see effort"). Marked inherited: the engine's list, where it
        // names one, has the last word (settleAgents).
        if (!a.effort) {
          try { const ef = here.effort || await effortNow($, ss); if (EFFORT_ORDER.includes(ef)) { a.effort = ef; a.effortInherited = true; } } catch { /* the model alone */ }
        }
        // a fresh agent of a role is what a waiting line about one asked for
        if (!e.resume && roleFor(type)) fresh.delete(roleFor(type));
        // at work again: its earlier run's done row goes (two rows of one id
        // were two Buttons with one key)
        finished.delete(a.id);
        agents.set(a.id, a);
        keepAgents($, st);
        startTick($, st);
        // in the line at once; its history for the estimate after
        $.ui.status(lineNow(now));
        redraw($);
        try { const all = await $.store.get('agentRuns'); if (all && typeof all === 'object' && Array.isArray(all[type])) a.runs = all[type]; } catch { /* no history */ }
        if ((await noticesOn($)) && !(await paneShown($, st))) $.ui.toast(startedText(a, runningAgents()));
      }
    } catch { /* an engine without timers or toasts: the count alone */ }
    return r;
  });

  // What a press changes in the band's own memory, at once; its work runs
  // after the press (later; see "what the band's buttons do"). The switch
  // row answered, by any of its buttons. An offer to compact answered, by
  // Compact now or Not now: gone, and offered at its size; the pause's timers
  // with it (`timersToo`: Compact now at any level, Not now on a now row).
  // The new-version row put off for that version.
  const switchAnswered = () => { sw = null; };
  const offerAnswered = (shown, timersToo) => { if (timersToo) clearTimers(); offer = null; offered[shown.level] = shown.tokens; };
  const reloadPutOff = version => { rl.dismissed.add(version); rl.row = null; };
  // A now row drawn: the pause counts as told at this size (pauseDue).
  // Noted as it is drawn, not as the timer raises it: a row raised is not a
  // row shown (an engine without the band, a survey over it, a subagent's
  // transcript in view, an urgent switch in its place), and nothing but its
  // drawing tells the module which. It sets the same two values at every
  // draw of the same row.
  const nowDrawn = shown => { offered.now = shown.tokens; offered.nowPause = shown.pause; };

  // the band above the prompt: the suggest, urge and now offers, and under
  // them a row for background agents still at work. Hidden while a turn
  // runs, under a survey, and over a subagent's transcript.
  // One action row at a time, by urgency: the offer to compact, then the
  // switch row (less effort; another model is a toast, see switchOffer),
  // then the new-version row (see "a new version"). The background agents'
  // row goes under it.
  // The background agents' row only while pacing's pane is not in view: the
  // pane's "Agents at work" shows them already (the user's word, 0.9.80:
  // "dont need this In the background: … when pane is open").
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const p = e.props || {};
    const running = runningAgents().filter(a => a.background);
    const background = running.length && await paneShown($, st) ? [] : running;
    if ((!offer && !sw && !rl.row && !background.length) || p.hasSurvey || p.isWorking || (p.view && p.view.agentId) || (e.plugin && e.plugin !== 'pacing')) return next(e);
    const { Box, Text, Button } = $.ui.resolve(e);
    let now = Date.now();
    if (background.length) { try { now = await $.clock.now(); } catch { /* the system's clock */ } }
    const agentRow = background.length
      ? Text({ dimColor: true, children: backgroundText(background, now, typeof p.bodyColumns === 'number' ? p.bodyColumns : MSG_MAX) })
      : null;
    const stack = row => (agentRow ? Box({ flexDirection: 'column', children: [row, agentRow] }) : row);
    if (sw && (sw.urgent || !offer)) {
      const target = sw;
      const switchRow = Box({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, children: [
        Text(target.urgent ? { color: 'warning', children: target.icon + ' ' + target.text } : { dimColor: true, children: target.icon + ' ' + target.text }),
        Button({ key: 'pacing-switch', label: 'Switch', variant: 'secondary',
          onPress: () => { switchAnswered(); redraw($, true); later($, () => runSwitch($, pr, target)); } }),
        Button({ key: 'pacing-switch-not-now', label: 'Not now', role: 'dismiss', dimColor: true, onPress: () => { switchAnswered(); redraw($, true); } }),
      ] });
      return stack(switchRow);
    }
    if (!offer && rl.row) {
      const version = rl.row;
      const reloadRow = Box({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, children: [
        Text({ dimColor: true, children: reloadText(version) }),
        Button({ key: 'pacing-reload-not-now', label: 'Not now', role: 'dismiss', dimColor: true, onPress: () => { reloadPutOff(version); redraw($, true); } }),
      ] });
      return stack(reloadRow);
    }
    if (!offer) return Box({ flexDirection: 'column', children: [agentRow] });
    const shown = offer;
    const urge = shown.level !== 'suggest';
    const words = shown.level === 'now' ? ICON.pause + ' ' + nowText(shown.tokens, shown.lapsed) : ICON.compacted + ' ' + offerText(shown.level, shown.tokens);
    // the one thing a drawing notes (nowDrawn says why it cannot be noted sooner)
    if (shown.level === 'now') nowDrawn(shown);
    const offerRow = Box({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, children: [
      Text(urge ? { color: 'warning', children: words } : { dimColor: true, children: words }),
      // the compaction takes a minute: it runs after the press (later)
      Button({ key: 'pacing-compact', label: 'Compact now', variant: urge ? 'primary' : 'secondary',
        onPress: () => { offerAnswered(shown, true); redraw($, true); if (claimCompact()) later($, async () => { if (await compactNow($, pr, shown)) await afterCompaction($, cs); }); } }),
      Button({ key: 'pacing-not-now', label: 'Not now', role: 'dismiss', dimColor: true,
        onPress: () => { offerAnswered(shown, shown.level === 'now'); redraw($, true); } }),
    ] });
    return agentRow ? Box({ flexDirection: 'column', children: [offerRow, agentRow] }) : offerRow;
  });

  // A /compact, typed or a press's (the band's, the pane's, run as if
  // typed): the offers start over, the agents are counted again from the
  // engine's list (none without it), and the pane shows the size after it.
  // Heard at the command, not at session.compact or at a compaction's row
  // (session.append): an organization's plugin ahead of pacing passes both
  // events on past it, and the engine said "its session.compact hook was
  // skipped" (and session.append's) at every compaction (seen live 0.9.65,
  // the user's word 0.9.66: the message goes). The engine's own compaction
  // (auto) is seen at the next measure (compactedBetween).
  on('command.run', { command: 'compact' }, async ($, e, next) => {
    // Heard while a turn runs, the command is queued behind it: the queued
    // one's toast stays, and the pane says Compacting… only once it runs.
    const now = !pr.working;
    // The pane first shows the size it compacts at, with Compacting… (the
    // user's word, 0.9.50: "update the context value first to show 400k"),
    // then the size after it.
    if (now) {
      if (pr.waited) { pr.waited(); pr.waited = null; }
      compactingNow = true;
      try {
        const u = await $.session.usage();
        const c = u && u.context;
        if (c && typeof c.tokens === 'number') ctxNow = contextAt(ctxNow, c.tokens, c.window);
      } catch { /* the last figure */ }
      redraw($);
    }
    let r;
    try { r = await next(e); } finally { compactingNow = false; redraw($); }
    // a press reads the context itself once its /compact has run (its
    // caller's afterCompaction); a failed /compact changed nothing
    if (!commandFailed(r) && !pr.compacting) {
      // the offers start over and the context is read again: the engine
      // has installed the new conversation once the command has run
      await afterCompaction($, cs);
      try {
        const live = await liveAgents($);
        // (side sessions are not in the engine's list: they stay, or the
        // next poll took each for a new one and said it started again)
        // (nor a workflow's agents: see settleAgents)
        for (const [id, a] of [...agents]) if (a.kind !== 'session' && !a.workflow && (!live || !live.has(id))) agents.delete(id);
        keepAgents($, st);
        const t = await $.clock.now();
        if (idleAt(st, t)) stopTick();
        $.ui.status(lineNow(t));
      } catch { /* the line is redrawn at the next measure */ }
      redraw($);
    }
    return r;
  });

  // The session ends. A /clear or a resume goes on in this process under a
  // new session id, and no session.start fires for it: what the module held
  // of the old conversation (its size, its pause, the offers, each model's
  // share) carried into the new one, so an empty conversation was told it
  // held 400k tokens and had sat idle. That memory starts over here; the
  // reading, the agents at work and the model set stay, they are the
  // account's and the process's. The dollars not yet handed to budget.mjs
  // go with it: a reading's worth at most. And the store's keys under the
  // ending session's id are deleted (dropKeys).
  on('session.end', async ($, e, next) => {
    try {
      if (e.reason === 'clear' || e.reason === 'resume') {
        lastTurnAt = null; contextTokens = null; askedFor = null; askedAt = 0;
        forget();
        clearTimers();
        sw = null;
        switchSeen.clear();
        finished.clear();
        for (const k of Object.keys(tokens)) delete tokens[k];
        for (const k of Object.keys(agentTokens)) delete agentTokens[k];
        spend.total = 0; spend.sent = 0; liveFrom = 0;
        rekey = true;
        redraw($);
      }
      await dropKeys($, e.sessionId);
    } catch { /* an ending session is never held */ }
    return next(e);
  });

  // The pane opened unasked, at a session's start: unless the person closed
  // it (see PANE_CLOSED), and not while no surface is attached. An open
  // then answers no-surface and the engine says so in the transcript
  // ("pacing ui.open: no-surface: no surface is attached", seen twice at
  // 0.9.51, where the app attached its page after the start), so it waits
  // (paneDue) for the surface that attaches. An engine without
  // $.session.surfaces opens as before.
  // (openPane, at the top of the file; `st.paneDue`; the breakdown it read
  // goes to the pane's context bar)
  const paneContext = bd => { ctxNow = bd; };
  // a surface attached or detached: the room for the line asked again, and
  // the pane that waited for a surface opened; one the app dropped while
  // the person was away, opened again (reopenPane, 0.9.85)
  on('session.attach', async ($, e, next) => {
    const r = await next(e);
    try { st.surfaces = null; if (await learnSurfaces($, st)) await redrawLine($, st); } catch { /* the next measure */ }
    // (none listed: learnSurfaces leaves st.surfaces unset)
    st.noView = st.surfaces === null;
    if (st.paneDue) await openPane($, st, paneContext).catch(() => { /* no pane here */ });
    else if (!st.noView) await reopenPane($, st, paneContext).catch(() => { /* no pane here */ });
    watchPane($, st, paneContext);
    return r;
  });
  on('session.detach', async ($, e, next) => {
    const r = await next(e);
    try { st.surfaces = null; if (await learnSurfaces($, st)) await redrawLine($, st); } catch { /* the next measure */ }
    // the last surface gone: the pane's look stops (watchPane)
    st.noView = st.surfaces === null;
    watchPane($, st, paneContext);
    return r;
  });

  // /model and /effort, pressed or typed: what they set, once they ran
  // without an error (see "the session's model and effort as last set")
  on('command.run', { command: 'model' }, async ($, e, next) => {
    const r = await next(e);
    try { if (!commandFailed(r) && (await noteSet($, ss, 'model', e.args))) here.model = ss.model; } catch { /* not noted */ }
    // another model may have another auto-compact window
    if (!commandFailed(r)) autoCompactCheck($, ac, ss.model).catch(() => { /* at the next turn's end */ });
    return r;
  });
  on('command.run', { command: 'effort' }, async ($, e, next) => {
    const r = await next(e);
    try { if (!commandFailed(r) && (await noteSet($, ss, 'effort', e.args))) here.effort = ss.effort; } catch { /* not noted */ }
    return r;
  });

  // the whole line, which the footer cuts: /pacing-status, at any time.
  // A new or resumed session runs no agents of this module's knowing; after
  // a reload, the ones kept in the store that the engine still runs come back.
  on('session.start', async ($, e, next) => {
    agents.clear();
    stopTick();
    fresh.clear();
    tasks.clear();
    if (tk.timer) { try { tk.timer.cancel(); } catch { /* gone */ } tk.timer = null; }
    st.surfaces = null;
    try {
      await $.command.register({ name: 'pacing-status', description: 'Pacing: the whole status line, what to do now and the usage bars.', immediate: true });
    } catch { /* an engine without commands: the line alone */ }
    // the reports the module answers itself (see "reports the module answers
    // itself"), each by itself, so one the engine refuses does not take the
    // others with it
    for (const c of [
      // (another name for /pacing-status, left out of the typeahead: command.describe)
      { name: 'pacing-usage', description: 'Pacing: the same as /pacing-status.' },
      { name: 'pacing-help', description: 'Pacing: the short help.' },
      { name: 'pacing-guide', description: 'Pacing: the whole guide.' },
      { name: 'pacing-doctor', description: 'Pacing: is it working here, and what to do if not.' },
      { name: 'pacing-saved', description: 'Pacing: what agents on cheaper models saved this week.' },
      { name: 'pacing-pane', description: 'Pacing: a pane with the budget, the usage, the agents and what fills the context.' },
    ]) {
      try { await $.command.register(c); } catch { /* an engine without commands */ }
    }
    const result = await next(e);
    // A fresh line at load (a new session, a reload, a new version): the
    // status line kept what the module drew before, which may be old facts
    // and old code's words for up to half an hour. With the meters the last
    // response reported, or those the app's usage tool has, a logged reading
    // now; with none yet, a dry run on the last stored figures, and the
    // first measure takes the logged reading at once (`last` is empty after
    // a load). Started, not awaited: the session's start never waits on it.
    // Silent on any failure.
    (async () => {
      let now;
      try { now = await $.clock.now(); } catch { now = Date.now(); }
      // whether this is a new install (firstLook), first: its ladder is
      // fitted at the reading below, which then finds config.json read
      try { await firstLook($, fi); } catch { /* an install like any other */ }
      // from here the pane says a reading is on its way (`loading`, apart
      // from `running`: a measure's own reading may still go first)
      loading = true;
      let week, five, known;
      try {
        await learnSurfaces($, st);
        ({ week, five } = await limitsNow($));
        known = !!(week && week.resetsAt);
      } finally { loading = false; }
      if (rd.running) { redraw($); return; }
      // (its own way to a reading: a dry run where none can be logged, and
      // neither the level nor what goes unused is said at a load)
      rd.running = true;
      // a measure that comes meanwhile waits for this one, then decides
      let freed = () => {};
      rd.loadFlight = new Promise(r => { freed = r; });
      try {
        let j = await runReading($, week, five, sessionModel, spend, rd.health, fi);
        const logged = !!j;
        if (!j && !known) {
          const st = await storedReading($);
          if (st && typeof st.all === 'number' && st.reset) {
            const r = await $.process.run(readingArgv($.plugin.root, st.all, st.reset, st.five, st.fiveReset, true), { timeoutMs: 20000 });
            j = r.exitCode === 0 ? JSON.parse(r.stdout.trim().split('\n').pop()) : null;
          }
        }
        if (j) {
          hold({ ...j, fromLoad: true });
          // a logged reading counts as the last one; a dry one leaves the next due
          if (logged) last = { pct: known ? week.percentUsed : j.all, at: now };
          $.ui.status(lineNow(now));
          // the pane drawn before it came in shows it (live: "No reading yet"
          // after a reload, the pane drawn first and never again)
          redraw($);
        }
      } finally {
        rd.running = false;
        rd.loadFlight = null;
        freed();
        redraw($);
        // the side sessions' first poll came before the reading named this
        // session (no host): asked again, still without toasts
        if (st.quiet) { try { await pollSessions($, st, now); } catch { /* at the next turn's end */ } }
      }
    })().catch(() => { /* a failure draws nothing new */ });
    // the side sessions already working (a reload mid-work): in the line, no toast
    // the subagents a reload found at work, with what was known of them (see
    // "running agents across a reload"): in the line and the next toast as before
    (async () => {
      const n = await restoreAgents($, agents);
      await keepAgents($, st);
      if (!n) return;
      const now = await $.clock.now();
      for (const a of agents.values()) if (a.effort) keptEffort.set(a.id, a.effort);
      startTick($, st);
      $.ui.status(lineNow(now));
      redraw($);
    })().catch(() => { /* none known, as before */ });
    (async () => { st.quiet = true; await pollSessions($, st, await $.clock.now()); })().catch(() => { /* none known */ });
    // the pane, unless the person closed it (see PANE_CLOSED); where the
    // surface seats none, nothing is said. One that waits is asked for
    // again on a timer (retryPane), and one that goes is looked for
    // (watchPane, 0.9.85)
    st.paneOpening = true;
    openPane($, st, paneContext).catch(() => { /* no pane here */ })
      .then(() => { st.paneOpening = false; retryPane($, st, paneContext); watchPane($, st, paneContext); });
    // the model and effort last set in this session, should a reload have
    // started this memory over
    restoreSwitch($, ss).catch(() => { /* none kept */ });
    // Claude Code's auto-compact window as the user set it, once for this start
    ac.on = true;
    ac.due = true;
    (async () => {
      let model = null;
      try { model = await $.session.model(); } catch { /* the breakdown's */ }
      await autoCompactCheck($, ac, typeof model === 'string' ? model : null);
    })().catch(() => { /* at the next turn's end */ });
    // the background tasks a reload found listed
    restoreTasks($, tk).catch(() => { /* none kept */ });
    // the version this copy was loaded as, and from here a slow look at the
    // one on disk (see "a new version")
    look($, rl);
    try {
      if (rl.timer) rl.timer.cancel();
      rl.timer = $.clock.every(RELOAD_CHECK_EVERY, () => { look($, rl); });
    } catch { /* an engine without timers: the look after a turn */ }
    try {
      if (sharedTimer) sharedTimer.cancel();
      sharedTimer = $.clock.every(SHARED_EVERY, () => { takeShared($, sh).catch(() => { /* its own stands */ }); });
    } catch { /* an engine without timers: its own readings alone */ }
    return result;
  });
  // (see statusAnswer; /pacing-usage is its other name, unlisted)
  const sr = { rd, st, ctx: ctxText,
    status: now => (reading ? 'Pacing: ' + lineOf(liveLeft(reading, spend.total - liveFrom), sessionModel, tokens, agentTokens, now, true, runningAgents())
      + (reading.do ? '\nNow: ' + reading.do : '') : null) };
  on('command.run', { command: 'pacing-status' }, async ($) => statusAnswer($, sr));
  on('command.run', { command: 'pacing-usage' }, async ($) => statusAnswer($, sr));
  on('command.describe', { command: 'pacing-usage' }, async ($, e, next) => next({ ...e, isHidden: true }));
  // the pane: what /pacing-status says, a row each, then the context
  // (`session`: the session's model and effort, for the agents' model tags)
  const paneNow = (now, autoCompact = null, session = null, showModels = false, welcome = null) => {
    const j = reading ? liveLeft(reading, spend.total - liveFrom) : null;
    return paneModel({
      j,
      mix: j && showModels ? tierMix(tokens, j.tierOf || {}, j.prices || {}, agentTokens, j.agentTierOf, j.tierNames).map(x => ({ name: tierName(j, x.tier), share: x.share })) : [],
      // (an id only where the engine has a transcript to show: a subagent it
      // spawned; the model and effort go to the row's tag, the steps or the
      // time to its bar)
      running: [...runningAgents().map(a => ({ id: a.kind === 'session' || a.provisional || a.workflow ? null : a.id,
        text: (a.kind === 'session' ? 'side session ' : '') + detail(a, now, { task: TASK_MAX, time: 1, est: 1, step: 1 })
          + (a.kind === 'session' && a.description ? ', ' + a.description : ''),
        // the same without the progress and the time, and those two apart
        words: (a.kind === 'session' ? 'side session ' : '') + detail(a, now, { task: TASK_MAX, step: 1 })
          + (a.kind === 'session' && a.description ? ', ' + a.description : ''),
        prog: progFigure(a, now), time: dur(now - a.startedAt),
        model: a.model || null, effort: a.effort || null, on: runOn(a), bar: stepBarOf(a, now), full: fullOf(a), slot: a.slot })),
      // the runs that ended in the last TASK_DONE_FOR, after them
      // (a run done: its words without "done", its time apart, for the
      // check mark in its robot's place)
      ...[...finished.entries()].filter(([, f]) => now - f.endedAt < TASK_DONE_FOR).map(([id, f]) => ({ id, done: true, state: f.state,
        text: finishedText(f.a, f.state, f.endedAt - f.a.startedAt),
        words: finishedWords(f.a, f.state), prog: '', time: dur(f.endedAt - f.a.startedAt),
        model: f.a.model || null, effort: f.a.effort || null, on: runOn(f.a), bar: null, full: fullOf(f.a, true), slot: f.a.slot }))],
      bd: ctxNow, now, busy: rd.running || loading, failing: readingsFail(rd.health),
      tasks: taskRows(tasks.values(), now), tasksOpen: st.tasksOpen, tokens: contextTokens, compacting: pr.compacting || compactingNow, autoCompact, session, welcome,
      // each running agent's own task list, in the Background tasks frame;
      // folded until the person opens it (st.todoOpen)
      todos: runningAgents().filter(a => Array.isArray(a.todo) && a.todo.length).map(a => ({ id: a.id,
        title: taskOf(a) || roleOf(a.type), items: a.todo, open: st.todoOpen.has(a.id) })),
    });
  };
  // a person's close keeps it closed in later sessions; a plugin's own, or an
  // unload, does not
  on('ui.close', async ($, e, next) => {
    if (e && e.id === PANE_ID) paneDrawn = false;
    if (closedByPerson(e)) stopPaneWatch(st);
    try { if (closedByPerson(e)) await $.store.set(PANE_CLOSED, true); } catch { /* it opens again next session */ }
    return next(e);
  });
  on('command.run', { command: 'pacing-pane' }, async ($) => {
    try { await $.store.delete(PANE_CLOSED); } catch { /* asked for now, at least */ }
    // the look for a pane the app dropped, stopped at the person's close
    watchPane($, st, paneContext);
    // No view of the session attached (seen live after /reload-plugins,
    // 0.9.77): the pane waits for one, as at a session's start (paneDue), and
    // the session.attach hook or the next prompt opens it (the user's word:
    // "/pacing-pane wait and open by itself once the view attaches")
    let list = null;
    try { list = await $.session.surfaces(); } catch { list = null; }
    if (Array.isArray(list) && !list.length) { st.paneDue = true; return { text: PANE_WAIT_TEXT, isTextDisplayOnly: true }; }
    const bd = await breakdownNow($);
    if (bd) ctxNow = bd;
    let r;
    try { r = await $.ui.open({ id: PANE_ID, title: PANE_TITLE }); } catch (err) { r = { isPlaced: false, reason: (err && err.message) || 'refused' }; }
    // the open itself may meet no view yet: wait for one as above
    if (r && !r.isPlaced && /no.surface/i.test(String(r.reason || ''))) { st.paneDue = true; return { text: PANE_WAIT_TEXT, isTextDisplayOnly: true }; }
    return { text: r && r.isPlaced ? 'Pacing pane opened.' : 'Pacing pane: not shown (' + ((r && r.reason) || 'no surface') + ').', isTextDisplayOnly: true };
  });
  // Refresh, and the pane's first draw after it opens (the user's word: an
  // opening pane shows fresh figures, not the last reading's): the context
  // at once; then every meter anew (the per-model one too, where the app's
  // usage tool answers), not waiting for a turn's end. At the first draw a
  // reading under PANE_FRESH old is fresh enough and is not taken again.
  // the transcript pane of the agent last pressed (openAgent)
  on('ui.render', { component: 'Pane', requestId: AGENT_PANE_ID }, async ($, e, next) => {
    if (e.plugin && e.plugin !== 'pacing') return next(e);
    let now = Date.now();
    try { now = await $.clock.now(); } catch { /* the system's clock */ }
    // in its agent's colour: the slot of its row, kept after the row is gone
    const row = av.id ? agents.get(av.id) || (finished.get(av.id) || {}).a : null;
    if (row && typeof row.slot === 'number') av.slot = row.slot;
    return agentTranscriptView($.ui.resolve(e), { title: av.title || 'Agent', status: av.id ? agentStatusText(av.info, modelLabel) : '', rows: av.rows, deny: av.deny, slot: av.slot }, { surface: e.surface, now });
  });
  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e, next) => {
    if (e.plugin && e.plugin !== 'pacing') return next(e);
    st.paneGlance = !!(e.props && e.props.placement === 'widget');
    let now = Date.now();
    try { now = await $.clock.now(); } catch { /* the system's clock */ }
    const refreshPane = first => later($, async () => {
      const bd = await breakdownNow($);
      if (bd) ctxNow = bd;
      redraw($);
      if (rd.running) return;
      let at;
      try { at = await $.clock.now(); } catch { at = Date.now(); }
      if (first && last && at - last.at < PANE_FRESH) return;
      // (a reading that failed redraws too: the mark and the pane's note)
      await takeReading($, rd, { at });
      try { $.ui.status(lineNow(at)); } catch { /* the next measure draws it */ }
      redraw($);
    });
    // the first draw since it opened: fresh figures, once. A pane back
    // within PANE_BACK of its last draw (the app hides and shows it as the
    // person leaves the session and comes back) draws what is held, and
    // takes figures anew only where the held reading is stale (0.9.85)
    if (!paneDrawn) {
      paneDrawn = true;
      const how = paneBack(now, paneDrawnAt, staleIn(reading, now, readingsFail(rd.health)));
      if (how === 'open') refreshPane(true);
      else if (how === 'stale' && !rd.running) refreshPane(false);
    }
    paneDrawnAt = now;
    // Compact, in the Context section: the row's Compact now (compactNow),
    // one at a time; the pause's timers end with it, as at the row's press
    const size = typeof contextTokens === 'number' ? contextTokens : ctxNow && ctxNow.totalTokens;
    // the auto-compact setting, for where the session compacts; the layout
    let autoCompact = null, layout = layoutOf(null, st);
    // Models this session: hidden unless `/pacing models on` (the user's
    // word, 0.9.66: hidden by default, shown by command)
    let showModels = false;
    try { const cfg = await configOf($); autoCompact = autoCompactOf(cfg); showModels = !!cfg && cfg.paneModels === true; layout = layoutOf(cfg, st); } catch { /* no row */ }
    const session = { model: modelNow(), effort: await effortNow($, ss) };
    // Refresh only while a figure is stale (staleIn); fresh, one redraw is
    // set for when it turns stale, which nothing else may bring while idle
    const stale = staleIn(reading, now, readingsFail(rd.health));
    try { if (st.staleTimer) st.staleTimer.cancel(); } catch { /* fired already */ }
    st.staleTimer = null;
    if (stale > 0) { try { st.staleTimer = $.clock.after(stale + 1000, () => { st.staleTimer = null; redraw($); }); } catch { /* no timers: the next draw */ } }
    // A new install's welcome (panes.mjs, "a new install's welcome"): asked
    // for at the first full draw that has a reading, then drawn first in
    // the pane until Got it
    if (!st.paneGlance && reading && welcomeFree(fi)) later($, () => claimWelcome($, fi));
    const welcome = st.paneGlance ? null : welcomeOf(fi, reading);
    return (layout === 'modern' ? modernView : paneView)($.ui.resolve(e), paneNow(now, autoCompact, session, showModels, welcome), { surface: e.surface, placement: e.props && e.props.placement, now,
      onRefresh: stale === 0 && !rd.running ? () => refreshPane(false) : null,
      // the transcript in the main view where the surface lets it move, else
      // in pacing's own pane (openAgent)
      onAgent: (id, words) => openAgent($, id, words),
      onCompact: () => { if (!claimCompact()) return; clearTimers(); redraw($, true); later($, async () => { if (await compactNow($, pr, { tokens: size })) await afterCompaction($, cs); }); },
      onWelcome: () => { fi.gone = true; redraw($, true); later($, () => endWelcome($, fi)); },
      // a layout pressed in the welcome: the pane in it at once (pickLayout);
      // the one drawn marked from the start, not only after a press
      onLayout: v => later($, () => pickLayout($, st, v)), picked: layout,
      // Background tasks: a press on its row opens or folds it
      onTasks: () => { st.tasksOpen = !st.tasksOpen; redraw($, true); },
      // an agent's task list in Background tasks: a press folds or opens it
      onTodo: id => { if (st.todoOpen.has(id)) st.todoOpen.delete(id); else st.todoOpen.add(id); redraw($, true); } });
  });
  // the short help and the whole guide, as config.mjs prints them (markdown)
  on('command.run', { command: 'pacing-help' }, async ($) => {
    let out = null;
    try { out = await scriptOut($, 'config.mjs', ['help']); } catch { /* said below */ }
    return { text: out && out.trim() ? out.trim() : 'Pacing: the help could not be read. `/pacing help` asks the session for it.', isTextDisplayOnly: true };
  });
  on('command.run', { command: 'pacing-guide' }, async ($) => {
    let out = null;
    try { out = await scriptOut($, 'config.mjs', ['help', 'full']); } catch { /* said below */ }
    return { text: out && out.trim() ? out.trim() : 'Pacing: the guide could not be read. `/pacing help full` asks the session for it.', isTextDisplayOnly: true };
  });
  // the self-check, whole, in a code block: its lines are columns. Run
  // directly: it exits 1 on a failed check, where scriptOut would give nothing.
  on('command.run', { command: 'pacing-doctor' }, async ($) => {
    let out = '';
    try {
      const r = await $.process.run(['node', $.plugin.root + '/skills/pacing/scripts/doctor.mjs'], { timeoutMs: 20000 });
      out = String((r && r.stdout) || '').replace(/\r/g, '').trim();
    } catch { /* said below */ }
    return { text: out ? '```\n' + out + '\n```' : 'Pacing: the self-check could not run. `/pacing doctor` asks the session for it.', isTextDisplayOnly: true };
  });
  // what delegating saved this week, against the model the session runs on;
  // `detail` adds the table by role and model, in a code block (columns)
  on('command.run', { command: 'pacing-saved' }, async ($, e) => {
    const detail = /\bdetail\b/.test(String((e && e.args) || ''));
    let model = modelNow();
    if (!model) { try { model = await $.session.model(); } catch { /* saved.mjs takes the recommended one */ } }
    let out = null;
    try {
      const args = detail ? ['--detail'] : [];
      // a model saved.mjs does not know: the one the reading recommends
      out = (typeof model === 'string' && model ? await scriptOut($, 'saved.mjs', ['--session', model, ...args]) : null) ?? (await scriptOut($, 'saved.mjs', args));
    } catch { /* said below */ }
    if (!out || !out.trim()) return { text: 'Pacing: the savings could not be read. `/pacing saved` asks the session for it.', isTextDisplayOnly: true };
    const [line, ...rest] = out.trim().split('\n\n');
    return { text: line + (rest.length ? '\n\n```\n' + rest.join('\n\n') + '\n```' : ''), isTextDisplayOnly: true };
  });
  on('prompt.submit', async ($, e, next) => {
    // a prompt starts a turn (a slash command may run none): see pr.working
    // and the count of what the session does itself starts over (workNote)
    if (!e.command && !String(e.text || '').trimStart().startsWith('/')) {
      pr.working = true;
      Object.assign(ed, turnCount());
    }
    // the pane that waited for a surface (openPane): asked again at a
    // prompt, should a surface have attached without a session.attach; and
    // the one left undrawn as too narrow, which the person's own prompt
    // places at any width (a notification's is nobody's: it waits)
    if (st.paneDue && !unattended(e.origin)) openPane($, st, paneContext).catch(() => { /* no pane here */ });
    // a background task's notification: the task it names has ended
    try {
      const end = e.origin && e.origin.kind === 'task-notification' ? taskEnded(e.text) : null;
      if (end && tasks.has(end.id)) endTask($, tk, end.id, end.state, await $.clock.now());
    } catch { /* the row stays as it is */ }
    try {
      // only a prompt that starts a turn, typed by the user
      const typed = !e.turnId && !e.isMeta && !e.command && !String(e.text || '').trimStart().startsWith('/')
        && !unattended(e.origin);
      // a person in front of the session: the offers are theirs to answer.
      // Once one has typed it stays so: a notification's prompt (a background
      // agent done, while they are away) turned it off, and the row before
      // the cache lapses, made for that hour away, never came.
      if (!e.turnId && !e.isMeta && !unattended(e.origin)) attended = true;
      if (rekey) {
        rekey = false;
        keepSwitch($, ss);
        keepAgents($, st);
        keepUnder($, tk.kept);
      }
      // the user compacting or handing over already: the band's offer is answered
      const cmd = e.command ? e.command.name + ' ' + (e.command.args || '') : String(e.text || '').trimStart();
      if (offer && /^\/?(compact\b|pacing handover\b)/.test(cmd)) {
        offered[offer.level] = offer.tokens;
        offer = null;
        redraw($);
      }
      // any prompt starts a turn: the pause is over, and a row it raised goes
      clearTimers();
      if (offer && (typed || offer.level === 'now')) { offer = null; redraw($); }
      // what the session is told beside this prompt, in blocks the user does
      // not see; the prompt's own text is never touched
      const notes = [];
      // a full reading is due
      if (typed && reading && reading.needFull) {
        const now = await $.clock.now();
        const key = reading.premiumAt || 'none';
        if (askedFor !== key || now - askedAt >= ASK_AGAIN) {
          const ask = fullReadingAsk(reading);
          askedFor = key;
          askedAt = now;
          if (ask) notes.push(ask);
        }
      }
      // a role's next task goes to a fresh agent: once, beside the next
      // prompt of any origin (a background agent's notification is where the
      // session decides who gets the next task), never beside a command
      if (fresh.size && !e.isMeta && !e.command && !String(e.text || '').trimStart().startsWith('/')) {
        notes.push(freshNote([...fresh.values()]));
        fresh.clear();
      }
      if (notes.length) return next({ ...e, context: [...(e.context ?? []), ...notes] });
    } catch (err) {
      // a warning is a convenience: it never stands in the prompt's way. A
      // failure beneath, in the prompt's own entry, is not this hook's to hide
      if (next.called) throw err;
    }
    // the prompt goes on as typed, always
    return next(e);
  });

  on('turn.complete', async ($, e, next) => {
    const result = await next(e);
    // the agent in pacing's transcript pane answered: its last words too
    if (e.agentId && e.agentId === av.id) followAgent($, e.agentId);
    if (!e.agentId) {
      // the turn is over: a /compact queued behind it starts now, and says
      // no more that it waits
      pr.working = false;
      if (pr.waited) { pr.waited(); pr.waited = null; }
      // the turn may have changed a setting: read again, once for this turn's end
      configStale();
      try { lastTurnAt = await $.clock.now(); } catch { /* no clock: no warning */ }
      // the turn's own model: from here it, not the one last set, is the model
      if (e.usage && e.usage.model) {
        sessionModel = e.usage.model;
        if (ss.model) { ss.model = null; keepSwitch($, ss); }
      }
      // a model changed in the menu, a setting changed in this turn, or the
      // start's check still without a breakdown
      autoCompactCheck($, ac, (e.usage && e.usage.model) || null).catch(() => { /* the next turn's end */ });
      // a natural break: one look at the version on disk, once the turn is over
      if (attended) {
        try {
          if (rl.afterTurn) rl.afterTurn.cancel();
          rl.afterTurn = $.clock.after(RELOAD_AFTER_TURN, () => { look($, rl); });
        } catch { /* an engine without timers: no look */ }
      }
    }
    const u = e.usage;
    if (u && u.model) {
      const seen = e.agentId ? agentTokens : tokens;
      const t = (seen[u.model] ||= { in: 0, out: 0, read: 0, write: 0 });
      t.in += u.input_tokens || 0;
      t.out += u.output_tokens || 0;
      t.read += u.cache_read_input_tokens || 0;
      t.write += u.cache_creation_input_tokens || 0;
      // the whole session's again, at the prices of the last reading: a turn
      // before any reading is priced at the next turn, and nothing is lost
      spend.total = spentUsd(tokens, agentTokens, reading && reading.prices, sessionModel);
    }
    // a subagent's run ended: one toast, and the line without it
    if (e.agentId && agents.has(e.agentId)) {
      try {
        const a = agents.get(e.agentId);
        agents.delete(e.agentId);
        keepAgents($, st);
        const now = await $.clock.now();
        if (idleAt(st, now)) stopTick();
        // its row stays its minute with how it ended
        try {
          const state = e.isAborted ? 'stopped' : e.reason === 'error' || e.reason === 'refusal' ? 'failed' : 'done';
          finished.set(e.agentId, { a, endedAt: now, state });
          // (the row of this run alone: resumed and ended again within the
          // minute, the earlier run's timer took the later run's row)
          $.clock.after(TASK_DONE_FOR, () => { const f = finished.get(e.agentId); if (f && f.endedAt === now) finished.delete(e.agentId); redraw($); });
        } catch { /* no row kept */ }
        $.ui.status(lineNow(now));
        redraw($);
        const spent = u ? (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) : 0;
        // Its task on record, and the meters after its work: started, never
        // waited for, so the agent's answer is not held. A reading only when
        // the last one is AGENT_GAP old.
        (async () => {
          if (!e.isAborted) {
            const line = await recordAgent($, a, u, ss);
            if (line) fresh.set(roleFor(a.type), line);
          }
          if (rd.running || (last && now - last.at < AGENT_GAP)) return;
          if (await takeReading($, rd, { at: now })) {
            $.ui.status(lineNow(now));
            redraw($);
          }
        })().catch(() => { /* a record and a reading are conveniences */ });
        // the toast's count is the agent's size where the refresh saw one: the
        // run's usage is every request summed, many times that
        const size = typeof a.tokens === 'number' && a.tokens > 0 ? a.tokens : spent;
        if ((await noticesOn($)) && !(await paneShown($, st))) $.ui.toast(doneText(a, now - a.startedAt, size, runningAgents()), { timeoutMs: TOAST_LONG });
        // a run that ended by itself is the type's history for the estimate
        if (!e.isAborted) {
          try {
            const got = await $.store.get('agentRuns');
            const all = got && typeof got === 'object' ? got : {};
            all[a.type] = keepRuns(all[a.type], now - a.startedAt);
            await $.store.set('agentRuns', all);
          } catch { /* an engine without a store: no estimate */ }
        }
      } catch { /* never disturbs the turn */ }
    }
    // a natural break in a session that has side sessions: one look at which work
    if (!e.agentId && st.children > 0) {
      try { const t = await $.clock.now(); if (t - st.polledAt >= POLL_EVERY) await pollSessions($, st, t); } catch { /* the next look */ }
    }
    // the main thread's turn ended: its foreground agents with it (it waited
    // for them); the engine's list settles the rest
    if (!e.agentId && agents.size) {
      try {
        const before = agents.size;
        for (const [id, a] of agents) if (!a.background) agents.delete(id);
        if (agents.size !== before) keepAgents($, st);
        const t = await $.clock.now();
        await settleAgents($, st, t);
        if (idleAt(st, t)) stopTick();
        redraw($);
      } catch { /* the count is settled at the next refresh */ }
    }
    // the turn's tokens are in: the line shows them now, not at the next turn
    if (!e.agentId && !rd.running) {
      try { if (reading || agents.size) $.ui.status(lineNow(lastTurnAt ?? Date.now())); } catch { /* never disturbs the turn */ }
    }
    // a natural break: the main thread's turn ended. A session on another
    // model or effort than the reading recommends is offered the switch,
    // once per suggestion; one that no longer needs it loses the row.
    if (!e.agentId && attended && reading) {
      try {
        // the request's own model and effort first: they are what runs
        let model = here.model || modelNow();
        if (!model) { try { model = await $.session.model(); } catch { /* not known */ } }
        const o = (await switchOn($)) ? switchOffer(reading, model, here.effort || await effortNow($, ss), contextTokens) : null;
        if (!o || o.say || (sw && sw.key !== o.key)) { if (sw) { sw = null; redraw($); } }
        if (o && o.say) {
          // once per suggestion, and no two advice toasts (this one or
          // the level's) within MODEL_SAY_GAP
          const t = lastTurnAt ?? Date.now();
          if (t - rd.said.at >= MODEL_SAY_GAP && !switchSeen.has(o.key)) {
            switchSeen.add(o.key);
            rd.said.at = t;
            $.ui.toast(o.icon + ' ' + o.text, { timeoutMs: TOAST_LONG });
          }
        } else if (o && !switchSeen.has(o.key)) { switchSeen.add(o.key); sw = o; redraw($); }
      } catch { /* an engine without the band: the start line says it */ }
    }
    // A large session is offered a compaction in the band, once per level
    // and step of growth.
    if (!e.agentId && attended && typeof contextTokens === 'number') {
      try {
        const level = offerLevel(contextTokens);
        const on_ = level ? await compactAskOn($) : false;
        if (on_ && offerDue(level, contextTokens, offered) && !(offer && offer.level === level)) {
          offer = { level, tokens: contextTokens };
          offered[level] = contextTokens;
          redraw($);
        }
        // now: while it sits idle, before the cache lapses and once it has
        clearTimers();
        if (on_) {
          const pause = lastTurnAt, size = contextTokens;
          const raise = lapsed => () => {
            if (lastTurnAt !== pause || !pauseDue(size, pause, offered)) return;
            offer = { level: 'now', tokens: size, lapsed, pause };
            redraw($);
          };
          timers.push($.clock.after(CACHE_TTL - LAPSE_LEAD, raise(false)));
          timers.push($.clock.after(CACHE_TTL, raise(true)));
        }
      } catch { /* an engine without the band: nothing drawn */ }
    }
    // a start that found neither config.json nor the flag of a new install
    // (firstLook): one more look, after this turn's end has read config.json
    if (!e.agentId && !fi.settled) { try { await firstLook($, fi, 0); } catch { /* the next turn's end */ } }
    // an open pane: a fresh breakdown of the context after the main thread's turn
    if (!e.agentId) {
      (async () => {
        const panes = await $.ui.panes();
        if (!panes || !panes.some(p => p.id === PANE_ID)) return;
        const bd = await breakdownNow($);
        if (bd) { ctxNow = bd; redraw($); }
      })().catch(() => { /* the pane keeps the last */ });
    }
    return result;
  });

  on('turn.step', async function* ($, e, next) {
    try {
      if (!e.agentId) {
        if (typeof e.model === 'string' && e.model) here.model = e.model;
        if (typeof e.effort === 'string' && EFFORT_ORDER.includes(e.effort)) here.effort = e.effort;
      }
    } catch { /* not noted */ }
    const r = yield* next(e);
    // a subagent's step: what it said, a row of its card (see "an agent's work")
    try {
      const a = e.agentId ? agents.get(e.agentId) : null;
      if (a && r) {
        const feed = feedSaid(a.feed, r.answer);
        if (feed !== a.feed) { a.feed = feed; redraw($); }
      }
    } catch { /* not shown */ }
    return r;
  });

  on('session.measure', async ($, e, next) => {
    const result = await next(e);
    if (e.context && typeof e.context.tokens === 'number') {
      const before = contextTokens;
      contextTokens = e.context.tokens;
      // the pane's bar follows each request (contextAt); a redraw where its
      // figure (whole thousands) moved. (After forget() below, ctxNow is
      // this measure's total alone until the turn's end takes a breakdown.)
      const shown = ctxNow ? Math.round(ctxNow.totalTokens / 1000) : null;
      // the offers start over, as at a compaction pacing heard (a measure
      // is the session's own: its input names no agent)
      const compacted = compactedBetween(before, contextTokens);
      if (compacted) {
        forget();
        clearTimers();
      }
      ctxNow = contextAt(ctxNow, contextTokens, e.context.window);
      if (compacted || shown !== Math.round(contextTokens / 1000)) redraw($);
    }
    const limits = e.rateLimits || [];
    const week = limits.find(r => r.kind === 'seven_day');
    // no weekly window: an API key, not a subscription, or no response yet
    // (a reading that runs already serves; the one at load is waited for,
    // since it may have had no meters to read yet)
    if (!week || !week.resetsAt || (rd.running && !rd.loadFlight)) return result;
    // the engine's clock, which a test can set; the system's where there is none
    let now;
    try { now = await $.clock.now(); } catch { now = Date.now(); }
    if (rd.loadFlight) { try { await rd.loadFlight; } catch { /* it draws nothing */ } }
    if (rd.running) return result;
    const due = !last || Math.abs(week.percentUsed - last.pct) >= 1 || now - last.at >= MIN_GAP;
    try {
      // every meter where the app's usage tool answers, else these two windows
      // (a failed one redraws too: the pane's note)
      if (due && ((await takeReading($, rd, { at: now, week, five: limits.find(r => r.kind === 'five_hour'), lastFirst: true })) || readingsFail(rd.health))) redraw($);
      // the tier shares move every turn: the line is redrawn even when no
      // new reading was due
      if (reading) {
        // a side session's model before its first turn ends: the one it is
        // set to (a reload starts this memory over, and the measures of a
        // turn come before its end). A name the prices do not know (an
        // alias) waits for the first turn's model rather than being Other.
        let model = sessionModel;
        if (!model && reading.spawned === true) {
          try {
            const m = await $.session.model();
            if (typeof m === 'string' && idOf(m, reading.prices || {})) model = m;
          } catch { /* not known yet */ }
        }
        await learnSurfaces($, st);
        $.ui.status(marked(lineOf(liveLeft(reading, spend.total - liveFrom), model, tokens, agentTokens, now, false, runningAgents(), st.max)));
      }
    } catch {
      // a reading is a convenience: a missing node, a timeout or a bad line
      // must never disturb the session
    }
    return result;
  });
};

// every name the module exported before the split (0.9.89), from where it lives now
export {
  ICON, TOAST_LONG, levelIcon, unattended, PANE_ID, levelStepText, levelToastText, LEVEL_RANK, levelToastDue, REDRAW_AFTER, tierMix, spentUsd, fullReadingAsk, HEAD_MAX, levelPhrase, tokensText, timeText, ROOM_CLAUSE, budgetText, budgetWords, costText, LINE_MAX, LINE_MAX_NARROW, NARROW, lineMaxOf, MSG_MAX, REFRESH_EVERY, SETTLE_EVERY, POLL_EVERY, WATCH_FOR, chars, roleOf, modelLabel, dur, HELD_SWITCH_AT, MODEL_SAY_GAP, heldFar,
  SUGGEST_AT, URGE_AT, OFFER_STEP, COMPACT_INSTRUCTIONS, offerLevel, COMPACT_DROP, compactedBetween, offerDue, pauseDue, offerText, LAPSE_LEAD, nowText, compactedText, compactFailedText, contextLines, contextAt, AUTO_COMPACT_DEFAULT, AUTO_COMPACT_MIN, AUTO_COMPACT_MAX, autoCompactOf, AUTO_COMPACT_BUFFER, autoCompactBuffer, autoCompactWindow, autoCompactHas, autoCompactFailedText,
  CONFIG_FRESH, readingArgv, USAGE_TOOL, AGENT_GAP, textsOf, usageOf, FAIL_SAY, readingsFail, failedText, FAILED_NOTE, staleLine,
  FIRST_LOOKS, FIRST_LOOK_AGAIN, firstOf, firstArgv, WELCOME_FITTED, welcomeLines, welcomeOf, welcomeFree,
  PANE_FRESH, PANE_BACK, paneBack, REFRESH_STALE, PREM_STALE, staleIn, PANE_TITLE, PANE_WAIT_TEXT, PANE_CLOSED, closedByPerson, PANE_COMPACT_AT, compactPointOf, resetDayText, FIVE_HOLD, TONE_WORDS, modelIdOf, modelArrow, finishedText, finishedWords, stepBarOf, paneModel, layoutArgv, layoutOf, paneTooNarrow, PANE_RETRY_EVERY, PANE_RETRY_FOR, PANE_WATCH_EVERY, viewDeniedText, AGENT_PANE_TITLE,
  RUNS_KEPT, RUNS_NEEDED, EST_CAP, median, estimateOf, keepRuns, stepOf, CARD_ROWS, STEP_MAX, SAID_MAX, ingOf, underText, callsWith, callsText, saidOf, feedCall, feedSaid, partOf, todoOf, partText, progFigure,
  leftOf, usualText, TASK_MAX, TASK_MIN, taskOf, FULL_MAX, briefOf, fullOf, countText, runningText, subagentsText, agentPart, startedText, doneText, backgroundText, AT_WORK, freeSlot, SESSIONS_TOOL, sessionList, sessionRows, workingSessions, startedBy, shortTitle, sessionStartedText, sessionDoneText, idleAt, roleFor, shortModel, ROUTING_FRESH, AGENT_MODEL, pacingRole, enforcedOf, enforcedNote, enforcedToast, REWRITE_MODES, ASK_FRESH, enforcedAsk, spentOf, recordArgv, freshOf, freshNote, TASK_DONE_FOR, TASK_EVERY, taskStarted, taskEnded, taskRows,
  commandFailed, SWITCH_LARGE, switchOffer, READ_BACK_LAG, RUN_WAIT, COMPACT_RUN_WAIT, switchWaitText, COMPACT_WAIT_TEXT, switchedText,
  EDIT_TOOLS, SHELL_TOOLS, NUDGE_FILES, NUDGE_EDITS, NUDGE_CONTEXT, NUDGE_OUT, NUDGE_TURN_OUT, NUDGE_RUN, NUDGE_GAP, workFile, nudgeBy, workNudge,
  measureWhy, usageText,
  statusText, tierName, fullText, lineOf, SHARED_EVERY, liveLeft, sharedOf,
};
