// The arithmetic of a reading, apart from what budget.mjs does around it:
// given the settings, the log's readings, the meters and the time, it gives
// the budget line, the level, the per-model meter's level and its hold, and
// the routing; beside that the trends, the week in sum, the dollars per point
// of the weekly meter (rate.json's rule) and the tier numbers the hooks
// module counts by. Nothing here reads a file, the clock or the environment,
// and nothing prints: budget.mjs does those and calls this, doctor.mjs and
// saved.mjs take the rate from it, and the tests import it
// (tests/line.test.mjs). One thing comes from outside all the same: the line
// steps at local midnight, in the time zone the process runs in.
import { MODELS, EFFORTS, relabel, defaults, setting } from './models.mjs';

export const DAY = 24 * 60 * 60 * 1000;
export const HOUR = 60 * 60 * 1000;
export const r1 = n => Math.round(n * 10) / 10;
const fin = v => typeof v === 'number' && Number.isFinite(v);

// ---- the settings in force ----
// A config as loaded (models.mjs checkConfig; null or {} on a first run or
// with a damaged file), each key it lacks filled from the defaults.
export const inForce = cfg => {
  const c = cfg || {};
  // a tier as stored carries the label of the day it was written
  const tiers = (c.tiers || defaults().tiers).map(relabel);
  // when the premium model's meter is full, this tier takes its place at the
  // top (Opus 5.5 high by default): the session keeps a strong model for
  // judgment while routine work stays on the cheaper tier 2
  const fallback = setting(c, 'fallback');
  // the per-model weekly meter: which ladder model it belongs to (fable unless
  // config.premium says otherwise; null when the plan has no such meter)
  const premium = setting(c, 'premium');
  return {
    tiers,
    fallbackTier: fallback && MODELS[fallback.model] ? { model: fallback.model, label: MODELS[fallback.model].label, effort: fallback.effort } : null,
    // the reader agent (pacing:reader) reads at a model of its own, Haiku 5.5
    // medium by default: finding and summing up asks less than the work the
    // lowest tier is chosen for. 'ladder' makes it follow the lowest tier.
    readerCfg: setting(c, 'reader'),
    // the verifier (pacing:verifier) runs plain test runs at a model of its own,
    // Haiku 5.5 medium by default: running a suite and quoting what failed asks
    // little judgment. A check with acceptance points to judge stays on the
    // lowest tier. 'ladder' makes every run follow the lowest tier.
    verifierCfg: setting(c, 'verifier'),
    lastDayWeight: c.lastDayWeight || defaults().lastDayWeight,
    setNextModel: c.setNextModel !== false,
    premium,
    premLabel: premium && MODELS[premium] ? MODELS[premium].label : null,
  };
};

// ---- the budget line (a step per local day) ----
// share(t): the part of the week's allowance that belongs to the time from the
// week's start to t; the last 24 h before the reset weigh lastDayWeight, the
// rest 1. The line is share() at the next local midnight (or the reset, if
// that comes first), so the whole of the current calendar day counts as
// available from its start, and the step falls at midnight, not at the hour
// of the reset. `reset` and `now` are Dates; the week is the 7 days (168 h)
// that end at the reset.
export const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const lineOf = ({ reset, now, lastDayWeight }) => {
  const left = Math.max(0, (reset - now) / DAY);
  const elapsed = Math.min(7, Math.max(0, 7 - left));
  const weekStart = reset.getTime() - 7 * DAY;
  const units = 6 + lastDayWeight;
  // a full day's allowance, the last one aside
  const daily = 100 / units;
  const share = t => {
    const d = Math.min(7, Math.max(0, (t - weekStart) / DAY));
    return 100 * (Math.min(d, 6) + Math.max(0, d - 6) * lastDayWeight) / units;
  };
  const startOfToday = midnight(now);
  // the next midnight by the calendar, not +24 h: the day the clocks change is 23 or 25 h long
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const endOfToday = Math.min(reset.getTime(), nextMidnight);
  // the day label counts calendar days, like the line: a week that resets at
  // noon touches 8 of them, the first and the last ones half
  const calDays = (a, b) => Math.round((midnight(new Date(b)) - midnight(new Date(a))) / DAY);
  const dayNo = Math.min(calDays(weekStart, now) + 1, calDays(weekStart, reset.getTime() - 1) + 1);
  const dayCount = calDays(weekStart, reset.getTime() - 1) + 1;
  const todayAllowance = share(endOfToday) - share(Math.max(weekStart, startOfToday));
  const budget = share(endOfToday);
  return { left, elapsed, weekStart, daily, share, startOfToday, endOfToday, toReset: endOfToday === reset.getTime(), dayNo, dayCount, todayAllowance, budget };
};

// ---- levels ----
export const LEVELS = ['ahead', 'on pace', 'over', 'throttle'];
// a meter's level by its distance to the line alone
// from this many points over the weekly line a session belongs on tier 2
export const SESSION_DOWN = 20;
export const paced = delta => (delta > 5 ? 'throttle' : delta > 0 ? 'over' : delta >= -5 ? 'on pace' : 'ahead');
// the weekly meter's: at 95 % the week is nearly used, wherever the line is
export const levelOf = (used, budget) => (used >= 95 ? 'stop' : paced(used - budget));
export const below = (a, b) => LEVELS.includes(a) && LEVELS.indexOf(a) < LEVELS.indexOf(b);
// The level as the user reads it, in the pane's words, wherever a script
// shows it: the report, the week in sum, the start line (0.9.81: one set of
// budget words; 0.9.91: the pane's bands, wordsOf below). The level names
// above stay in the config, the log and the lines the session routes by.
// The band the level is in, in the user's words: the pane's headline
// (hooks panes.mjs paneModel), the level's toast and the start line say the same
// (the user's bands, 0.9.91: "Yes, same bands"). By the points of the meter
// that set the level over its line (overOf), whole and at least 1 once over:
// on or under it within budget, up to 5 over close to budget, up to 10 over
// budget, past 10 far over budget; the week nearly used says so. Without the
// figures, by the level. The routing levels and what is a toast stay as
// they are. This is the hooks' common.mjs bandOf, copied (tests/docs.test.mjs
// holds the two equal: hooks import nothing from the scripts).
export const BAND_WORDS = { ok: 'within budget', close: 'close to budget', over: 'over budget', far: 'far over budget', stop: 'the week is nearly used' };
export const overBy = over => (typeof over === 'number' && over > 0 ? Math.max(1, Math.round(over)) : 0);
export const bandOf = (level, over) => (level === 'stop' ? 'stop'
  : typeof over !== 'number' ? ({ over: 'close', throttle: 'over' }[level] || 'ok')
    : overBy(over) > 10 ? 'far' : overBy(over) > 5 ? 'over' : overBy(over) ? 'close' : 'ok');
