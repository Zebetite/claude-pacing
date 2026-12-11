// The session's model and effort: as last set, the offer to switch them,
// and what a press on Switch does. Part of the hooks module (see
// common.mjs).

import { ICON, TOAST_LONG, kTok, costText, modelLabel, heldFar } from './common.mjs';

// the effort the session runs at: as last set in it (`ss`, see "the
// session's model and effort as last set"), else where the engine says
// (CLAUDE_EFFORT, fixed at the session's start)
export async function effortNow($, ss = null) {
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
export async function keepSwitch($, ss) {
  try {
    const key = await switchKey($);
    if (!key) return;
    // (`at`: when, for pruneKeys)
    if (ss.model || ss.effort) await $.store.set(key, { model: ss.model, effort: ss.effort, at: await $.clock.now() }); else await $.store.delete(key);
  } catch { /* no store or no id: this copy's own memory */ }
}
export async function restoreSwitch($, ss) {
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
export async function noteSet($, ss, command, args) {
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
export const EFFORT_ORDER = ['low', 'medium', 'high', 'xhigh', 'max'];
export const sameModel = (cur, id) => typeof cur === 'string' && typeof id === 'string' && cur.startsWith(id);
// A switch in a large session is dear: each model has its own cache, so the
// next turn stores the whole session again at the new model's cache-write
// price (400K tokens to Opus 5.5: $2, a third of a point of the week), where
// staying reads it at a small fraction of that. So from SWITCH_LARGE tokens
// (`ctx`, the session's size at the last measure) an offer that changes the
// model says so, with what it costs in the status line's unit, and to
// compact first, so the switch stores the summary. Not where the model is
// out (compacting runs on it).
export const SWITCH_LARGE = 200000;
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
export async function roomDue($, rm, now) {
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
export function later($, work) {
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
export function whileWaiting($, text, wait = RUN_WAIT) {
  let timer = null;
  try { timer = $.clock.after(wait, () => { try { $.ui.toast(text); } catch { /* no toast */ } }); } catch { /* no timers: no toast */ }
  return () => { try { if (timer) timer.cancel(); } catch { /* fired already */ } };
}
// Switch, to the offer `target`: /model, then /effort, and the toast
export async function runSwitch($, pr, target) {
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
