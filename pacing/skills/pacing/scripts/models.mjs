// The models a ladder tier can hold: the Agent tool's short name as the key,
// the label the user sees, and the full id the desktop app's preset and model
// picker use. The one place to edit when a model comes or goes.
// price: US dollars per million tokens, as the API lists them (input, output,
// cache read, cache write at 1.25 x input), checked against
// https://platform.claude.com/docs/en/about-claude/pricing on 2026-11-27.
// Haiku 5.5 over 100 000 tokens of input costs more ([0.5, 2.5, 0.05,
// 0.625]); that is not modelled, the estimate takes the lower price. The weekly meter is not priced in
// dollars, but it weighs models the same way, so these turn token counts into
// an estimate of each tier's share of what was used.
export const MODELS = {
  fable: { label: 'Fable 5.2', id: 'claude-fable-5-2', price: [8, 40, 0.2, 10] },
  opus: { label: 'Opus 5.5', id: 'claude-opus-5-5', price: [4, 20, 0.2, 5] },
  sonnet: { label: 'Sonnet 5.5', id: 'claude-sonnet-5-5', price: [2, 10, 0.1, 2.5] },
  haiku: { label: 'Haiku 5.5', id: 'claude-haiku-5-5', price: [0.1, 0.5, 0.01, 0.125] },
};
// A tier as stored (config.json, state.json) carries the label of the day it
// was written; a known model is always shown under its current label.
export const relabel = t => (t && MODELS[t.model] ? { ...t, label: MODELS[t.model].label } : t);
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
// The model a name or an id belongs to, as its short name: the full id
// ("claude-opus-5-5"), an older one of the same family ("claude-fable-5-1")
// or the short name itself; null for one the table does not know. The one
// lookup: --session (budget.mjs, saved.mjs) and a transcript's model
// (estimate.mjs) are read by it.
export const modelOf = id => {
  if (typeof id !== 'string') return null;
  const s = id.toLowerCase(), names = Object.keys(MODELS);
  return names.find(m => s === MODELS[m].id) || names.find(m => s.includes(m)) || null;
};
// the per-model meter's model as a reading names it (premiumModel); a reading
// from before that field was Fable's
export const meterLabel = m => (m && MODELS[m] ? MODELS[m].label : 'Fable');

// The settings a config.json holds, in the order it is written (config.mjs
// adds the install date; a new install's file has three of them off, see
// newInstall below). The one place the defaults are: what
// reads a config that lacks a key (budget.mjs through line.mjs, doctor.mjs,
// saved.mjs, config.mjs's own texts) takes it from here, with setting().
// The ladder: Opus 5.5 high for the session, Opus 5.5 medium and Sonnet 5.5
// medium below (0.9.66, the user's word: it was Fable 5.2 high on top, whose
// meter ran out first and held the session off it half the week, a switch
// each time). premium: Fable 5.2, off the ladder, runs as a subagent for one
// contained hard task at a time (line.mjs premUp). fallback: the tier that
// takes the top place while the per-model meter is used up, where its model
// is on the ladder (set 1 fable high). reader, verifier: the models those
// two agents run at; 'ladder' there follows the lowest tier. autoCompact:
// enforceRouting: whether the hooks module holds a role agent's Agent call
// to the routing's model and effort (readings.mjs enforcedOf), and tells a
// session that does an agent's work itself (a big change in a large
// session, bulky reading, a long run) to hand it over (readings.mjs
// workNote); workNudge: that telling alone (0.9.91). autoCompact:
// the window Claude Code's /autocompact is set to (the hooks module runs
// it), a token count, 'auto' (Claude Code's own) or 'off' (left alone).
// layout: how the side pane is drawn, 'scifi' (the HUD frame, the dial) or
// 'modern' (flat sections, solid bars), the user's choice (0.9.91); a config
// from before, or a new install until it is chosen, has Sci Fi.
export const tier = (model, effort) => ({ model, label: MODELS[model].label, effort });
export const defaults = () => ({
  tiers: [tier('opus', 'high'), tier('opus', 'medium'), tier('sonnet', 'medium')],
  lastDayWeight: 1.5,
  setNextModel: true,
  compactAsk: true,
  agentNotices: true,
  switchAsk: true,
  enforceRouting: true,
  workNudge: true,
  autoCompact: 750000,
  layout: 'scifi',
  premium: 'fable',
  fallback: { model: 'opus', effort: 'high' },
  reader: { model: 'haiku', effort: 'medium' },
  verifier: { model: 'haiku', effort: 'medium' },
});
// What a new install's config.json holds (0.9.91): the defaults, with the
// notices off that a first day does not need: the toasts about subagents,
// the offers to compact and the nudge to hand work over. Written into the
// file as it is created (config.mjs), so it holds for that install alone: a
// config.json from before keeps what it has, and a key it lacks reads as
// the default above, on. The status line, the pane and the toast when the
// per-model meter's model is out or held stay as they are.
export const QUIET = { compactAsk: false, agentNotices: false, workNudge: false };
export const newInstall = () => ({ ...defaults(), ...QUIET });
// what /autocompact takes: a window from 100 000 to 1 000 000 tokens
// the pane's two layouts, as the setting names them (the user's words: Sci Fi and Modern)
export const LAYOUTS = ['scifi', 'modern'];
export const AUTO_COMPACT_MIN = 100000, AUTO_COMPACT_MAX = 1000000;
// a setting as it stands: the config's own value, else the default. null is
// a value of its own (no per-model meter, no fallback), not a missing one.
export const setting = (cfg, key) => (cfg && cfg[key] !== undefined ? cfg[key] : defaults()[key]);

