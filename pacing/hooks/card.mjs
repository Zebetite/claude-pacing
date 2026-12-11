// An agent's work as its hover card tells it (what it said, the tools it
// called), and its progress: estimated from runs alike, or the parts it
// says it has finished. Part of the hooks module (see common.mjs).

import { cut } from './common.mjs';

// ---- an estimate of a running agent's progress ----
// By time only: the engine gives an agent's tokens when its run ends, not
// while it runs. How long it has run against the median of that agent
// type's recent finished runs (kept in $.store, the last RUNS_KEPT per
// type): shown from RUNS_NEEDED runs on, as "~60%", and never above EST_CAP
// while it runs, so it never claims to be done. A rough guess from how long
// that kind of agent usually takes, not a measure of the work done.
export const RUNS_KEPT = 20;
export const RUNS_NEEDED = 3;
export const EST_CAP = 95;
export const median = xs => {
  const s = [...xs].sort((a, b) => a - b), n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null;
};
export const estimateOf = (runs, elapsed) => (!Array.isArray(runs) || runs.length < RUNS_NEEDED ? null
  : Math.min(EST_CAP, Math.max(0, Math.round((100 * elapsed) / Math.max(1000, median(runs))))));
export const keepRuns = (runs, ms) => [...(Array.isArray(runs) ? runs : []), ms].slice(-RUNS_KEPT);
// what a running agent is doing, from its latest tool call: a word or two
const STEPS = { Read: 'reading', Grep: 'searching', Glob: 'searching', Bash: 'running', Edit: 'editing', Write: 'editing',
  NotebookEdit: 'editing', WebFetch: 'on the web', WebSearch: 'on the web', Agent: 'delegating', TodoWrite: 'planning' };
