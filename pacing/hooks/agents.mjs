// Subagents and side sessions at work: their texts, the time left, the
// list kept across a reload, the tick that settles them, the routing held
// for role agents, each finished run on record, and background tasks.
// Part of the hooks module (see common.mjs).

import { TASK_MARKS } from './pane.mjs';
import { ICON, TOAST_LONG, redraw, MSG_MAX, REFRESH_EVERY, SETTLE_EVERY, POLL_EVERY, WATCH_FOR, STALE_AGENT, chars, roleOf, modelLabel, dur, runOn, firstFit, cut, paneShown } from './common.mjs';
import { amount, textsOf, noticesOn } from './meters.mjs';
import { RUNS_NEEDED, median, CARD_ROWS, callsText, progText } from './card.mjs';
import { effortNow, EFFORT_ORDER } from './switch.mjs';

// ---- an estimate of the time left ----
// For the pane's bar (leftOf), from what the module has already:
//   with parts said and one or more done: the time run so far, per part
//   done, times the parts left;
//   else, from RUNS_NEEDED finished runs of that agent type on: the median
//   of those runs less the time run, the history "~60%" rests on.
// Nothing without a basis, and nothing once the run has passed the
// estimate: a figure that is wrong already says less than none. The start
// toast gives the usual length of that kind of run the same way, rough and
// said so: "about 20m", in whole minutes, "under 1m" below one.
const about = ms => { const m = Math.round(ms / 60000); return m < 100 ? m + 'm' : Math.round(m / 60) + 'h'; };
export const leftOf = (a, now) => {
  const run = Math.max(0, now - a.startedAt), p = a.part;
  if (p && p.done > 0) return p.done >= p.total ? 0 : (run / p.done) * (p.total - p.done);
  if (!Array.isArray(a.runs) || a.runs.length < RUNS_NEEDED) return null;
  const left = median(a.runs) - run;
  return left > 0 ? left : null;
};
// how long that kind of run usually takes, for the start toast; '' without three runs to go by
export const usualText = a => (!Array.isArray(a.runs) || a.runs.length < RUNS_NEEDED ? '' : median(a.runs) < 60000 ? 'under 1m' : 'about ' + about(median(a.runs)));
// One agent as the user reads it: its name, its assignment (the short
// description it was started with), what it is doing now, its progress (the
// parts it said, else the estimate: `parts.est`), how long it has run, in
// that order; as much as `parts` asks for.
//   with a step      reader: read the logs, searching step 2 of 4, 3m
//   without one      reader is running: read the logs 3m
//   no assignment    reader searching ~60%, 3m, reader is running 3m
// Without the progress the time follows the words with a space: searching 3m.
// `parts.task` is how many characters of the assignment show (cut with an
// ellipsis past it; 0 or absent: none).
// A side session's name is its short title, and it has no assignment beside it.
export const nameOf = a => (a.kind === 'session' ? a.label || 'side session' : roleOf(a.type));
// an assignment longer than this is cut wherever it shows; one cut shorter
// than TASK_MIN says nothing and is left out instead
export const TASK_MAX = 60;
export const TASK_MIN = 8;
export const taskOf = a => (!a || a.kind === 'session' ? '' : cut(String(a.description || '').replace(/\s+/g, ' ').trim(), TASK_MAX));
// An agent's whole task, for the hover card of its row in the pane (the
// user's word, 0.9.81: "add hover tooltip to agents to see their full text
// of current task"): the row cuts its description at TASK_MAX. `briefOf`:
// a text with its whitespace folded, cut at FULL_MAX (the description).
// `fullOf`: what the card holds, the description whole and its rows
// (0.9.84, see "an agent's work"): { kind: 'said', text } for a message,
// { kind: 'calls', text, add, del } for a run of calls, and last
// { kind: 'now', text } for the call under way (the latest one started;
// none for a run that ended), CARD_ROWS at most; null for a side session,
// whose row says its whole title already, and where there is neither a
// description nor a row. The brief an agent was given is neither shown nor
// kept.
export const FULL_MAX = 800;
export const briefOf = text => (typeof text === 'string' ? cut(text.replace(/\s+/g, ' ').trim(), FULL_MAX) : '');
export const fullOf = (a, done = false) => {
  if (!a || a.kind === 'session') return null;
  const task = briefOf(a.description);
  const rows = (Array.isArray(a.feed) ? a.feed : []).map(r => (r && r.said ? { kind: 'said', text: String(r.said) }
    : r && r.calls ? { kind: 'calls', text: callsText(r.calls), add: r.calls.add || 0, del: r.calls.del || 0 } : null)).filter(r => r && r.text);
  const under = !done && Array.isArray(a.under) ? a.under : [];
  if (under.length) rows.push({ kind: 'now', text: String(under[under.length - 1].text) });
  return task || rows.length ? { task, rows: rows.slice(-CARD_ROWS) } : null;
};
export const detail = (a, now, parts) => {
  const task = parts.task ? cut(taskOf(a), parts.task) : '';
  const step = parts.step && a.step ? a.step : '';
  const head = step ? nameOf(a) + (task ? ': ' + task + ', ' : ' ') + step
    : nameOf(a) + (parts.time ? ' is running' : '') + (task ? ': ' + task : '');
  const prog = parts.est ? progText(a, now) : '';
  const time = parts.time ? dur(now - a.startedAt) : '';
  return head + (prog ? ' ' + prog : '') + (time ? (prog ? ', ' : ' ') + time : '');
};
// What shows of every agent where its assignment shows too (the row above
// the prompt), from all of it to the names alone: for all of
// them at each step and from the right, the progress goes, then the step,
// then the assignment (cut shorter and shorter, then gone), then the time
// and "is running" with it.
const shrinks = agents => {
  const longest = Math.max(0, ...agents.map(a => chars(taskOf(a))));
  const out = [{ task: TASK_MAX, step: 1, time: 1, est: 1 }, { task: TASK_MAX, step: 1, time: 1 }, { task: TASK_MAX, time: 1 }];
  for (let n = longest - 1; n >= TASK_MIN; n--) out.push({ task: n, time: 1 });
  out.push({ time: 1 }, {});
  return out;
};
// "2 Subagents", "2 Subagents are running": the count, as the status line
// words it (subagentsText), only for more than one;
// `word` goes before "running" ("still", "also")
export const countText = list => subagentsText(list.length);
export const runningText = (list, word = '') => countText(list) + (list.length === 1 ? ' is ' : ' are ') + (word ? word + ' ' : '') + 'running';
// The status line's agent part: the count alone, "⏳ 1 Subagent running",
// "⏳ 2 Subagents running", side sessions counted in; where that does not
// fit, without "running": "⏳ 2 Subagents"; with no room even for that, "⏳2",
// which shows even where it does not fit (the line then runs past the room).
export const subagentsText = n => n + (n === 1 ? ' Subagent' : ' Subagents');
export const agentPart = (agents, now, room) => {
  const n = agents.length;
  if (!n) return '';
  return firstFit(['⏳ ' + subagentsText(n) + ' running', '⏳ ' + subagentsText(n), '⏳' + n], room);
};
// who else runs, for a toast: by name for one or two, a count for more
const others = (list, word) => (list.length === 0 ? 'nothing else is running'
  : list.length <= 2 ? list.map(nameOf).join(' and ') + (list.length === 1 ? ' is ' : ' are ') + word + ' running'
  : runningText(list, word));
