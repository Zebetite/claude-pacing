// The pane: the model pane.mjs draws (paneModel), opening it and watching
// that it stays, and an agent's transcript from its row. Part of the hooks
// module (see common.mjs).

import { TASK_MARKS } from './pane.mjs';
import { AGENT_LAST, AGENT_PANE_ID, AGENT_READ_GAP, agentRowsOf } from './agentview.mjs';
import { ICON, TOAST_LONG, kText, PANE_ID, LEVEL_RANK, redraw, ageText, CARRIED_CURRENT, levelPhrase, BAND_WORDS, overBy, bandOf, timeText, hoursLeft, roomOf, lineMaxOf, dur } from './common.mjs';
import { FAILED_NOTE, firstArgv, lookFirst, configStale } from './meters.mjs';
import { leftOf, nameOf, taskOf } from './agents.mjs';
import { breakdownNow, autoCompactBuffer } from './compact.mjs';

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
export const PANE_COMPACT_AT = 300000;
// Where the session compacts by itself, in tokens, for the Context section
// (0.9.91, the user's word: "auto compact settings not in layout and text
// saying when it compacts"; the − and + went from the pane): `autoCompact`,
// the setting (autoCompactOf), is the point pacing set, no further than the
// model's window lets it (Claude Code compacts a buffer short of its window,
// autoCompactBuffer); 'auto', Claude Code's own point where the breakdown
// says it (its autoCompactThreshold, else its window less its buffer row);
// 'off' or not known, null: the section then says the size alone.
export const compactPointOf = (autoCompact, bd) => {
  const win = bd && bd.modelWindow > 0 ? bd.modelWindow : 0;
  if (typeof autoCompact === 'number') return win ? Math.min(autoCompact, win - autoCompactBuffer(bd)) : autoCompact;
  if (autoCompact !== 'auto' || !bd) return null;
  if (bd.isAutoCompactEnabled !== false && bd.autoCompactThreshold > 0) return bd.autoCompactThreshold;
  if (!(bd.rawMaxTokens > 0)) return null;
  const row = Array.isArray(bd.categories) && bd.categories.find(c => c && c.kind === 'buffer');
  return row && row.tokens > 0 && row.tokens < bd.rawMaxTokens ? bd.rawMaxTokens - Math.round(row.tokens) : null;
};
// A reset's day and time as the Modern layout says it, "Thu 12:00", in the
// local time
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const resetDayText = ms => { const d = new Date(ms); return DAYS[d.getDay()] + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// the 5-hour window's figure from which heavy work waits (budget.mjs says HOLD there too)
export const FIVE_HOLD = 85;
// the headline's words by its band (paneModel `tone`), the same in both
// layouts, the points after them: common.mjs BAND_WORDS, capitalised
export const TONE_WORDS = Object.fromEntries(Object.entries(BAND_WORDS).map(([k, w]) => [k, w[0].toUpperCase() + w.slice(1)]));
// ---- a new install's welcome (0.9.91) ----
// In the first session of a new install (meters.mjs, "a new install") the
// pane shows a welcome once, first in it, above the meters: three short
// lines, the first one the week's figures, and Got it. It is one session's:
// the first whose pane draws with a reading asks config.mjs for it
// (`first welcome <session id>`: "welcome: yours", noted in the flag, so a
// reload of that session shows it on), and there it stays until Got it
// (`first done`) or the session's end; no other session shows it, and the
// start line says it only where no pane has (hook.mjs). The words are the
// start line's (line.mjs welcomeLines; tests/welcome.test.mjs holds the
// two equal). `none`: the ladder was fitted to a plan without a per-model
// meter (fitLadder), one line more.
export const WELCOME_FITTED = 'This plan has no per-model weekly meter, so pacing runs without one (premium none).';
export const welcomeLines = (all, line, none = false) => [
  'This week: ' + Math.round(all) + ' % used, the budget line is at ' + Math.round(line) + ' % today.',
  'Pacing hands work to subagents on cheaper models by itself, so the week lasts to its reset.',
  'Settings: /pacing setup. The guide: /pacing-guide.',
  ...(none ? [WELCOME_FITTED] : []),
];
// the welcome's lines for this session's pane now, or null (`fi`: the
// module's memory of a new install; `j`: the reading held)
export const welcomeOf = (fi, j) => (fi && fi.mine && !fi.gone && j && typeof j.all === 'number' && typeof j.line === 'number'
  ? welcomeLines(j.all, j.line, !!fi.run && fi.run.fitted === 'none') : null);
// whether this session's pane may ask for the welcome: a new install's, not
// yet any session's (and asked for twice at most in a session, should the
// asking fail: a draw must never start a process each time)
export const welcomeFree = fi => !!fi && !!fi.run && !fi.run.welcome && !fi.mine && !fi.gone && !fi.claiming && !(fi.claimTries >= 2);
// the welcome asked for, for this session; one process, once in an
// install's life. Whether it is this session's.
export async function claimWelcome($, fi) {
  if (!welcomeFree(fi)) return false;
  fi.claiming = true;
  fi.claimTries = (fi.claimTries || 0) + 1;
  try {
    const id = await $.session.id();
    if (!id) return false;
    const r = await $.process.run(firstArgv($.plugin.root, 'welcome', String(id), 'pane'), { timeoutMs: 20000 });
    if (r && r.exitCode === 0 && /^welcome: yours$/m.test(String(r.stdout || ''))) fi.mine = true;
    // the flag as it stands now: another session's, where it was taken
    await lookFirst($, fi);
    if (fi.mine) redraw($);
    return fi.mine;
  } catch { return false; } finally { fi.claiming = false; }
}
// Got it: noted in the flag, so a reload does not show it again
export async function endWelcome($, fi) {
  fi.gone = true;
  fi.mine = false;
  try { await $.process.run(firstArgv($.plugin.root, 'done'), { timeoutMs: 20000 }); } catch { /* gone for this session, at least */ }
}
// ---- the pane's layout (0.9.91) ----
// Sci Fi (pane.mjs paneView) or Modern (modern.mjs modernView), as config.json's
// `layout` says (config.mjs layout; Sci Fi where it says nothing). A press on
// one in the welcome (pickLayout) draws the pane in it at once (st.layoutNow,
// until config.json says it). The welcome marks the layout drawn (0.9.91),
// from the start.
export const layoutArgv = (root, v) => ['node', root + '/skills/pacing/scripts/config.mjs', 'layout', v];
export const layoutOf = (cfg, st) => (st && st.layoutNow) || (cfg && cfg.layout === 'modern' ? 'modern' : 'scifi');
export async function pickLayout($, st, v) {
  if (v !== 'scifi' && v !== 'modern') return;
  st.layoutNow = v;
  redraw($, true);
  let r = null;
  try { r = await $.process.run(layoutArgv($.plugin.root, v), { timeoutMs: 20000 }); } catch { /* said below */ }
  if (!r || r.exitCode !== 0) {
    try { $.ui.toast(ICON.failed + ' the pane\'s layout was not saved: /pacing layout ' + v + ' sets it.', { timeoutMs: TOAST_LONG }); } catch { /* no toast */ }
    return;
  }
  // config.json says it now: read it again, and it alone decides
  configStale();
  if (st.layoutNow === v) st.layoutNow = null;
  redraw($);
}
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
// (No box under a row with what the agent is doing: the user's word, 0.9.81.
// The hover card and the agent's transcript pane say it.)
// a finished run's row: "reviewer: the release notes ✓ done · 6m" (`state`: done, failed, stopped)
export const finishedText = (a, state, ms) => {
  const task = taskOf(a);
  return nameOf(a) + (task ? ': ' + task : '') + ' ' + (TASK_MARKS[state] || TASK_MARKS.done) + ' · ' + dur(ms);
};
// the same as the pane's row says it, its time apart: a run done has a check
// mark in its robot's place, so its words say no "done" (0.9.91); one failed
// or stopped says how
export const finishedWords = (a, state) => {
  const task = taskOf(a);
  return nameOf(a) + (task ? ': ' + task : '') + (state && state !== 'done' && TASK_MARKS[state] ? ' ' + TASK_MARKS[state] : '');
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
// "Est. left to use today to stay on budget"; past the line, "40m" and "Est.
// over today's budget". The time is an estimate, and the words under it say
// so (0.9.91, the user's word: "dont put Est. at numbers, just under in
// text"), so the figure has no "~" (the status line keeps its own). Modern
// says it short (`short`): "Est. left today", "Est. over today". Without a
// pace there is no time: the points of the week.
// While the week's trend leaves room unused (budgetText's roomOf), the time
// is no limit and says so, as the status line does (0.9.89): "Est. left to
// use today; room in the week", "Est. over today's budget; room in the
// week"; short, "Est. left today · room in the week".
// `session`: the session's { model, effort }, for the agents' model tags.
// An agent given as { text, model, effort, on, bar } (paneNow) is drawn
// with its model as a tag (`tag`: `on`, ↑ or ↓ before it against the
// session's model) and its step bar (`bar`, stepBarOf).
// `welcome`: a new install's welcome, its lines (welcomeOf), or null.
// `autoCompact`: the setting, for where the session compacts
// (compactPointOf). `tasksOpen`: Background tasks open (folded at first).
export const paneModel = ({ j = null, mix = [], running = [], bd = null, now = Date.now(), busy = false, failing = false, tasks = [], tokens = null, compacting = false, autoCompact = null, session = null, todos = [], welcome = null, tasksOpen = false } = {}) => {
  const m = { level: 'ok', levelText: '', tone: 'ok', budget: null, meters: [], notes: [], mix, running, context: null, contextNote: '', empty: '', tasks, tasksOpen: !!tasksOpen, todos, compact: null };
  if (Array.isArray(welcome) && welcome.length) m.welcome = welcome;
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
    // wrong): on or under it within budget, close to it by up to 5 over,
    // over up to 10, far over past that (the user's bands, 0.9.91, the
    // toast's and the start line's too: common.mjs bandOf), with the points;
    // the week nearly used says so. `tone` names the band, for the words'
    // colour (pane.mjs toneColor: an over-budget headline was drawn green,
    // 0.9.91).
    const over = typeof j.all === 'number' && typeof j.line === 'number' ? j.all - j.line : null;
    const by = overBy(over);
    m.tone = bandOf(m.level, over);
    // (the colour a scale by these points: pane.mjs toneColor)
    if (over !== null && over > 0) m.toneBy = over;
    m.levelText = TONE_WORDS[m.tone] + (by && m.tone !== 'stop' ? ' · +' + by : '');
    const h = hoursLeft(j);
    const room = roomOf(j) ? '; room in the week' : '';
    const points = j.left && typeof j.left.points === 'number' ? j.left.points : typeof j.line === 'number' && typeof j.all === 'number' ? j.line - j.all : null;
    const shortRoom = room ? ' · room in the week' : '';
    if (h !== null) {
      const over = h < 0 && timeText(h) !== '0m';
      m.budget = { big: timeText(h), sub: 'Est. ' + (over ? 'over today\'s budget' + room : room ? 'left to use today' + room : 'left to use today to stay on budget'),
        short: 'Est. ' + (over ? 'over today' : 'left today') + shortRoom };
    } else if (points !== null) {
      m.budget = { big: Math.abs(Math.round(points)) + '%', sub: points < 0 ? 'of the week over today\'s budget' + room : room ? 'of the week left to use today' + room : 'of the week left to use today to stay on budget',
        short: (points < 0 ? 'of the week over today' : 'of the week left today') + shortRoom };
    } else m.budget = { big: '–', sub: 'No budget figure yet', short: 'No budget figure yet' };
    // (Modern's sub-rows: the line today, and the reset)
    const weekReset = j.reset ? Date.parse(j.reset) : NaN;
    const resetText = weekReset > now ? 'resets ' + resetDayText(weekReset) : '';
    const lineText = typeof j.line === 'number' ? 'line ' + Math.round(j.line) + ' % today' : '';
    if (typeof j.all === 'number') {
      m.meters.push({ label: 'Weekly', pct: j.all, line: typeof j.line === 'number' ? j.line : null, kind: 'week', lineText, reset: resetText,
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
      // (Modern's word on its state, beside its line: out until the reset's
      // day, held for hard tasks, else it takes them)
      const word = j.premiumOut ? 'out until ' + (weekReset > now ? DAYS[new Date(weekReset).getDay()] : 'the reset') : j.premiumHeld ? 'held' : 'takes hard tasks';
      m.meters.push({ label: j.premiumLabel, pct: j.premium, line, loud: true, over: by !== null && by > 0, kind: 'premium', lineText, state: word, reset: resetText,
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
      m.meters.push({ label: '5-hour', pct: passed ? 0 : j.five, line: null, five: true, kind: 'five', note,
        lineText: passed ? 'started over' : j.five >= FIVE_HOLD ? 'heavy work waits' : '', reset: !passed && resetAt > now ? 'resets in ' + timeText((resetAt - now) / 3600000) : '' });
    }
  // a reading on its way (at load, or Refresh): said so, not "none"
  } else m.empty = busy ? 'Reading the meters…' : 'No reading yet in this session: /pacing usage takes one.';
  // the readings fail: the figures above are older than they look
  if (failing) m.notes.unshift(FAILED_NOTE);
  if (bd && typeof bd.totalTokens === 'number') {
    // Against where it compacts (compactPointOf; 0.9.91, the user's word),
    // no longer the model's window: "183k, compacts at 300k", the bar and
    // its figure that far along, and what is left to it ("117k left", Modern only: the user's word);
    // where that point is not known, the size alone.
    const point = compactPointOf(autoCompact, bd);
    const used = kText(bd.totalTokens);
    m.context = point > 0
      ? { used, text: used + ', compacts at ' + kText(point), at: kText(point), left: kText(Math.max(0, point - bd.totalTokens)), tokens: bd.totalTokens, max: point, pct: Math.round(bd.totalTokens / point * 100) }
      : { used, text: used, at: '', left: '', tokens: bd.totalTokens, max: null, pct: null };
  } else m.contextNote = 'Not measured yet; it shows after the next turn.';
  // the agents' rows: the model as a tag, the step bar, the rung
  const prices = j && j.prices;
  m.running = running.map(a => {
    if (!a || typeof a !== 'object' || !('on' in a || 'bar' in a || 'model' in a)) return a;
    const arrow = session && session.model ? modelArrow(a.model, session.model, prices) : '';
    // (words, prog and time: the row's words without its figures, and the
    // figures, which the desktop's row draws in places of their own)
    return { id: a.id ?? null, text: a.text, tag: a.on ? (arrow ? arrow + ' ' : '') + a.on : '', bar: a.bar || null,
      ...(a.done ? { done: true } : {}), ...(a.state ? { state: a.state } : {}), ...(a.full ? { full: a.full } : {}), ...(typeof a.slot === 'number' ? { slot: a.slot } : {}),
      ...(typeof a.words === 'string' ? { words: a.words, prog: a.prog || '', time: a.time || '' } : {}) };
  });
  return m;
};
// the room for the status line, from the surfaces that draw the session
// (lineMaxOf), into st.max: asked once and kept (st.surfaces) until one
// attaches or detaches; an answer of none is asked again next time, an
// engine without the call keeps LINE_MAX. Whether it changed.
export async function learnSurfaces($, st) {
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
export async function openPane($, st, got) {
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
export function retryPane($, st, got) {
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
export async function reopenPane($, st, got) {
  if (st.paneOpening) return;
  let panes;
  try { panes = await $.ui.panes(); } catch { return; }
  if (!Array.isArray(panes) || panes.some(x => x && x.id === PANE_ID)) return;
  try { if (await $.store.get(PANE_CLOSED)) { stopPaneWatch(st); return; } } catch { /* openPane asks again */ }
  st.paneOpening = true;
  try { await openPane($, st, got); } finally { st.paneOpening = false; }
}
export function stopPaneWatch(st) { if (st.paneWatch) { try { st.paneWatch.cancel(); } catch { /* gone */ } st.paneWatch = null; } }
// (`st.noView`: the engine listed no surface at its last ask, at the
// pane's open or a surface attaching or detaching)
export function watchPane($, st, got) {
  if (st.noView) { stopPaneWatch(st); return; }
  if (st.paneWatch) return;
  try { st.paneWatch = $.clock.every(PANE_WATCH_EVERY, () => { if (!st.noView) reopenPane($, st, got).catch(() => { /* the next look */ }); }); } catch { /* no timers: a surface attaching */ }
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
export const av = { id: null, title: '', rows: [], deny: null, info: null, timer: null, slot: null };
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
export function followAgent($, id) {
  if (av.id !== id || av.timer) return;
  try { av.timer = $.clock.after(AGENT_READ_GAP, () => { av.timer = null; readAgent($).catch(() => { /* the next call reads */ }); }); } catch { /* no timers */ }
}
export async function openAgent($, id, words) {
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