// the points over the line of the meter that set the level: the per-model
// meter's where it did (levelBy), else the week's; null without the figures
export const overOf = j => {
  const at = j && (j.levelBy === 'premium' ? j.premium : j.all);
  return typeof at === 'number' && typeof j.line === 'number' ? at - j.line : null;
};
export const bandWords = j => BAND_WORDS[bandOf(j.level, overOf(j))];
// The report's and the week in sum's words for a level (0.9.91, the user's
// "Yes, bands there too"): the band by the points over the line where those
// points give that level; a level they do not give (the per-model meter's
// trend raised it) or one said without its points, by the level alone
// (bandOf: over is close to budget, throttle over budget). A name that is
// no level is said as it is.
export const wordsOf = (level, over = null) => (level === 'stop' || LEVELS.includes(level)
  ? BAND_WORDS[bandOf(level, typeof over === 'number' && paced(over) === level ? over : null)] : level);
// The welcome a new install gets once (0.9.91; paths.mjs, "a new install"):
// three short lines, the first one a number. The pane draws the same words
// (hooks/panes.mjs welcomeOf; tests/welcome.test.mjs holds the two equal),
// the start line says them where no pane does (hook.mjs). `none`: the plan
// has no per-model meter and the ladder was fitted to that, one line more.
export const WELCOME_FITTED = 'This plan has no per-model weekly meter, so pacing runs without one (premium none).';
export const welcomeLines = (all, line, none = false) => [
  'This week: ' + Math.round(all) + ' % used, the budget line is at ' + Math.round(line) + ' % today.',
  'Pacing hands work to subagents on cheaper models by itself, so the week lasts to its reset.',
  'Settings: /pacing setup. The guide: /pacing-guide.',
  ...(none ? [WELCOME_FITTED] : []),
];
// The start line's one sentence more (0.9.91): where it says the welcome, no
// pane did, so the two layouts the pane offers there are named
export const WELCOME_LAYOUTS = 'The side pane has two layouts, Sci Fi and Modern: /pacing:pacing layout modern switches.';

// ---- trend from the log: the oldest reading of this week within the last two
//      days, at least 4 h old, gives the burn rate. The same week means a reset
//      within an hour of this one (the API's reset time jitters by milliseconds).
//      The per-model meter's projection moves its level (floorOf) once the
//      sample spans 20 h or more, so that it covers a night: a busy morning
//      alone is not a trend. The weekly meter's moves no level (0.9.87). ----
export const TREND_MIN_H = 20;
export const sameWeek = (e, reset) => Math.abs(new Date(e.reset) - reset) <= HOUR;
// one meter's trend: its value at `at` (ms) against the oldest of its readings
// ({ t, v }) within the two days before, at least 4 h older
export const trendOf = (value, at, readings, reset) => {
  const prev = readings.filter(p => at - p.t <= 2 * DAY && at - p.t >= 4 * HOUR);
  if (!prev.length) return null;
  const p = prev[0];
  const hours = (at - p.t) / HOUR;
  const rate = (value - p.v) / (hours / 24);
  const projected = value + rate * Math.max(0, (reset - at) / DAY);
  const reach = rate > 0 && projected > 100 ? new Date(at + ((100 - value) / rate) * DAY) : null;
  return { hours, rate, projected, reach, short: hours < TREND_MIN_H };
};
// the per-model meter's projection overrides its line: past 100 % at least
// "over", past 115 % "throttle" (it holds the model and gives it no room)
export const floorOf = tr => (!tr || tr.short ? null : tr.projected > 115 ? 'throttle' : tr.projected > 100 ? 'over' : null);

