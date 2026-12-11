import { paneView, TASK_MARKS, agentTranscriptView } from './pane.mjs';
import { AGENT_PANE_ID, AGENT_LAST, AGENT_READ_GAP, agentRowsOf, agentStatusText } from './agentview.mjs';
import { quietCopy } from './copy.mjs';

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

// a reading at least this often while turns run: each takes off what every
// local session spent since the meter last moved (budget.mjs), so "Budget
// tokens" in every session follows the spending within minutes
const MIN_GAP = 10 * 60 * 1000;

// ---- a toast by its kind ----
// A toast takes a text and how long it stays, nothing else: no colour, no
// icon, no style (ToastOptions). So each toast leads with one emoji for its
// kind, the same everywhere, and its colour carries the urgency. It stands
// where "Pacing: " stood: the toast's box is drawn under the plugin's name
// already. The widths (MSG_MAX) count it. The row above the prompt for the
// same matter leads with the same icon.
export const ICON = {
  started: '▶️', // an agent or a side session started
  done: '✅', // one finished
  still: '⏳', // still running: the background row
  worse: '⚠️', // over the budget line, far over, or the per-model meter over its line
  stop: '🔴', // the week nearly used, or the per-model meter's model out
  better: '🟢', // on or under the budget line again
  switched: '🔁', // the session's model or effort switched, or a switch on offer
  failed: '❌', // what did not happen: a switch that did not take, a compaction that did not run
  waiting: '📦', // a new version waiting for /reload-plugins
  compacted: '🗜️', // compacted, or a compaction on offer
  pause: '💤', // the cache lapsed, or is about to, in a pause
  room: '💡', // allowance that goes unused at the reset, or room in the per-model meter
};
// Routine toasts (started, a switch or a compaction the person just pressed
// for) stay the engine's 4 seconds; what should not be missed stays
// TOAST_LONG: finished, a change of level, anything that did not happen or
// needs a key.
export const TOAST_LONG = 15000;
// the icon of a reading's state: stop or the model out, over the line, within it
export const levelIcon = j => (j.level === 'stop' || j.premiumOut ? ICON.stop
  : j.level === 'over' || j.level === 'throttle' || j.premiumHeld ? ICON.worse : ICON.better);
// The engine tells a module nothing of the cache's lifetime (only a model
// switch and a resumed session's start hear of it): an hour is assumed.
const CACHE_TTL = 60 * 60 * 1000;
// prompts nobody typed: a pause before one is not the user's to act on, and a
// warning there would use up the one the user should see
// (a plugin's prompt counts as typed only when it carries the user's own words)
const UNATTENDED = ['task-notification', 'scheduled-trigger', 'auto-continuation', 'peer', 'peer-send-message', 'coordinator', 'observer', 'observer-activity', 'plugin'];
export const unattended = o => !!o && UNATTENDED.includes(o.kind) && !(o.kind === 'plugin' && o.asUser);


// ---- an offer to compact ----
// A large session pays for its size on every turn: each turn sends the whole
// history again (at the cache's read price while it is warm, at the write
// price once it has lapsed). So the module offers to compact, at three levels:
//   suggest  from 400 000 tokens, once a turn has ended: one calm line in the
//            band above the prompt, with Compact now and Not now. It never
//            interrupts and stays until answered or the next prompt.
//   urge     from 650 000 tokens: the same band, plainer words, the cost, and
//            the warning colour.
//   now      a session of 300 000 tokens or more left idle: the same band in
//            the warning colour, 10 minutes before the cache lapses and again
//            once it has, so the person can compact before the next turn pays
//            to store it all again. Timers set when a turn ends; any prompt
//            ends them.
// Why not ask when the prompt is sent: the engine refuses a compaction from a
// prompt.submit hook ("it would compact under the turn this hook is
// holding"), so the prompt cannot be held for one, and resending it would
// lose what came with it. The toast that said it then, after the pause
// ("its cache has lapsed … /compact first is cheaper"), went with 0.9.81: it
// came once the turn that pays was under way. No dialog: the question
// dialog interrupts, and one raised while nobody is there resolves itself
// when the person is away.
// Once per level; again only after the session grew by a further 250 000
// tokens (it was 100 000 until 0.9.29: a row every 100 000 tokens and at
// every pause came too often). So between two compactions the size is
// offered at 400 000, 650 000 and 900 000. A pause is told once per such
// step too, by the row: a second pause at about the same size is not told
// again (pauseDue).
// Never while a turn runs, never in a
// subagent, and only once a person has typed in the session (a side session
// another session drives has nobody to ask). `/pacing compact off` turns the
// offers off.
export const SUGGEST_AT = 400000;
export const URGE_AT = 650000;
export const OFFER_STEP = 250000;
export const COMPACT_INSTRUCTIONS = 'Keep what this session must not lose: the goal; the decisions made and why; '
  + 'the open items, in order; the files and commands that matter; what was tried and ruled out.';
const kTok = n => Math.round(n / 1000) + 'k';
// the band's level for a session of this size, or null
export const offerLevel = tokens => (tokens >= URGE_AT ? 'urge' : tokens >= SUGGEST_AT ? 'suggest' : null);
// whether a level may be offered now, given the size at its last offer
// A compaction pacing did not hear: the session's context fell by half or
// more, and by 50 000 tokens or more, between two measures. Live, another
// plugin's hook on session.compact runs first and skips pacing's, so a
// /compact the person types is not seen; a /clear is the same to the offers.
export const COMPACT_DROP = 50000;
export const compactedBetween = (before, after) => typeof before === 'number' && typeof after === 'number'
  && before - after >= COMPACT_DROP && after <= before / 2;
export const offerDue = (level, tokens, offered) => !!level && (offered[level] == null || tokens >= offered[level] + OFFER_STEP);
// whether a pause may be told (the now row): the first at this size, the
// same pause again (before the lapse, then after it), or 250 000 tokens on
export const pauseDue = (tokens, pause, offered) => offered.now == null || (pause != null && offered.nowPause === pause)
  || (typeof tokens === 'number' && tokens >= offered.now + OFFER_STEP);
export const offerText = (level, tokens) => (level === 'urge'
  ? 'This session is ' + kTok(tokens) + ' tokens, and every turn sends all ' + kTok(tokens) + ' again. Compact now to cut that.'
  : 'This session is ' + kTok(tokens) + ' tokens. Compacting now makes every later turn cheaper.');
// now: the cache lapses LAPSE_LEAD before it does, and once it has
export const LAPSE_LEAD = 10 * 60 * 1000;
export const nowText = (tokens, lapsed) => (lapsed
  ? 'This session is ' + kTok(tokens) + ' tokens and its cache has lapsed, so the next turn stores all of it again. Compacting first is cheaper.'
  : 'This session is ' + kTok(tokens) + ' tokens, and its cache lapses in about ' + Math.round(LAPSE_LEAD / 60000) + ' minutes. Then the next turn stores all of it again. Compacting now is cheaper.');
export const compactedText = (before, after) => (before && after
  ? ICON.compacted + ' compacted from ' + kTok(before) + ' to ' + kTok(after) + ' tokens.'
  : ICON.compacted + ' compacted.');
// Compact now that the engine refused: its reason (one line, 120 characters
// at most), and /compact in the box to send, where the box took it
export const compactFailedText = (reason, filled) => {
  // the engine's words may carry the plugin's name already ("pacing: $.session…")
  const why = typeof reason === 'string' ? reason.replace(/\s+/g, ' ').trim().replace(/^pacing:\s*/i, '') : '';
  const short = why.length > 120 ? why.slice(0, 119) + '…' : why;
  return ICON.failed + ' the compaction did not start' + (short ? ': ' + short.replace(/[.\s]+$/, '') : '') + '. '
    + (filled ? '/compact is in the box: press Enter to send it.' : 'Type /compact to run it.');
};

// ---- pacing's own files ----
// config.json, state.json and line.json lie in ~/.claude/pacing. Seven
// functions each asked the engine for the home folder and read a file
// there, and a main thread's turn end read config.json two or three times,
// once per toggle that asked. Now the home folder is asked for once per load
// of the module (`pf.home`; one not found is asked for again), every file
// is read through pacingFile, and config.json through configOf alone, which
// keeps what it read for CONFIG_FRESH by the engine's clock. A main
// thread's turn end starts it over first (configStale): the turn may have
// changed a setting (`/pacing compact off`), which then holds at that
// turn's end already, read once for all its toggles. Elsewhere a change (in
// another session, or by hand) holds within CONFIG_FRESH. No file reads as
// {} and is kept as long: most people have none. An engine without a clock
// reads the file each time, as before.
export const CONFIG_FRESH = 3000;
const pf = { home: null, config: null, at: 0 };
// Claude Code's folder: CLAUDE_CONFIG_DIR where it is set (the scripts
// follow it too, paths.mjs), else ~/.claude
async function homeOf($) {
  if (pf.home) return pf.home;
  let dir = null;
  try { dir = await $.env.get('CLAUDE_CONFIG_DIR'); } catch { /* not set */ }
  if (!dir) {
    const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME'));
    if (home) dir = home + '/.claude';
  }
  if (dir) pf.home = dir;
  return dir || null;
}
// one of pacing's files as text; throws without a home folder or the file
async function pacingFile($, name) {
  const dir = await homeOf($);
  if (!dir) throw new Error('no home folder');
  return $.fs.read(dir + '/pacing/' + name);
}
function configStale() { pf.config = null; }
// config.json as it stands, or {}
async function configOf($) {
  let now = null;
  try { now = await $.clock.now(); } catch { /* no clock: read each time */ }
  if (pf.config && now !== null && now >= pf.at && now - pf.at < CONFIG_FRESH) return pf.config;
  let c = {};
  try {
    const v = JSON.parse(await pacingFile($, 'config.json'));
    if (v && typeof v === 'object' && !Array.isArray(v)) c = v;
  } catch { /* none, or not to be read: every setting at its default */ }
  if (now !== null) { pf.config = c; pf.at = now; }
  return c;
}
// a toggle of config.json: on unless it says false; any failure: on
async function settingOn($, key) { try { return (await configOf($))[key] !== false; } catch { return true; } }
// the offers to compact (compactAsk)
async function compactAskOn($) { return settingOn($, 'compactAsk'); }

// The My Uploads copy stays quiet (0.9.86; the user's word: "Yes, build
// it"). Each publish to the organization library also leaves a My Uploads
// copy switched on, which the desktop app loads beside the organization
// library copy: two of every hook, toast, status line and start line. A
// copy that is not the organization library copy, while one that is is
// installed and on, passes every event straight on: no pane, no status line,
// no toasts, no commands. Decided once per load, at the first hook (copy.mjs
// says how), and said once in the debug log; anything it cannot tell runs
// the copy as before.
const cq = { quiet: null };
function quietNow($) {
  if (cq.quiet) return cq.quiet;
  let root = null;
  try { root = $.plugin.root; } catch { /* no folder: the copy runs */ }
  cq.quiet = quietCopy(root, { read: p => $.fs.read(p), list: async d => (await $.fs.list(d)).map(x => x.name) })
    .then(why => {
      if (why) { try { $.ui.log(why, { to: 'debug' }); } catch { /* no log */ } }
      return !!why;
    }, () => false);
  return cq.quiet;
}

// what budget.mjs is run with for a reading from the hooks module; `dry`
// computes from given figures and logs nothing. `m` is every meter the
// module read itself (usageOf): the per-model figure (- where the plan has
// no such window), the context and its categories, extra usage, and the
// session's model, as the skill's own reading hands them over. `spent`: the
// dollars this session spent since its last reading that ran (spentUsd;
// budget.mjs learns the dollars per point of the weekly meter from them).
export const readingArgv = (root, all, reset, five, fiveReset, dry, m = null, session = null, spent = 0) => ["node", root + "/skills/pacing/scripts/budget.mjs",
  "--all", String(all), "--reset", reset, "--source", "hook",
  ...(typeof five === "number" ? ["--five", String(five), ...(fiveReset ? ["--five-reset", fiveReset] : [])] : []),
  ...(m ? ["--premium", m.premium === null ? "-" : String(m.premium),
    ...(m.context !== null ? ["--context", String(m.context)] : []),
    ...(m.contextTokens !== null ? ["--context-tokens", String(m.contextTokens)] : []),
    ...(m.categories ? ["--categories", m.categories] : []),
    ...(m.extra ? ["--extra-spent", String(m.extra.spent), "--extra-limit", String(m.extra.limit), ...(m.extra.currency ? ["--extra-currency", m.extra.currency] : [])] : []),
    ...(session ? ["--session", session] : [])] : []),
  ...(!dry && Math.round(spent * 1e6) > 0 ? ["--spent-usd", String(Math.round(spent * 1e6) / 1e6)] : []),
  ...(dry ? ["--dry"] : [])];
// the last reading budget.mjs stored for the start line (state.json), or null
async function storedReading($) {
  try { return JSON.parse(await pacingFile($, 'state.json')); } catch { return null; }
}

