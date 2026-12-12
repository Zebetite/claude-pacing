// The readings: pacing's own files and config.json's toggles, every meter
// the module reads itself, and one reading at a time through budget.mjs.
// Part of the hooks module (see common.mjs).

import { ICON, TOAST_LONG, sayLevel, LINE_MAX } from './common.mjs';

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
// (missing: no config.json at its last read; see "a new install")
const pf = { home: null, config: null, at: 0, missing: false };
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
export async function pacingFile($, name) {
  const dir = await homeOf($);
  if (!dir) throw new Error('no home folder');
  return $.fs.read(dir + '/pacing/' + name);
}
export function configStale() { pf.config = null; }
// config.json as it stands, or {}
export async function configOf($) {
  let now = null;
  try { now = await $.clock.now(); } catch { /* no clock: read each time */ }
  if (pf.config && now !== null && now >= pf.at && now - pf.at < CONFIG_FRESH) return pf.config;
  let c = {}, text = null;
  try { text = await pacingFile($, 'config.json'); } catch { /* none */ }
  pf.missing = text === null;
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) c = v;
  } catch { /* not to be read: every setting at its default */ }
  if (now !== null) { pf.config = c; pf.at = now; }
  return c;
}
// a toggle of config.json: on unless it says false; any failure: on
async function settingOn($, key) { try { return (await configOf($))[key] !== false; } catch { return true; } }
// the offers to compact (compactAsk)
export async function compactAskOn($) { return settingOn($, 'compactAsk'); }

// ---- a new install (0.9.91) ----
// config.mjs writes first-run.json as it creates config.json where there
// was none, and never else (paths.mjs, "a new install"): the one flag for
// a new install, with what it was given once (`fitted`, `welcome`). The
// module reads it at a session's start (lookFirst) into its memory `fi`:
// `run`, the flag as last read (null: no new install), and `settled`,
// whether that is known. A data folder with a config.json and no flag is
// an install from before: one read that finds no file, at the start, and
// it is never asked again. With neither file the start hook may still be
// making both (it and the module start together), so the look is made
// again: FIRST_LOOKS times FIRST_LOOK_AGAIN apart, then at a reading and
// at a main turn's end, until one of the two is there. A flag that reads
// as anything but its own shape (`{}`) is none.
export const FIRST_LOOKS = 3;
export const FIRST_LOOK_AGAIN = 2000;
export const firstMemory = () => ({ run: null, settled: false, fitting: false, fitTries: 0, claiming: false, claimTries: 0, mine: false, gone: false });
export const firstOf = text => {
  try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) && typeof v.at === 'string' ? v : null; } catch { return null; }
};
export const firstArgv = (root, ...words) => ['node', root + '/skills/pacing/scripts/config.mjs', 'first', ...words];
// (`fi.mine`: the welcome is this session's and not yet dismissed)
export async function lookFirst($, fi) {
  let run = null;
  try { run = firstOf(await pacingFile($, 'first-run.json')); } catch { run = null; }
  if (run) {
    fi.run = run;
    fi.settled = true;
    if (run.welcome && !run.welcome.done && !fi.mine) { try { fi.mine = run.welcome.session === await $.session.id(); } catch { /* not known: not this one's */ } }
  } else if (!fi.run) {
    try { await configOf($); if (!pf.missing) fi.settled = true; } catch { /* the next look */ }
  }
  return fi.run;
}
// The ladder fitted to the plan, once, at a new install's first reading
// with every meter (`m`, usageOf): a plan whose usage has no
// `Weekly · <model>` window gets `premium none` (config.mjs `first fit
// none`: no model above the ladder, no meter to wait for); one with such a
// window keeps the default, Fable above the ladder (`first fit keep`).
// config.mjs notes it in the flag, so it is done once for the install,
// whichever session's reading comes first, and a setting the user changes
// later stands. One process, once in an install's life; two tries at most
// in a session should it fail. Never for an install that is not new.
export async function fitLadder($, fi, m) {
  if (!fi || !m || fi.fitting || fi.fitTries >= 2) return;
  if (!fi.settled) await lookFirst($, fi);
  if (!fi.run || fi.run.fitted) return;
  fi.fitting = true;
  fi.fitTries++;
  try {
    const r = await $.process.run(firstArgv($.plugin.root, 'fit', m.perModel ? 'keep' : 'none'), { timeoutMs: 20000 });
    if (r && r.exitCode === 0) {
      // the flag as it stands now (another session may have fitted it), and
      // the config with the premium it has from here
      await lookFirst($, fi);
      configStale();
    }
  } catch { /* at the next reading */ } finally { fi.fitting = false; }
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
export async function storedReading($) {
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
export const amount = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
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
// short name; null: the plan has none). `perModel`: whether the plan has a
// per-model window at all, any model's (fitLadder).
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
      perModel: !!by(l => l.startsWith('weekly') && !l.includes('all models')),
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
export async function limitsNow($) {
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
// since, and counts them sent once a reading ran. `first`: the module's
// memory of a new install (fitLadder), or null.
export async function runReading($, week, five, session, spend = null, health = null, first = null) {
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
    // a new install's ladder, before the reading that goes by it
    if (first && !(first.settled && (!first.run || first.run.fitted))) await fitLadder($, first, m);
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
// ({ running, health, spend, un, first, session(), held(), hold(j), setLast(v) }).
// The flag is set and cleared here alone: this was written out five times,
// the copies had drifted, and one cleared a flag another had set, so two
// readings ran at once and handed budget.mjs the same dollars twice. Answers
// the reading taken in (the level and what goes unused said, `last` set), or
// null: one runs already, or none came. Never throws. `lastFirst` counts the
// try as the last reading before it runs (a measure's: a failed one is not
// tried again until the meter moves or MIN_GAP passes).
export async function takeReading($, rd, { at, week, five, lastFirst = false } = {}) {
  if (rd.running) return null;
  rd.running = true;
  try {
    if (week === undefined) ({ week, five } = await limitsNow($));
    const pct = week && week.resetsAt ? week.percentUsed : null;
    if (lastFirst) rd.setLast({ pct, at });
    const j = await runReading($, week, five, rd.session(), rd.spend, rd.health, rd.first || null);
    if (j) {
      rd.setLast({ pct: pct !== null ? pct : j.all, at });
      sayLevel($, rd.held(), j, rd.session(), typeof at === 'number' ? at : Date.now(), rd.said);
      rd.hold(j);
    }
    return j;
  } catch { return null; } finally { rd.running = false; sayFailing($, rd.health); }
}
// whether the toasts about agents are on (config.json's agentNotices; on unless false)
export async function noticesOn($) { return settingOn($, 'agentNotices'); }
// whether the offer to switch the session's model or effort is on (switchAsk)
export async function switchOn($) { return settingOn($, 'switchAsk'); }
// whether a role agent's Agent call is held to the routing (enforceRouting)
export async function enforceOn($) { return settingOn($, 'enforceRouting'); }
// whether a session that does an agent's work itself is told so (workNudge)
export async function nudgeOn($) { return settingOn($, 'workNudge'); }