// ---- routing ----
// Which tier takes each class of work at each level. 1 = the top tier (the
// session model), L = the lowest tier. Clamped to the ladder.
// A specified change (medium) on tier 1 is an implementer subagent's, not the
// session's, at every level below throttle, so the session stays free for the
// user; routine work goes to tier 2 from "ahead" on (0.9.77: an Opus 5.5
// medium implementer averaged 100k tokens a run against 184k at high). A
// change too small for a start stays in the session (the route skill's floor).
// Effort follows the room (0.9.81): while the week's trend leaves ROUTINE_ROOM
// points or more unused at the reset, routine work keeps its tier's model and
// runs at high effort where the tier's own is lower (Opus 5.5 medium becomes
// Opus 5.5 high on the default ladder; pace: routineTier). Never above high:
// xhigh is for a very hard task alone (the user's word).
// Trivial work stays in the session until throttle: a subagent costs tens of
// thousands of tokens before it reads a file, so a grep delegated to a cheap
// model costs more on the meter than the same grep done by the session.
// Bulky output is the exception at every level (the "bulky" line in the
// report): what a subagent reads stays out of the session's context, which is
// re-sent on every later turn.
export const ROUTES = {
  'ahead': { judgment: 1, medium: 1, routine: 2, trivial: 1 },
  'on pace': { judgment: 1, medium: 1, routine: 2, trivial: 1 },
  'over': { judgment: 1, medium: 2, routine: 2, trivial: 1 },
  'throttle': { judgment: 2, medium: 2, routine: 2, trivial: 2 },
  'stop': { judgment: 'L', medium: 'L', routine: 'L', trivial: 'L' },
};
export const CLASSES = ['judgment', 'medium', 'routine', 'trivial'];
export const ROUTINE_ROOM = 20;
// A hold stays. The per-model meter's level moves with its trend, which swings
// from one reading to the next, and a session that has left the model lets the
// trend fall again: the hold came and went within the hour and the session
// was sent off the model and back (live: seven times in a day). So a model
// held at the last logged reading stays held for the rest of that day (the
// budget line steps once a day), and after the step until its meter is
// HOLD_RELEASE points or more under the line by its figure alone. That is
// two switches a day at most.
export const HOLD_RELEASE = 5;
// What goes unused: the allowance does not carry over the reset. At
// "ahead", where the trend (20 h or more of it) projects UNUSED_MIN points
// or more under 100 % at the reset, the report, the status report and one
// toast (readings.mjs) say so: there is room for harder work and more
// effort, which the level alone does not show.
export const UNUSED_MIN = 10;

// How freely the per-model meter's model, off the ladder (pace: premUp),
// goes to subagents: by the room in its meter, more often the more room
// there is (the user's word, 0.9.66: "fable is used by sub agents if needed
// when there is room in fable budget, more often when more room"). Only
// while the week itself is ahead or on pace (a Fable subagent draws on the
// weekly meter at twice Opus's price):
//   null        none: out, over its line, or the week over
//   'hard'      on pace (or no figure): the hardest contained task, one at a time
//   'judgment'  ahead: any judgment task with a clear deliverable
//   'free'      PREM_FREE points or more under its line, or PREM_FREE_TREND
//               under while its trend leaves UNUSED_MIN unused at the reset:
//               judgment work with a clear deliverable by default, and medium
//               work too while the week itself has room (premMediumOf)
// `level` is the week's own, by its distance from its line (paced(delta), or
// "stop"), never one its trend raised: a trend swings from one reading to
// the next, and the week 2 points under its line with Fable 39 under read
// "not now: the week is over its budget line" (0.9.77).
// 'free' has a band: once a logged reading had it (`wasFree`, the log's
// premiumFree), it stays down to PREM_FREE_KEEP points under, so the "by
// default" does not come and go around one figure.
// Those distances are points, and in the week's first days the line itself
// is a few points (about 14 % on the first day): no meter can be PREM_FREE
// points under it, and the model was held at 'judgment' or 'hard' for about
// two days after every reset, its trend still too short to help. So they
// scale with the line until it reaches FULL_LINE (the user's choice,
// 0.9.82): `line`, the meter's budget line, makes each threshold
// line / FULL_LINE of itself, and the meter is 'free' while it keeps the
// same share under its line (half of it, as 20 under 40). From FULL_LINE on
// nothing changes. With no line figure, or 0, the thresholds stand as they
// are: a missing line must not make everything free.
// A scaled threshold is SCALE_FLOOR points at least (0.9.87): on the first
// day of a week that resets at noon the line is 6.7 and the three above
// came to 3.3, 2.5 and 1.7 points, on meters that move in whole points.
export const PREM_FREE = 20;
export const PREM_FREE_KEEP = 15;
export const PREM_FREE_TREND = 10;
export const FULL_LINE = 40;
export const SCALE_FLOOR = 3;
const early = line => (fin(line) && line > 0 ? Math.min(1, line / FULL_LINE) : 1);
const scaled = (points, line) => Math.max(Math.min(points, SCALE_FLOOR), points * early(line));
export const premRoomOf = ({ premUp, premLevel, premDelta, premTrend, level, wasFree = false, line = null }) => {
  if (!premUp || !(level === 'ahead' || level === 'on pace')) return null;
  if (!premLevel) return 'hard';
  if (premLevel === 'over' || premLevel === 'throttle') return null;
  const unused = !!premTrend && !premTrend.short && 100 - premTrend.projected >= UNUSED_MIN;
  if (premDelta <= -scaled(PREM_FREE, line) || (unused && premDelta <= -scaled(PREM_FREE_TREND, line)) || (wasFree && premDelta <= -scaled(PREM_FREE_KEEP, line))) return 'free';
  return premLevel === 'ahead' ? 'judgment' : 'hard';
};
// Whether medium work (a specified change) goes to that model too at 'free'
// room: only while the week itself has room, its trend leaving allowance
// unused or its meter WEEK_FREE points under its line. A Fable implementer
// costs the week about 2 to 2.7 times an Opus 5.5 high one for the same
// change in the logged runs (0.9.82). 0.9.81 took it for about 1.8 times
// ($7.11 against $3.91 an implementer run, as the runs logged then had it),
// and 0.9.77 for about four times (366k tokens a run against 184k, at twice
// the price) and asked for 20 points; the user's word since: 10, kept in
// 0.9.82. Before the week's line (`line`) reaches FULL_LINE it scales with
// the line as the thresholds above do (0.9.82).
// It has a band (0.9.87), as 'free' has: once a logged reading had it
// (`wasMedium`, the log's premiumMedium), the week's side stays while the
// week is WEEK_FREE_KEEP points under its line (scaled the same way) or its
// trend (`left`: 100 less the projection, a sample of TREND_MIN_H or more)
// still leaves UNUSED_KEEP points unused. Without it one point on the meter
// took the projection from 88 to 90.5 %, `unused` went null and new
// sessions came off the model and back with the next point. The meter's
// side is premRoom's own band: when the model's meter itself catches up
// with its line the move off stands (10 Dec: 0 to 6 against a line of 6.7
// on the week's first day, back the next day when the new line opened room).
export const WEEK_FREE = 10;
export const WEEK_FREE_KEEP = 7;
export const UNUSED_KEEP = 5;
export const premMediumOf = ({ premRoom, delta, unused, left = null, line = null, wasMedium = false }) => premRoom === 'free'
  && (unused !== null || delta <= -scaled(WEEK_FREE, line) + 1e-9
    || (wasMedium && (delta <= -scaled(WEEK_FREE_KEEP, line) + 1e-9 || (fin(left) && left >= UNUSED_KEEP))));