// ---- every meter, read by the module itself ----
// The engine hands a plugin the all-models and 5-hour windows only. The
// desktop app's own usage tool has the rest: the per-model window, extra
// usage, the context and its categories. The module calls it like a tool
// ($.tool.call: no dialog, no model tokens) whenever a reading is due, and
// hands budget.mjs what the skill's own reading hands it. That is an
// automatic reading that is a full one: "(auto, full)" in `/pacing log`,
// `full: true` in the log. Then the per-model figure is never a carried one,
// and nothing asks the session for a reading (fullReadingAsk is not sent).
// Not a documented interface, the desktop app's alone: where the tool is
// absent, fails or reads as nothing (a terminal session without the app),
// the reading is the plain one from the two windows the engine gave, the
// figure carried and the note included, as before.
// No more often than before: when the weekly window moved a whole point,
// MIN_GAP (10 minutes) passed, or the module loaded; and once when a subagent's run ends,
// if the last reading is AGENT_GAP old (its work moved the meters, and no
// response of the main thread has said so yet).
export const USAGE_TOOL = 'mcp__ccd_session_mgmt__get_usage';
export const AGENT_GAP = 5 * 60 * 1000;
const amount = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
// The texts of a tool's answer as a module gets it, in the order they are
// tried: `text`, then each text of `result`, the tool's content (an array of
// { type, text }, or an object holding one as `content`). The usage tool's
// and the sessions list's answers are both read through it.
export const textsOf = res => {
  const texts = [];
  if (res && typeof res.text === 'string') texts.push(res.text);
  const r = res && res.result;
  const content = Array.isArray(r) ? r : r && Array.isArray(r.content) ? r.content : [];
  for (const c of content) if (c && typeof c.text === 'string') texts.push(c.text);
  return texts;
};
// a reset time as budget.mjs takes it (ISO 8601): a date as written, or
// from seconds or milliseconds since the epoch
const isoOf = v => {
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : typeof v === 'string' && v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? (typeof v === 'string' ? v : d.toISOString()) : null;
};
// Every meter of a get_usage answer, or null when it reads as nothing or has
// no weekly window. A live answer: `text`, JSON, and `result`, the tool's
// content as an array of { type, text }. In it `plan.windows[]` (`label`:
// "5-hour limit", "Weekly · all models", "Weekly · Fable"; `percentUsed`,
// `resetsAt`), `plan.extraUsage` (`enabled`, `spent`, `monthlyLimit`,
// `currency`) and `context` (`tokensUsed`, `percentUsed`, `categories[]` of
// `name`, `tokens`). `premium` is config.json's per-model meter (a model's
// short name; null: the plan has none).
export const usageOf = (res, premium = 'fable') => {
  for (const t of textsOf(res)) {
    let v;
    try { v = JSON.parse(t); } catch { continue; }
    const windows = v && v.plan && Array.isArray(v.plan.windows) ? v.plan.windows.filter(w => w && typeof w.label === 'string') : [];
    const by = test => windows.find(w => test(w.label.toLowerCase()));
    const week = by(l => l.startsWith('weekly') && l.includes('all models'));
    if (!week || !amount(week.percentUsed) || !isoOf(week.resetsAt)) continue;
    const five = by(l => l.startsWith('5-hour'));
    const prem = premium ? by(l => l.startsWith('weekly') && !l.includes('all models') && l.includes(String(premium).toLowerCase())) : null;
    const ctx = v.context && typeof v.context === 'object' ? v.context : {};
    // a name with a comma would split in two on budget.mjs's side
    const cats = (Array.isArray(ctx.categories) ? ctx.categories : []).filter(c => c && typeof c.name === 'string' && c.name.trim() && amount(c.tokens))
      .map(c => c.name.replace(/[,=\s]+/g, ' ').trim() + '=' + Math.round(c.tokens));
    const x = v.plan.extraUsage;
    return {
      all: week.percentUsed, reset: isoOf(week.resetsAt),
      premium: prem && amount(prem.percentUsed) ? prem.percentUsed : null,
      five: five && amount(five.percentUsed) ? five.percentUsed : null, fiveReset: five ? isoOf(five.resetsAt) : null,
      context: amount(ctx.percentUsed) ? ctx.percentUsed : null, contextTokens: amount(ctx.tokensUsed) ? ctx.tokensUsed : null,
      categories: cats.length ? cats.join(',') : null,
      extra: x && x.enabled === true && amount(x.spent) && amount(x.monthlyLimit) ? { spent: x.spent, limit: x.monthlyLimit, currency: typeof x.currency === 'string' ? x.currency : '' } : null,
    };
  }
  return null;
};
// every meter as the app's usage tool has them now, or null (see above)
async function metersNow($) {
  try {
    const c = await configOf($);
    return usageOf(await $.tool.call({ tool: USAGE_TOOL }), c.premium === undefined ? 'fable' : c.premium);
  } catch { return null; }
}
// the two windows the engine holds from the last response, where it has any
async function limitsNow($) {
  try {
    const limits = (await $.session.usage()).rateLimits || [];
    return { week: limits.find(r => r.kind === 'seven_day'), five: limits.find(r => r.kind === 'five_hour') };
  } catch { return {}; }
}
// One logged reading by budget.mjs, answered as its JSON line, or null. With
// every meter where the usage tool answers; else, or should budget.mjs
// refuse those figures, from the two windows the engine gave (`week`,
// `five`), where it gave any. `spend` ({ total, sent }: the session's dollars
// so far and as far as a reading took them) hands budget.mjs the dollars
// since, and counts them sent once a reading ran.
async function runReading($, week, five, session, spend = null, health = null) {
  const total = spend ? spend.total : 0;
  const spent = spend ? total - spend.sent : 0;
  // One reading counts one failure at most (0.9.53): with the app's usage
  // tool there are two runs, the one with every meter and the plain one,
  // and both failing counted two, so the toast came a reading early and
  // said "4 tries" after two. (failed: why the last run failed.)
  let failed = null, came = false;
  const fail = why => { failed = typeof why === 'string' ? why : ''; };
  const run = async argv => {
    let r, j = null;
    try { r = await $.process.run(argv, { timeoutMs: 20000 }); } catch (err) { fail(err && err.message); throw err; }
    if (r.exitCode !== 0) {
      // budget.mjs refuses a reset that has passed. The engine holds the last
      // response's windows, so between the weekly reset and the next response
      // the one it names has: there is nothing to read then, and nothing failed
      const why = lastLineOf(r.stderr) || lastLineOf(r.stdout);
      if (!RESET_PASSED.test(why)) fail(why);
    } else { try { j = JSON.parse(r.stdout.trim().split('\n').pop()); } catch (err) { fail('its answer could not be read'); throw err; } }
    if (j) { came = true; readingCame(health); if (spend) spend.sent = total; }
    return j;
  };
  const plain = () => (week && week.resetsAt
    ? run(readingArgv($.plugin.root, week.percentUsed, week.resetsAt, five && five.percentUsed, five && five.resetsAt, false, null, null, spent)) : null);
  try {
    const m = await metersNow($);
    if (!m) return await plain();
    const own = m.five !== null;
    let j = null;
    try {
      j = await run(readingArgv($.plugin.root, m.all, m.reset, own ? m.five : five && five.percentUsed, own ? m.fiveReset : five && five.resetsAt, false, m, session, spent));
    } catch { /* the plain one */ }
    return j || (await plain());
  } finally { if (!came && failed !== null) readingFailed(health, failed); }
}
// How the readings go, in `health` ({ fails, why, told }): a run of budget.mjs
// that failed (an exit code, a timeout, an answer that does not parse) is
// counted, and one that answers starts the count over. A reading that fails
// leaves the status line as it was, and it gave no sign of that: a broken
// budget.mjs or state file froze the line on figures days old. After
// FAIL_SAY failures in a row the line leads with a mark (staleLine), the
// pane says so, and one toast names /pacing-doctor.
export const FAIL_SAY = 3;
const RESET_PASSED = /^no reading was taken: --reset \S+ has passed/;
const lastLineOf = text => (typeof text === 'string' ? (text.trim().split('\n').pop() || '').trim() : '');
function readingFailed(health, why) {
  if (!health) return;
  health.fails++;
  const w = typeof why === 'string' ? why.replace(/\s+/g, ' ').trim() : '';
  health.why = w.length > 80 ? w.slice(0, 79) + '…' : w;
}
function readingCame(health) { if (health) { health.fails = 0; health.why = ''; health.told = false; } }
export const readingsFail = health => !!health && health.fails >= FAIL_SAY;
export const failedText = (n, why) => ICON.failed + ' pacing could not take a reading, ' + n + ' tries in a row' + (why ? ' (' + why.replace(/[.\s]+$/, '') + ')' : '')
  + ': the status line shows older figures. /pacing-doctor says what is wrong.';
export const FAILED_NOTE = 'The readings fail: these figures are older. /pacing-doctor says what is wrong.';
// the line with a mark in front while the readings fail, where it has room
export const staleLine = (text, max = LINE_MAX) => {
  for (const lead of ['⚠️ old figures · ', '⚠️ ']) if ((lead + text).length <= max) return lead + text;
  return text;
};
function sayFailing($, health) {
  if (!readingsFail(health) || health.told) return;
  health.told = true;
  try { $.ui.toast(failedText(health.fails, health.why), { timeoutMs: TOAST_LONG }); } catch { /* an engine without toasts */ }
}
// One reading at a time, taken in one place. `rd` is the session's own
// ({ running, health, spend, un, session(), held(), hold(j), setLast(v) }).
// The flag is set and cleared here alone: this was written out five times,
// the copies had drifted, and one cleared a flag another had set, so two
// readings ran at once and handed budget.mjs the same dollars twice. Answers
// the reading taken in (the level and what goes unused said, `last` set), or
// null: one runs already, or none came. Never throws. `lastFirst` counts the
// try as the last reading before it runs (a measure's: a failed one is not
// tried again until the meter moves or MIN_GAP passes).
async function takeReading($, rd, { at, week, five, lastFirst = false } = {}) {
  if (rd.running) return null;
  rd.running = true;
  try {
    if (week === undefined) ({ week, five } = await limitsNow($));
    const pct = week && week.resetsAt ? week.percentUsed : null;
    if (lastFirst) rd.setLast({ pct, at });
    const j = await runReading($, week, five, rd.session(), rd.spend, rd.health);
    if (j) {
      rd.setLast({ pct: pct !== null ? pct : j.all, at });
      sayLevel($, rd.held(), j, rd.session(), typeof at === 'number' ? at : Date.now(), rd.said);
      rd.hold(j);
    }
    return j;
  } catch { return null; } finally { rd.running = false; sayFailing($, rd.health); }
}
const kText = n => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(Math.round(n)));

// ---- what fills the session's context ----
// The engine breaks the window down by category as /context does
// ($.session.usage({ breakdown: 'summary' }): estimated locally, no request
// sent). /pacing-status shows it in lines: the total against the window and
// where it compacts by itself, the Messages row's total, and the fixed parts
// (system prompt, tools, memory, skills) largest first. Categories are told
// apart by `kind`; the Messages row is the one the engine names so (its name
// is the only mark it has). No split of the large results: compacting is
// what the module offers when the session is large (the user's word).
export const contextLines = bd => {
  const lines = [];
  if (bd && typeof bd.totalTokens === 'number') {
    const max = bd.rawMaxTokens || bd.maxTokens;
    lines.push('Context: ' + kText(bd.totalTokens) + (max ? ' of ' + kText(max) + ' (' + Math.round(bd.percentage) + '%)' : '')
      + (bd.isAutoCompactEnabled && bd.autoCompactThreshold ? '; it compacts by itself at ' + kText(bd.autoCompactThreshold) : ''));
    const used = (bd.categories || []).filter(c => c.kind === 'used' && c.tokens > 0);
    const msgs = used.find(c => /^messages$/i.test(String(c.name)));
    if (msgs) lines.push('  Messages ' + kText(msgs.tokens));
    const rest = used.filter(c => c !== msgs).sort((a, b) => b.tokens - a.tokens);
    if (rest.length) lines.push('  ' + rest.map(c => c.name + ' ' + kText(c.tokens)).join(' · '));
  }
  return lines;
};
// the breakdown now, or null where the engine gives none
async function breakdownNow($) {
  try {
    const u = await $.session.usage({ breakdown: 'summary' });
    const bd = (u && u.context && u.context.breakdown) || null;
    // the model's own window rides along (`modelWindow`): the pane's bar
    // measures against it, not the auto-compact window pacing sets
    return bd && u.context.window > 0 ? { ...bd, modelWindow: u.context.window } : bd;
  } catch { return null; }
}
// The breakdown `bd` moved to a measure's size (`tokens`, `window`: the
// session.measure's context), so the pane's bar follows every request, not
// only a turn's end (the user's word, 0.9.50: it showed 378k while Claude
// Code compacted at 400k, and the old size after a compaction mid-turn).
// The categories stay the last breakdown's; the bar reads the total alone.
// No breakdown yet: one of the total alone (`measured`: /pacing-status
// waits for a real breakdown). Null where nothing is known.
export const contextAt = (bd, tokens, window = 0) => {
  if (!(typeof tokens === 'number' && tokens >= 0)) return bd || null;
  const base = bd || { categories: [], measured: true };
  const modelWindow = window > 0 ? window : base.modelWindow || 0;
  const max = base.rawMaxTokens || base.maxTokens || modelWindow;
  return { ...base, totalTokens: tokens, ...(modelWindow ? { modelWindow } : {}),
    ...(max ? { percentage: Math.round(tokens / max * 100) } : {}),
    ...(!bd && modelWindow ? { rawMaxTokens: modelWindow, maxTokens: modelWindow } : {}) };
};

// ---- Claude Code's auto-compact window ----
// Claude Code compacts a session by itself as it nears its auto-compact
// window, which /autocompact sets and the settings keep per model. The user
// wants it at 750 000 tokens. config.json's autoCompact says what pacing
// sets (config.mjs autocompact): a token count, 'auto' (Claude Code's own
// window) or 'off' (pacing leaves /autocompact alone). At a session's start,
// when its model changes and when the setting changes, the context breakdown
// says what Claude Code has, and where it differs /autocompact runs, once.
// A success says nothing (the user's word: few toasts; the pane's row shows
// the value); a failure is one toast per load of the module at most.
export const AUTO_COMPACT_DEFAULT = 750000;
// what /autocompact takes (models.mjs has the same bounds for config.mjs)
export const AUTO_COMPACT_MIN = 100000;
export const AUTO_COMPACT_MAX = 1000000;
// one press of the pane's − or +
export const AUTO_COMPACT_STEP = 50000;
// the setting as config.json holds it; a value config.mjs would refuse is the default
export const autoCompactOf = c => {
  const v = c && c.autoCompact;
  return v === 'auto' || v === 'off' ? v : Number.isInteger(v) && v >= AUTO_COMPACT_MIN && v <= AUTO_COMPACT_MAX ? v : AUTO_COMPACT_DEFAULT;
};
// Whether Claude Code has `want` already, by the breakdown `bd`. A window the
// settings set is the window measured against (rawMaxTokens), with the
// source 'settings'; 'auto' is any window the settings did not set. One from
// CLAUDE_CODE_AUTO_COMPACT_WINDOW (source 'env') outranks the settings, so
// /autocompact could not change it: that counts as had. Claude Code keeps the
// value set but measures against no more than the model's context window
// (`window`, where known): a 200k model set to 750 000 shows 200 000.
// The figure is where the session compacts: Claude Code compacts a buffer
// short of its window (about 32k: a 400k window compacts near 368k), so
// pacing sets the window that much higher (the user's word: the pane's
// numbers stay the point it compacts at). The buffer is the breakdown's own
// (its 'Autocompact buffer' row, kind 'buffer'), else AUTO_COMPACT_BUFFER.
export const AUTO_COMPACT_BUFFER = 33000;
export const autoCompactBuffer = bd => {
  const row = bd && Array.isArray(bd.categories) && bd.categories.find(c => c && c.kind === 'buffer');
  const b = row ? row.tokens : 0;
  return Number.isFinite(b) && b > 0 && b < 200000 ? Math.round(b) : AUTO_COMPACT_BUFFER;
};
// the window /autocompact gets for `want`, no more than it takes
export const autoCompactWindow = (want, buffer = AUTO_COMPACT_BUFFER) => Math.min(want + buffer, AUTO_COMPACT_MAX);
export const autoCompactHas = (bd, want, window = null) => {
  const source = bd && bd.autocompactSource;
  if (source === 'env') return true;
  if (want === 'auto') return source !== 'settings';
  const set = autoCompactWindow(want, autoCompactBuffer(bd));
  return source === 'settings' && bd.rawMaxTokens === (window > 0 ? Math.min(set, window) : set);
};
// the pane's words for the setting
export const autoCompactText = v => (v === 'auto' ? 'Auto-compact: Claude Code\'s default' : 'Auto Compact at ' + kText(v));
// `arg`: what /autocompact was given (the window, a buffer above `want`)
export const autoCompactFailedText = (want, why, arg = want) => {
  const w = String(why || '').replace(/\s+/g, ' ').trim();
  const short = w.length > 80 ? w.slice(0, 79) + '…' : w;
  return ICON.failed + ' Claude Code\'s auto-compact was not set to ' + (want === 'auto' ? 'its default' : kText(want))
    + (short ? ': ' + short.replace(/[.\s]+$/, '') : '') + '. /autocompact ' + arg + ' sets it.';
};
// config.mjs stores a press's value (it owns config.json)
export const autoCompactArgv = (root, v) => ['node', root + '/skills/pacing/scripts/config.mjs', 'autocompact', String(v)];
// /autocompact with `want`; whether it took. A failure is told once per
// load where `quiet` (the run at a start or a change), at every press else.
async function autoCompactRun($, ac, want, quiet, bd = null) {
  let why = '', arg = String(want);
  try {
    if (want !== 'auto' && !bd) bd = await breakdownNow($);
    if (want !== 'auto') arg = String(autoCompactWindow(want, autoCompactBuffer(bd)));
    const r = await $.command.run({ command: 'autocompact', args: arg });
    if (!commandFailed(r)) return true;
    why = (r && r.text) || '';
  } catch (err) { why = (err && err.message) || ''; }
  if (quiet && ac.told) return false;
  if (quiet) ac.told = true;
  try { $.ui.toast(autoCompactFailedText(want, why, arg), { timeoutMs: TOAST_LONG }); } catch { /* no toast */ }
  return false;
}
// The check. `ac` is what it reads and writes of the copy's memory (see
// register): `on` once a session started, `due` while the start's check
// waits for a breakdown, the model and the setting last checked (`model`,
// `want`), `told`, and `busy` while a check runs. `model`: the session's
// model as the caller knows it, or null (not known is no change).
async function autoCompactCheck($, ac, model) {
  if (!ac.on || ac.busy) return;
  ac.busy = true;
  try {
    const want = autoCompactOf(await configOf($));
    const same = !model || !ac.model || sameModel(ac.model, model) || sameModel(model, ac.model);
    if (!ac.due && want === ac.want && same) return;
    if (want === 'off') { ac.want = want; ac.due = false; return; }
    let u = null;
    try { u = await $.session.usage({ breakdown: 'summary' }); } catch { /* none */ }
    const bd = (u && u.context && u.context.breakdown) || null;
    // none yet: the next turn's end asks again
    if (!bd) { ac.due = true; return; }
    ac.due = false;
    ac.want = want;
    if (model || !ac.model) ac.model = model || (typeof bd.model === 'string' ? bd.model : null);
    if (!autoCompactHas(bd, want, u.context.window)) await autoCompactRun($, ac, want, true, bd);
  } catch { /* the next start or change */ } finally { ac.busy = false; }
}
// A press on the pane's − or +: config.json first, through config.mjs, then
// /autocompact with the new value. One press at a time.
async function autoCompactPress($, ac, v) {
  if (ac.pressing) return;
  ac.pressing = true;
  try {
    let r = null;
    try { r = await $.process.run(autoCompactArgv($.plugin.root, v), { timeoutMs: 20000 }); } catch { /* said below */ }
    if (!r || r.exitCode !== 0) {
      const why = String((r && r.stdout) || '').trim().split('\n')[0];
      $.ui.toast(ICON.failed + ' the auto-compact setting was not saved' + (why ? ': ' + why.replace(/[.\s]+$/, '') : '') + '.', { timeoutMs: TOAST_LONG });
      return;
    }
    configStale();
    // the check at the next turn's end has nothing more to do
    ac.want = v;
    redraw($);
    await autoCompactRun($, ac, v, false);
  } catch { /* the toast said it */ } finally { ac.pressing = false; redraw($); }
}