export const stepOf = tool => STEPS[tool] || (String(tool || '').startsWith('mcp__') ? 'a tool' : String(tool || '').toLowerCase().slice(0, 12));
// ---- an agent's work, as its hover card tells it ----
// The card reads like the app's own view of an agent (the user's word,
// 0.9.84, with a picture of it: "agent tooltip should show this"), oldest
// first: what the agent said, a line to a message (its first line), and
// between them one row for each run of tool calls, in a few words:
//   Ran a command, read readings.mjs
//   Now the tests.
//   Ran 6 commands, 1 failed  +56 −67
//   Running node tests and kit tests
// A run's words name each kind of call in the order it first came: "ran a
// command" or "ran N commands" (Bash, PowerShell), "read <file>" or "read N
// files", "edited <file>" or "edited N files" (Edit, Write, NotebookEdit),
// "searched for <pattern>" or "searched for N patterns" (Grep, Glob,
// WebSearch), "fetched <host>" or "fetched N pages", "used <tool>" or "used
// N tools" (anything else); the first word capitalised, then ", N failed"
// where calls failed (a refusal too), and beside it the lines its edits
// added and took out (`add`, `del`: an Edit's new_string and old_string, a
// Write's content as added). The call under way last, in its own words
// (`underText`): a shell call's description itself, a common verb it
// leads with in its -ing form ("Run the tests" -> "Running the tests"),
// else "Running <command>"; "Reading <file>",
// "Editing <file>", "Writing <file>", "Searching for <pattern>", "Fetching
// <host>", "Using <tool>".
// Nothing is read for it: an agent's text is the `answer` of each of its
// steps (turn.step, by `agentId`), and its calls are tool.call, the result
// telling a failure; the last CARD_ROWS rows are kept (`feed`, with `under`,
// the calls under way) in the agent's record in memory alone, not among
// what the store keeps (KEPT): a reload starts them again, and a kept agent
// sent its next task has a new record and a new list. A part report (a
// shell call running `config.mjs part <done> <total>` and nothing else, see
// "real progress") is no call here: the card never shows it.
export const CARD_ROWS = 10;
export const STEP_MAX = 80;
// an agent's message as the card shows it: at most this long (the card cuts it at its width)
export const SAID_MAX = 200;
const oneLine = s => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');
const fileOf = p => (typeof p === 'string' ? p.split(/[\\/]/).filter(Boolean).pop() || '' : '');
// whether a shell call's description says a part and no more
const PART_SAID = /\b(?:parts?|steps?)\s+\d{1,3}(?:\s*(?:of|\/)?\s*\d{1,3})?\b/gi;
const PART_FILL = /\b(?:report(?:s|ing|ed)?|mark(?:s|ing|ed)?|say(?:s|ing)?|said|tell(?:s|ing)?|not(?:e|es|ing|ed)|record(?:s|ing|ed)?|pacing(?:'s)?|progress|done|finished|complete(?:d)?|as|is|are|the|an?|of|to|for|that|this|its?|task|brief|first|start(?:s|ed)?|now)\b/gi;
const onlyPart = said => { const rest = said.replace(PART_SAID, ' '); return rest !== said && !rest.replace(PART_FILL, ' ').replace(/[^\p{L}\p{N}]+/gu, ''); };
const hostOfUrl = url => (/^[a-z][\w+.-]*:\/\/(?:[^/@\s]*@)?([^/:?#\s]+)/i.exec(oneLine(url)) || [])[1] || oneLine(url);
const SHELLS = ['Bash', 'PowerShell'];
// what a shell call says it does: its description, else its command; with a
// part report in it, the rest of the command, or '' where that is all
const shellSaid = e => {
  const said = oneLine(e.description), command = typeof e.command === 'string' ? e.command : '';
  if (!PART_CALL.test(command)) return said || oneLine(command);
  if (said && !onlyPart(said)) return said;
  return oneLine(command.split(/\s*(?:;|&&|\|\||\n)\s*/).filter(c => c.trim() && !PART_CALL.test(c)).join('; '));
};
const partOnly = e => SHELLS.includes(e.tool) && PART_CALL.test(String(e.command || '')) && !shellSaid(e);
// a description's leading verb, where it is a common one, in its -ing form;
// any other first word (one in -ing already) as it is
const INGS = { run: 'Running', read: 'Reading', check: 'Checking', build: 'Building', test: 'Testing', install: 'Installing', list: 'Listing',
  find: 'Finding', search: 'Searching', fetch: 'Fetching', write: 'Writing', edit: 'Editing', start: 'Starting', stop: 'Stopping',
  commit: 'Committing', show: 'Showing', get: 'Getting', copy: 'Copying', move: 'Moving', delete: 'Deleting' };
export const ingOf = said => {
  const m = /^(\p{L}+)(\s.*)?$/su.exec(said);
  const ing = m && Object.prototype.hasOwnProperty.call(INGS, m[1].toLowerCase()) ? INGS[m[1].toLowerCase()] : null;
  return ing ? (m[1][0] === m[1][0].toLowerCase() ? ing.toLowerCase() : ing) + (m[2] || '') : said;
};
const toolName = t => (String(t).startsWith('mcp__') ? String(t).split('__').pop() || 'a tool' : String(t));
// the call under way in its own words; '' for a part report
export const underText = e => {
  if (!e || typeof e.tool !== 'string' || !e.tool || partOnly(e)) return '';
  const tool = e.tool, file = fileOf(e.file_path || e.notebook_path), pattern = oneLine(e.pattern || e.query);
  const said = SHELLS.includes(tool) ? oneLine(e.description) : '';
  const own = said && !(PART_CALL.test(String(e.command || '')) && onlyPart(said));
  const s = SHELLS.includes(tool) ? (own ? ingOf(said) : 'Running ' + (shellSaid(e) || 'a command'))
    : tool === 'Read' ? 'Reading ' + (file || 'a file')
    : tool === 'Edit' || tool === 'NotebookEdit' ? 'Editing ' + (file || 'a file')
    : tool === 'Write' ? 'Writing ' + (file || 'a file')
    : tool === 'Grep' || tool === 'Glob' || tool === 'WebSearch' ? 'Searching' + (pattern ? ' for ' + pattern : '')
    : tool === 'WebFetch' ? 'Fetching ' + (hostOfUrl(e.url) || 'a page')
    : 'Using ' + toolName(tool);
  return cut(s, STEP_MAX);
};
// a run of calls: the kinds in the order they came, what each touched, and
// the failures and lines of the whole run
const KIND = tool => (SHELLS.includes(tool) ? 'ran' : tool === 'Read' ? 'read' : ['Edit', 'Write', 'NotebookEdit'].includes(tool) ? 'edited'
  : ['Grep', 'Glob', 'WebSearch'].includes(tool) ? 'searched' : tool === 'WebFetch' ? 'fetched' : 'used');
const linesIn = s => (typeof s === 'string' && s ? s.split('\n').length - (s.endsWith('\n') ? 1 : 0) : 0);
const plus = (list, v) => (list.includes(v) ? list : [...list, v]);
const RUN_NONE = { order: [], ran: 0, read: [], edited: [], searched: [], fetched: [], used: [], failed: 0, add: 0, del: 0 };
// the run after one more call `e`, its result `r`
export const callsWith = (run, e, r) => {
  const was = run || RUN_NONE;
  if (!e || typeof e.tool !== 'string' || !e.tool || partOnly(e)) return was;
  const kind = KIND(e.tool), failed = !!(r && (r.isError || r.deny));
  const n = { ...was, order: plus(was.order, kind), failed: was.failed + (failed ? 1 : 0) };
  if (kind === 'ran') n.ran = was.ran + 1;
  else if (kind === 'read' || kind === 'edited') n[kind] = plus(was[kind], fileOf(e.file_path || e.notebook_path));
  else if (kind === 'searched') n.searched = plus(was.searched, oneLine(e.pattern || e.query));
  else if (kind === 'fetched') n.fetched = plus(was.fetched, hostOfUrl(e.url));
  else n.used = plus(was.used, toolName(e.tool));
  if (!failed && (e.tool === 'Edit' || e.tool === 'Write')) {
    n.add = was.add + linesIn(e.tool === 'Write' ? e.content : e.new_string);
    n.del = was.del + (e.tool === 'Edit' ? linesIn(e.old_string) : 0);
  }
  return n;
};
// one thing by its name, several by their count: "read a.mjs", "read 3 files"
const few = (list, verb, one, many) => verb + ' ' + (list.length > 1 ? list.length + ' ' + many : list[0] || 'a ' + one);
export const callsText = run => {
  if (!run || !Array.isArray(run.order) || !run.order.length) return '';
  const s = run.order.map(k => (k === 'ran' ? (run.ran === 1 ? 'ran a command' : 'ran ' + run.ran + ' commands')
    : k === 'read' ? few(run.read, 'read', 'file', 'files')
    : k === 'edited' ? few(run.edited, 'edited', 'file', 'files')
    : k === 'searched' ? few(run.searched, 'searched for', 'pattern', 'patterns')
    : k === 'fetched' ? few(run.fetched, 'fetched', 'page', 'pages')
    : few(run.used, 'used', 'tool', 'tools'))).join(', ') + (run.failed ? ', ' + run.failed + ' failed' : '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
// an agent's message as one line: its first line with words, markdown marks left out
export const saidOf = text => {
  if (typeof text !== 'string') return '';
  const line = text.split('\n').map(l => oneLine(l.replace(/^\s*(?:#+|[-*>]|\d+[.)])\s+/, '').replace(/\*\*|__|`/g, ''))).find(Boolean) || '';
  return cut(line, SAID_MAX);
};
// the card's rows after a call ended (it joins the run it follows) and after
// a message; the last CARD_ROWS, the list handed in left as it was
export const feedCall = (feed, e, r) => {
  const was = Array.isArray(feed) ? feed : [], last = was[was.length - 1];
  if (!e || typeof e.tool !== 'string' || !e.tool || partOnly(e)) return was;
  if (last && last.calls) return [...was.slice(0, -1), { calls: callsWith(last.calls, e, r) }];
  return [...was, { calls: callsWith(null, e, r) }].slice(-CARD_ROWS);
};
export const feedSaid = (feed, text) => {
  const was = Array.isArray(feed) ? feed : [], said = saidOf(text);
  return said ? [...was, { said }].slice(-CARD_ROWS) : was;
};
const est = (a, now) => estimateOf(a.runs, now - a.startedAt);
export const estText = (a, now) => (est(a, now) == null ? '' : '~' + est(a, now) + '%');
// ---- real progress: the parts an agent says it has finished ----
// A task in several parts: the agent says so itself, by running
// `node <...>/scripts/config.mjs part <done> <total>` in a Bash call as each
// part is finished (its role text asks for it; the command prints one line).
// The module sees every tool call of an agent with the agent's id, which is
// where the step comes from, and reads the two numbers off the command.
// Then "step 2 of 4" (the user's word for a part) shows wherever the
// estimate "~60%" would: the row, /pacing-status; and in
// the same place in what gives way without room (first). An agent that never says a part
// keeps the estimate by time. Where an agent keeps the build's own to-do
// list (TodoWrite, the whole list in each call) and said no part itself, the
// finished entries of that list are its parts. TaskCreate and TaskUpdate are
// not read: they change one entry of a list the session shares, and the id
// of a new entry is in the call's result, not in what the module sees.
const PART_CALL = /config\.mjs["']?\s+part\s+(\d{1,3})\s+(\d{1,3})(?!\d)/;
// the parts after this tool call of the agent: `was`, unless the call says them
export const partOf = (e, was = null) => {
  if (e && e.tool === 'Bash' && typeof e.command === 'string') {
    const m = PART_CALL.exec(e.command);
    if (m && +m[2] >= 1 && +m[1] <= +m[2]) return { done: +m[1], total: +m[2], said: true };
  }
  if (e && e.tool === 'TodoWrite' && Array.isArray(e.todos) && e.todos.length && !(was && was.said)) {
    return { done: e.todos.filter(t => t && t.status === 'completed').length, total: e.todos.length };
  }
  return was;
};
// An agent's own task list, as the app's Running panel shows it ("8 tasks"
// under the agent), for the pane's Background tasks frame (the user's word,
// 0.9.66): [{ id, text, status }], status 'pending', 'in_progress' or
// 'completed'. After a tool call of the agent: the list as it stands now,
// or null where the call changed nothing. TodoWrite gives the whole list;
// TaskCreate one entry, its id in the result (`r`, once the call has run);
// TaskUpdate one entry by its id ('deleted' takes it out). A refused or
// failed call changes nothing.
export const todoOf = (list, e, r) => {
  if (!e || (r && (r.deny || r.isError))) return null;
  const was = Array.isArray(list) ? list : [];
  if (e.tool === 'TodoWrite' && Array.isArray(e.todos)) {
    return e.todos.filter(t => t && typeof t.content === 'string').map((t, i) => ({ id: 'todo-' + i, text: t.content, status: t.status || 'pending', ...(typeof t.activeForm === 'string' && t.activeForm ? { doing: t.activeForm } : {}) }));
  }
  if (e.tool === 'TaskCreate') {
    const task = r && r.result && r.result.task;
    if (!task || task.id == null) return null;
    return [...was.filter(t => t.id !== String(task.id)), { id: String(task.id), text: String(task.subject || e.subject || ''), status: 'pending', ...(typeof e.activeForm === 'string' && e.activeForm ? { doing: e.activeForm } : {}) }];
  }
  if (e.tool === 'TaskUpdate' && e.taskId != null) {
    const id = String(e.taskId);
    if (!was.some(t => t.id === id)) return null;
    if (e.status === 'deleted') return was.filter(t => t.id !== id);
    return was.map(t => (t.id !== id ? t : { ...t, ...(typeof e.subject === 'string' && e.subject ? { text: e.subject } : {}), ...(typeof e.activeForm === 'string' && e.activeForm ? { doing: e.activeForm } : {}), ...(['pending', 'in_progress', 'completed'].includes(e.status) ? { status: e.status } : {}) }));
  }
  return null;
};
export const partText = a => (a && a.part ? 'step ' + a.part.done + ' of ' + a.part.total : '');
// what shows of an agent's progress: its parts, else the estimate
export const progText = (a, now) => partText(a) || estText(a, now);
// the same as a figure for the pane, beside the agent's bar: "2/4", else "~60%"
export const progFigure = (a, now) => (a && a.part && a.part.total >= 1 ? Math.min(a.part.done, a.part.total) + '/' + a.part.total : estText(a, now));