// Whether new sessions start on the per-model meter's model, off the ladder
// (0.9.77). They move onto it while it takes specified changes too
// (`premMedium`: 'free' room in its meter and room in the week, 0.9.84) and
// the week is "ahead" and the 5-hour window is under FIVE_HOLD (the model
// costs twice tier 1's on both). Once on it (the last logged reading's premiumNext) they
// leave by figures alone, never by a level a trend raised (a trend swings
// from one reading to the next, and a default that followed it went on and
// off four times in a day with the meter 30 points under its line):
//   at once        the meter out or over its line, the week more than 5
//                  points over its line, or nearly used ("stop"), or it
//                  no longer takes specified changes (premMedium false:
//                  its room no longer 'free', premRoomOf with its band and
//                  early-week scaling, or the week without the room,
//                  premMediumOf with its own band, 0.9.87)
//   the next day   the meter less than NEXT_KEEP points under its line, or
//                  the week over its line at all (reached early in the
//                  week, where 'free' asks less than NEXT_KEEP points)
// And one move on a calendar day, as the hold (HOLD_RELEASE): the day is told by
// its budget line, which the log carries from the reading that moved
// (premiumNextLine). Only a move off "at once" comes on the day of another:
// so one move on and one off a day at most.
// premMedium joined both sides in 0.9.84 (the user's word: "it contradicts
// itself"): with Fable's meter on pace a specified change went to Opus 5.5
// high while the routing still said "next session: Fable 5.2 high (room in
// Fable 5.2's meter)". A whole session on the model costs more than an
// implementer on it, so new sessions go there only while it takes
// specified changes.
// Returns { premNext, premNextLine }: the line of the day of the last move,
// while that day lasts, else null.
export const NEXT_KEEP = 5;
export const FIVE_HOLD = 85;
export const premNextOf = ({ premUp, premMedium, level, delta, premDelta, five = null, before, premium, budget, todayAllowance }) => {
  const mine = !!before && before.premiumModel === premium;
  const was = mine && before.premiumNext === true;
  const since = mine && typeof before.premiumNextLine === 'number' ? before.premiumNextLine : null;
  const sameDay = since !== null && Math.abs(since - budget) < 0.06 && todayAllowance >= 0.11;
  const atOnce = !premUp || level === 'stop' || premDelta === null || premDelta > 0 || delta > 5 || !premMedium;
  const premNext = was ? !atOnce && ((premDelta <= -NEXT_KEEP && delta <= 0) || sameDay)
    : !atOnce && !sameDay && level === 'ahead' && !(five !== null && five >= FIVE_HOLD);
  return { premNext, premNextLine: premNext !== was ? Math.round(budget * 10) / 10 : sameDay ? since : null };
};

// The per-model figure an automatic reading carries over: the last one read
// in the week of `reset` (ms), with the time it was read; null when the week
// has none. A lower bound: a meter only rises.
export const carriedPremium = (entries, premium, reset) => {
  const known = entries.filter(e => e.premiumModel === premium && e.premium != null && Math.abs(Date.parse(e.reset) - reset) <= HOUR);
  const last = known[known.length - 1];
  return last ? { premium: last.premium, at: last.premiumAt || last.t } : null;
};