// ---- the pane ----
// `/pacing-pane` opens a pane beside the chat with what /pacing-status says
// (the budget in time, the usage, what to do, the agents running) and what
// fills the context, redrawn with the band (redraw) and after each turn.
export const PANE_ID = 'pacing';
// at the pane's first draw, a reading younger than this is not taken again
export const PANE_FRESH = 60 * 1000;
// a pane drawn again this soon after its last draw is one coming back, not
// opening: it draws what is held (see "the first draw since it opened")
export const PANE_BACK = 10 * 60 * 1000;
// a pane's first draw since it opened, by when it was last drawn and the
// time until the held reading turns stale (staleIn): 'open' takes fresh
// figures, 'held' draws what is held, 'stale' a pane back whose reading
// is stale, which takes them too
export const paneBack = (now, drawnAt, stale) => (now - drawnAt >= PANE_BACK ? 'open' : stale === 0 ? 'stale' : 'held');
// The pane's Refresh shows only while a figure is stale (the user's word,
// 0.9.66): the pane follows every request, a compaction and the other local
// sessions' readings by itself, and a press is for what none of those
// brings, an idle session or a per-model figure carried over. Stale: no
// reading yet, readings failing, the last reading REFRESH_STALE old (a
// working session takes one every 10 minutes at most: some margin, so the
// button does not come and go), or a carried per-model figure PREM_STALE
// old. The time until it turns stale (0: now), for one redraw then.
export const REFRESH_STALE = 15 * 60 * 1000;
export const PREM_STALE = 60 * 60 * 1000;
export const staleIn = (j, now, failing) => {
  const t = j ? Date.parse(j.t) : NaN;
  if (failing || Number.isNaN(t)) return 0;
  let due = t + REFRESH_STALE;
  const pt = j.premiumAt && typeof j.premium === 'number' && !j.premiumOut ? Date.parse(j.premiumAt) : NaN;
  if (!Number.isNaN(pt)) due = Math.min(due, pt + PREM_STALE);
  return Math.max(0, due - now);
};
export const PANE_TITLE = 'Pacing';
// /pacing-pane with no view of the session attached: it opens once one is
export const PANE_WAIT_TEXT = 'Pacing pane: no view of this session is attached yet; it opens as soon as one is. If it does not, switch to another session and back.';
// The pane opens by itself at a session's start, so it is there once the
// plugin is installed. A person who closes it (ui.close, origin `person`)
// has it stay closed, in later sessions too ($.store), until they type
// /pacing-pane again.
export const PANE_CLOSED = 'paneClosed';
// whether a ui.close is the person closing the pacing pane
export const closedByPerson = e => !!e && e.id === PANE_ID && !!e.origin && e.origin.kind === 'person';
// What the pane draws, as plain data (pane.mjs draws it): the time left
// today in plain words with the level, the meters with the budget line, the
// session's models, the agents running (`running`: a text each, or
// { text, id } where a press on the row opens that agent's transcript), how
// full the context is, and the background tasks (`tasks`, taskRows).
// `compact`: whether the Context section offers to compact, 'offer' from
// PANE_COMPACT_AT tokens (`tokens`: the session's size at its last measure,
// else the breakdown's total), 'running' while one runs (`compacting`).
// The figure is the user's, and lower than the row's SUGGEST_AT on purpose:
// the pane's button is there for whoever looks, the row is what interrupts.
// `autoCompact`: the setting (autoCompactOf), drawn in the Context section
// as its words, the values a press on − and + gives (a step of
// AUTO_COMPACT_STEP on the step's grid, none past the bounds) and `own`,
// whether Claude Code's own auto-compact is on ('auto', set by
// /autocompact auto: the pane has no switch for it since 0.9.49): then, as
// for 'off' (pacing leaves /autocompact alone), one dim line, its `text`,
// with no buttons; nothing when none is given.
export const PANE_COMPACT_AT = 300000;
// the pane's one line while Claude Code's own auto-compact is on ('auto')
export const AUTO_COMPACT_OWN_TEXT = 'Auto-compact: Claude Code\'s own (/pacing autocompact 750k sets pacing\'s window again)';
// the pane's one line while pacing leaves /autocompact alone ('off')
export const AUTO_COMPACT_OFF_TEXT = 'Auto-compact: pacing leaves it alone (/pacing autocompact 750k or auto turns it back on)';
// the 5-hour window's figure from which heavy work waits (budget.mjs says HOLD there too)
export const FIVE_HOLD = 85;
// ---- the agents' rows in the pane: model tags, step bars ----
// A model as the reading's prices name it: an id the session or an agent
// reports ("claude-opus-5-5", with a suffix or not), or an alias the Agent
// call gave ("haiku"); null where the prices know none.
export const modelIdOf = (m, prices) => {
  if (typeof m !== 'string' || !m || !prices) return null;
  const ids = Object.keys(prices);
  return ids.find(id => m.startsWith(id)) || ids.find(id => id.startsWith('claude-' + m.toLowerCase() + '-')) || null;
};
// ↑ or ↓ for a model stronger or weaker than the session's, by its price;
// '' when the same, or either is not known
export const modelArrow = (m, session, prices) => {
  const a = modelIdOf(m, prices), b = modelIdOf(session, prices);
  if (!a || !b || a === b) return '';
  const pa = prices[a] && prices[a][0], pb = prices[b] && prices[b][0];
  return typeof pa !== 'number' || typeof pb !== 'number' || pa === pb ? '' : pa > pb ? '↑' : '↓';
};
// (The small box under a row, with what the agent was doing or had just
// produced, "455 tests passed", went with 0.9.81, the user's word: "these
// bubbles"; with it what fed it alone: the files changed, the runs and how
// they came out, a long command's description, a finished run's report
// lines. The hover card and the agent's transcript pane say the rest.)
// a finished run's row: "reviewer: the release notes ✓ done · 6m" (`state`: done, failed, stopped)
export const finishedText = (a, state, ms) => {
  const task = taskOf(a);
  return nameOf(a) + (task ? ': ' + task : '') + ' ' + (TASK_MARKS[state] || TASK_MARKS.done) + ' · ' + dur(ms);
};
// An agent's progress as a bar under its row: the steps it said ("step 2 of
// 4": a segment each), else the time it has run against the time it is
// estimated to take (leftOf: `frac`, 0 to 1), else none.
export const stepBarOf = (a, now) => {
  if (a && a.part && a.part.total >= 1) return { done: Math.min(a.part.done, a.part.total), total: a.part.total };
  const left = a ? leftOf(a, now) : null;
  if (left == null) return null;
  const run = Math.max(0, now - a.startedAt);
  return { frac: run + left > 0 ? Math.min(1, run / (run + left)) : 1 };
};
// The budget is said as time alone, never in tokens or dollars: "9h 30m" and
// "left to use today to stay on budget"; past the line, "40m" and "over
// today's budget". Without a pace there is no time: the points of the week.
// `session`: the session's { model, effort }, for the agents' model tags.
// An agent given as { text, model, effort, on, bar } (paneNow) is drawn
// with its model as a tag (`tag`: `on`, ↑ or ↓ before it against the
// session's model) and its step bar (`bar`, stepBarOf).
export const paneModel = ({ j = null, mix = [], running = [], bd = null, now = Date.now(), busy = false, failing = false, tasks = [], tokens = null, compacting = false, autoCompact = null, session = null, todos = [] } = {}) => {
  const m = { level: 'ok', levelText: '', budget: null, meters: [], notes: [], mix, running, context: null, contextNote: '', empty: '', tasks, todos, compact: null, autoCompact: null };
  if (autoCompact === 'off') m.autoCompact = { text: AUTO_COMPACT_OFF_TEXT, off: true };
  else if (autoCompact === 'auto') m.autoCompact = { text: AUTO_COMPACT_OWN_TEXT, own: true };
  else if (typeof autoCompact === 'number') {
    const n = autoCompact;
    const less = Math.max(AUTO_COMPACT_MIN, Math.ceil(n / AUTO_COMPACT_STEP) * AUTO_COMPACT_STEP - AUTO_COMPACT_STEP);
    const more = Math.min(AUTO_COMPACT_MAX, Math.floor(n / AUTO_COMPACT_STEP) * AUTO_COMPACT_STEP + AUTO_COMPACT_STEP);
    m.autoCompact = { text: autoCompactText(n), own: false, less: less < n ? less : null, more: more > n ? more : null };
  }
  const size = typeof tokens === 'number' ? tokens : bd && typeof bd.totalTokens === 'number' ? bd.totalTokens : null;
  if (compacting) m.compact = 'running';
  else if (size !== null && size >= PANE_COMPACT_AT) m.compact = 'offer';
  if (j) {
    // The top area is the week alone (the user's word: do not mix the weekly
    // meter and Fable's there): its level before the per-model meter's
    // (weekLevel; from an older budget.mjs, the level where the week set it,
    // else the week's figure against the line). The per-model meter says
    // its own state under its bar.
    const wl = j.weekLevel || (j.levelBy !== 'premium' ? j.level
      : typeof j.all === 'number' && typeof j.line === 'number' ? (j.all >= 95 ? 'stop' : j.all - j.line > 5 ? 'throttle' : j.all > j.line ? 'over' : 'ahead') : 'ahead');
    m.level = wl === 'stop' ? 'stop' : wl === 'throttle' ? 'throttle' : wl === 'over' ? 'over' : 'ok';
    // The words say the weekly meter's own points over its line, not the
    // level: the per-model meter can raise the level to throttle (a trend no
    // longer does, 0.9.87)
    // while the week is 3 over (the user's word: "far over" then reads
    // wrong): on or under it within budget, over by up to 5, far over past
    // that, with the points; the week nearly used says so.
    const over = typeof j.all === 'number' && typeof j.line === 'number' ? j.all - j.line : null;
    const by = over !== null && over > 0 ? Math.max(1, Math.round(over)) : 0;
    m.levelText = m.level === 'stop' ? 'The week is nearly used'
      : over === null ? { ok: 'Within budget', over: 'Close to budget', throttle: 'Far over the budget line' }[m.level]
      : !by ? 'Within budget' : (by > 5 ? 'Far over the budget line' : 'Close to budget') + ' · +' + by;
    const h = hoursLeft(j);
    const points = j.left && typeof j.left.points === 'number' ? j.left.points : typeof j.line === 'number' && typeof j.all === 'number' ? j.line - j.all : null;
    if (h !== null) {
      const over = h < 0 && timeText(h) !== '0m';
      m.budget = { big: (j.rateFrom === 'estimate' ? '~' : '') + timeText(h), sub: over ? 'over today\'s budget' : 'left to use today to stay on budget' };
    } else if (points !== null) {
      m.budget = { big: Math.abs(Math.round(points)) + '%', sub: points < 0 ? 'of the week over today\'s budget' : 'of the week left to use today to stay on budget' };
    } else m.budget = { big: '–', sub: 'No budget figure yet' };
    if (typeof j.all === 'number') {
      m.meters.push({ label: 'Weekly', pct: j.all, line: typeof j.line === 'number' ? j.line : null,
        note: typeof j.line === 'number' ? 'budget line ' + Math.round(j.line) + '%' : '' });
    }
    if (j.premium != null && j.premiumLabel) {
      const age = j.premiumAt ? now - Date.parse(j.premiumAt) : 0;
      // its budget line drawn loud (the user's word: very visible, and more
      // so when over), and its state in words under the bar
      const line = typeof j.line === 'number' ? j.line : null;
      const by = line !== null ? Math.round(j.premium - line) : null;
      // The bar shows the figure, the line and how far over: the words say
      // only what changes (the user's word, 0.9.65: "it already shows value,
      // say what changes"), in plain sentences that name the model (the
      // user's word: make it easy to understand).
      const name = j.premiumLabel.split(' ')[0];
      // The per-model meter's level is the one its trend may raise (line.mjs
      // floorOf: it holds the model, and the toast and the start line say
      // it): where it is above what the bar shows, its words say so, the
      // same words (0.9.87).
      const byFigure = by === null ? null : by > 5 ? 'throttle' : by > 0 ? 'over' : 'ahead';
      const byTrend = byFigure !== null && (j.premiumLevel === 'over' || j.premiumLevel === 'throttle') && LEVEL_RANK[j.premiumLevel] > LEVEL_RANK[byFigure];
      const state = j.premiumOut ? name + ' is used up until the weekly reset.'
        : j.premiumHeld ? name + ' is saved for hard tasks. Other work uses other models.'
          : byTrend ? name + ' is ' + levelPhrase(j.premiumLevel) + ' by its trend: it runs past 100% before the reset.'
        // (a little over says nothing: the bar's OVER tag shows it, the user's word)
            : '';
      const read = age > CARRIED_CURRENT ? 'Read ' + ageText(age) + ' ago'
        + (j.premiumEstimate != null && Math.round(j.premiumEstimate) > Math.round(j.premium) ? '; about ' + Math.round(j.premiumEstimate) + '% now' : '') + '.' : '';
      m.meters.push({ label: j.premiumLabel, pct: j.premium, line, loud: true, over: by !== null && by > 0,
        note: [state, read].filter(Boolean).join(' ') });
    }
    // the 5-hour window under the per-model meter (the user's word): no
    // budget line; under it when it resets, and when it fills first at its
    // pace. Once the reset has passed the window starts over: 0 until the
    // next reading.
    if (typeof j.five === 'number') {
      const resetAt = j.fiveReset ? Date.parse(j.fiveReset) : NaN;
      const passed = resetAt <= now;
      // (no "full in … at this pace": the user's word, 0.9.65)
      const note = passed ? 'started over; the figure comes with the next reading'
        : [resetAt > now ? 'resets in ' + timeText((resetAt - now) / 3600000) : '',
          j.five >= FIVE_HOLD ? 'heavy work waits for the reset' : ''].filter(Boolean).join(' · ');
      m.meters.push({ label: '5-hour', pct: passed ? 0 : j.five, line: null, five: true, note });
    }
  // a reading on its way (at load, or Refresh): said so, not "none"
  } else m.empty = busy ? 'Reading the meters…' : 'No reading yet in this session: /pacing usage takes one.';
  // the readings fail: the figures above are older than they look
  if (failing) m.notes.unshift(FAILED_NOTE);
  if (bd && typeof bd.totalTokens === 'number') {
    // Against the model's own window (the user's word: 1M stays 1M), not the
    // auto-compact window pacing sets; the breakdown's window where that is
    // not known.
    const win = bd.modelWindow > 0 ? bd.modelWindow : 0;
    const max = win || bd.rawMaxTokens || bd.maxTokens;
    m.context = { used: kText(bd.totalTokens), of: max ? kText(max) : '', tokens: bd.totalTokens, max: max || null, pct: max ? (win && win !== bd.rawMaxTokens ? Math.round(bd.totalTokens / win * 100) : bd.percentage) : null };
  } else m.contextNote = 'Not measured yet; it shows after the next turn.';
  // the agents' rows: the model as a tag, the step bar, the rung
  const prices = j && j.prices;
  m.running = running.map(a => {
    if (!a || typeof a !== 'object' || !('on' in a || 'bar' in a || 'model' in a)) return a;
    const arrow = session && session.model ? modelArrow(a.model, session.model, prices) : '';
    // (words, prog and time: the row's words without its figures, and the
    // figures, which the desktop's row draws in places of their own)
    return { id: a.id ?? null, text: a.text, tag: a.on ? (arrow ? arrow + ' ' : '') + a.on : '', bar: a.bar || null,
      ...(a.done ? { done: true } : {}), ...(a.full ? { full: a.full } : {}), ...(typeof a.slot === 'number' ? { slot: a.slot } : {}),
      ...(typeof a.words === 'string' ? { words: a.words, prog: a.prog || '', time: a.time || '' } : {}) };
  });
  return m;
};
// A change of level is one toast, and so is the session moved off the
// per-model meter's model, or let back. A reading the module took at load is
// no level the user was told of.
// The toast says the change and one short step; the whole advice (budget.mjs's
// do: line, 250 characters and more) was cut off in the desktop app's toast
// (the user's word: can't see the full text). The pane and /pacing-status
// have the rest.
export const levelStepText = j => {
  const rec = j.recommend ? j.recommend.label + ' ' + j.recommend.effort : null;
  const prem = j.premiumLabel || 'The per-model meter\'s model';
  // the week nearly used before what a held model says: it is the news
  // (the level's own words say it, "-> the week is nearly used": the step alone here)
  if (j.level === 'stop') return /extra usage/.test(j.do || '') ? 'Past 100% it is charged to extra usage.' : 'Wrap up.';
  if (j.premiumOut) return prem + ' is out until the reset' + (rec ? '; pick ' + rec + ' in the model menu' : '') + '.';
  if (j.premiumHeld) return prem + ' is kept for hard tasks' + (rec ? '; pick ' + rec + ' in the model menu' : '') + '.';
  // (the level by the meters' own figures since 0.9.87: no trend raises it)
  if (j.level === 'throttle' && (j.routeLevel || 'throttle') === 'throttle') { const t2 = j.tierNames && j.tierNames[2]; return 'Most work goes to ' + (t2 ? t2 + ' ' : '') + 'subagents.'; }
  return '';
};
export const levelToastText = (was, j) => levelIcon(j) + ' ' + levelPhrase(was.level) + ' -> ' + levelPhrase(j.level)
  + (j.levelBy === 'premium' && j.premiumLabel ? ' (' + j.premiumLabel.split(' ')[0] + '\'s meter)' : '') + '. ' + levelStepText(j);