// the assignment in a toast, quoted, whole and then cut shorter and shorter
const quoted = (task, n) => (task ? ' "' + cut(task, n) + '"' : '');
const cuts = task => { const out = []; for (let n = chars(task) - 1; n >= TASK_MIN; n--) out.push(n); return out; };
// "▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2
// high; reader is also running." What gives way past MSG_MAX, in order: who
// else runs, the assignment's end, the assignment, the model. Where that
// kind of run has a usual length it says so, ", about 20m", and that goes
// before anything else does.
export const startedText = (a, list) => {
  const rest = list.filter(x => x !== a && x.id !== a.id);
  const head = ICON.started + ' ' + nameOf(a) + ' is running', task = taskOf(a), on = runOn(a) ? ' on ' + runOn(a) : '';
  const usual = usualText(a) ? ', ' + usualText(a) : '';
  return firstFit([
    ...(usual ? [head + quoted(task, TASK_MAX) + on + usual + (rest.length ? '; ' + others(rest, 'also') : '') + '.'] : []),
    head + quoted(task, TASK_MAX) + on + (rest.length ? '; ' + others(rest, 'also') : '') + '.',
    head + quoted(task, TASK_MAX) + on + '.',
    ...cuts(task).map(n => head + quoted(task, n) + on + '.'),
    head + on + '.',
    head + '.',
  ], MSG_MAX);
};
// "✅ implementer is done with "Auto-reload on plugin update" after 3m,
// 41k tokens; nothing else is running." What gives way: the tokens, who else
// runs, the assignment's end, the assignment.
export const doneText = (a, ms, tokens, list) => {
  const head = ICON.done + ' ' + nameOf(a) + ' is done', task = taskOf(a), after = ' after ' + dur(ms);
  const withTask = n => (task ? ' with' + quoted(task, n) : '');
  return firstFit([
    head + withTask(TASK_MAX) + after + (tokens ? ', ' + Math.round(tokens / 1000) + 'k tokens' : '') + '; ' + others(list, 'still') + '.',
    head + withTask(TASK_MAX) + after + '; ' + others(list, 'still') + '.',
    head + withTask(TASK_MAX) + after + '.',
    ...cuts(task).map(n => head + withTask(n) + after + '.'),
    head + after + '.',
  ], MSG_MAX);
};
// the row: one line, within the room it is given
export const backgroundText = (agents, now, room = MSG_MAX) => {
  const names = agents.map(a => '⏳ ' + nameOf(a)).join(', ');
  return firstFit([
    ...shrinks(agents).map(parts => 'In the background: ' + agents.map(a => '⏳ ' + detail(a, now, parts)).join(', ')),
    ...(agents.length > 1 ? ['⏳ ' + runningText(agents) + ' in the background', '⏳ ' + runningText(agents), '⏳ ' + countText(agents)] : [names]),
  ], Math.min(room, MSG_MAX));
};
// the session's own agents still running, by the engine's list; null where
// the engine has no list. 'waiting' is at work too (0.9.53): held on
// background work it owns, a plan's approval or, in a background agent, an
// Agent call; taken for ended, a working agent left the line and the pane
// and its end got no toast and no record. 'idle' is between turns: its
// turn's end has taken it off already.
export const AT_WORK = ['pending', 'running', 'waiting'];
export async function liveAgents($) {
  try {
    const list = await $.agent.list();
    return new Map(list.filter(a => AT_WORK.includes(a.status)).map(a => [a.id, a]));
  } catch { return null; }
}
// drop the agents the engine no longer runs; without its list, those of the
// background that have run implausibly long. Of those that run, what the
// list says of them where it does: the tokens used so far (for the record
// at its end, should the list have let it go by then) and its effort.
// A workflow's agents (`workflow`) are in no list the engine gives ("a
// workflow's are not", $.agent.list's own words), so the list says nothing
// of them: taken for ended at the first look, they left the line and the
// pane within SETTLE_EVERY and their end got no toast and no record. They
// go at their turn's end, or after STALE_AGENT.
export async function settleAgents($, st, now) {
  const agents = st.agents;
  const live = await liveAgents($);
  let dropped = false;
  for (const [id, a] of agents) {
    if (a.kind === 'session' || a.provisional) continue;
    if (live && !a.workflow ? !live.has(id) : now - a.startedAt > STALE_AGENT) { agents.delete(id); dropped = true; continue; }
    const row = live && live.get(id);
    if (row && row.tokenCount > 0) a.tokens = row.tokenCount;
    if (row && (!a.effort || a.effortInherited) && EFFORT_ORDER.includes(row.effort)) { a.effort = row.effort; a.effortInherited = false; }
  }
  if (dropped) await keepAgents($, st);
}