// ---- a reading: the line, the level, the hold, the routing ----
//   settings  inForce(config)
//   entries   the log's readings, oldest first (every week's: this week's are
//             picked here)
//   used      the weekly meter, in percent
//   prem      the per-model meter, or null (the plan has none, or no figure)
//   premAt    when that figure was read (ms): now, or earlier for a carried one
//   five      the 5-hour window, in percent, or null
//   reset, now  Dates
// Returns the line (lineOf), delta, the level with what set it (levelBy:
// 'all' or 'premium'; levelBefore: the weekly meter's own), the trends, the
// per-model meter's level and flags (premOut: at 100 %; premHeld: over its
// line, the session moves off the model; premKept: held by the rule above,
// not by the level now; premHeldLine: the line of the day the hold began),
// this week's readings (weekLog), and the routing: the ladder in force, the
// reader's and the verifier's tiers, the route of each class, pick(route),
// what routine work runs on (routineTier; routineUp: at high effort, above
// its tier's own) and the tier a session should run on.
export const pace = ({ settings, entries, used, prem, premAt, reset, now, five = null }) => {
  const { tiers, fallbackTier, readerCfg, verifierCfg, lastDayWeight, premium } = settings;
  const line = lineOf({ reset, now, lastDayWeight });
  const budget = line.budget;
  const delta = used - budget;

  // "<premium> out" is a flag beside the level, not a level: it takes every tier
  // of that model off the ladder, while the level still comes from the all-models
  // meter (at 96 % the week is still nearly used, premium meter or not)
  const premOut = prem !== null && prem >= 100;
  let level = levelOf(used, budget);

  const weekLog = entries.filter(e => sameWeek(e, reset));
  // The week's trend is a figure of its own beside the level (the
  // projection), never a level (0.9.87): a level it raised said "far over
  // the budget line" in the toast and the start line while the pane said
  // "Within budget", and it routed nothing (routeLevel and the session's
  // tier went by the week's own distance already).
  const trend = trendOf(used, now.getTime(), weekLog.map(e => ({ t: Date.parse(e.t), v: e.all })), reset);

  // ---- the per-model meter, paced on the same line. A session on that model
  //      draws on both meters at once, and a long one can drain the per-model
  //      meter while the all-models one still reads "ahead" (11 points in 46
  //      min were seen). Its level comes by the same thresholds and its own
  //      trend, from the readings that read it in full (a carried figure would
  //      flatten the slope). It counts only while tier 1 is that model: then
  //      the worse of the two levels decides, and at its "throttle" the session
  //      moves to the fallback tier as when the meter is out, so what is left
  //      of the meter goes to judgment work. A carried figure is a lower bound
  //      (the meter only rises): its level can be too mild, never too strict. ----
  const premDelta = prem === null ? null : prem - budget;
  let premLevel = null, premTrend = null;
  if (prem !== null && !premOut) {
    premLevel = paced(premDelta);
    premTrend = trendOf(prem, premAt, weekLog.filter(e => e.premiumModel === premium && e.premium != null && !e.premiumAt)
      .map(e => ({ t: Date.parse(e.t), v: e.premium })), reset);
    if (premTrend && floorOf(premTrend) && below(premLevel, floorOf(premTrend))) {
      premLevel = floorOf(premTrend);
      premTrend.bumped = true;
    }
  }
  const premTop = !!tiers[0] && tiers[0].model === premium;
  const levelBefore = level;
  // 'premium' when the per-model meter set the level
  let levelBy = 'all';
  let premHeld = false;
  // the hold (HOLD_RELEASE, above)
  let premKept = false, premHeldLine = null;
  if (premLevel && premTop && level !== 'stop') {
    // held only when another model can take tier 1; with none, its throttle
    // routes like any other
    const others = tiers.some(t => t.model !== premium) || (fallbackTier && fallbackTier.model !== premium);
    const before = weekLog.at(-1);
    const wasHeld = !!before && before.premiumHeld === true && before.premiumModel === premium;
    // the day the hold began, by its budget line (carried in the log): the
    // line is one figure from a local midnight to the next, whatever the
    // zone and however long the day (23 or 25 h where the clocks change).
    // The log holds it to a tenth, so a day whose own allowance is under
    // 0.11 points (the week's last, where the reset falls within four
    // minutes after midnight) cannot be told from the day before: then no
    // day counts as the same, and the figure alone decides.
    const since = wasHeld ? (typeof before.premiumHeldLine === 'number' ? before.premiumHeldLine : before.line) : null;
    const sameDay = typeof since === 'number' && Math.abs(since - budget) < 0.06 && line.todayAllowance >= 0.11;
    const keep = wasHeld && premLevel !== 'throttle' && (sameDay || premDelta > -HOLD_RELEASE);
    if ((premLevel === 'throttle' || keep) && others) { premHeld = true; premKept = keep; premHeldLine = keep && typeof since === 'number' ? since : Math.round(budget * 10) / 10; }
    else if (below(level, premLevel)) { level = premLevel; levelBy = 'premium'; }
  }
  // the model is off tier 1 either way: out (its meter full) or held (over its line)
  const premAway = premOut || premHeld;
  // The per-model meter's model off the ladder (the default since 0.9.66,
  // the user's word: Opus 5.5 high on top, so no switch is ever needed, and
  // Fable runs only as a subagent when a task needs it). No session runs on
  // it: its meter sets no level and holds nothing (premTop above). It takes
  // one contained hard task at a time, at tier 1's effort, while its meter
  // is not out (`premUp`); budget.mjs says when (the upward line).
  const premOff = !!premium && !!MODELS[premium] && !tiers.some(t => t.model === premium);
  const premUp = premOff && !premOut && tiers[0] ? { model: premium, label: MODELS[premium].label, effort: tiers[0].effort } : null;
  // by the week's own distance from its line (the level before the
  // per-model meter's: no trend raises it since 0.9.87)
  const weekLevel = level === 'stop' ? 'stop' : paced(delta);
  const lastLogged = weekLog.at(-1);
  const wasFree = !!lastLogged && lastLogged.premiumModel === premium && lastLogged.premiumFree === true;
  // (both meters are paced on the one line: `budget` is the per-model meter's too)
  const premRoom = premRoomOf({ premUp, premLevel, premDelta, premTrend, level: weekLevel, wasFree, line: budget });

  const rest = tiers.filter(t => t.model !== premium);
  const ladder = !premAway ? tiers
    : fallbackTier && fallbackTier.model !== premium && !rest.some(t => t.model === fallbackTier.model && t.effort === fallbackTier.effort)
      ? [fallbackTier, ...rest]
      : rest;
  // a reader model whose meter is out, or held off tier 1, follows the lowest tier like 'ladder'
  const readerTier = readerCfg && readerCfg !== 'ladder' && MODELS[readerCfg.model] && !(premAway && readerCfg.model === premium)
    ? { model: readerCfg.model, label: MODELS[readerCfg.model].label, effort: readerCfg.effort } : null;
  const verifierTier = verifierCfg && verifierCfg !== 'ladder' && MODELS[verifierCfg.model] && !(premAway && verifierCfg.model === premium)
    ? { model: verifierCfg.model, label: MODELS[verifierCfg.model].label, effort: verifierCfg.effort } : null;
  // what bulky work the lowest tier still takes, once the reader and the
  // verifier took theirs
  // (the reader on a model of its own reads logs and searches there, and
  // unfamiliar code on the lowest tier, never above it: 0.9.77)
  const bulkyWhat = !readerTier && !verifierTier ? 'logs, test runs, many files' : !readerTier ? 'logs, many files, checks to judge'
    : !verifierTier ? 'unfamiliar code, test runs, builds, checks' : 'unfamiliar code, checks to judge against the task';
  // The level the work is routed by (the user's word, 0.9.59: subagents
  // wait until 5 points over). The weekly meter's own distance from its
  // line: within 5 points over ("over")
  // work routes as "on pace", past them as "throttle". The per-model meter,
  // where it sets the level, and "stop" route as they are.
  const byDelta = paced(delta);
  const routeLevel = level === 'stop' ? 'stop' : levelBy === 'premium' ? level : byDelta === 'over' ? 'on pace' : byDelta;
  const route = ROUTES[routeLevel];
  const pick = r => { const i = r === 'L' ? ladder.length : Math.min(r, ladder.length); return ladder[i - 1]; };
  // The model a session should run on: tier 1, and tier 2 only once the
  // (exactly 20 is 20: a meter 20 points over a fractional line can come
  // out a hair under 20 in floating point, as CI met on another clock)
  // weekly meter itself is SESSION_DOWN points over its line, or the week is
  // nearly used. Not at "throttle" as such (the user's word, 0.9.56: the
  // week was 3 points over, raised to throttle by its trend while the
  // per-model meter was what ran fast, and the session was sent a step
  // down). The routing of delegated work still goes by the level.
  const sessionTier = !ladder.length ? null : level === 'stop' || delta >= SESSION_DOWN - 1e-9 ? pick(2) : pick(1);
  const unused = trend && !trend.short && level === 'ahead' && 100 - trend.projected >= UNUSED_MIN ? Math.round(100 - trend.projected) : null;
  const lastMedium = !!lastLogged && lastLogged.premiumModel === premium && lastLogged.premiumMedium === true;
  const premMedium = premMediumOf({ premRoom, delta, unused, left: trend && !trend.short ? 100 - trend.projected : null, line: budget, wasMedium: lastMedium });
  // what routine work runs on: its tier, at high effort while the trend
  // leaves ROUTINE_ROOM points or more unused (ROUTES, above). Not while a
  // specified change goes to the per-model meter's model by default
  // (premMedium, the 5-hour window not nearly full: budget.mjs upMedium):
  // routine work at high effort is tier 1's row (Opus 5.5 high on the
  // default ladder), and an implementer called on it passed the routing held
  // to as routine work exactly when a specified change belonged on that
  // model (0.9.87).
  const upMed = premMedium && !(five !== null && five >= FIVE_HOLD);
  const routineOn = ladder.length ? pick(route.routine) : null;
  const routineUp = !!routineOn && ladder.indexOf(routineOn) > 0 && unused !== null && unused >= ROUTINE_ROOM && !upMed && EFFORTS.indexOf(routineOn.effort) < EFFORTS.indexOf('high');
  const routineTier = routineUp ? { ...routineOn, effort: 'high' } : routineOn;
  // New sessions on the per-model meter's model while its meter has room
  // (the user's word, 0.9.77: "plugin has rarely used any fable this week,
  // seems like a missed opportunity"; the week at 11 %, Fable's meter at 6 %,
  // 84 % of the week going unused). On at 'free' room with the week ahead,
  // off by figures, one move a day (premNextOf).
  const { premNext, premNextLine } = premNextOf({ premUp, premMedium, level, delta, premDelta, five, before: weekLog.at(-1), premium, budget, todayAllowance: line.todayAllowance });
  const nextTier = premNext ? premUp : sessionTier;

  return { line, budget, delta, level, levelBefore, levelBy, trend, unused, weekLog,
    premOut, premDelta, premLevel, premTrend, premTop, premHeld, premKept, premHeldLine, premAway, premOff, premUp, premRoom, premMedium,
    ladder, readerTier, verifierTier, bulkyWhat, routeLevel, route, pick, routineTier, routineUp, sessionTier, premNext, premNextLine, nextTier };
};

