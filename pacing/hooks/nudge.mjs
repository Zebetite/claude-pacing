// The nudge when the session does an agent's work itself (0.9.83).
// Part of the hooks module (see common.mjs).

import { USAGE_TOOL, enforceOn, nudgeOn } from './meters.mjs';
import { SESSIONS_TOOL, ROUTING_FRESH, routedText } from './agents.mjs';

// ---- a nudge when the session does an agent's work itself (0.9.83) ----
// The routing sends a specified change of several files or more than a few
// minutes to pacing:implementer, bulky reading to pacing:reader and runs
// to pacing:verifier, and the hold above acts only once the session starts
// an agent: a session that starts none was told nothing (live: a long
// session on Opus 5.5 high wrote and edited scripts itself all day, 4
// Writes, 6 Edits and 39 shell commands, with no subagent since the
// morning). So three things the main thread does itself are counted per
// turn (from one prompt to the next), in the hook that watches every call:
// - its edits: the Write, Edit and NotebookEdit calls that ran, on files
//   that are work (workFile). Which folder that work lies in is not asked:
//   a session started in one folder edits a sibling it was given as an
//   added directory, the engine lists no added directories, and held to
//   its own root such a session was never told (two real sessions
//   replayed: every edit "outside"). Left out instead is what is no work
//   by its path: a `.claude` folder anywhere in it (memory, pacing's notes,
//   a project's settings) and the Claude app's own data (a `Claude-Data`
//   folder, AppData/Roaming/Claude). Everything else counts, a temp folder
//   too: one of those sessions wrote its probe scripts in its scratchpad
//   (24 edits), work an implementer could do. A big change alone (0.9.87,
//   the user's word: "should nudge not nudge to implementer when low calls
//   then?"): NUDGE_FILES files or NUDGE_EDITS edits in the turn, and only
//   while the session's context (the figure the module holds, the last
//   turn's) is over NUDGE_CONTEXT tokens: a small session's own edits cost
//   less than an implementer's start, and a change of that size in a large
//   one is what keeps its context growing. No figure, no edit line;
// - the output it reads: the length of each result's text as the model
//   reads it (`text` on what `next(e)` gives, a string's length and no
//   more), whatever the tool, a failed call's too. One result over
//   NUDGE_OUT characters, or the turn's results over NUDGE_TURN_OUT in
//   all. Not counted is what is no reading to hand over (NOT_READING): an
//   agent's or a workflow's report, a skill's text, a tool search, and the
//   module's own reads of the usage and the sessions;
// - a long run: a foreground Bash or PowerShell call (no
//   `run_in_background`) that took over NUDGE_RUN, timed around `next(e)`
//   with the hooks' clock. (That holds the wait for the person's answer
//   where the call was asked about; the run alone is `tool.run`'s to time,
//   an event engines before 2.1.330 do not have: a module that hooks it
//   does not load there.)
// The call that reaches one of them gets one hidden line after its result,
// naming what the session did and, for each, the role agent that work goes
// to with the model and effort the routing gives it (workNudge). The call
// itself is never refused or changed. Once a turn, and not again within
// NUDGE_GAP in the session (the time it was last said is kept under the
// session's id, 'nudge:<id>', and in the copy's memory `ed`). Not said:
// for a subagent's calls (`e.agentId`), nor where the hold above moves nothing (no routing ROUTING_FRESH young, none
// at "stop", `/pacing enforce off`), nor after `/pacing nudge off` (0.9.91:
// the line's own setting, workNudge; a new install starts with it off); the
// count goes on meanwhile, and the
// session's next call gets the line once those hold, naming all that
// applies by then. A call costs a count, a look at its path or its text's
// length, and for a foreground shell call the clock: the setting is asked
// only from the call that reaches a count, the store only when the line
// is due.
export const EDIT_TOOLS = ['Write', 'Edit', 'NotebookEdit'];
export const SHELL_TOOLS = ['Bash', 'PowerShell'];
export const NUDGE_FILES = 6;
export const NUDGE_EDITS = 15;
export const NUDGE_CONTEXT = 150000;
export const NUDGE_OUT = 20000;
export const NUDGE_TURN_OUT = 50000;
export const NUDGE_RUN = 60 * 1000;
export const NUDGE_GAP = 30 * 60 * 1000;
const NOT_READING = ['Agent', 'Workflow', 'Skill', 'ToolSearch', USAGE_TOOL, SESSIONS_TOOL];
// a path as it is compared: forward slashes, none at the end; a Windows
// path (a drive or a share) in lower case
const pathKey = p => { const s = String(p).replace(/\\/g, '/').replace(/\/+$/, ''); return /^([a-z]:|\/\/)/i.test(s) ? s.toLowerCase() : s; };
// Whether an edited file is work, by its path alone (slashes either way,
// any case): not one with a `.claude` or a `Claude-Data` folder in it, nor
// one under AppData/Roaming/Claude.
const NOT_WORK = /(^|\/)(\.claude|claude-data|appdata\/roaming\/claude)(\/|$)/;
export const workFile = file => typeof file === 'string' && !!file && !NOT_WORK.test(file.replace(/\\/g, '/').toLowerCase());
// the turn's count as it starts: the files and the edits, the characters
// read (`out`) and the largest result (`most`), the longest run in ms,
// whether the line was said
export const turnCount = () => ({ files: new Set(), edits: 0, out: 0, most: 0, run: 0, said: false });
// What the turn's count has reached: { out, run, edits }, the characters
// read, the longest run in ms and the edits, each 0 where it is under its
// count (the edits also while `context`, the session's tokens, is not over
// NUDGE_CONTEXT or not known); null where all are.
export const nudgeBy = (ed, context = null) => {
  const big = typeof context === 'number' && context > NUDGE_CONTEXT;
  const by = { out: ed.most > NUDGE_OUT || ed.out > NUDGE_TURN_OUT ? ed.out : 0, run: ed.run > NUDGE_RUN ? ed.run : 0,
    edits: big && (ed.files.size >= NUDGE_FILES || ed.edits >= NUDGE_EDITS) ? ed.edits : 0 };
  return by.out || by.run || by.edits ? by : null;
};
// The hidden line for the session, after the call's result: what it did
// itself this turn (`by`, see nudgeBy), a clause each, then where each of
// those goes, on the model and effort of the routing's row for it: reading
// and runs at less cost, a big change to keep the session's context small.
const listed = xs => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0] || '');
const onRow = (row, routing) => (row && row.model && row.effort ? ' on ' + routedText(row.model, row.effort, routing) : '');
export const workNudge = (by, routing) => {
  const did = [], goes = [];
  if (by.out) {
    did.push('read ' + Math.round(by.out / 1000) + 'k characters of output');
    goes.push(['bulky reading (files, logs, searches)', 'pacing:reader' + onRow(routing.reader, routing)]);
  }
  if (by.run) {
    did.push('ran a ' + Math.max(1, Math.round(by.run / 60000)) + '-minute command');
    goes.push(['a run over a minute (tests, probes, builds)', 'pacing:verifier' + onRow(routing.verifier, routing)]);
  }
  if (by.edits) did.push('made ' + by.edits + ' edits');
  const where = listed(goes.map(([what, to], i) => what + (i ? ' to ' : ' goes to ') + to));
  return 'Pacing (automatic note, not from the user): this turn the session itself ' + listed(did) + '. '
    + (goes.length ? where.charAt(0).toUpperCase() + where.slice(1) + ', so ' + (goes.length > 1 ? 'they run' : 'it runs') + ' beside the session at less cost. ' : '')
    + (by.edits ? 'A specified change of several files or more than a few minutes goes to pacing:implementer' + onRow(routing.specified, routing)
      + ': a change this size runs beside the session and keeps its context small. ' : '')
    + 'Unless it needs the user\'s input on the way, hand that work over.';
};
// whether the line may be said now: not within NUDGE_GAP of the last one in this session
async function nudgeDue($, ed, now) {
  if (ed.saidAt !== null && now >= ed.saidAt && now - ed.saidAt < NUDGE_GAP) return false;
  try {
    const id = await $.session.id();
    if (id) {
      const at = await $.store.get('nudge:' + id);
      if (typeof at === 'number' && now >= at && now - at < NUDGE_GAP) { ed.saidAt = at; return false; }
      await $.store.set('nudge:' + id, now);
    }
  } catch { /* no store or no id: this copy's own memory */ }
  ed.saidAt = now;
  return true;
}
// One call of the main thread, answered (`r`): counted, and the line for
// the session where this one reaches a count, else null. `ed`: the turn's
// count (turnCount) and when the line was last said. `began`: when a
// foreground shell call was handed on, null for any other call. `context`:
// the session's tokens as the module holds them, or null.
export async function workNote($, ed, e, r, began, reading, context = null) {
  if (!r || r.deny || NOT_READING.includes(e.tool)) return null;
  let now = null;
  if (EDIT_TOOLS.includes(e.tool) && !r.isError) {
    const file = e.tool === 'NotebookEdit' ? e.notebook_path : e.file_path;
    if (workFile(file)) { ed.edits++; ed.files.add(pathKey(file)); }
  }
  if (typeof r.text === 'string') { ed.out += r.text.length; if (r.text.length > ed.most) ed.most = r.text.length; }
  if (began !== null) {
    now = await $.clock.now();
    if (now - began > ed.run) ed.run = now - began;
  }
  const by = ed.said ? null : nudgeBy(ed, context);
  if (!by) return null;
  const routing = reading && reading.level !== 'stop' ? reading.routing : null;
  if (!routing) return null;
  if (now === null) now = await $.clock.now();
  const age = now - Date.parse(routing.at);
  if (!(age >= 0 && age < ROUTING_FRESH) || !(await enforceOn($)) || !(await nudgeOn($)) || !(await nudgeDue($, ed, now))) return null;
  ed.said = true;
  return workNudge(by, routing);
}