// ---- running agents across a reload ----
// A reload starts this module's memory over, and a subagent already at work
// was then known by nothing: the line and the toasts lost its role, its
// assignment, its time and its step. So what they need of each running
// subagent is kept in $.store under the session's id ('agents:<id>'):
// written when one starts, says a new part, or ends, the key deleted when
// none runs. A new step alone is not written at once: Read, Grep and Bash
// take turns with every tool call of an agent, and each was a $.session.id()
// and a $.store.set of every agent. It is noted (`st.stepMoved`) and the
// next refresh writes it, once per REFRESH_EVERY at most, and only where a
// step moved. At the load it is read back,
// only the agents $.agent.list() still runs; without the list, none. The
// time it started is the first one, so the time and the estimate go on.
// Side sessions are not kept: the poll at load finds them again.
// One write at a time: the writes were started and not waited for, so two
// could be under way at once and the older list land last. `kp` is one
// kept list ({ prefix, list(), busy, due }; the agents' is st.kept): a call
// while a write is under way (`busy`) asks for one more after it (`due`),
// which takes the list as it stands then, so the last write always holds
// the latest list. Every caller gets the promise of the whole run, and it
// never rejects. The session's id is asked at each write: a /clear changes it.
// An agent's colour and robot in the pane are its own from its first row to
// its last (the user's word, 0.9.81: "do agent switch color when one is
// finished, please keep same colors"). They went by the row's place, so every
// row under one that ended changed. Now each agent takes a slot as it
// appears, the lowest no agent still shown has (running, or in its minute
// after it ended): `freeSlot` of the slots in use. Its record keeps it, the
// finished row and the store with it, and the pane draws by it.
export const freeSlot = used => { const taken = new Set(used); let n = 0; while (taken.has(n)) n++; return n; };
const KEPT = ['id', 'type', 'description', 'model', 'effort', 'background', 'workflow', 'startedAt', 'step', 'part', 'tokens', 'slot'];
async function agentsKey($) { try { const id = await $.session.id(); return id ? 'agents:' + id : null; } catch { return null; } }
export function keepUnder($, kp) {
  kp.due = true;
  if (!kp.busy) kp.busy = writeKept($, kp);
  return kp.busy;
}
async function writeKept($, kp) {
  try {
    while (kp.due) {
      kp.due = false;
      try {
        const id = await $.session.id();
        if (!id) continue;
        const list = kp.list();
        if (list.length) await $.store.set(kp.prefix + id, list); else await $.store.delete(kp.prefix + id);
      } catch { /* no store or no id: this copy's own memory */ }
    }
  } finally { kp.busy = null; }
}
// the agents as they are kept (the list as it stands, steps and all: no
// step waits for the refresh after it)
export function keptAgents(st) {
  st.stepMoved = false;
  return [...st.agents.values()].filter(a => !a.provisional && a.kind !== 'session')
    .map(a => Object.fromEntries(KEPT.filter(k => a[k] !== undefined && a[k] !== null).map(k => [k, a[k]])));
}
export function keepAgents($, st) { return keepUnder($, st.kept); }
// the kept agents the engine still runs, into `agents`; how many came back
// (a workflow's, which no list names: those not yet STALE_AGENT old)
export async function restoreAgents($, agents) {
  try {
    const key = await agentsKey($);
    const got = key ? await $.store.get(key) : null;
    if (!Array.isArray(got) || !got.length) return 0;
    const live = await liveAgents($);
    if (!live) return 0;
    let now = Date.now();
    try { now = await $.clock.now(); } catch { /* the system's clock */ }
    let history = null;
    try { history = await $.store.get('agentRuns'); } catch { /* no history */ }
    let n = 0;
    for (const k of got) {
      if (!k || typeof k !== 'object' || typeof k.id !== 'string' || typeof k.type !== 'string' || typeof k.startedAt !== 'number' || (k.workflow ? now - k.startedAt > STALE_AGENT : !live.has(k.id)) || agents.has(k.id)) continue;
      const runs = history && typeof history === 'object' && Array.isArray(history[k.type]) ? history[k.type] : [];
      agents.set(k.id, { ...k, background: !!k.background, step: k.step || null, runs });
      n++;
    }
    // (one kept before 0.9.81 has no slot: the next free, after the others' are back)
    for (const a of agents.values()) {
      if (typeof a.slot !== 'number') a.slot = freeSlot([...agents.values()].map(x => x.slot));
    }
    return n;
  } catch { return 0; }
}