// ---- the 5-hour window's pace: the oldest reading of this window, at least
//      20 min old, whose value is not above the current one (a drop means the
//      window reset in between). null without one. ----
export const fiveTrendOf = (entries, five, fiveReset, now) => {
  const windowStart = fiveReset.getTime() - 5 * HOUR;
  const prevFive = entries.filter(e => e.five != null && new Date(e.t) >= windowStart && now - new Date(e.t) >= 20 * 60000 && e.five <= five);
  if (!prevFive.length) return null;
  const e = prevFive[0];
  const h = (now - new Date(e.t)) / HOUR;
  const rate = (five - e.five) / h;
  const hoursLeft = Math.max(0, (fiveReset - now) / HOUR);
  const projected = five + rate * hoursLeft;
  const reach = rate > 0 && projected > 100 ? new Date(now.getTime() + ((100 - five) / rate) * HOUR) : null;
  return { rate, projected, reach };
};

// ---- a carried per-model figure is not a current one: where the meter
//      probably is by now. The figure plus what all models moved since it was
//      read, times how the two meters moved against each other between this
//      week's full readings (the per-model allowance is the smaller one, so
//      its meter moves faster). An estimate, never used for a level: a level
//      rests on figures that were read. `premFrom`: the carried figure
//      (carriedPremium), or null for one read now. ----
export const premiumSince = ({ weekLog, premium, premFrom, prem, used }) => {
  const fulls = weekLog.filter(e => e.premiumModel === premium && typeof e.premium === 'number' && !e.premiumAt);
  const readAt = premFrom ? fulls.filter(e => e.t === premFrom.at).at(-1) || fulls.at(-1) : null;
  // what the weekly meter moved since the figure was read
  const allMoved = readAt ? Math.max(0, used - readAt.all) : null;
  const ratio = fulls.length >= 2 && fulls.at(-1).all - fulls[0].all >= 2 && fulls.at(-1).premium >= fulls[0].premium
    ? Math.min(10, (fulls.at(-1).premium - fulls[0].premium) / (fulls.at(-1).all - fulls[0].all)) : null;
  const estimate = premFrom && prem !== null && ratio !== null && allMoved > 0 && ratio * allMoved >= 1 ? Math.min(100, r1(prem + ratio * allMoved)) : null;
  return { allMoved, ratio, estimate };
};