// Only a level that got worse and calls for something is a toast (the user's
// word: fewer messages): far over the line, or the week nearly used. A little
// over, a level that got better, and Fable held or let back show in the pane
// alone; where the session runs on the held model, the toast that
// recommends another model says it (switchOffer's `say`).
export const LEVEL_RANK = { 'ahead': 0, 'on pace': 1, 'over': 2, 'throttle': 3, 'stop': 4 };
export const levelToastDue = (was, j, session = null, now = null, saidAt = -Infinity) => {
  if (!was || was.fromLoad || !j) return false;
  if (!(LEVEL_RANK[j.level] >= LEVEL_RANK.throttle) || !(LEVEL_RANK[j.level] > (LEVEL_RANK[was.level] ?? -1))) return false;
  // the week nearly used is said whatever else is (0.9.58): the toast that
  // recommends another model says nothing of it, and this one gave way to
  // that one on Fable held, so a session on Fable heard of neither
  if (j.level === 'stop') return true;
  // one piece of advice in two hours (the user's word, 0.9.60): the toast
  // that recommends another model and this one keep one gap between them
  if (typeof now === 'number' && now - saidAt < MODEL_SAY_GAP) return false;
  // the toast that recommends another model is there for it. Where that one
  // is held back (said within MODEL_SAY_GAP, or this suggestion already
  // said), the user was told to pick the model in the menu within two
  // hours: nothing more (the user's word: not too often)
  return !((j.premiumOut || (j.premiumHeld && heldFar(j))) && j.premiumModelId && typeof session === 'string' && session.startsWith(j.premiumModelId));
};
// `said` ({ at }): when the last advice toast came (MODEL_SAY_GAP); the
// week nearly used neither waits for it nor moves it
function sayLevel($, was, j, session = null, now = Date.now(), said = null) {
  if (!levelToastDue(was, j, session, now, said ? said.at : -Infinity)) return;
  $.ui.toast(levelToastText(was, j), { timeoutMs: TOAST_LONG });
  if (said && j.level !== 'stop') said.at = now;
}

// A redraw of the band and the pane, a short moment later: the asks of one
// burst (a reading, the context, a surface attaching, the stale timer) are
// one draw. The user's word (0.9.85): "pane loaded several times ...
// happened when i entered the session when being away for a while", each
// ask a repaint of its own. `now`: at once, for a press the person waits on.
// An engine without the band has nothing to redraw; one without timers
// draws at each ask, and a timer that never fired is not waited on.
export const REDRAW_AFTER = 200;
let redrawDue = null;
function redraw($, now = false) {
  const draw = () => { try { $.ui.invalidate('ui.render'); } catch { /* no band */ } };
  if (redrawDue && (now || Date.now() - redrawDue.at > 5 * REDRAW_AFTER)) { try { redrawDue.timer.cancel(); } catch { /* fired */ } redrawDue = null; now = true; }
  if (now) { draw(); return; }
  if (redrawDue) return;
  const due = { at: Date.now(), timer: null };
  redrawDue = due;
  try { due.timer = $.clock.after(REDRAW_AFTER, () => { if (redrawDue === due) redrawDue = null; draw(); }); } catch { redrawDue = null; draw(); }
}

// shares that add up to 100: whole percents by the largest remainder
const percents = values => {
  const total = values.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return values.map(() => 0);
  const raw = values.map(v => (100 * v) / total);
  const out = raw.map(Math.floor);
  const order = raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0]);
  // the points still missing, counted once: counted inside the loop, the
  // bound would shrink as the loop adds them and leave the sum short of 100
  const short = 100 - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < short; k++) out[order[k][1]]++;
  return out;
};

// the model id a usage record names, as the prices know it
const idOf = (model, prices) => Object.keys(prices).find(p => model.startsWith(p));

// the session's spend by tier, from the tokens seen per model id: its own
// turns' at each model's tier for the session (tierOf), its subagents' at the
// model's tier for a subagent (agentTierOf; one model can hold two places,
// the session's above, a subagent's below). An older budget.mjs sends no
// agentTierOf: then both count by tierOf.
// A model whose place the ladder in force gave another model (`names`,
// budget.mjs's tierNames, name a different one there) is a row of its own,
// keyed 'm:<id>' and named by itself (tierName). Live: with Fable held, Fable
// keeps its configured place, tier 1, while the ladder's tier 1 is the
// fallback, so the pane's "Models this session" said "Opus 5.5 high 100%"
// for a session whose every reply ran on Fable.
const ownPlace = (id, tier, names) => {
  const name = names && typeof names[tier] === 'string' ? names[tier] : null;
  return !name || name.startsWith(modelLabel(id) + ' ') || name === modelLabel(id);
};
export const tierMix = (tokens, tierOf, prices, agentTokens = {}, agentTierOf = tierOf, names = null) => {
  const byTier = new Map();
  for (const [seen, map] of [[tokens, tierOf], [agentTokens, agentTierOf || tierOf]]) {
    for (const [model, t] of Object.entries(seen)) {
      const id = idOf(model, prices);
      if (!id) continue;
      const [pin, pout, pread, pwrite] = prices[id];
      const usd = (t.in * pin + t.out * pout + t.read * pread + t.write * pwrite) / 1e6;
      const place = map[id] ?? tierOf[id] ?? 'Other';
      const key = place === 'Other' || ownPlace(id, place, names) ? place : 'm:' + id;
      byTier.set(key, (byTier.get(key) || 0) + usd);
    }
  }
  // the ladder's places in order, then models off it, then Other
  const rank = k => (k === 'Other' ? 2 : typeof k === 'string' ? 1 : 0);
  const keys = [...byTier.keys()].sort((a, b) => rank(a) - rank(b) || (rank(a) ? 0 : a - b));
  const shares = percents(keys.map(k => byTier.get(k)));
  return keys.map((k, i) => ({ tier: k, share: shares[i] })).filter(x => x.share > 0);
};

// What the session and its subagents have spent so far, in US dollars: each
// model's input, output, cache read and cache write at its own prices. The
// weekly meter weighs cost, not tokens (a cache read costs a tenth of an
// input token), so budget.mjs learns its rate in dollars (--spent-usd). A
// model the prices do not know counts at the session model's prices: most
// likely a newer name of a model like it. With neither priced it is left out.
export const spentUsd = (tokens, agentTokens, prices, session) => {
  const own = session ? idOf(session, prices || {}) : null;
  let usd = 0;
  for (const seen of [tokens, agentTokens]) {
    for (const [model, t] of Object.entries(seen || {})) {
      const id = idOf(model, prices || {}) || own;
      if (!id) continue;
      const [pin, pout, pread, pwrite] = prices[id];
      usd += (t.in * pin + t.out * pout + t.read * pread + t.write * pwrite) / 1e6;
    }
  }
  return usd;
};

// the status line is plain text, so each tier is marked by a coloured circle:
// gold, silver, bronze and brown for tiers 1 to 4 (the nearest emoji: yellow,
// white, orange, brown), then purple, red, blue and green for a longer
// ladder; black for a model the ladder does not hold
const CIRCLES = ['🟡', '⚪', '🟠', '🟤', '🟣', '🔴', '🔵', '🟢'];
const square = tier => (typeof tier !== 'number' ? '⚫' : CIRCLES[tier - 1] || '⚫');

// "45m", "15h", "3d": how old a carried figure is
const ageText = ms => { const m = Math.round(ms / 60000); return m < 60 ? m + 'm' : m < 48 * 60 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };
// A carried per-model figure counts as current for half an hour (within that
// an automatic reading is at most a point behind on all models too). Past
// it, the status line says how old the figure is, and where the meter
// probably is when budget.mjs could estimate it.
const CARRIED_CURRENT = 30 * 60 * 1000;
// The line the session reads beside the user's next prompt when a full
// reading is due. Only where the app's usage tool did not answer (a terminal
// session): there the module cannot read the per-model meter, the session
// can. A reading the module took in full never asks (budget.mjs sends no
// needFull). One line, once per stale figure, and again after an hour if
// nothing came of it; never a tool call on every turn.
const ASK_AGAIN = 60 * 60 * 1000;
export const fullReadingAsk = j => (j && j.needFull
  ? 'Pacing (automatic note, not from the user): ' + j.needFull
    + (j.premium != null ? '; it read ' + Math.round(j.premium) + ' % then' + (j.premiumEstimate != null ? ' and is about ' + Math.round(j.premiumEstimate) + ' % by estimate' : '') : '')
    + '. The automatic readings cannot read that meter. Before the next piece of work, take a full reading: run the `pacing` skill with `usage now`, and follow its do: line.'
  : null);

// A session another session started (a side session in the desktop app)
// says so up front, with the tier of the model it runs on:
//   ⚪Tier 2 Sub Agent - Budget tokens: 850K, ⚪Tier 2[90%] 🟤Tier 4[10%], (36% Weekly, 40% Fable)
// `self` is that tier ('Other' off the ladder), or null for any other session.
// `now` (ms) dates a carried per-model figure: "71% Fable 15h ago, est. 90%".
// The status line, compact. The desktop app gives it what is left of the
// composer's footer beside the model and mode pickers, and cuts the rest with
// an ellipsis: about 33 characters while a turn runs. So what matters comes
// first and a cut takes only the tail:
//   a side session's own tier   🟡T1 sub
//   what is left of the budget  Budget tokens: 850K
//   the session's tier split    🟡T1 45% ⚪T2 55%
//   the meters                  week 48% Fable 71% (2h old est 80%)
// `/pacing-status` shows the whole line in the long form (fullText).
// The case reported drew 33 characters before the ellipsis
// ("🟡Tier 1 Sub Agent - 158% of Fable"), the circle counted as one.
export const HEAD_MAX = 33;
// The levels in words that say which side of the budget line the week is:
// "ahead" read as spending ahead of the budget, the opposite of its meaning.
// One set of words, the pane's (paneModel's levelText; 0.9.81: a toast said
// "under budget", "on budget", "far over budget" and "stop" beside them).
const PHRASE = { 'ahead': 'within budget', 'on pace': 'within budget', 'over': 'close to budget', 'throttle': 'far over the budget line', 'stop': 'the week is nearly used' };
export const levelPhrase = level => PHRASE[level] || level || '';
// What is left under today's budget line, wherever it shows: in tokens, by
// the tokens per point of the weekly meter budget.mjs learned from what the
// sessions spent ("Budget tokens: 850K", "1.2M" from a million, "-120K"
// past the line, "0K" under a thousand either way). The rate errs low (use
// on another device raises the meter with no tokens counted), so the figure
// shows less than there is. Before a rate is learned, an estimate from this
// week's transcripts (rateFrom 'estimate'), marked "~": "Budget tokens: ~36M".
// With neither, the points of the week, without the word tokens
// ("Budget: 5%"); "Budget: -" only with no figure at all.
export const tokensText = n => {
  const a = Math.abs(n);
  if (a < 1000) return '0K';
  const k = Math.round(a / 1000);
  return (n < 0 ? '-' : '') + (k < 1000 ? k + 'K' : (a / 1e6).toFixed(1) + 'M');
};
// With a pace as well (paceUsd, the dollars an hour of work costs, from the
// last hour's spending: budget.mjs), the figure is time, which says more
// than a token count priced at tier 1's rate: "Budget: 2h 10m left", past
// the line "Budget: 40m over", "~" before an estimate. Rounded to 5 minutes
// under an hour and to 10 from there, whole hours from 10, "24h+" past a day.
export const timeText = hours => {
  const m = Math.abs(hours) * 60;
  if (m > 24 * 60) return '24h+';
  if (m < 60) { const r = Math.round(m / 5) * 5; return r < 60 ? r + 'm' : '1h'; }
  if (m >= 600) return Math.round(m / 60) + 'h';
  const r = Math.round(m / 10) * 10;
  return Math.floor(r / 60) + 'h' + (r % 60 ? ' ' + (r % 60) + 'm' : '');
};
// the hours the tokens left last at the pace, or null without a pace
const hoursLeft = j => (j && j.left && typeof j.left.tokens === 'number' && j.tokenUsd > 0 && j.paceUsd > 0 ? j.left.tokens * j.tokenUsd / j.paceUsd : null);
export const budgetText = j => {
  const left = j && j.left && typeof j.left === 'object' ? j.left : {};
  const mark = j && j.rateFrom === 'estimate' ? '~' : '';
  const h = hoursLeft(j);
  if (h !== null) return 'Budget: ' + mark + timeText(h) + (h < 0 && timeText(h) !== '0m' ? ' over' : ' left');
  if (typeof left.tokens === 'number') return 'Budget tokens: ' + mark + tokensText(left.tokens);
  const points = typeof left.points === 'number' ? left.points : j && typeof j.line === 'number' && typeof j.all === 'number' ? j.line - j.all : null;
  return 'Budget: ' + (points !== null ? Math.round(points) + '%' : '-');
};
// for /pacing-status: with the time, the tokens it stands for and the pace
export const budgetWords = j => budgetText(j) + (hoursLeft(j) !== null
  ? ' (' + tokensText(j.left.tokens) + ' tokens, at $' + j.paceUsd.toFixed(2) + ' an hour)' : '');
