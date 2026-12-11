// Compaction: the offer to compact, what fills the session's context,
// Claude Code's auto-compact window, and what a press to compact does.
// Part of the hooks module (see common.mjs).

import { ICON, TOAST_LONG, kTok, kText, redraw } from './common.mjs';
import { configStale, configOf } from './meters.mjs';
import { commandFailed, sameModel, COMPACT_RUN_WAIT, COMPACT_WAIT_TEXT, whileWaiting } from './switch.mjs';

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
// tokens (a row every 100 000 tokens and at every pause came too often). So between two compactions the size is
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
export async function breakdownNow($) {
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
export async function autoCompactCheck($, ac, model) {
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
export async function autoCompactPress($, ac, v) {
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

// ---- what the band's compaction buttons do ----
// (as "what the band's buttons do" in switch.mjs: `pr` is the copy's memory
// a press reads and writes)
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
export async function compactNow($, pr, shown) {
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
// caller), not session.compact alone: an organization's plugin ahead of
// pacing passes that on past it. The offers start over, as at a compaction seen at a
// measure, and the context is read again for the pane (`cs`, see
// register); where the read gives nothing, the next measure gives the size.
export async function afterCompaction($, cs) {
  cs.reset();
  try { const bd = await breakdownNow($); if (bd) cs.take(bd); } catch { /* the next measure */ }
  redraw($);
}