// ---- side sessions this session started ----
// The engine lists no other sessions. The desktop app's own list_sessions
// tool does, with `isRunning` and `startedBy`: the module calls it like a
// tool ($.tool.call, no dialog), only while a side session of this one runs,
// for a minute after one was started or messaged, once at load and once at a
// turn's end; never in a session that started none. Not a documented
// interface, the desktop app's alone: anything missing or unreadable is none.
export const SESSIONS_TOOL = 'mcp__ccd_session_mgmt__list_sessions';
// the rows of a list_sessions answer, or [] when it reads as nothing
// (a live answer: `text`, the rows as JSON, and `result`, the tool's content
// as an array of { type, text })
export const sessionList = res => {
  for (const t of textsOf(res)) { try { const v = JSON.parse(t); if (Array.isArray(v)) return v; } catch { /* not this one */ } }
  return null;
};
export const sessionRows = res => sessionList(res) || [];
// the side sessions of `host` that are working now, as running entries
export const workingSessions = (rows, host) => (host ? rows.filter(r => r && r.startedBy === host && r.isRunning === true && !r.isArchived) : []);
export const startedBy = (rows, host) => (host ? rows.filter(r => r && r.startedBy === host && !r.isArchived).length : 0);
// a side session's short title: its title cut to 24 characters
export const shortTitle = row => { const t = String((row && (row.title || row.name)) || 'side session'); return chars(t) > 24 ? [...t].slice(0, 23).join('') + '…' : t; };
export const sessionStartedText = (row, list) => {
  const rest = list.filter(x => x.id !== row.sessionId);
  const also = rest.length ? '; ' + others(rest, 'also') : '';
  return firstFit([
    ICON.started + ' side session ' + shortTitle(row) + ' is running' + also + '.',
    ICON.started + ' a side session is running' + also + '.',
  ], MSG_MAX);
};
export const sessionDoneText = (a, ms, list) => firstFit([
  ICON.done + ' side session ' + (a.label || 'side session') + ' ended its turn after ' + dur(ms) + '; ' + others(list, 'still') + '.',
  ICON.done + ' a side session ended its turn after ' + dur(ms) + '.',
], MSG_MAX);
// the refresh while anything runs: every REFRESH_EVERY, the line and the
// band redrawn from what the module knows; the agents settled every
// SETTLE_EVERY; side sessions polled every POLL_EVERY while one runs or is
// watched. Stops when nothing runs and nothing is watched.
export function startTick($, st) {
  if (st.timer) return;
  st.timer = $.clock.every(REFRESH_EVERY, () => { tick($, st).catch(() => { /* a refresh never disturbs the session */ }); });
}
// Whether the tick has nothing left to do: no agent at work, and no side
// session being watched for (st.watchUntil: one just started may not show
// as running yet; stopped then, it was never seen: 0.9.53). The tick's own
// rule, for every place that stops it.
export const idleAt = (st, t) => !st.agents.size && t >= (st.watchUntil || 0);
export function stopTickOf(st) { if (st.timer) { try { st.timer.cancel(); } catch { /* gone */ } st.timer = null; } }
async function tick($, st) {
  const t = await $.clock.now();
  if (t - st.settledAt >= SETTLE_EVERY) { st.settledAt = t; await settleAgents($, st, t); }
  // a step that moved since the last write: kept now, once per refresh
  if (st.stepMoved) await keepAgents($, st);
  const watching = t < st.watchUntil || [...st.agents.values()].some(a => a.kind === 'session');
  if (watching && t - st.polledAt >= POLL_EVERY) await pollSessions($, st, t);
  if (idleAt(st, t)) stopTickOf(st);
  $.ui.status(st.lineNow(t));
  redraw($);
}
// the line drawn again as it stands, by the engine's clock
export async function redrawLine($, st) {
  const line = st.lineNow(await $.clock.now());
  if (line !== undefined) $.ui.status(line);
}
// this session's id, as the app's records and list_sessions name it
async function hostOf($, st) {
  if (st.host) return st.host;
  try { const h = await $.env.get('CLAUDE_CODE_HOST_SESSION_ID'); if (h) st.host = h; } catch { /* not in this environment */ }
  if (!st.host) { const r = st.reading(); if (r && typeof r.hostSessionId === 'string') st.host = r.hostSessionId; }
  return st.host;
}
// the side sessions this one started that are working now, into st.agents;
// a toast as one starts and as one ends its turn, but none at a quiet poll
// (the one at load: what already ran is no news)
export async function pollSessions($, st, t) {
  st.polledAt = t;
  let rows;
  // (a call that failed or was refused resolves, with isError or deny, and
  // an answer without a list is no list: neither says the side sessions
  // ended, as an empty list does: 0.9.53)
  try {
    const res = await $.tool.call({ tool: SESSIONS_TOOL, linked: true });
    rows = res && !res.deny && !res.isError ? sessionList(res) : null;
  } catch { return; }
  if (!rows) return;
  const host = await hostOf($, st);
  if (!host) return;
  const live = workingSessions(rows, host);
  st.children = startedBy(rows, host);
  const ids = new Set(live.map(r => r.sessionId));
  const quiet = st.quiet;
  const notify = !quiet && (await noticesOn($));
  let changed = false;
  for (const [id, a] of st.agents) {
    if (a.kind === 'session' && !ids.has(id)) {
      st.agents.delete(id);
      changed = true;
      if (notify && !(await paneShown($, st))) $.ui.toast(sessionDoneText(a, t - a.startedAt, st.list()), { timeoutMs: TOAST_LONG });
    }
  }
  for (const r of live) {
    if (st.agents.has(r.sessionId)) continue;
    // one the main thread just started or messaged: its time from then
    const since = st.watchSince && t - st.watchSince <= WATCH_FOR ? st.watchSince : t;
    st.agents.set(r.sessionId, { id: r.sessionId, kind: 'session', type: r.name || r.title || 'session', label: shortTitle(r), description: r.title, startedAt: since, background: true, runs: [], step: null, slot: st.slot ? st.slot(t) : undefined });
    changed = true;
    if (notify && !(await paneShown($, st))) $.ui.toast(sessionStartedText(r, st.list()));
  }
  st.quiet = false;
  if (st.agents.size) startTick($, st);
  if (changed) { $.ui.status(st.lineNow(t)); redraw($); }
}

