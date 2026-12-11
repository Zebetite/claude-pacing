// The status line (statusText, lineOf), its long form for /pacing-status
// (fullText), and the newest reading another session shared. Part of the
// hooks module (see common.mjs).

import { redraw, idOf, tierMix, square, ageText, CARRIED_CURRENT, ROOM_CLAUSE, budgetText, budgetWords, LINE_MAX, chars, modelLabel, runOn } from './common.mjs';
import { pacingFile } from './meters.mjs';
import { estText, partText } from './card.mjs';
import { TASK_MAX, detail, agentPart } from './agents.mjs';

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
  const lineWith = tail => {
    if (!agents.length) return [sub, tail].filter(Boolean).join(' · ');
    // the agents' share: what the budget and the usage leave. "sub" goes
    // first only where it costs the agents no word.
    const room = max - chars(tail) - 3;
    const lead = agentPart(agents, now, room);
    const withSub = sub && agentPart(agents, now, room - chars(sub) - 3) === lead;
    return [withSub ? sub : null, lead, tail].filter(Boolean).join(' · ');
  };
  const line = lineWith(level + ' · ' + usage);
  // The room clause ("…today, room in the week") is the first to give way:
  // past `max`, or where it costs "sub" or the agents' part a word; "today"
  // stays. In the desktop footer's cut while a turn runs it is the tail the
  // cut takes.
  if (!level.endsWith(ROOM_CLAUSE)) return line;
  const bare = lineWith(budgetText(j, false) + ' · ' + usage);
  return chars(line) <= max && line.replace(ROOM_CLAUSE, '') === bare ? line : bare;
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
// the long form, for /pacing-status. Models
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
export async function takeShared($, sh) {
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