// ---- the week in sum: the readings of one week (the same reset, within an
//      hour: the API's reset time jitters) give the last use, the share of
//      the time spent at each level, and whether the meter crossed the line.
//      A reading's level holds until the next reading, the last one's until
//      the reset (or now, for the week still running). ----
export const weeksOf = entries => {
  const weeks = [];
  for (const e of entries) {
    if (!e.reset || !e.t) continue;
    const r = Date.parse(e.reset);
    let w = weeks.find(x => Math.abs(x.reset - r) <= HOUR);
    if (!w) { w = { reset: r, entries: [] }; weeks.push(w); }
    w.entries.push(e);
  }
  for (const w of weeks) w.entries.sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  return weeks.sort((a, b) => a.reset - b.reset);
};
export const SUM_LEVELS = ['ahead', 'on pace', 'over', 'throttle', 'stop'];
export const summarise = (w, until) => {
  const es = w.entries, last = es[es.length - 1];
  // in the words the user reads (wordsOf: the pane's bands, by each
  // reading's own points): "ahead" and "on pace" are one share
  const time = {};
  es.forEach((e, i) => {
    const end = i + 1 < es.length ? Date.parse(es[i + 1].t) : Math.min(w.reset, until);
    const words = SUM_LEVELS.includes(e.level) ? wordsOf(e.level, overOf(e)) : e.level;
    time[words] = (time[words] || 0) + Math.max(0, end - Date.parse(e.t));
  });
  const total = Object.values(time).reduce((a, b) => a + b, 0);
  const shares = Object.values(BAND_WORDS).filter(words => time[words] > 0).map(words => words + ' ' + Math.round(100 * time[words] / total) + ' %');
  const gaps = es.filter(e => e.line != null).map(e => ({ e, d: e.all - e.line }));
  const over = gaps.filter(g => g.d > 0);
  const peak = gaps.reduce((m, g) => (!m || g.d > m.d ? g : m), null);
  return { last, readings: es.length, shares, over, peak };
};

// ---- dollars per point of the weekly meter (rate.json) ----
// The meter weighs what the work cost, not how many tokens it moved: a cache
// read costs a small part of an input token (models.mjs MODELS prices: 0.05
// of it on Opus 5.5 and Sonnet 5.5, 0.025 on Fable 5.2, 0.1 on Haiku 5.5),
// and a long session re-reads its whole context each turn, so a raw token count tracks the meter poorly. The rate
// is learned in dollars. rate.json holds this week's baseline (from: the
// meter at the week's first reading, to: the highest since) and the dollars
// the sessions reported since then (usd); a new week keeps the week before's
// rate (carried) when its meter rose RISE_MIN points or more. Use by sessions
// without the hooks module (another device, the web) raises the meter with
// nothing counted, so the rate errs low and shows less left than there is.
// A file without v: RATE_V holds the raw tokens per point of 0.9.15 and
// before: an empty one.
export const RATE_V = 2, RISE_MIN = 5, RISE_EARLY = 2;
const rateFile = cur => (cur && typeof cur === 'object' && !Array.isArray(cur) && cur.v === RATE_V ? cur : null);
// the pace kept beside the rate ({ usd, at }: the dollars an hour of work costs)
export const paceOk = p => !!p && typeof p === 'object' && fin(p.usd) && p.usd > 0 && fin(p.at);
// an estimate of the rate from this week's transcripts ({ usd, points, at })
export const estimateOk = e => !!e && typeof e === 'object' && fin(e.usd) && e.usd > 0 && fin(e.points) && e.points > 0 && fin(e.at);

// rate.json after a reading: `cur` is the file as parsed (anything else than
// a v: RATE_V object counts as empty), `reset` this reading's reset (ms, and
// resetText as it was given), `used` the weekly meter, `spent` the dollars
// the session reports since its reading before. The first reading of a week
// is its baseline and drops its `spent`: that was spent before the baseline.
export const rateNext = (cur, { reset, resetText, used, spent }) => {
  cur = rateFile(cur) || {};
  const carried = fin(cur.carried) && cur.carried > 0 ? cur.carried : null;
  const at = Date.parse(cur.reset);
  const whole = fin(cur.from) && fin(cur.to) && fin(cur.usd);
  // a late reading of a week before the file's leaves it alone
  if (whole && at > reset + HOUR) return { ...cur, carried };
  if (whole && Math.abs(at - reset) <= HOUR) return { ...cur, to: Math.max(cur.to, used), usd: cur.usd + spent, carried };
  const rise = whole ? cur.to - cur.from : 0;
  return { v: RATE_V, reset: resetText, from: used, to: used, usd: 0, carried: rise >= RISE_MIN && cur.usd > 0 ? cur.usd / rise : carried,
    ...(paceOk(cur.pace) ? { pace: cur.pace } : {}) };
};

// The rate a rate.json gives, and where it is from. The one rule, for
// budget.mjs, doctor.mjs and saved.mjs alike:
//   week      this week's, from a rise of RISE_MIN points
//   carried   else the one carried from the week before
//   estimate  else what this week's local transcripts cost over the points
//             the meter showed (budget.mjs keeps it in the file's `estimate`,
//             priced afresh at most once an hour); { estimate: false } leaves
//             it out (budget.mjs under 2 points on the meter)
//   early     else this week's from RISE_EARLY points: only where no estimate
//             can be had (live it swung while the sessions' spending caught
//             up after a reload)
// { usd: dollars per point or null, from: one of the four or null, rise: the
// points the meter rose this week }. A file that is not a v: RATE_V object
// gives none.
export const rateOf = (state, { estimate = true } = {}) => {
  const s = rateFile(state);
  if (!s) return { usd: null, from: null, rise: 0 };
  const rise = fin(s.from) && fin(s.to) ? s.to - s.from : 0;
  const usd = fin(s.usd) ? s.usd : 0;
  const carried = fin(s.carried) && s.carried > 0 ? s.carried : null;
  if (rise >= RISE_MIN && usd > 0) return { usd: usd / rise, from: 'week', rise };
  if (carried) return { usd: carried, from: 'carried', rise };
  if (estimate && estimateOk(s.estimate)) return { usd: s.estimate.usd / s.estimate.points, from: 'estimate', rise };
  if (rise >= RISE_EARLY && usd > 0) return { usd: usd / rise, from: 'early', rise };
  return { usd: null, from: null, rise };
};

