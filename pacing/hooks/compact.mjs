// Compaction: a compaction seen, what fills the session's context, and
// Claude Code's auto-compact window. Part of the hooks module (see
// common.mjs).

import { ICON, TOAST_LONG, kText, redraw } from './common.mjs';
import { configOf } from './meters.mjs';
import { commandFailed, sameModel } from './switch.mjs';

// ---- a compaction seen ----
// No offer to compact (0.9.95, the user's word: "remove compact now"): the
// band above the prompt has no row for it, the session is left idle
// without a warning before its cache lapses, and a compaction is the
// person's own /compact or Claude Code's by itself (its auto-compact
// window, below). The session is still told to compact a large
// conversation (budget.mjs, the route skill): that is text for it, not a row.
// A compaction pacing did not hear: the session's context fell by half or
// more, and by 50 000 tokens or more, between two measures. Live, another
// plugin's hook on session.compact runs first and skips pacing's, so a
// /compact the person types is not seen; a /clear is the same to the pane.
export const COMPACT_DROP = 50000;
export const compactedBetween = (before, after) => typeof before === 'number' && typeof after === 'number'
  && before - after >= COMPACT_DROP && after <= before / 2;

// ---- what fills the session's context ----
// The engine breaks the window down by category as /context does
// ($.session.usage({ breakdown: 'summary' }): estimated locally, no request
// sent). /pacing-status shows it in lines: the total against the window and
// where it compacts by itself, the Messages row's total, and the fixed parts
// (system prompt, tools, memory, skills) largest first. Categories are told
// apart by `kind`; the Messages row is the one the engine names so (its name
// is the only mark it has). No split of the large results (the user's word).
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
// `arg`: what /autocompact was given (the window, a buffer above `want`)
export const autoCompactFailedText = (want, why, arg = want) => {
  const w = String(why || '').replace(/\s+/g, ' ').trim();
  const short = w.length > 80 ? w.slice(0, 79) + '…' : w;
  return ICON.failed + ' Claude Code\'s auto-compact was not set to ' + (want === 'auto' ? 'its default' : kText(want))
    + (short ? ': ' + short.replace(/[.\s]+$/, '') : '') + '. /autocompact ' + arg + ' sets it.';
};
// /autocompact with `want`; whether it took. A failure is told once per
// load where `quiet` (the run at a start or a change).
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

// After a /compact the person typed (the /compact hook), not session.compact
// alone: an organization's plugin ahead of pacing passes that on past it.
// The context is read again for the pane (`cs`, see register); where the
// read gives nothing, the next measure gives the size.
export async function afterCompaction($, cs) {
  cs.reset();
  try { const bd = await breakdownNow($); if (bd) cs.take(bd); } catch { /* the next measure */ }
  redraw($);
}