// A config.json as read from disk, checked value by value: what the commands
// never write (a hand edit, a cut-off save) is dropped for its default, and
// named in `problems`, so a damaged file gives a report with a note and not
// a crash or a budget line of NaN. Returns the settings that stand.
export const checkConfig = raw => {
  const problems = [];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { cfg: {}, problems: ['it does not hold settings: the defaults are used'] };
  const c = { ...raw };
  const tierOk = t => t && typeof t === 'object' && !!MODELS[t.model] && EFFORTS.includes(t.effort);
  const helperOk = v => v === 'ladder' || tierOk(v);
  // an older config held a primary/fallback pair
  if (!c.tiers && tierOk(c.primary) && tierOk(c.fallback)) { c.tiers = [c.primary, c.fallback]; delete c.primary; delete c.fallback; }
  if (c.tiers !== undefined) {
    const kept = Array.isArray(c.tiers) ? c.tiers.filter(tierOk) : [];
    const dropped = (Array.isArray(c.tiers) ? c.tiers.length : 1) - kept.length;
    if (dropped) problems.push(dropped + ' tier' + (dropped > 1 ? 's' : '') + ' without a known model and effort: dropped');
    if (kept.length < 2) { delete c.tiers; problems.push('fewer than two tiers: the default ladder is used'); } else c.tiers = kept.slice(0, 6).map(relabel);
  }
  const drop = (key, ok, what) => { if (c[key] !== undefined && !ok(c[key])) { delete c[key]; problems.push(what + ': the default is used'); } };
  drop('lastDayWeight', v => typeof v === 'number' && v >= 1 && v <= 3, 'the last-day weight is not a number from 1 to 3');
  drop('premium', v => v === null || (typeof v === 'string' && !!MODELS[v]), 'the per-model meter names no known model');
  drop('fallback', v => v === null || tierOk(v), 'the fallback is not a known model and effort');
  drop('reader', helperOk, 'the reader\'s model is not a known model and effort');
  drop('verifier', helperOk, 'the verifier\'s model is not a known model and effort');
  drop('setNextModel', v => typeof v === 'boolean', 'the next-session switch is not on or off');
  drop('compactAsk', v => typeof v === 'boolean', 'the offers to compact are not on or off');
  drop('agentNotices', v => typeof v === 'boolean', 'the toasts about running subagents are not on or off');
  drop('switchAsk', v => typeof v === 'boolean', 'the offers to switch model or effort are not on or off');
  drop('enforceRouting', v => typeof v === 'boolean', 'the routing held for role agents is not on or off');
  drop('workNudge', v => typeof v === 'boolean', 'the nudge to hand work over is not on or off');
  drop('layout', v => LAYOUTS.includes(v), 'the pane\'s layout is not scifi or modern');
  drop('paneModels', v => typeof v === 'boolean', "the pane's Models this session is not on or off");
  drop('autoCompact', v => v === 'auto' || v === 'off' || (Number.isInteger(v) && v >= AUTO_COMPACT_MIN && v <= AUTO_COMPACT_MAX), 'the auto-compact window is not a token count from 100k to 1M, auto or off');
  return { cfg: c, problems };
};
// Every key a config.json may hold: the ones checkConfig knows, the install
// date, and the older primary/fallback pair it turns into a ladder. Any other
// key is one no command reads (doctor.mjs names it), except a RETIRED one: a
// setting since removed, left in older files and ignored. A new setting goes
// in SETTINGS; a removed one moves to RETIRED.
export const SETTINGS = ['tiers', 'lastDayWeight', 'premium', 'fallback', 'reader', 'verifier', 'setNextModel', 'compactAsk',
  'agentNotices', 'switchAsk', 'enforceRouting', 'workNudge', 'autoCompact', 'layout', 'paneModels', 'installed', 'primary'];
// (autoReload, 0.9.81: the new-version notice is always the row above the prompt)
export const RETIRED = ['agentsPanel', 'autoReload'];