// ---- the tier numbers for the hooks module's split of a session's use ----
// Each model's tier number on the ladder in force now (with the fallback on
// top while the per-model meter is out or held). A usage record names a
// model, not an effort, and one model can hold two places (Opus 5.5 high as
// the fallback on top, Opus 5.5 medium at tier 2). So the session's own turns
// count at a model's first place (tierOf), and its subagents' at its first
// place below tier 1 (agentTierOf): subagents take the lower tiers. A model
// off the ladder now (the premium one while out or held, a configured tier
// the ladder dropped) keeps its configured place; the reader's and the
// verifier's models, off the ladder, come after its last tier.
// tierNames: each of those numbers as the user reads it, the model with its
// effort (/pacing-status names models, not tier numbers): the ladder's at
// that place, else the configured tier's, the reader's or the verifier's.
// `above`: the per-model meter's model off the ladder (pace: premOff), a
// subagent's alone: a tier number after all the others, so its share in the
// status line and the pane is its own, not Other.
export const tierMaps = ({ ladder, tiers, fallbackTier, readerCfg, verifierCfg, above = null }) => {
  const tierOf = {}, agentTierOf = {};
  const idOf = t => (t && MODELS[t.model] ? MODELS[t.model].id : null);
  ladder.forEach((t, i) => {
    const id = idOf(t);
    if (!id) return;
    if (!tierOf[id]) tierOf[id] = i + 1;
    if (i > 0 && !agentTierOf[id]) agentTierOf[id] = i + 1;
  });
  tiers.forEach((t, i) => { const id = idOf(t); if (id && !tierOf[id]) tierOf[id] = i + 1; });
  if (fallbackTier && !tierOf[idOf(fallbackTier)]) tierOf[idOf(fallbackTier)] = 1;
  const last = Math.max(ladder.length, tiers.length);
  if (readerCfg && readerCfg !== 'ladder' && idOf(readerCfg) && !tierOf[idOf(readerCfg)]) tierOf[idOf(readerCfg)] = last + 1;
  if (verifierCfg && verifierCfg !== 'ladder' && idOf(verifierCfg) && !tierOf[idOf(verifierCfg)]) tierOf[idOf(verifierCfg)] = Math.max(last, ...Object.values(tierOf)) + 1;
  if (above && idOf(above) && !tierOf[idOf(above)]) tierOf[idOf(above)] = Math.max(last, ...Object.values(tierOf)) + 1;
  for (const id of Object.keys(tierOf)) if (!agentTierOf[id]) agentTierOf[id] = tierOf[id];
  const tierNames = {};
  const nameAt = (n, t) => { if (n && t && MODELS[t.model] && !tierNames[n]) tierNames[n] = MODELS[t.model].label + ' ' + t.effort; };
  ladder.forEach((t, i) => nameAt(i + 1, t));
  tiers.forEach((t, i) => nameAt(i + 1, t));
  if (readerCfg && readerCfg !== 'ladder') nameAt(tierOf[idOf(readerCfg)], readerCfg);
  if (verifierCfg && verifierCfg !== 'ladder') nameAt(tierOf[idOf(verifierCfg)], verifierCfg);
  if (above) nameAt(tierOf[idOf(above)], above);
  return { tierOf, agentTierOf, tierNames };
};

// What each role agent runs on by the routing in force, for the hooks module
// to hold an Agent call to (readings.mjs enforcedOf, 0.9.79): the rows the
// routing lines print, as tiers. `specified`: a specified change, the
// implementer's (the per-model meter's model above the ladder while the
// upward line sends medium work there "by default": budget.mjs upMedium, else
// the tier medium work routes to); `routine`: what routine work runs on
// (pace: routineTier, its tier at high effort while the week has room), the
// researcher's too; `lowest`: the lowest tier (unfamiliar code, checks to
// judge, many pages); `reader`, `verifier`: their own lines, the lowest
// tier where they follow the ladder. `labels`: each model's name as the
// user reads it. null with no model left on the ladder.
export const roleRouting = ({ ladder, route, pick, readerTier, verifierTier, premUp, upMedium, routineTier = null }) => {
  if (!ladder.length) return null;
  const row = t => ({ model: t.model, label: MODELS[t.model] ? MODELS[t.model].label : t.label, effort: t.effort });
  const lowest = pick('L');
  return { specified: row(upMedium && premUp ? premUp : pick(route.medium)), routine: row(routineTier || pick(route.routine)), lowest: row(lowest),
    reader: row(readerTier || lowest), verifier: row(verifierTier || lowest),
    labels: Object.fromEntries(Object.keys(MODELS).map(m => [m, MODELS[m].label])) };
};

// ---- a date argument (--now, --reset): the Date, or null for one that is
//      missing or no date. As lenient as Date itself: the usage tool's
//      resetsAt is passed on as written. ----
export const dateOf = v => {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
// the one line a script refuses such an argument with (and exits 1)
export const badDateText = (flag, v) => flag + ' must be a date, such as 2026-11-22T10:00:00Z' + (v === undefined ? '' : ', not "' + v + '"');