// ---- each finished task of a role agent, on record ----
// The module runs `config.mjs agent <role> <agent id> <model> <effort>
// <tokens>` itself, so the session spends no tool call (a turn of its whole
// history) on bookkeeping, when a run of pacing:reader, implementer, verifier or
// researcher ends by itself, with what the engine gives:
//   role    the agent's type
//   id      the id its spawn answered, the one SendMessage resumes it by
//   model   the model that answered its last request (the run's usage), else
//           the one its spawn resolved, as the short name config.mjs takes
//   effort  the Agent call's `effort`; else what the engine's list says the
//           agent runs at; else the session's own (an agent that names none
//           takes the session's). A kept agent's later tasks come by
//           SendMessage, with no Agent call: its effort is remembered by id.
//   tokens  the engine's list has them (`tokenCount`: the latest request's
//           input and all its output, the figure the agent's notification
//           gives), asked once as the run ends; else the last figure the
//           refresh saw while it ran. The run's own usage is not it: that is
//           every request summed, many times the agent's size.
//   spent   that usage, the run's requests summed, as input, output, cache
//           read and cache write (--spent): what the task cost, which
//           saved.mjs prices. Left out where the run reported no usage.
// Without a model config.mjs knows, an effort or a token count there is no
// record: a guessed one would say "start a fresh agent" at the wrong time.
// The command says when the role's next task goes to a fresh agent (five
// tasks, or 150 000 tokens). That, and nothing else, reaches the session:
// one hidden line beside the next prompt, as the request for a full reading
// is added; dropped if a fresh agent of that role started meanwhile.
const ROLES = ['reader', 'implementer', 'verifier', 'researcher'];
export const roleFor = type => { const m = /^(?:pacing:)?([a-z]+)$/.exec(String(type || '')); return m && ROLES.includes(m[1]) ? m[1] : null; };
// "claude-haiku-5-5", "haiku" -> "haiku"
export const shortModel = id => { const m = /^(?:claude-)?([a-z]+)/.exec(String(id || '').toLowerCase()); return m ? m[1] : null; };