// what a cost in dollars is of the budget, in the status line's unit: "20m"
// with a pace, else "250K tokens", else nothing
export const costText = (j, usd) => (!(usd > 0) || !j ? ''
  : j.paceUsd > 0 ? timeText(usd / j.paceUsd)
    : j.tokenUsd > 0 ? tokensText(usd / j.tokenUsd) + ' tokens' : '');

// ---- subagents at work ----
// The session's own subagents, from the engine's events: agent.spawn starts
// one (type, model; its effort from the Agent call), its loop's turn.complete
// ends it. $.agent.list() settles the count: an agent it lists as neither
// pending nor running is gone. The main thread's turn ending ends every
// foreground agent (the turn waited for them); a new or resumed session
// starts with none. While any run:
//   the status line leads with their count, "⏳ 2 Subagents running" (side
//   sessions counted in), and nothing more of them: who they are, what they
//   do, their time and progress are the toasts', the row's and
//   /pacing-status's;
//   a toast when one starts and when one ends (`/pacing notify off` quiets
//   the toasts; none while pacing's pane shows them; the one every 5
//   minutes while any ran went with 0.9.81);
//   a background agent still running after the turn ended gets a row in the
//   band above the prompt, under the offer to compact, never over it.
// Toasts and the row are one line each, within MSG_MAX.
// The status line's agents part keeps within the room the surface gives it.
// Where the desktop app or the mobile app draws the session, LINE_MAX_NARROW
// (70: the footer of a normal window has room for about 65 to 70 characters;
// the cut seen at about 35 was a narrow window, and at 34 the usage was
// dropped, which the user wants always shown); in a terminal alone (or
// where the engine does not say), LINE_MAX: a line of 75 was seen whole. The
// surfaces come from $.session.surfaces(), asked again when one attaches or
// detaches. The order is the agents, the budget, the usage; the budget and
// the usage always show whole, and only the agents part gives way.
export const LINE_MAX = 75;
export const LINE_MAX_NARROW = 70;
export const NARROW = ['desktop', 'mobile'];
// the room for the line on these surfaces (the narrowest of them counts)
export const lineMaxOf = surfaces => (Array.isArray(surfaces) && surfaces.some(x => NARROW.includes(x)) ? LINE_MAX_NARROW : LINE_MAX);
export const MSG_MAX = 120;
// While anything runs the line is redrawn every REFRESH_EVERY from what the
// module knows (no cost); the agents are settled from the engine's list every
// SETTLE_EVERY, and side sessions polled every POLL_EVERY while one runs or for
// WATCH_FOR after one was started or messaged.
export const REFRESH_EVERY = 5 * 1000;
export const SETTLE_EVERY = 30 * 1000;
export const POLL_EVERY = 15 * 1000;
export const WATCH_FOR = 60 * 1000;
// a background agent the engine cannot vouch for is let go after this long
const STALE_AGENT = 2 * 60 * 60 * 1000;
export const chars = s => [...String(s)].length;
// "reader", "implementer", "general" (general-purpose); a plugin's prefix off; 12 at most
export const roleOf = type => {
  let t = String(type || 'agent').replace(/^[\w.-]+:/, '').toLowerCase();
  if (t === 'general-purpose') t = 'general';
  return chars(t) > 12 ? [...t].slice(0, 11).join('') + '…' : t;
};
// "claude-haiku-5-5" -> "Haiku 5.5"
export const modelLabel = id => {
  const m = /^claude-([a-z]+)-(\d+)-(\d+)/.exec(String(id || ''));
  if (m) return m[1][0].toUpperCase() + m[1].slice(1) + ' ' + m[2] + '.' + m[3];
  // an alias the Agent call gave ("haiku"), before the spawn resolves it
  const t = String(id || '');
  return /^[a-z]+$/.test(t) ? t[0].toUpperCase() + t.slice(1) : t;
};
// "40s", "3m", "2h"
export const dur = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + 's' : s < 6000 ? Math.round(s / 60) + 'm' : Math.round(s / 3600) + 'h'; };
const runOn = a => (a.model ? modelLabel(a.model) + (a.effort ? ' ' + a.effort : '') : '');
const firstFit = (steps, room) => steps.find(s => chars(s) <= room) || steps[steps.length - 1];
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
// (0.9.83 listed a label for each call instead, `stepLabel`, `stepsWith`.)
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
const estText = (a, now) => (est(a, now) == null ? '' : '~' + est(a, now) + '%');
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
const progText = (a, now) => partText(a) || estText(a, now);
// the same as a figure for the pane, beside the agent's bar: "2/4", else "~60%"
export const progFigure = (a, now) => (a && a.part && a.part.total >= 1 ? Math.min(a.part.done, a.part.total) + '/' + a.part.total : estText(a, now));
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
const nameOf = a => (a.kind === 'session' ? a.label || 'side session' : roleOf(a.type));
// an assignment longer than this is cut wherever it shows; one cut shorter
// than TASK_MIN says nothing and is left out instead
export const TASK_MAX = 60;
export const TASK_MIN = 8;
const cut = (s, n) => (chars(s) > n ? [...s].slice(0, Math.max(1, n - 1)).join('') + '…' : s);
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
// description nor a row. The brief an agent was given is not shown or kept
// any more (0.9.82 showed it, cleaned).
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
const detail = (a, now, parts) => {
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
async function liveAgents($) {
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
async function settleAgents($, st, now) {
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
function keepUnder($, kp) {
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
function keptAgents(st) {
  st.stepMoved = false;
  return [...st.agents.values()].filter(a => !a.provisional && a.kind !== 'session')
    .map(a => Object.fromEntries(KEPT.filter(k => a[k] !== undefined && a[k] !== null).map(k => [k, a[k]])));
}
function keepAgents($, st) { return keepUnder($, st.kept); }
// the kept agents the engine still runs, into `agents`; how many came back
// (a workflow's, which no list names: those not yet STALE_AGENT old)
async function restoreAgents($, agents) {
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
function startTick($, st) {
  if (st.timer) return;
  st.timer = $.clock.every(REFRESH_EVERY, () => { tick($, st).catch(() => { /* a refresh never disturbs the session */ }); });
}
// Whether the tick has nothing left to do: no agent at work, and no side
// session being watched for (st.watchUntil: one just started may not show
// as running yet; stopped then, it was never seen: 0.9.53). The tick's own
// rule, for every place that stops it.
export const idleAt = (st, t) => !st.agents.size && t >= (st.watchUntil || 0);
function stopTickOf(st) { if (st.timer) { try { st.timer.cancel(); } catch { /* gone */ } st.timer = null; } }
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
// the room for the status line, from the surfaces that draw the session
// (lineMaxOf), into st.max: asked once and kept (st.surfaces) until one
// attaches or detaches; an answer of none is asked again next time, an
// engine without the call keeps LINE_MAX. Whether it changed.
async function learnSurfaces($, st) {
  if (st.surfaces) return false;
  let list;
  try { list = await $.session.surfaces(); } catch { st.surfaces = []; return false; }
  if (!Array.isArray(list) || !list.length) return false;
  st.surfaces = list;
  const was = st.max;
  st.max = lineMaxOf(list);
  return st.max !== was;
}
// The pane opened unasked: see "The pane opened unasked" at the
// session.attach hook. `got` is handed the context's breakdown read on the way.
async function openPane($, st, got) {
  if (await $.store.get(PANE_CLOSED)) { st.paneDue = false; return; }
  let list = null;
  try { list = await $.session.surfaces(); } catch { list = null; }
  st.noView = Array.isArray(list) && !list.length;
  if (st.noView) { st.paneDue = true; return; }
  st.paneDue = false;
  const bd = await breakdownNow($);
  if (bd) got(bd);
  const r = await $.ui.open({ id: PANE_ID, title: PANE_TITLE });
  // Open but undrawn: the engine draws a pane a plugin opens unasked only
  // from 144 columns (110 once the person opened it), and the app's view of
  // a session is often narrower, beside the session list or another pane.
  // The user's word (0.9.65): it stopped opening side panes for a while
  // when switching sessions. An open answering the person's prompt is
  // placed at any width, so it is opened again at the next prompt.
  st.paneWhy = r && r.isPlaced === false ? String(r.reason || '') : null;
  // (and one that met no view: it waits for one, as /pacing-pane's does)
  if (st.paneWhy !== null && (paneTooNarrow(st.paneWhy) || /no.surface/i.test(st.paneWhy))) st.paneDue = true;
}
// the engine's reason for an unasked pane left undrawn names the width floor
export const paneTooNarrow = reason => /column/i.test(String(reason || ''));
// The pane that waits (paneDue), asked for again on a timer. The user's
// word (0.9.85): "another session did not open the pane at all and was
// gone", entering a session whose process had stopped: the app attached
// its view before the module was there to hear it, so no session.attach
// came, and the pane waited for the person's next prompt. From a session's
// start or a reload it is asked for every PANE_RETRY_EVERY for
// PANE_RETRY_FOR, until it is placed (openPane clears paneDue) or closed.
export const PANE_RETRY_EVERY = 3000;
export const PANE_RETRY_FOR = 2 * 60 * 1000;
function stopPaneRetry(st) { if (st.paneRetry) { try { st.paneRetry.cancel(); } catch { /* gone */ } st.paneRetry = null; } }
function retryPane($, st, got) {
  stopPaneRetry(st);
  if (!st.paneDue) return;
  let tries = Math.floor(PANE_RETRY_FOR / PANE_RETRY_EVERY);
  try {
    st.paneRetry = $.clock.every(PANE_RETRY_EVERY, () => {
      if (st.paneOpening) return;
      if (!st.paneDue || tries-- <= 0) { stopPaneRetry(st); return; }
      st.paneOpening = true;
      openPane($, st, got).catch(() => { /* the next try */ }).then(() => { st.paneOpening = false; if (!st.paneDue) stopPaneRetry(st); });
    });
  } catch { /* no timers: a surface attaching, or the next prompt */ }
}
// The pane gone while the person has not closed it (openPane asks
// PANE_CLOSED): opened again, at a surface attaching and every
// PANE_WATCH_EVERY. The user's word (0.9.85): "it did however now open pane
// when revisiting session, but not when i came back to app". The engine
// raises nothing when the app comes back to the foreground (no focus or
// visibility event; a view that stayed attached raises no session.attach),
// so a light look stands for it: one $.ui.panes() call, and nothing more
// while the pane is listed. Never against the person: a pane still listed,
// shown or not, placed or not (the side panel hidden, a view too narrow),
// is left as it is; only one gone from the list (the app dropped it) is
// opened again. The look stops while no surface is attached, and starts
// again with the one that attaches. It stops too once the person closed the
// pane (PANE_CLOSED: at the close, or at its first look after one in an
// earlier session), and starts again with /pacing-pane (0.9.87). An engine
// without $.ui.panes is left as it was.
export const PANE_WATCH_EVERY = 10 * 1000;
async function reopenPane($, st, got) {
  if (st.paneOpening) return;
  let panes;
  try { panes = await $.ui.panes(); } catch { return; }
  if (!Array.isArray(panes) || panes.some(x => x && x.id === PANE_ID)) return;
  try { if (await $.store.get(PANE_CLOSED)) { stopPaneWatch(st); return; } } catch { /* openPane asks again */ }
  st.paneOpening = true;
  try { await openPane($, st, got); } finally { st.paneOpening = false; }
}
function stopPaneWatch(st) { if (st.paneWatch) { try { st.paneWatch.cancel(); } catch { /* gone */ } st.paneWatch = null; } }
// (`st.noView`: the engine listed no surface at its last ask, at the
// pane's open or a surface attaching or detaching)
function watchPane($, st, got) {
  if (st.noView) { stopPaneWatch(st); return; }
  if (st.paneWatch) return;
  try { st.paneWatch = $.clock.every(PANE_WATCH_EVERY, () => { if (!st.noView) reopenPane($, st, got).catch(() => { /* the next look */ }); }); } catch { /* no timers: a surface attaching */ }
}
// the line drawn again as it stands, by the engine's clock
async function redrawLine($, st) {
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
async function pollSessions($, st, t) {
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
// Whether the pacing pane is on show in full: it lists the agents at work,
// so a toast that one started, still runs or is done says nothing new there
// (the user's word: too many boxes; a finished agent leaves the list, and
// its answer comes in the chat). A pane behind another tab, waiting undrawn or minimized (`st.paneGlance`,
// set as it is drawn) shows no agents, and the toasts go on.
async function paneShown($, st) {
  try {
    if (st && st.paneGlance) return false;
    const panes = await $.ui.panes();
    return !!panes && panes.some(p => p.id === PANE_ID && p.isShown !== false && p.isPlaced !== false);
  } catch { return false; }
}
// whether the toasts about agents are on (config.json's agentNotices; on unless false)
async function noticesOn($) { return settingOn($, 'agentNotices'); }
// whether the offer to switch the session's model or effort is on (switchAsk)
async function switchOn($) { return settingOn($, 'switchAsk'); }
// whether a role agent's Agent call is held to the routing (enforceRouting)
async function enforceOn($) { return settingOn($, 'enforceRouting'); }
// the effort the session runs at: as last set in it (`ss`, see "the
// session's model and effort as last set"), else where the engine says
// (CLAUDE_EFFORT, fixed at the session's start)
async function effortNow($, ss = null) {
  if (ss && ss.effort) return ss.effort;
  try { const v = await $.env.get('CLAUDE_EFFORT'); return typeof v === 'string' && v ? v : null; } catch { return null; }
}

// ---- the session's model and effort as last set ----
// /model and /effort switch the session at once, but what the module reads
// lags: CLAUDE_EFFORT is fixed at the session's start, and the app's model
// menu and the turn's usage name the old model until the next turn. A live
// press of Switch ran both and the session did switch, yet it read as a
// switch that had failed, and the row would have offered it again. So the
// module notes what each of the two commands set when it ran without an
// error, pressed or typed (command.run), in `ss` ({ model, effort }), kept in
// $.store under the session's id ('switch:<id>') so a reload keeps it. The
// effort stands for the session; the model until the next turn's usage names
// one. A model given by an alias ("opus") is noted as the id the session
// reports, where that agrees.
async function switchKey($) { try { const id = await $.session.id(); return id ? 'switch:' + id : null; } catch { return null; } }
async function keepSwitch($, ss) {
  try {
    const key = await switchKey($);
    if (!key) return;
    // (`at`: when, for pruneKeys)
    if (ss.model || ss.effort) await $.store.set(key, { model: ss.model, effort: ss.effort, at: await $.clock.now() }); else await $.store.delete(key);
  } catch { /* no store or no id: this copy's own memory */ }
}
async function restoreSwitch($, ss) {
  try {
    const key = await switchKey($);
    const got = key ? await $.store.get(key) : null;
    if (!got || typeof got !== 'object') return;
    if (!ss.model && typeof got.model === 'string' && got.model) ss.model = got.model;
    if (!ss.effort && EFFORT_ORDER.includes(got.effort)) ss.effort = got.effort;
  } catch { /* none kept */ }
}
// a /model or /effort that ran: what it set, into `ss`; whether it noted anything
export const commandFailed = r => !!r && ((typeof r.exitCode === 'number' && r.exitCode !== 0) || r.isError === true);
async function noteSet($, ss, command, args) {
  const v = String(args || '').trim().toLowerCase();
  if (command === 'effort') {
    if (!EFFORT_ORDER.includes(v)) return false;
    ss.effort = v;
  } else if (/^claude-[a-z]+-\d+-\d+/.test(v)) ss.model = v;
  else if (/^[a-z]+$/.test(v)) {
    let id = null;
    try { id = await $.session.model(); } catch { /* not known */ }
    if (typeof id !== 'string' || !id.startsWith('claude-' + v + '-')) return false;
    ss.model = id;
  } else return false;
  await keepSwitch($, ss);
  return true;
}

// ---- each finished task of a role agent, on record ----
// The session used to be told to run `config.mjs agent <role> <agent id>
// <model> <effort> <tokens>` after every task of a role agent: a tool call,
// and so a turn of its whole history, for bookkeeping. The module runs the
// same command when a run of pacing:reader, implementer, verifier or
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
const routedText = (model, effort, routing) => {
  const label = model ? (routing && routing.labels && routing.labels[shortModel(model)]) || modelLabel(model) : null;
  return label && effort ? label + ' ' + effort : label ? label + ' with no effort' : effort ? 'effort ' + effort + ' with no model' : 'no model or effort';
};
// the hidden line for the session, after the call's result
export const enforcedNote = (role, x, asked, routing) => 'Pacing (automatic note, not from the user): the ' + role + ' runs on '
  + routedText(x.model, x.effort, routing) + ', ' + x.why + ' (the call ' + (asked.model || asked.effort ? 'asked ' : 'named ') + routedText(asked.model, asked.effort, routing) + ').';
// the toast for the user
export const enforcedToast = (role, x, asked, routing) => ICON.switched + ' ' + role + ' moved to ' + routedText(x.model, x.effort, routing)
  + ', as the routing says (' + (asked.model || asked.effort ? 'asked: ' : 'the call named ') + routedText(asked.model, asked.effort, routing) + ')';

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
// session's id, 'nudge:<id>', as the room toast's day is, and in the
// copy's memory `ed`). Not said: for a subagent's calls (`e.agentId`), nor
// where the hold above moves nothing (no routing ROUTING_FRESH young, none
// at "stop", `/pacing enforce off`); the count goes on meanwhile, and the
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
const turnCount = () => ({ files: new Set(), edits: 0, out: 0, most: 0, run: 0, said: false });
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
async function workNote($, ed, e, r, began, reading, context = null) {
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
  if (!(age >= 0 && age < ROUTING_FRESH) || !(await enforceOn($)) || !(await nudgeDue($, ed, now))) return null;
  ed.said = true;
  return workNudge(by, routing);
}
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
async function recordAgent($, a, usage, ss = null) {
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

// ---- reports the module answers itself ----
// /pacing-status, /pacing-help, /pacing-guide, /pacing-doctor and
// /pacing-saved run the same scripts the skill runs and show their output as
// the command's own: no model call. A command's
// text is drawn as markdown, so the usage report (bars and a table in
// fixed-width columns), the self-check and the savings table go in a fenced
// code block, as the skill shows them, and the help and the guide, markdown
// themselves, as they are. Each is marked for the person alone
// (isTextDisplayOnly): the session never reads it, so the guide's 30 000
// characters cost nothing on later turns. None but /pacing-status is
// `immediate`: a command answered while a turn runs keeps its text in the
// requests, so these wait for the turn to end.
// /pacing-status is the whole status line, what to do now, the context and,
// under them, the usage report (0.9.81: /pacing-usage, its own command until
// then, went into it). /pacing-usage stays as another name for it, shown the
// same and left out of the typeahead and /help (command.describe).
async function scriptOut($, script, args) {
  const r = await $.process.run(['node', $.plugin.root + '/skills/pacing/scripts/' + script, ...args], { timeoutMs: 20000 });
  return r.exitCode === 0 ? String(r.stdout || '').replace(/\r/g, '') : null;
}
// "measure: <why>" from `budget.mjs last`: the why, or null for a report
export const measureWhy = out => { const m = /^measure: (.*)$/m.exec(String(out || '')); return m ? m[1].trim() : null; };
// the bars and the tier sheet (every line before "day N of M") in a code
// block, and under it what to do now where that is the point: over the
// budget line or worse, or a model the session should leave. The module
// shows this, and tells the user of a switch itself: the steps for a
// session without the module are left out. `withNow` false: the bars and
// the sheet alone (/pacing-status says what to do now above them).
export const usageText = (out, withNow = true) => {
  const lines = String(out || '').replace(/\r/g, '').split('\n');
  const end = lines.findIndex(l => /^day \d+ of \d+/.test(l));
  const block = (end < 0 ? lines : lines.slice(0, end)).join('\n').trim();
  const level = (lines.find(l => /^(Weekly|All models) used /.test(l)) || '').split(' -> ')[1] || '';
  const now = (lines.find(l => l.startsWith('do: ')) || '').slice(4).replace(/ \(without the hooks module: [^)]*\)/g, '');
  return '```\n' + block + '\n```' + (withNow && now && (/^(over|throttle|stop)/.test(level) || now.includes('a toast tells the user')) ? '\nNow: ' + now : '');
};
// What /pacing-status answers (and /pacing-usage, its other name): the
// session's line in the long form with what to do now and the context
// (`sr.status`, null before a reading; `sr.ctx`), then the report of
// `budget.mjs last`, the bars and the tier sheet. Where the last reading is
// too old to show, the module takes one itself first, if the app's usage
// tool answers. With neither part it says why and where to measure.
async function statusAnswer($, sr) {
  const show = text => ({ text, isTextDisplayOnly: true });
  // ages and run times as of now, by the engine's clock where it has one
  let now;
  try { now = await $.clock.now(); } catch { now = Date.now(); }
  let out = null;
  try {
    out = await scriptOut($, 'budget.mjs', ['last']);
    if (measureWhy(out) && !sr.rd.running) {
      try {
        if (await takeReading($, sr.rd, { at: now })) {
          $.ui.status(sr.st.lineNow(now));
          redraw($);
          out = await scriptOut($, 'budget.mjs', ['last']);
        }
      } catch { /* the reason stands */ }
    }
  } catch { out = null; }
  const why = measureWhy(out);
  const line = sr.status(now);
  const report = out !== null && !why ? usageText(out, !line || !line.includes('\nNow: ')) : null;
  if (line) return show(line + sr.ctx(await breakdownNow($)) + (report ? '\n\n' + report : why ? '\n\nNo usage bars: ' + why + '. `/pacing usage now` takes a new reading.' : ''));
  if (report) return show(report);
  return show(why ? 'Pacing: no reading to show (' + why + '). `/pacing usage now` takes a new one.'
    : 'Pacing: no automatic reading yet in this session. /pacing usage takes one now.');
}

// ---- an offer to switch the session's model or effort ----
// The reading recommends what the session should run on. Where the session
// runs on something else, a row above the prompt offers it with Switch and
// Not now, by urgency:
//   out     the per-model meter's model is out until the reset: warning colour
//   held    that meter is over its line: warning colour
//   room    the other way (0.9.81): that model, above the ladder, has room
//           (the reading recommends it for the session: budget.mjs's
//           premNext, 'free' room in its meter with the week ahead) and the
//           session runs on another. A toast, once a day at most (roomDue).
// Nothing else: a session on another model or effort than recommended gets
// no row, since the plugin moves the work to subagents on the right models
// by itself (the user's word: switch only sometimes, never less effort for
// being over).
// Switch runs /model and /effort as if typed (a live test: $.command.run
// with /model answered "Set model to ... for this session only", and
// $.session.model() agreed); where a run fails, the box is filled with the
// command for the user to send. Once per suggestion; Not now holds until the
// recommendation changes. Never switches without the press.
const EFFORT_ORDER = ['low', 'medium', 'high', 'xhigh', 'max'];
const sameModel = (cur, id) => typeof cur === 'string' && typeof id === 'string' && cur.startsWith(id);
// A switch in a large session is dear: each model has its own cache, so the
// next turn stores the whole session again at the new model's cache-write
// price (400K tokens to Opus 5.5: $2, a third of a point of the week), where
// staying reads it at a small fraction of that. So from SWITCH_LARGE tokens
// (`ctx`, the session's size at the last measure) an offer that changes the
// model says so, with what it costs in the status line's unit, and to
// compact first, so the switch stores the summary. Not where the model is
// out (compacting runs on it).
export const SWITCH_LARGE = 200000;
// A held per-model meter is a row only when it is far over its line, by
// HELD_SWITCH_AT points or more (the user's word: a button to switch from
// Fable when much over, 20+); short of that the subagents take the work.
export const HELD_SWITCH_AT = 20;
// no two toasts that recommend a model within this long
export const MODEL_SAY_GAP = 2 * 60 * 60 * 1000;
export const heldFar = j => typeof j.premium === 'number' && typeof j.line === 'number' && j.premium - j.line >= HELD_SWITCH_AT;
export const switchOffer = (j, curModel, curEffort, ctx = null) => {
  if (!j || typeof curModel !== 'string' || !curModel) return null;
  const rec = j.recommend, prem = j.premiumModelId, name = j.premiumLabel || 'The per-model model';
  const onPrem = sameModel(curModel, prem);
  // from: the model the offer saw the session on, which the press goes by
  const make = (kind, t, text) => {
    const large = kind !== 'out' && !sameModel(curModel, t.model) && typeof ctx === 'number' && ctx >= SWITCH_LARGE;
    const price = j.prices && Array.isArray(j.prices[t.model]) ? j.prices[t.model][3] : 0;
    const cost = large ? costText(j, ctx * price / 1e6) : '';
    return { kind, from: curModel, model: t.model, label: t.label, effort: t.effort, urgent: kind === 'out' || kind === 'held', compactFirst: large,
      // said in a toast, not offered in a row (see below)
      say: kind === 'out' || kind === 'held' || kind === 'room',
      text: text + (large ? ' A switch stores this session\'s ' + kTok(ctx) + ' tokens again' + (cost ? ' (about ' + cost + ' of the budget)' : '') + ': compact first.' : ''),
      icon: kind === 'out' ? ICON.stop : kind === 'held' ? ICON.worse : kind === 'room' ? ICON.room : ICON.switched, key: kind + ':' + t.model + ':' + t.effort };
  };
  // Another model is recommended in a toast, never offered as a press (the
  // user's word, 0.9.56). Live in the desktop app a press ran /model, which
  // answered "Set model to Opus 5.5", the toast said the session runs on
  // it, and all 57 replies after it ran on Fable: the app sends its own
  // menu's model with every turn, and only the effort took. So the words
  // name the model menu, and `say` marks the offer as a toast. The target
  // leads (0.9.55: a row that began "Fable 5.2's meter…" read as an offer
  // of Fable).
  if (rec && onPrem && !sameModel(rec.model, prem) && j.premiumOut)
    return make('out', rec, 'Pick ' + rec.label + ' ' + rec.effort + ' in the model menu: ' + name + ' is out until the reset.');
  // (premiumOff: the model above the ladder, where new sessions start while
  // its meter has room, 0.9.77: no hold there, the same words)
  if (rec && onPrem && !sameModel(rec.model, prem) && (j.premiumHeld || j.premiumOff) && heldFar(j))
    return make('held', rec, 'Pick ' + rec.label + ' ' + rec.effort + ' in the model menu: ' + name + '\'s meter is over its budget line. ' + name.split(' ')[0] + ' stays for hard tasks.');
  // The row with its Switch is for effort alone, which a press does set:
  // the session on the recommended model at more effort than recommended
  // (budget.mjs recommends a step down only from SESSION_DOWN points over
  // the weekly line). Less effort than recommended is left alone.
  if (rec && sameModel(curModel, rec.model) && EFFORT_ORDER.includes(curEffort) && EFFORT_ORDER.includes(rec.effort)
    && EFFORT_ORDER.indexOf(curEffort) > EFFORT_ORDER.indexOf(rec.effort)) {
    const over = typeof j.all === 'number' && typeof j.line === 'number' ? Math.round(j.all - j.line) : null;
    return make('effort', rec, 'Switch to ' + rec.effort + ' effort: ' + (over !== null && over > 0 ? 'the week is ' + over + ' points over its budget line.' : 'the reading recommends it.'));
  }
  // The model above the ladder has room and the session runs below it: a
  // toast too, for the same reason a press is none (see above).
  if (rec && !onPrem && j.premiumOff && sameModel(rec.model, prem) && !j.premiumOut && !j.premiumHeld)
    return make('room', rec, name.split(' ')[0] + ' has room this week: a switch to ' + rec.label + ' ' + rec.effort + ' for this session uses it.');
  // Nothing else: the plugin changes models and effort by itself, through
  // the subagents it starts (the user's word: the user switches only
  // sometimes).
  return null;
};
// The room toast comes once a day for a session at most: the day it was
// last said is kept under the session's id ('room:<id>'), so a reload does
// not say it again, and in the copy's memory (`rm`) where there is no store.
// (the day in UTC, "2026-12-09": the same for every session of the account)
export const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
async function roomDue($, rm, now) {
  const day = dayOf(now);
  if (rm.day === day) return false;
  rm.day = day;
  try {
    const id = await $.session.id();
    if (!id) return true;
    if ((await $.store.get('room:' + id)) === day) return false;
    await $.store.set('room:' + id, day);
  } catch { /* no store or no id: this copy's own memory */ }
  return true;
}
// After a press. `was`: the model before it; where the model changed, the
// app's model menu may go on naming that one for a while, and the toast says
// so. A read-back that disagrees right after the press is read again after
// READ_BACK_LAG; a command that ran without an error is trusted over it.
export const READ_BACK_LAG = 2000;
// Work a press starts and must not wait for. A press hook that has waited
// 10 s is dropped, and the command it queued with it (live: "ui.press hook
// skipped: ran past its 10s budget", and no switch). A queued command waits
// for the session to be free: /compact itself takes a minute, and a /model
// queued behind one waits as long. So a press returns at once and its work
// runs from a timer, which no dispatch waits on.
function later($, work) {
  const run = () => { Promise.resolve().then(work).catch(() => { /* its own toasts say what failed */ }); };
  try { $.clock.after(0, run); } catch { run(); }
}
// a queued command that has not run after this long gets a toast saying it waits
export const RUN_WAIT = 1500;
// /compact answers only once the compaction is over, a minute on: its toast
// waits longer, and is called off as the compaction starts (the user's word:
// no "runs as soon as" when it starts right away)
export const COMPACT_RUN_WAIT = 4000;
export const switchWaitText = target => ICON.switched + ' the switch to ' + target.label + (target.effort ? ' ' + target.effort : '') + ' runs as soon as the session is free.';
export const COMPACT_WAIT_TEXT = ICON.compacted + ' compacting: /compact runs as soon as the session is free.';
export const switchedText = (target, nowModel, nowEffort, was = null) => (sameModel(nowModel, target.model)
  ? ICON.switched + ' this session now runs on ' + modelLabel(nowModel) + (nowEffort ? ' ' + nowEffort : target.effort ? ' ' + target.effort : '')
    + (typeof was === 'string' && was && !sameModel(was, target.model) ? '; the model menu may still show ' + modelLabel(was) : '') + '.'
  : ICON.failed + ' the switch did not take; the session still runs on ' + modelLabel(nowModel) + '. The model menu does it: ' + target.label + ', effort ' + target.effort + '.');
// The head is what is left under the weekly meter's line, without the
// level's word. The per-model meter shows as its week's usage among the
// meters and nowhere else: a share of its line ("Fable held 158%") read as
// usage over 100 %.
// A side session (one another session started, `spawned`) shows no per-model
// meter at all: the figure is the account's, its session on the per-model
// model is the one that started it, and in a side session's narrow line it
// read as the side session's own use.
const sideOf = (j, self) => self !== null || j.spawned === true;
// The compact line: what is left of the budget (budgetText), then the usage
// meters, with no tiers (the tier split is /pacing-status's, in the long form):
//   Budget tokens: 850K · usage: Weekly 36% Fable 40%
// A side session leads with a plain "sub" and shows no per-model meter.
// The budget part and the usage always show, whole, at any width. While
// subagents run (`agents`, see "subagents at work"), the line leads with
// their count in what is left of `max` (LINE_MAX, or LINE_MAX_NARROW where
// the desktop app draws it): "sub" if it costs the agents nothing, the
// agents' count, without "running" where that does not fit, "⏳2" where even
// that does not (shown all the same, past `max`):
//   ⏳ 2 Subagents · Budget tokens: 850K · usage: Weekly 36% Fable 40%   (desktop)
//   ⏳ 1 Subagent running · Budget tokens: 850K · usage: Weekly 36% Fable 40%
// `mix` is no longer drawn here; it stays in the signature for fullText's sake.
export const statusText = (j, mix, self = null, now = Date.now(), agents = [], max = LINE_MAX) => {
  const side = sideOf(j, self);
  const name = j.premiumLabel && !side ? j.premiumLabel.split(' ')[0] : null;
  // what is left under today's budget line, without a word on the level:
  // under zero is over. The toast on a change of level says the rest.
  const level = budgetText(j);
  const sub = side ? 'sub' : null;
  let usage = 'usage: Weekly ' + Math.round(j.all) + '%';
  // the per-model figure as last read, plainly: its age and the estimate are
  // /pacing-status's, and a stale one still brings the note asking for a
  // full reading
  if (j.premium != null && name) usage += ' ' + name + ' ' + Math.round(j.premium) + '%';
  const tail = level + ' · ' + usage;
  if (!agents.length) return [sub, tail].filter(Boolean).join(' · ');
  // the agents' share: what the budget and the usage leave. "sub" goes first
  // only where it costs the agents no word.
  const room = max - chars(tail) - 3;
  const lead = agentPart(agents, now, room);
  const withSub = sub && agentPart(agents, now, room - chars(sub) - 3) === lead;
  return [withSub ? sub : null, lead, tail].filter(Boolean).join(' · ');
};

// a tier number as the user reads it: the model with its effort, as
// budget.mjs names it (tierNames); from an older budget.mjs, the model alone
// by tierOf; "Other" off the ladder
export const tierName = (j, tier) => {
  if (tier === 'Other') return 'Other';
  // a model off the ladder in force, by itself (tierMix)
  if (typeof tier === 'string' && tier.startsWith('m:')) return modelLabel(tier.slice(2));
  const names = j && j.tierNames && typeof j.tierNames === 'object' ? j.tierNames : {};
  if (typeof names[tier] === 'string' && names[tier]) return names[tier];
  const ids = Object.entries((j && j.tierOf) || {}).filter(([, n]) => n === tier).map(([id]) => modelLabel(id));
  return ids.length ? [...new Set(ids)].join(' / ') : 'Tier ' + tier;
};
// the long form, as the line read before 0.9.5: for /pacing-status. Models
// by name and effort, never a tier number: "🟡Fable 5.2 high 80%"; a side
// session leads with the model it runs on (`model`, its id, names one off
// the ladder): "⚪side session on Opus 5.5 medium".
export const fullText = (j, mix, self = null, now = Date.now(), model = null) => {
  const side = sideOf(j, self);
  const meters = [Math.round(j.all) + '% Weekly'];
  // the engine never hands a plugin the per-model meter: its figure is carried
  // over from the last full reading, and is never shown as current once old.
  // A side session shows none (sideOf).
  if (j.premium != null && j.premiumLabel && !side) {
    const age = j.premiumAt ? now - Date.parse(j.premiumAt) : 0;
    const old = age > CARRIED_CURRENT;
    meters.push(Math.round(j.premium) + '% ' + j.premiumLabel.split(' ')[0]
      + (old ? ' ' + ageText(age) + ' ago' + (j.premiumEstimate != null && Math.round(j.premiumEstimate) > Math.round(j.premium) ? ', est. ' + Math.round(j.premiumEstimate) + '%' : '') : ''));
  }
  const parts = [];
  // what is left under the weekly meter's line; the per-model meter shows as
  // its usage among the meters only (see statusText)
  // (the "Now:" line /pacing-status adds says what to do about it)
  const share = budgetWords(j);
  if (self !== null) parts.push(square(self) + 'side session on ' + (self === 'Other' && model ? modelLabel(model) : tierName(j, self)) + (share ? ' - ' + share : ''));
  else if (share) parts.push(share);
  if (mix.length) parts.push(mix.map(x => square(x.tier) + tierName(j, x.tier) + ' ' + x.share + '%').join(' '));
  parts.push('(' + meters.join(', ') + ')');
  return parts.join(', ');
};

// the status line from a reading. A side session leads with its own tier, by
// the model its main thread runs on; a model off the ladder is Other.
export const lineOf = (j, model, tokens, agentTokens, now, full = false, agents = [], max = LINE_MAX) => {
  const prices = j.prices || {}, tierOf = j.tierOf || {};
  const child = j.spawned === true && typeof model === 'string' && model !== '';
  const id = child ? idOf(model, prices) : null;
  const self = child ? (id && tierOf[id]) || 'Other' : null;
  if (full) return fullText(j, tierMix(tokens, tierOf, prices, agentTokens, j.agentTierOf, j.tierNames), self, now, child ? model : null)
    + (agents.length ? '\nRunning: ' + agents.map(a => (a.kind === 'session' ? 'side session ' : '') + detail(a, now, { task: TASK_MAX, time: 1, est: 1, step: 1 }) + (runOn(a) ? ' (' + runOn(a) + ')' : '') + (a.kind === 'session' && a.description ? ', ' + a.description : '')).join('; ')
      + (agents.some(a => !partText(a) && estText(a, now)) ? '\n~ is a rough estimate from how long that kind of agent usually takes, not a measure of the work done.' : '') : '');
  return statusText(j, tierMix(tokens, tierOf, prices, agentTokens, j.agentTierOf, j.tierNames), self, now, agents, max);
};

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
// Always the row (0.9.81): `/pacing reload off` gave one toast per version
// in its place, and the setting (autoReload) is read no more.
export const RELOAD_CHECK_EVERY = 5 * 60 * 1000;
export const RELOAD_AFTER_TURN = 2 * 1000;
// the version a manifest's text names, or null
export const versionOf = text => { try { const v = JSON.parse(text).version; return typeof v === 'string' && v ? v : null; } catch { return null; } };
export const reloadText = version => ICON.waiting + ' Pacing ' + version + ' is installed: type /reload-plugins to load it, or open a new session.';
// ---- the newest shared reading ----
// Each session took its own readings and kept its own figure, so two
// sessions side by side showed different budgets (live: 28.9M and 10.4M). A
// reading's account-wide part (the meters, the budget line, what is left and
// the rate) is the same for every session, and budget.mjs writes it to
// line.json as well; every SHARED_EVERY each session takes it in where it
// is newer than the reading it holds, and redraws its status line. The
// level and its toasts stay the session's own readings'.
export const SHARED_EVERY = 60 * 1000;
const SHARED_KEYS = ['t', 'all', 'line', 'ofBudget', 'usdPerPoint', 'rateFrom', 'left', 'tokenUsd', 'paceUsd', 'premium', 'premiumAt', 'premiumOut'];
// Between readings: budget.mjs takes off what every local session spent
// since the meter last moved, at each reading; until the next one, the
// status line takes off what this session spent since its reading came in
// (`usd`), at the reading's full-price token (`tokenUsd`).
export const liveLeft = (j, usd) => {
  if (!j || !j.left || typeof j.left.tokens !== 'number' || !(j.tokenUsd > 0) || !(usd > 0)) return j;
  return { ...j, left: { ...j.left, tokens: j.left.tokens - Math.round(usd / j.tokenUsd) } };
};
export const sharedOf = text => {
  let j;
  try { j = JSON.parse(text); } catch { return null; }
  if (!j || typeof j !== 'object' || Number.isNaN(Date.parse(j.t)) || typeof j.all !== 'number' || typeof j.line !== 'number') return null;
  const out = {};
  for (const k of SHARED_KEYS) if (k in j) out[k] = j[k];
  // a reading without the per-model figure leaves the one held
  if (out.premium === null) { delete out.premium; delete out.premiumAt; delete out.premiumOut; }
  return out;
};
async function readShared($) {
  try { return await pacingFile($, 'line.json'); } catch { return null; }
}
// `sh`: the reading held (held), taking the shared part in (take), the line
async function takeShared($, sh) {
  const held = sh.held();
  if (!held) return;
  const j = sharedOf(await readShared($));
  if (!j || !(Date.parse(j.t) > (Date.parse(held.t) || 0))) return;
  sh.take(j);
  let now;
  try { now = await $.clock.now(); } catch { now = Date.now(); }
  $.ui.status(sh.lineNow(now));
  redraw($);
}
// the version plugin.json names now; null when unreadable
async function versionOnDisk($) { try { return versionOf(await $.fs.read($.plugin.root + '/.claude-plugin/plugin.json')); } catch { return null; } }
// The row stays in every session until that session itself runs on the new
// version (its own /reload-plugins, or a new session), or Not now is pressed
// there (0.9.84, the user's word: "if you need to run reload plugin in every
// session when new version is installed it should keep the toast about
// reload in other sessions when running reload in one session and not close
// others"). From 0.9.31 to 0.9.83 a reload in one session dropped the row in
// all the others (each copy noted the version it loaded as under
// `version:<id>` and a reload wrote `reloadedTo`): but /reload-plugins loads
// the new version only in the session it is typed in, so the others went on
// running the old code with nothing left to say so.
// The store's keys under a session's id (the model and effort last set, its
// running agents, its background tasks, the day of its room toast, its
// nudge; `version:` from 0.9.31 to 0.9.83): nothing deleted them, so the
// store gained one or more per session for good. An ending session's go
// (session.end). Once a day at a load: every `version:` key and the
// `reloadedTo` key earlier versions left (a session still on one may write
// them again until it reloads), and the pane's old `panelClosed` (0.9.85).
// And (0.9.87) the other keys of a session that ended without session.end
// (a closed app, a crash): a session whose keys all carry a time older than
// PRUNE_AFTER (keyTime: the nudge's time, the room toast's day, the newest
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
  if (prefix === 'room:') { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(t) ? t + 24 * 3600000 : null; }
  if (prefix === 'switch:') return v && typeof v === 'object' ? n(v.at) : null;
  if (Array.isArray(v)) { const ts = v.flatMap(x => (x && typeof x === 'object' ? [n(x.startedAt), n(x.endedAt)] : [])).filter(t => t !== null); return ts.length ? Math.max(...ts) : null; }
  return null;
};
const SESSION_KEYS = ['version:', 'switch:', 'agents:', 'tasks:', 'room:', 'nudge:'];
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
      if (key.startsWith('version:') || key === RELOADED_OLD || key === PANEL_CLOSED_OLD) { await $.store.delete(key); continue; }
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
function noteTask($, tk, task, now) {
  tk.tasks.set(task.id, { id: task.id, kind: task.kind, what: task.what, startedAt: now, ...(task.lasts ? { until: now + task.lasts } : {}) });
  keepUnder($, tk.kept);
  watchTasks($, tk);
  redraw($);
}
function endTask($, tk, id, state, now) {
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
async function restoreTasks($, tk) {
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

// ---- an agent's transcript, from its row in the pane ----
// A press on an agent's row in "Agents at work" puts that agent's transcript
// in the main view, as the app's own tasks list does ($.ui.view, which the
// engine allows only while a press, a pick or a prompt of the person's is
// being answered: so it runs within the press, not after it). Where the
// view does not move, a toast gives the engine's reason. A side session has
// no transcript the engine can show here, and an agent not yet spawned no
// id: their rows are text.
export const viewDeniedText = why => {
  const w = typeof why === 'string' ? why.replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '') : '';
  return ICON.failed + ' the agent\'s transcript did not open' + (w ? ': ' + (w.length > 80 ? w.slice(0, 79) + '…' : w) : '') + '.';
};
// Where the view does not move, the press opens pacing's own transcript pane
// (agentview.mjs; 0.9.77, the user's word: "click on an agent and it opens
// its session"): the desktop app answers "no press in an app that switches
// views". Once a surface said it switches views itself or draws none, the
// press goes straight to the pane (a module variable: a reload tries again).
let viewNone = false;
// the agent in the transcript pane: its id, words, rows, how it stands
const av = { id: null, title: '', rows: [], deny: null, info: null, timer: null, slot: null };
async function readAgent($) {
  const id = av.id;
  if (!id) return;
  try {
    const found = await $.session.messages({ agentId: id, last: AGENT_LAST });
    if (av.id !== id) return;
    if (found && !Array.isArray(found) && found.deny) av.deny = found.deny;
    else { av.rows = agentRowsOf(found); av.deny = null; }
  } catch (err) { if (av.id === id) av.deny = (err && err.message) || 'not readable'; }
  try {
    const info = (await $.agent.list()).find(a => a && a.id === id) || null;
    if (av.id !== id) return;
    av.info = info;
    if (info && info.description) av.title = info.description;
  } catch { /* how it stood stays */ }
  redraw($);
}
// a running agent's pane follows it: at most one read per AGENT_READ_GAP
function followAgent($, id) {
  if (av.id !== id || av.timer) return;
  try { av.timer = $.clock.after(AGENT_READ_GAP, () => { av.timer = null; readAgent($).catch(() => { /* the next call reads */ }); }); } catch { /* no timers */ }
}
async function openAgent($, id, words) {
  if (!viewNone) {
    let why = null;
    try { const r = await $.ui.view({ agentId: id }); if (r && r.deny) why = r.deny; else return; } catch (err) { why = (err && err.message) || ''; }
    if (/switches views|no main view|draws none/i.test(String(why || ''))) viewNone = true;
  }
  if (av.id !== id) { av.id = id; av.rows = []; av.deny = null; av.info = null; av.slot = null; av.title = typeof words === 'string' ? words : ''; }
  let r;
  try { r = await $.ui.open({ id: AGENT_PANE_ID, title: AGENT_PANE_TITLE }); } catch (err) { r = { isPlaced: false, reason: (err && err.message) || '' }; }
  if (!r || !r.isPlaced) { try { $.ui.toast(viewDeniedText(r && r.reason)); } catch { /* no toast */ } return; }
  await readAgent($);
}
export const AGENT_PANE_TITLE = 'Agent transcript';

// ---- what the band's buttons do ----
// The band's drawing (ui.render, AbovePrompt) only draws. What a press does
// stood inside it, written anew at every draw; it stands here, once. A
// Button's onPress is handed the press and no `$`, so the drawing gives
// each button a one-line closure over its own `$` that calls one of these.
// `pr` is what a press reads and writes of the copy's memory (see
// register): the model and effort last set and run on (ss, here), what
// calls off the toast of a queued /compact (waited), and compacted(tokens)
// after a compaction: the offers start over, and the pane's context keeps
// the size the /compact hook set (the user's word, 0.9.50: the value
// before and after a compaction, by the engine or by a press), at
// `tokens` where known.

// A toast when a queued command has not run after `wait`: the session is
// busy, and the command runs when it is free. Answers what calls it off.
function whileWaiting($, text, wait = RUN_WAIT) {
  let timer = null;
  try { timer = $.clock.after(wait, () => { try { $.ui.toast(text); } catch { /* no toast */ } }); } catch { /* no timers: no toast */ }
  return () => { try { if (timer) timer.cancel(); } catch { /* fired already */ } };
}
// /compact as if typed (command.run, queued until the session is free); it
// resolves once the compaction has run, and throws where none started. The
// toast that it waits is called off as the compaction starts (the
// /compact hook as it runs, or the turn's end), so it shows only while the
// session is busy.
async function typedCompact($, pr) {
  // Only while a turn runs: an idle session starts /compact at once, and
  // the session.compact hook that would call the toast off may never run
  // (an organization's plugin ahead of pacing passes the event on past it,
  // seen live 0.9.65), so it said "runs as soon as the session is free"
  // over a compaction already under way. A turn's end calls it off too.
  const waited = pr.working ? whileWaiting($, COMPACT_WAIT_TEXT, COMPACT_RUN_WAIT) : () => {};
  pr.waited = waited;
  try {
    const ran = await $.command.run({ command: 'compact', args: COMPACT_INSTRUCTIONS });
    if (commandFailed(ran)) throw new Error((ran && ran.text) || 'the /compact command failed');
  } finally { waited(); if (pr.waited === waited) pr.waited = null; }
}
// The direct call did not compact (`err`). The engine rejects it while a
// turn runs, and in the desktop app always: "$.session.compact: not
// available in a headless (-p / SDK) session yet: compaction here runs
// inside a turn" (seen live), while a typed /compact works there. So
// /compact runs as if typed; only where that fails too does a toast give the
// engine's reason and /compact go in the box. Whether a compaction ran. The
// one place for it: Compact now and Compact, then switch both come here.
async function compactTyped($, pr, err) {
  try { await typedCompact($, pr); return true; } catch (err2) {
    let filled = false;
    try { const f = await $.prompt.fill({ text: '/compact', mode: 'replace' }); filled = !f || f.isFilled !== false; } catch { /* the toast alone */ }
    $.ui.toast(compactFailedText((err2 && err2.message) || (err && err.message), filled), { timeoutMs: TOAST_LONG });
    return false;
  }
}
// Compact now, for the offer `shown` ({ tokens }: the band's row, or the
// pane's Compact button): the compaction, and a toast with the sizes.
// Whether it ran as a typed /compact, which hands back no sizes: the
// caller reads the context again (afterCompaction).
// `pr.compacting` is set by the press that asked (see register: one at a
// time) and cleared here, however it ends; the pane's button reads it.
async function compactNow($, pr, shown) {
  try {
    let r;
    try { r = await $.session.compact({ instructions: COMPACT_INSTRUCTIONS }); } catch (err) {
      if (await compactTyped($, pr, err)) { $.ui.toast(ICON.compacted + ' compacted.'); pr.compacted(null); return true; }
      return false;
    }
    if (r && r.skip) { $.ui.toast(ICON.failed + ' the compaction did not run: ' + r.skip, { timeoutMs: TOAST_LONG }); return; }
    $.ui.toast(compactedText((r && r.tokensBefore) || shown.tokens, r && r.tokensAfter));
    pr.compacted((r && r.tokensAfter) || null);
    return false;
  } finally { pr.compacting = false; redraw($); }
}
// After a /compact: a typed one (the /compact hook) or a press's (its
// caller). Before 0.9.65 only session.compact read it, which an
// organization's plugin ahead of pacing passes on past it, and the pane kept
// 858k after "Compacted session · saved 833.9K tokens". The offers start over, as at a compaction seen at a
// measure, and the context is read again for the pane (`cs`, see
// register); where the read gives nothing, the next measure gives the size.
async function afterCompaction($, cs) {
  cs.reset();
  try { const bd = await breakdownNow($); if (bd) cs.take(bd); } catch { /* the next measure */ }
  redraw($);
}
// Switch, to the offer `target`: /model, then /effort, and the toast
async function runSwitch($, pr, target) {
  const { ss, here } = pr;
  let ran = true, was = null, modelRan = null;
  const waited = whileWaiting($, switchWaitText(target));
  try {
    // /model runs on every press, then /effort. What the module takes
    // for the session's model can be wrong: live, a read named the
    // target while the turns ran on another, and later the offer's own
    // model did, and each time a press ran /effort alone. /model to
    // the model the session runs on already does no harm.
    // (what it ran on before, for the toast alone: a read that fails
    // leaves it unknown and the press goes on, 0.9.62)
    was = target.from || ss.model || null;
    if (!was) { try { was = (await $.session.model()) || null; } catch { /* not known */ } }
    // only the part that differs from what the session runs on (here);
    // with neither known to differ, /model all the same
    // (an effort row is on the recommended model by what made it a row:
    // its press runs no /model, known or not)
    const effortOnly = target.kind === 'effort';
    const modelSame = effortOnly || sameModel(here.model, target.model);
    // here is empty after a reload; the stored effort (ss) stands then
    const effortSame = !target.effort || (here.effort || ss.effort) === target.effort;
    if (!effortOnly && (!modelSame || effortSame)) {
      modelRan = await $.command.run({ command: 'model', args: target.model });
      if (commandFailed(modelRan)) throw new Error('refused');
    }
    ss.model = target.model;
    here.model = target.model;
    if (target.effort && !effortSame) {
      if (commandFailed(await $.command.run({ command: 'effort', args: target.effort }))) throw new Error('refused');
    }
    if (target.effort) { ss.effort = target.effort; here.effort = target.effort; }
    await keepSwitch($, ss);
  } catch { ran = false; }
  waited();
  if (!ran) {
    // the command as text in the box, for the user to send
    if (target.kind === 'effort') {
      try { await $.prompt.fill({ text: '/effort ' + target.effort, mode: 'replace' }); } catch { /* the menu alone */ }
      $.ui.toast(ICON.switched + ' press Enter to switch to ' + target.effort + ' effort.', { timeoutMs: TOAST_LONG });
      return;
    }
    try { await $.prompt.fill({ text: '/model ' + target.model, mode: 'replace' }); } catch { /* the menu alone */ }
    $.ui.toast(ICON.switched + ' press Enter to switch to ' + target.label + (target.effort ? '; then set effort ' + target.effort + ' in the model menu' : '') + '.', { timeoutMs: TOAST_LONG });
    return;
  }
  // the read-back: one that disagrees is read again after a moment;
  // a /model that answered without an error is trusted over it
  const effort = await effortNow($, ss);
  const tell = nowModel => {
    const model = sameModel(nowModel, target.model) || !modelRan || !commandFailed(modelRan) ? target.model : nowModel;
    $.ui.toast(switchedText(target, model, effort, was), sameModel(model, target.model) ? undefined : { timeoutMs: TOAST_LONG });
  };
  let nowModel = null;
  try { nowModel = await $.session.model(); } catch { /* no read-back */ }
  if (sameModel(nowModel, target.model)) { tell(target.model); return; }
  try {
    $.clock.after(READ_BACK_LAG, async () => {
      let again = nowModel;
      try { again = await $.session.model(); } catch { /* the first read stands */ }
      try { tell(again); } catch { /* no toast */ }
    });
  } catch { tell(nowModel); }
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
  const rd = { running: false, loadFlight: null, health: { fails: 0, why: '', told: false }, spend, un, said: { at: -Infinity },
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
  // window"): what its check and the pane's presses read and write
  const ac = { on: false, due: false, model: null, want: null, told: false, busy: false, pressing: false };
  // one compaction at a time: whether this press may start one
  const claimCompact = () => (pr.compacting ? false : (pr.compacting = true));
  // the background tasks (see "background tasks"): by id, their write to the
  // store, and the slow timer that draws their times again
  const tasks = new Map();
  const tk = { tasks, timer: null, kept: { prefix: 'tasks:', busy: null, due: false, list: () => [...tasks.values()] } };
  // the switch the band offers now, and every suggestion offered already;
  // the day the room toast was last said (roomDue)
  let sw = null;
  const switchSeen = new Set();
  const rm = { day: null };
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
  const st = { agents, todoOpen: new Set(), timer: null, settledAt: 0, polledAt: 0, watchUntil: 0, host: null, children: 0, quiet: false, watchSince: 0, max: LINE_MAX, surfaces: null,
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
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    if (await quietNow($)) return next(e);
    const key = 'call:' + (e.tool_use_id || '');
    let moved = null;
    try {
      const role = e.agentId ? null : pacingRole(e.subagent_type);
      if (role && reading && reading.routing && reading.level !== 'stop' && await enforceOn($)) {
        const age = (await $.clock.now()) - Date.parse(reading.routing.at);
        if (age >= 0 && age < ROUTING_FRESH) {
          const routing = { ...reading.routing, session: { model: here.model || modelNow(), effort: here.effort || await effortNow($, ss) } };
          const asked = { model: e.model, effort: e.effort };
          const x = enforcedOf(role, e.model, e.effort, routing);
          if (x) {
            e = { ...e, model: x.model, effort: x.effort };
            moved = enforcedNote(role, x, asked, routing);
            // the toast only where the call's own choice changes: another model, or an
            // effort it named; an effort it left out, filled in, is the session's line only
            const ran = shortModel(asked.model) || (AGENT_MODEL[role] === 'inherit' ? shortModel(routing.session.model) : AGENT_MODEL[role]);
            if ((ran !== x.model || (asked.effort && asked.effort !== x.effort)) && (await noticesOn($)) && !(await paneShown($, st))) $.ui.toast(enforcedToast(role, x, asked, routing));
          }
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
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
    const r = await next(e);
    try { if (!commandFailed(r) && (await noteSet($, ss, 'model', e.args))) here.model = ss.model; } catch { /* not noted */ }
    // another model may have another auto-compact window
    if (!commandFailed(r)) autoCompactCheck($, ac, ss.model).catch(() => { /* at the next turn's end */ });
    return r;
  });
  on('command.run', { command: 'effort' }, async ($, e, next) => {
    if (await quietNow($)) return next(e);
    const r = await next(e);
    try { if (!commandFailed(r) && (await noteSet($, ss, 'effort', e.args))) here.effort = ss.effort; } catch { /* not noted */ }
    return r;
  });

  // the whole line, which the footer cuts: /pacing-status, at any time.
  // A new or resumed session runs no agents of this module's knowing; after
  // a reload, the ones kept in the store that the engine still runs come back.
  on('session.start', async ($, e, next) => {
    if (await quietNow($)) return next(e);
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
        let j = await runReading($, week, five, sessionModel, spend, rd.health);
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
  on('command.run', { command: 'pacing-status' }, async ($, e, next) => ((await quietNow($)) ? next(e) : statusAnswer($, sr)));
  on('command.run', { command: 'pacing-usage' }, async ($, e, next) => ((await quietNow($)) ? next(e) : statusAnswer($, sr)));
  on('command.describe', { command: 'pacing-usage' }, async ($, e, next) => next((await quietNow($)) ? e : { ...e, isHidden: true }));
  // the pane: what /pacing-status says, a row each, then the context
  // (`session`: the session's model and effort, for the agents' model tags)
  const paneNow = (now, autoCompact = null, session = null, showModels = false) => {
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
      ...[...finished.entries()].filter(([, f]) => now - f.endedAt < TASK_DONE_FOR).map(([id, f]) => ({ id, done: true,
        text: finishedText(f.a, f.state, f.endedAt - f.a.startedAt),
        model: f.a.model || null, effort: f.a.effort || null, on: runOn(f.a), bar: null, full: fullOf(f.a, true), slot: f.a.slot }))],
      bd: ctxNow, now, busy: rd.running || loading, failing: readingsFail(rd.health),
      tasks: taskRows(tasks.values(), now), tokens: contextTokens, compacting: pr.compacting || compactingNow, autoCompact, session,
      // each running agent's own task list, in the Background tasks frame;
      // folded until the person opens it (st.todoOpen)
      todos: runningAgents().filter(a => Array.isArray(a.todo) && a.todo.length).map(a => ({ id: a.id,
        title: taskOf(a) || roleOf(a.type), items: a.todo, open: st.todoOpen.has(a.id) })),
    });
  };
  // a person's close keeps it closed in later sessions; a plugin's own, or an
  // unload, does not
  on('ui.close', async ($, e, next) => {
    if (await quietNow($)) return next(e);
    if (e && e.id === PANE_ID) paneDrawn = false;
    if (closedByPerson(e)) stopPaneWatch(st);
    try { if (closedByPerson(e)) await $.store.set(PANE_CLOSED, true); } catch { /* it opens again next session */ }
    return next(e);
  });
  on('command.run', { command: 'pacing-pane' }, async ($, e, next) => {
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
    if (e.plugin && e.plugin !== 'pacing') return next(e);
    let now = Date.now();
    try { now = await $.clock.now(); } catch { /* the system's clock */ }
    // in its agent's colour: the slot of its row, kept after the row is gone
    const row = av.id ? agents.get(av.id) || (finished.get(av.id) || {}).a : null;
    if (row && typeof row.slot === 'number') av.slot = row.slot;
    return agentTranscriptView($.ui.resolve(e), { title: av.title || 'Agent', status: av.id ? agentStatusText(av.info, modelLabel) : '', rows: av.rows, deny: av.deny, slot: av.slot }, { surface: e.surface, now });
  });
  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e, next) => {
    if (await quietNow($)) return next(e);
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
    // the auto-compact window, with its − and + (autoCompactPress)
    let autoCompact = null;
    // Models this session: hidden unless `/pacing models on` (the user's
    // word, 0.9.66: hidden by default, shown by command)
    let showModels = false;
    try { const cfg = await configOf($); autoCompact = autoCompactOf(cfg); showModels = !!cfg && cfg.paneModels === true; } catch { /* no row */ }
    const session = { model: modelNow(), effort: await effortNow($, ss) };
    // Refresh only while a figure is stale (staleIn); fresh, one redraw is
    // set for when it turns stale, which nothing else may bring while idle
    const stale = staleIn(reading, now, readingsFail(rd.health));
    try { if (st.staleTimer) st.staleTimer.cancel(); } catch { /* fired already */ }
    st.staleTimer = null;
    if (stale > 0) { try { st.staleTimer = $.clock.after(stale + 1000, () => { st.staleTimer = null; redraw($); }); } catch { /* no timers: the next draw */ } }
    return paneView($.ui.resolve(e), paneNow(now, autoCompact, session, showModels), { surface: e.surface, placement: e.props && e.props.placement, now,
      onRefresh: stale === 0 && !rd.running ? () => refreshPane(false) : null,
      // the transcript in the main view where the surface lets it move, else
      // in pacing's own pane (openAgent)
      onAgent: (id, words) => openAgent($, id, words),
      onCompact: () => { if (!claimCompact()) return; clearTimers(); redraw($, true); later($, async () => { if (await compactNow($, pr, { tokens: size })) await afterCompaction($, cs); }); },
      onAutoCompact: v => autoCompactPress($, ac, v),
      // an agent's task list in Background tasks: a press folds or opens it
      onTodo: id => { if (st.todoOpen.has(id)) st.todoOpen.delete(id); else st.todoOpen.add(id); redraw($, true); } });
  });
  // the short help and the whole guide, as config.mjs prints them (markdown)
  on('command.run', { command: 'pacing-help' }, async ($, e, next) => {
    if (await quietNow($)) return next(e);
    let out = null;
    try { out = await scriptOut($, 'config.mjs', ['help']); } catch { /* said below */ }
    return { text: out && out.trim() ? out.trim() : 'Pacing: the help could not be read. `/pacing help` asks the session for it.', isTextDisplayOnly: true };
  });
  on('command.run', { command: 'pacing-guide' }, async ($, e, next) => {
    if (await quietNow($)) return next(e);
    let out = null;
    try { out = await scriptOut($, 'config.mjs', ['help', 'full']); } catch { /* said below */ }
    return { text: out && out.trim() ? out.trim() : 'Pacing: the guide could not be read. `/pacing help full` asks the session for it.', isTextDisplayOnly: true };
  });
  // the self-check, whole, in a code block: its lines are columns. Run
  // directly: it exits 1 on a failed check, where scriptOut would give nothing.
  on('command.run', { command: 'pacing-doctor' }, async ($, e, next) => {
    if (await quietNow($)) return next(e);
    let out = '';
    try {
      const r = await $.process.run(['node', $.plugin.root + '/skills/pacing/scripts/doctor.mjs'], { timeoutMs: 20000 });
      out = String((r && r.stdout) || '').replace(/\r/g, '').trim();
    } catch { /* said below */ }
    return { text: out ? '```\n' + out + '\n```' : 'Pacing: the self-check could not run. `/pacing doctor` asks the session for it.', isTextDisplayOnly: true };
  });
  // what delegating saved this week, against the model the session runs on;
  // `detail` adds the table by role and model, in a code block (columns)
  on('command.run', { command: 'pacing-saved' }, async ($, e, next) => {
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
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
    if (await quietNow($)) return next(e);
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
          // once per suggestion (room in the per-model meter: once a day),
          // and no two advice toasts (this one or the level's) within
          // MODEL_SAY_GAP
          const t = lastTurnAt ?? Date.now();
          if (t - rd.said.at >= MODEL_SAY_GAP && (o.kind === 'room' ? await roomDue($, rm, t) : !switchSeen.has(o.key))) {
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
    if (await quietNow($)) return yield* next(e);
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
    if (await quietNow($)) return next(e);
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
