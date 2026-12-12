// What every part of the hooks module shares: the toasts' icons, figures
// and times in words, what is left of the budget (budgetText), the level's
// toast, the room a line has, and the pane's redraw.
// The hooks module is readings.mjs: it registers the hooks, and exports
// every name here it exported before the split (0.9.89). The files import
// one another in one direction, each only from those before it: common,
// meters, card, switch, agents, compact, panes, nudge, status, commands. A
// cycle would let a file read a name another has not set yet.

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
  room: '💡', // no toast leads with it since 0.9.90 (room in the per-model meter, said to a session below it)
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
export const CACHE_TTL = 60 * 60 * 1000;
// prompts nobody typed: a pause before one is not the user's to act on, and a
// warning there would use up the one the user should see
// (a plugin's prompt counts as typed only when it carries the user's own words)
const UNATTENDED = ['task-notification', 'scheduled-trigger', 'auto-continuation', 'peer', 'peer-send-message', 'coordinator', 'observer', 'observer-activity', 'plugin'];
export const unattended = o => !!o && UNATTENDED.includes(o.kind) && !(o.kind === 'plugin' && o.asUser);
export const kTok = n => Math.round(n / 1000) + 'k';
export const kText = n => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(Math.round(n)));

// ---- the pane ----
// `/pacing-pane` opens a pane beside the chat with what /pacing-status says
// (the budget in time, the usage, what to do, the agents running) and what
// fills the context, redrawn with the band (redraw) and after each turn.
export const PANE_ID = 'pacing';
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
// (0.9.91: a level step inside one band, e.g. 5.2 points over, names the band once, not "a -> a")
export const levelToastText = (was, j) => levelIcon(j) + ' ' + (bandWords(was) === bandWords(j) ? bandWords(j) : bandWords(was) + ' -> ' + bandWords(j))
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
export function sayLevel($, was, j, session = null, now = Date.now(), said = null) {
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
export function redraw($, now = false) {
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
export const idOf = (model, prices) => Object.keys(prices).find(p => model.startsWith(p));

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
export const square = tier => (typeof tier !== 'number' ? '⚫' : CIRCLES[tier - 1] || '⚫');

// "45m", "15h", "3d": how old a carried figure is
export const ageText = ms => { const m = Math.round(ms / 60000); return m < 60 ? m + 'm' : m < 48 * 60 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };
// A carried per-model figure counts as current for half an hour (within that
// an automatic reading is at most a point behind on all models too). Past
// it, the status line says how old the figure is, and where the meter
// probably is when budget.mjs could estimate it.
export const CARRIED_CURRENT = 30 * 60 * 1000;
// The line the session reads beside the user's next prompt when a full
// reading is due. Only where the app's usage tool did not answer (a terminal
// session): there the module cannot read the per-model meter, the session
// can. A reading the module took in full never asks (budget.mjs sends no
// needFull). One line, once per stale figure, and again after an hour if
// nothing came of it; never a tool call on every turn.
export const ASK_AGAIN = 60 * 60 * 1000;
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
// The band the level is in, in the user's words: the pane's headline
// (panes.mjs paneModel), the level's toast and the start line say the same
// (the user's bands, 0.9.91: "Yes, same bands"). By the points of the meter
// that set the level over its line (overOf), whole and at least 1 once over:
// on or under it within budget, up to 5 over close to budget, up to 10 over
// budget, past 10 far over budget; the week nearly used says so. Without the
// figures, by the level. The routing levels and what is a toast stay as
// they are. The start line's copy is line.mjs bandOf (tests/docs.test.mjs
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
// The levels in words that say which side of the budget line the week is:
// "ahead" read as spending ahead of the budget, the opposite of its meaning.
// Where a level is said without its points (the per-model meter's trend).
const PHRASE = { 'ahead': 'within budget', 'on pace': 'within budget', 'over': 'close to budget', 'throttle': 'far over budget', 'stop': 'the week is nearly used' };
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
// than a token count priced at tier 1's rate: "Budget: 2h 10m left today",
// past the line "Budget: 40m over today", "~" before an estimate. It is
// today's figure, and the allowance does not carry over: while the week's
// trend leaves some of it unused at the reset (the reading's `unused`), the
// figure is no limit and does not read as one: "Budget: 2h 10m today, room
// in the week", "Budget: 40m over today, room in the week" (0.9.89; no
// figure of what goes unused, the user's word of 0.9.64 stands). Rounded to
// 5 minutes under an hour and to 10 from there, whole hours from 10, "24h+"
// past a day.
export const timeText = hours => {
  const m = Math.abs(hours) * 60;
  if (m > 24 * 60) return '24h+';
  if (m < 60) { const r = Math.round(m / 5) * 5; return r < 60 ? r + 'm' : '1h'; }
  if (m >= 600) return Math.round(m / 60) + 'h';
  const r = Math.round(m / 10) * 10;
  return Math.floor(r / 60) + 'h' + (r % 60 ? ' ' + (r % 60) + 'm' : '');
};
// the hours the tokens left last at the pace, or null without a pace
export const hoursLeft = j => (j && j.left && typeof j.left.tokens === 'number' && j.tokenUsd > 0 && j.paceUsd > 0 ? j.left.tokens * j.tokenUsd / j.paceUsd : null);
// the week's trend leaves allowance unused at the reset: the session's own
// reading's figure (line.json does not carry it; a shared reading taken in
// keeps it, see takeShared)
export const roomOf = j => !!j && typeof j.unused === 'number';
export const ROOM_CLAUSE = ', room in the week';
// `clause` false leaves the room clause out where the line has no room for
// it (statusText); "today" stays
export const budgetText = (j, clause = true) => {
  const left = j && j.left && typeof j.left === 'object' ? j.left : {};
  const mark = j && j.rateFrom === 'estimate' ? '~' : '';
  const h = hoursLeft(j);
  if (h !== null) {
    const over = h < 0 && timeText(h) !== '0m';
    if (roomOf(j)) return 'Budget: ' + mark + timeText(h) + (over ? ' over' : '') + ' today' + (clause ? ROOM_CLAUSE : '');
    return 'Budget: ' + mark + timeText(h) + (over ? ' over' : ' left') + ' today';
  }
  if (typeof left.tokens === 'number') return 'Budget tokens: ' + mark + tokensText(left.tokens);
  const points = typeof left.points === 'number' ? left.points : j && typeof j.line === 'number' && typeof j.all === 'number' ? j.line - j.all : null;
  return 'Budget: ' + (points !== null ? Math.round(points) + '%' : '-');
};
// for /pacing-status: with the time, the tokens it stands for and the pace,
// the room clause after them
export const budgetWords = j => (hoursLeft(j) !== null
  ? budgetText(j, false) + ' (' + tokensText(j.left.tokens) + ' tokens, at $' + j.paceUsd.toFixed(2) + ' an hour)' + (roomOf(j) ? ROOM_CLAUSE : '')
  : budgetText(j));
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
//   the toasts; none while pacing's pane shows them);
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
export const STALE_AGENT = 2 * 60 * 60 * 1000;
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
export const runOn = a => (a.model ? modelLabel(a.model) + (a.effort ? ' ' + a.effort : '') : '');
export const firstFit = (steps, room) => steps.find(s => chars(s) <= room) || steps[steps.length - 1];
export const cut = (s, n) => (chars(s) > n ? [...s].slice(0, Math.max(1, n - 1)).join('') + '…' : s);
// Whether the pacing pane is on show in full: it lists the agents at work,
// so a toast that one started, still runs or is done says nothing new there
// (the user's word: too many boxes; a finished agent leaves the list, and
// its answer comes in the chat). A pane behind another tab, waiting undrawn or minimized (`st.paneGlance`,
// set as it is drawn) shows no agents, and the toasts go on.
export async function paneShown($, st) {
  try {
    if (st && st.paneGlance) return false;
    const panes = await $.ui.panes();
    return !!panes && panes.some(p => p.id === PANE_ID && p.isShown !== false && p.isPlaced !== false);
  } catch { return false; }
}
// A held per-model meter is a row only when it is far over its line, by
// HELD_SWITCH_AT points or more (the user's word: a button to switch from
// Fable when much over, 20+); short of that the subagents take the work.
export const HELD_SWITCH_AT = 20;
// no two toasts that recommend a model within this long
export const MODEL_SAY_GAP = 2 * 60 * 60 * 1000;
export const heldFar = j => typeof j.premium === 'number' && typeof j.line === 'number' && j.premium - j.line >= HELD_SWITCH_AT;