// ---- the routing held for role agents (0.9.79) ----
// The routing lines were advice, and advice alone was not followed (the
// user's word: "make the plugin enforce the routing model for agents"; a
// pacing:implementer was started on Opus 5.5 high while the reading routed
// specified changes to a Fable 5.2 high implementer). So an Agent call of
// the main thread for a role agent (pacing:<role>) is held to what the last
// reading routes that role to (`routing` in budget.mjs's answer, line.mjs
// roleRouting): a call outside it is rewritten to the routing's model and
// effort before it runs, the session is told in a hidden line after the
// call's result and the user in a toast. Allowed, as the route skill says:
//   implementer  the specified change's row; routine work's row too, but
//                only where the call names that effort itself. Anything
//                else goes to the specified change's row. On that row's
//                model a call that names effort xhigh passes too: the
//                session's call for a very hard task (0.9.81).
//   reader       its own line, or the lowest tier (unfamiliar code)
//   verifier     its own line (a plain run), or the lowest tier (a check)
//   researcher   the routine tier, or the lowest (many pages)
// A call outside its two rows goes to the row on the model it asked for,
// else to the one for the harder task: the lowest tier for the reader and
// the verifier (never above it), the routine tier for the researcher.
// In auto mode the call is refused with what to send in its place, not
// rewritten (see "the routing asked for, not rewritten, in auto mode").
// A call that names no model runs on the agent file's (AGENT_MODEL, as
// agents/*.md say: 'inherit' is the session's), one that names no effort at
// the session's. Not held: with no routing ROUTING_FRESH young (none at
// "stop"), other agent types, a subagent's own calls, `/pacing enforce off`.
export const ROUTING_FRESH = 60 * 60 * 1000;
export const AGENT_MODEL = { reader: 'haiku', verifier: 'haiku', implementer: 'inherit', researcher: 'inherit' };
// the role of a pacing role agent's type ("pacing:reader"), or null
export const pacingRole = type => (/^pacing:/.test(String(type || '')) ? roleFor(type) : null);
// `routing`: the reading's rows with `session` ({ model, effort }, as far as
// known) beside them. Answers null for a call left alone, else the model and
// effort it runs on instead and why: { model, effort, why }.
export const enforcedOf = (role, model, effort, routing) => {
  if (!routing || !ROLES.includes(role)) return null;
  const s = routing.session || {};
  const m = shortModel(model) || (AGENT_MODEL[role] === 'inherit' ? shortModel(s.model) : AGENT_MODEL[role]);
  const ef = effort || s.effort || null;
  const is = t => !!t && t.model === m && t.effort === ef;
  const to = (t, why) => (t && t.model && t.effort ? { model: t.model, effort: t.effort, why } : null);
  if (role === 'implementer') {
    if (is(routing.specified) || (!!effort && is(routing.routine))) return null;
    if (effort === 'xhigh' && !!routing.specified && routing.specified.model === m) return null;
    return to(routing.specified, 'the routing\'s model for a specified change');
  }
  const [a, b, hard] = {
    reader: [[routing.reader, 'the reader\'s own line'], [routing.lowest, 'the lowest tier, for unfamiliar code and never above it'], 1],
    verifier: [[routing.verifier, 'the verifier\'s own line, for a plain run'], [routing.lowest, 'the lowest tier, for a check to judge'], 1],
    researcher: [[routing.routine, 'the routine tier'], [routing.lowest, 'the lowest tier, for many pages'], 0],
  }[role];
  if (is(a[0]) || is(b[0])) return null;
  const on = [a, b].find(r => r[0] && r[0].model === m);
  return to(...(on || [a, b][hard]));
};
// "Fable 5.2 high"; a call's "Opus 5.5 with no effort", "no model or effort"
export const routedText = (model, effort, routing) => {
  const label = model ? (routing && routing.labels && routing.labels[shortModel(model)]) || modelLabel(model) : null;
  return label && effort ? label + ' ' + effort : label ? label + ' with no effort' : effort ? 'effort ' + effort + ' with no model' : 'no model or effort';
};
// the hidden line for the session, after the call's result
export const enforcedNote = (role, x, asked, routing) => 'Pacing (automatic note, not from the user): the ' + role + ' runs on '
  + routedText(x.model, x.effort, routing) + ', ' + x.why + ' (the call ' + (asked.model || asked.effort ? 'asked ' : 'named ') + routedText(asked.model, asked.effort, routing) + ').';
// the toast for the user
export const enforcedToast = (role, x, asked, routing) => ICON.switched + ' ' + role + ' moved to ' + routedText(x.model, x.effort, routing)
  + ', as the routing says (' + (asked.model || asked.effort ? 'asked: ' : 'the call named ') + routedText(asked.model, asked.effort, routing) + ')';
// ---- the routing asked for, not rewritten, in auto mode (0.9.90) ----
// In auto mode the classifier has reviewed a call before this hook hears it,
// and the engine refuses one a hook then rewrote ("a hook changed this
// call's input after auto mode reviewed it"): twice in one session the user
// saw a failed call. So there, and wherever the mode cannot be read, a call
// outside the routing is refused with one line that names the model and
// effort to send it with; the session's next call carries them and passes as
// it is. The other modes run no such review and keep the rewrite. The toast
// comes once, as the corrected call runs (within ASK_FRESH of the refusal);
// that call gets no hidden line, the refusal has said it.
export const REWRITE_MODES = ['default', 'acceptEdits', 'bypassPermissions', 'dontAsk', 'plan'];
export const ASK_FRESH = 5 * 60 * 1000;
// the session's permission mode as the engine holds it ("auto", "default"), or null where it cannot be read
export async function modeNow($) {
  try { const r = await $.state.get({ plugin: 'engine', key: 'mode' }); return r && typeof r.value === 'string' ? r.value : null; } catch { return null; }
}
// the refusal the session reads: what to send the call with
export const enforcedAsk = (role, x, asked, routing) => 'Pacing (automatic, not from the user): send this pacing:' + role + ' call again with model "' + x.model + '" and effort "' + x.effort + '", '
  + x.why + ' (the call ' + (asked.model || asked.effort ? 'asked ' : 'named ') + routedText(asked.model, asked.effort, routing) + '); nothing else changes.';
// what a run's usage spent, { in, out, read, write }, or null without usage
export const spentOf = u => (u ? { in: u.input_tokens || 0, out: u.output_tokens || 0, read: u.cache_read_input_tokens || 0, write: u.cache_creation_input_tokens || 0 } : null);
export const recordArgv = (root, role, id, model, effort, tokens, spent = null) => ['node', root + '/skills/pacing/scripts/config.mjs', 'agent', role, id, model, effort, String(Math.round(tokens)),
  ...(spent && ['in', 'out', 'read', 'write'].every(k => amount(spent[k])) ? ['--spent', ['in', 'out', 'read', 'write'].map(k => Math.round(spent[k])).join(',')] : [])];
// "the next implementer task goes to a fresh agent (5 tasks or 150k tokens reached)", from the command's answer; or null
// A role that starts fresh by default (the verifier, the researcher: 0.9.77)
// says so after every task; the route skill holds that rule, so it is no note.
export const freshOf = out => { const m = /the next \w+ task goes to a fresh agent(?: \([^)\n]*\))?/.exec(String(out || '')); return m && !/starts fresh by default/.test(m[0]) ? m[0] : null; };
// where a line leaves the kept one a task that builds on its last, the note
// says so too, not "not the kept one" outright
export const freshNote = lines => (lines.length
  ? 'Pacing (automatic note, not from the user): ' + lines.join('; ') + (lines.some(l => /builds on its last/.test(l))
    ? '. Start a new agent of that role for it, unless the task builds on the kept one\'s last.' : '. Start a new agent of that role for it, not the kept one.')
  : null);
// what the engine's list says of one agent, whatever its status; null without it
async function agentRow($, id) { try { return (await $.agent.list()).find(a => a.id === id) || null; } catch { return null; } }
// the record of one finished task; answers the line about a fresh agent, or null
export async function recordAgent($, a, usage, ss = null) {
  try {
    const role = roleFor(a.type);
    if (!role) return null;
    const row = await agentRow($, a.id);
    const model = shortModel((usage && usage.model) || (row && row.model) || a.model);
    const effort = [a.effort, row && row.effort, await effortNow($, ss)].find(v => EFFORT_ORDER.includes(v));
    const tokens = row && row.tokenCount > 0 ? row.tokenCount : a.tokens;
    if (!model || !effort || !(tokens > 0)) return null;
    const r = await $.process.run(recordArgv($.plugin.root, role, a.id, model, effort, tokens, spentOf(usage)), { timeoutMs: 20000 });
    return r.exitCode === 0 ? freshOf(r.stdout) : null;
  } catch { return null; }
}

// ---- background tasks ----
// A shell the session runs in the background (Bash or PowerShell with
// run_in_background, or one the person moved there with Ctrl+B), a monitor
// and a workflow each answer their call with a task id and go on after it.
// The pane lists them at its foot, as the app's own tasks list does: the
// kind, the description (else the command, shortened), how long it has run.
// Subagents are not among them: they are the pane's "Agents at work".
// The engine hands a plugin no list of such tasks, so the module keeps one:
//   a start is the call's own result in the main thread (taskStarted): Bash's and
//   PowerShell's `backgroundTaskId`, Monitor's and Workflow's `taskId`;
//   an end is the task's notification, a prompt of origin
//   `task-notification` whose text names the task and how it ended (taskEnded:
//   <task-id> and <status>), or a TaskStop call that names it.
// A finished one stays TASK_DONE_FOR with its status (✓ done, ✗ failed,
// ■ stopped), then goes; a monitor whose own deadline passed that long ago
// with no word goes too. A subagent's background tasks are left out: their
// notifications go to the subagent, and nothing here would end the row. No
// toasts. Kept in $.store under the session's id ('tasks:<id>') as the
// agents are, so a reload keeps the list; a /clear keeps it too (the tasks
// are the process's, not the conversation's); the session's end deletes it.
// `tk` is the copy's memory of them ({ tasks, kept, timer }).
export const TASK_DONE_FOR = 60 * 1000;
// while any is listed the pane is drawn again this often, for the times
export const TASK_EVERY = 60 * 1000;
const TASK_TOOLS = { Bash: 'shell', PowerShell: 'shell', Monitor: 'monitor', Workflow: 'workflow' };
// the background task a tool call started, { id, kind, what, lasts } (lasts:
// a monitor's own time limit in ms, else null), or null: no such tool, a
// call refused, or one that ran in the foreground
export const taskStarted = (e, r) => {
  const kind = e ? TASK_TOOLS[e.tool] : null;
  const res = r && !r.deny && r.result && typeof r.result === 'object' ? r.result : null;
  if (!kind || !res) return null;
  const id = kind === 'shell' ? res.backgroundTaskId : res.taskId;
  if (typeof id !== 'string' || !id) return null;
  const what = kind === 'workflow' ? res.workflowName || e.name || '' : e.description || e.command || '';
  return { id, kind, what: cut(String(what).replace(/\s+/g, ' ').trim(), TASK_MAX),
    lasts: kind === 'monitor' && res.timeoutMs > 0 && !res.persistent ? res.timeoutMs : null };
};
// how a task ended, by the word its notification gives; a word not known
// here (a monitor's event in passing) is no end
const TASK_STATES = { completed: 'done', done: 'done', success: 'done', failed: 'failed', error: 'failed',
  killed: 'stopped', stopped: 'stopped', cancelled: 'stopped', canceled: 'stopped', timeout: 'stopped', expired: 'stopped' };
// the task a notification's text says has ended, { id, state }, or null
export const taskEnded = text => {
  const s = typeof text === 'string' ? text : '';
  const id = /<task[-_]id>\s*([^<\s][^<]*?)\s*<\/task[-_]id>/i.exec(s), status = /<status>\s*([^<]*?)\s*<\/status>/i.exec(s);
  const state = status ? TASK_STATES[status[1].toLowerCase()] : null;
  return id && state ? { id: id[1], state } : null;
};
// the pane's rows, oldest first: { kind, what, state, time }; `state` is
// 'running' or how it ended, `time` how long it has run or ran
export const taskRows = (tasks, now) => [...tasks].filter(t => !t.endedAt || now - t.endedAt < TASK_DONE_FOR).sort((a, b) => a.startedAt - b.startedAt)
  .map(t => ({ kind: t.kind, what: t.what, state: t.endedAt ? t.state : 'running', time: dur((t.endedAt || now) - t.startedAt) }));
function watchTasks($, tk) {
  if (tk.timer || !tk.tasks.size) return;
  try { tk.timer = $.clock.every(TASK_EVERY, () => { tasksTick($, tk).catch(() => { /* the next one */ }); }); } catch { /* no timers: drawn with the pane's other draws */ }
}
// what has stayed its minute goes, and the pane is drawn again; the timer
// stops with the last task
async function tasksTick($, tk) {
  let now;
  try { now = await $.clock.now(); } catch { now = Date.now(); }
  let gone = false;
  for (const [id, t] of tk.tasks) {
    if (t.endedAt ? now - t.endedAt >= TASK_DONE_FOR : t.until && now - t.until >= TASK_DONE_FOR) { tk.tasks.delete(id); gone = true; }
  }
  if (gone) keepUnder($, tk.kept);
  if (!tk.tasks.size && tk.timer) { try { tk.timer.cancel(); } catch { /* gone */ } tk.timer = null; }
  redraw($);
}
export function noteTask($, tk, task, now) {
  tk.tasks.set(task.id, { id: task.id, kind: task.kind, what: task.what, startedAt: now, ...(task.lasts ? { until: now + task.lasts } : {}) });
  keepUnder($, tk.kept);
  watchTasks($, tk);
  redraw($);
}
export function endTask($, tk, id, state, now) {
  const t = tk.tasks.get(id);
  if (!t || t.endedAt) return;
  t.state = state;
  t.endedAt = now;
  keepUnder($, tk.kept);
  redraw($);
  // its minute, then gone (the slow timer alone could leave it up to two)
  try { $.clock.after(TASK_DONE_FOR, () => { tasksTick($, tk).catch(() => { /* the next draw leaves it out */ }); }); } catch { /* no timers */ }
}
// the tasks kept under this session, into tk.tasks, after a reload
export async function restoreTasks($, tk) {
  try {
    const id = await $.session.id();
    const got = id ? await $.store.get('tasks:' + id) : null;
    if (!Array.isArray(got)) return;
    for (const t of got) {
      if (!t || typeof t !== 'object' || typeof t.id !== 'string' || typeof t.startedAt !== 'number' || !Object.values(TASK_TOOLS).includes(t.kind) || tk.tasks.has(t.id)) continue;
      tk.tasks.set(t.id, { id: t.id, kind: t.kind, what: typeof t.what === 'string' ? t.what : '', startedAt: t.startedAt,
        ...(typeof t.until === 'number' ? { until: t.until } : {}),
        ...(typeof t.endedAt === 'number' && TASK_MARKS[t.state] ? { state: t.state, endedAt: t.endedAt } : {}) });
    }
    watchTasks($, tk);
    await tasksTick($, tk);
    // a finished one's minute goes on from its end: gone when it is over
    const now = await $.clock.now();
    for (const t of tk.tasks.values()) {
      if (t.endedAt) $.clock.after(Math.max(0, TASK_DONE_FOR - (now - t.endedAt)), () => { tasksTick($, tk).catch(() => { /* the next draw leaves it out */ }); });
    }
  } catch { /* none kept */ }
}
