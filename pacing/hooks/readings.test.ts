// The hooks module under the engine's own test kit: `claude plugin test` on
// the plugin folder. The hooks here stand for the engine: they answer the
// module's $.process.run with what budget.mjs --source hook prints, and catch
// the status line it sets. budget.mjs itself is tested under tests/ with
// node --test.
import { expect, mock, test } from 'claude-code/testing'
import { overBy, PROG_CELLS, OUT_FILL, AGENT_HOVER, CARD_FILL, CARD_EDGE, CARD_TEXT, CARD_DIM, CARD_ADD, CARD_DEL, PALETTE, agentTranscriptView, stepsSvg, stepsText, STEPS_MAX, STEPS_H, FRAMES, frameSvg, barSvg, overShade, overText, OVER_CALM, OVER_RED, ORANGE, YELLOW, HUD, breakable, BREAK_AT, PREM_CALM, PREM_YELLOW, PREM_RED, premShade, premText, LEVEL_COLORS, barText, robotSvg, checkSvg, ROBOT_SIZE, DONE_MARK, TONE_COLORS, TONE_STOPS, toneShade, LAYOUT_NAMES, toneColor, rulerSvg, drawingId, builtCount, buildsDone, MEMO_MAX, phased, phaseOf, paneView, ACCENTS, CONTEXT_WARM, CONTEXT_FILL, CONTEXT_KEEP, contextShade, contextWarmAt, contextTone, SUCCESS_HEX, DIM_HEX, BUDGET_LINE, OVER_KEEP, kept, sweepAt } from './pane.mjs'
import { modernView, solidBarSvg, thinBarSvg, hairSvg, MODERN, BAR_H } from './modern.mjs'
import { firstOf, FIRST_LOOKS, FIRST_LOOK_AGAIN, WELCOME_FITTED, welcomeLines, welcomeOf, welcomeFree, FULL_MAX, briefOf, fullOf, underText, ingOf, callsWith, callsText, saidOf, feedCall, feedSaid, CARD_ROWS, SAID_MAX, STEP_MAX, freeSlot, tierMix, tierName, AT_WORK, idleAt, sessionList, progFigure, pauseDue, unattended, statusText, fullText, HEAD_MAX, levelPhrase, offerText, nowText, COMPACT_INSTRUCTIONS, LINE_MAX, LINE_MAX_NARROW, lineMaxOf, READ_BACK_LAG, commandFailed, spentOf, recordArgv, MSG_MAX, TASK_MAX, agentPart, roleOf, startedText, doneText, backgroundText, estimateOf, median, keepRuns, RUNS_KEPT, stepOf, switchOffer, switchedText, countText, sessionRows, workingSessions, versionOf, reloadText, RELOAD_CHECK_EVERY, RELOAD_AFTER_TURN, usageOf, USAGE_TOOL, roleFor, shortModel, freshOf, freshNote, usageText, measureWhy, partOf, partText, ICON, TOAST_LONG, levelIcon, sessionStartedText, sessionDoneText, compactedText, compactFailedText, sharedOf, SHARED_EVERY, liveLeft, timeText, budgetWords, costText, SWITCH_LARGE, COMPACT_DROP, compactedBetween, contextLines, PANE_ID, PANE_CLOSED, closedByPerson, paneModel, PANE_TITLE, RUN_WAIT, COMPACT_WAIT_TEXT, COMPACT_RUN_WAIT, paneTooNarrow, todoOf, staleIn, REFRESH_STALE, PREM_STALE, FAIL_SAY, failedText, staleLine, FAILED_NOTE, PRUNED, PRUNE_AFTER, keyTime, AGENT_GAP, switchWaitText, leftOf, usualText, budgetText, tokensText, spentUsd, CONFIG_FRESH, textsOf, taskStarted, taskEnded, taskRows, TASK_DONE_FOR, PANE_COMPACT_AT, FIVE_HOLD, levelToastText, levelStepText, levelToastDue, HELD_SWITCH_AT, MODEL_SAY_GAP, viewDeniedText, SESSIONS_TOOL, AUTO_COMPACT_DEFAULT, compactPointOf, TONE_WORDS, finishedWords, layoutOf, autoCompactOf, autoCompactFailedText, AUTO_COMPACT_BUFFER, autoCompactBuffer, autoCompactWindow, autoCompactHas, stepBarOf, modelArrow, modelIdOf, finishedText, contextAt, AGENT_PANE_TITLE, PANE_WAIT_TEXT, REDRAW_AFTER, PANE_BACK, paneBack, PANE_RETRY_EVERY, PANE_RETRY_FOR, PANE_WATCH_EVERY, enforcedOf, enforcedAsk, REWRITE_MODES, ASK_FRESH, workNudge, nudgeBy, workFile, NUDGE_GAP, NUDGE_FILES, NUDGE_EDITS, NUDGE_CONTEXT, NUDGE_OUT, NUDGE_TURN_OUT, NUDGE_RUN, ROUTING_FRESH } from './readings.mjs'
import { AGENT_PANE_ID, AGENT_LAST, AGENT_READ_GAP } from './agentview.mjs'
// Sci Fi's context since 0.9.91: the size, then "compacts at Nk" under the bar;
// joined back as "<size>, compacts at Nk" for the tests that follow it
const sciContext = (texts: string[]) => { const i = texts.findIndex(x => /^compacts at \d+k$/.test(x)); if (i < 0) return undefined; const size = texts.slice(0, i).reverse().find(x => /^\d+k$/.test(x)); return size ? size + ', ' + texts[i] : undefined }

const RESET = '2026-11-19T12:00:00.000Z'
const PRICES = {
  'claude-fable-5-2': [8, 40, 0.2, 10],
  'claude-opus-5-5': [4, 20, 0.2, 5],
  'claude-sonnet-5-5': [2, 10, 0.1, 2.5],
  'claude-haiku-5-5': [0.1, 0.5, 0.01, 0.125],
}
// the default ladder: Fable, Opus, Sonnet; the reader on Haiku after it
const TIER_OF = { 'claude-fable-5-2': 1, 'claude-opus-5-5': 2, 'claude-sonnet-5-5': 3, 'claude-haiku-5-5': 4 }
// each place by name, as budget.mjs sends them for /pacing-status
const TIER_NAMES = { 1: 'Fable 5.2 high', 2: 'Opus 5.5 medium', 3: 'Sonnet 5.5 medium', 4: 'Haiku 5.5 medium' }

const measure = (pct: number, more: { kind: string; percentUsed: number; resetsAt?: string }[] = [], tokens = 50000) => ({
  context: { window: 1000000, tokens, percent: Math.round(tokens / 10000) },
  rateLimits: [{ kind: 'seven_day', percentUsed: pct, resetsAt: RESET }, ...more],
  changed: ['rateLimits' as const],
})
// `rate`: the tokens per point budget.mjs learned (none: the left shows in points)
const answer = (level: string, all: number, extra: Record<string, unknown> = {}) => ({
  exitCode: 0,
  stdout: JSON.stringify({ level, all, line: 20, ofBudget: Math.round(100 * all / 20),
    tokensPerPoint: typeof extra.rate === 'number' ? extra.rate : null,
    left: { points: Math.round((20 - all) * 10) / 10, tokens: typeof extra.rate === 'number' ? Math.round((20 - all) * extra.rate) : null },
    tierOf: TIER_OF, tierNames: TIER_NAMES, prices: PRICES, premium: 40,
    premiumOut: false, premiumLabel: 'Fable 5.2', premiumAt: null, logged: true, do: 'the default split', ...extra }) + '\n',
  stderr: '',
  isStdoutTruncated: false,
  isStderrTruncated: false,
})
// a turn that spent `usd` on `model`, all of it as output tokens
const turn = (model: string, usd: number, agentId?: string) => ({
  answer: '', durationMs: 1, isAborted: false, turnId: 't' + Math.random(), reason: 'answer' as const,
  ...(agentId ? { agentId } : {}),
  usage: { model, input_tokens: 0, output_tokens: (usd * 1e6) / PRICES[model as keyof typeof PRICES][1], cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
})
// what stands for the engine beneath the module in every test; the status
// lines the module set, in order
const engine = (on: any) => {
  const status: (string | undefined)[] = []
  on('session.measure', (_: unknown, e: any) => ({ changed: e.changed }))
  on('turn.complete', (_: unknown, e: any) => ({ text: e.answer }))
  on('ui.status', (_: unknown, e: any) => (status.push(e.text), { value: undefined }))
  return status
}

test('a reading runs budget.mjs from the plugin folder', async ($, on) => {
  engine(on)
  const runs: (readonly string[])[] = []
  on('process.run', (_, e) => (runs.push(e.argv), { value: answer('ahead', 10) }))

  await $.session.measure(measure(10, [{ kind: 'five_hour', percentUsed: 4, resetsAt: '2026-11-13T15:00:00.000Z' }]))

  expect(runs.length).toBe(1)
  const argv = runs[0]
  expect(argv[0]).toBe('node')
  expect(argv[1].endsWith('/skills/pacing/scripts/budget.mjs')).toBe(true)
  expect(argv.slice(2)).toEqual(['--all', '10', '--reset', RESET, '--source', 'hook', '--five', '4', '--five-reset', '2026-11-13T15:00:00.000Z'])
})

// the tier split, now only in /pacing-status's long form, each tier by its model
const split = async ($: any) => (await $.command.run({ command: 'pacing-status', args: '' } as any)).text.split('\n')[0].replace(/^Pacing: /, '').split(', ')
  .find((p: string) => /^[🟡⚪🟠🟤🟣🔴🔵🟢⚫]/u.test(p) && !p.includes('side session')) || ''

test('the status line: what is left of the budget and the usage, no tiers; the tier split in /pacing-status', async ($, on) => {
  const status = engine(on)
  on('process.run', () => ({ value: answer('ahead', 15.4) }))

  await $.session.measure(measure(15.4))
  expect(status.at(-1)).toBe('Budget: 5% · usage: Weekly 15% Fable 40%')

  await $.turn.complete(turn('claude-fable-5-2', 8))
  await $.turn.complete(turn('claude-opus-5-5', 1.5, 'a1'))
  await $.turn.complete(turn('claude-haiku-5-5', 0.5, 'a2'))
  // no new reading is due (the meter did not move): the line is redrawn all the same
  await $.session.measure(measure(15.4))
  expect(status.at(-1)).toBe('Budget: 5% · usage: Weekly 15% Fable 40%')
  expect(status.at(-1)).not.toMatch(/T\d|Tier/)
  expect(await split($)).toBe('🟡Fable 5.2 high 80% ⚪Opus 5.5 medium 15% 🟤Haiku 5.5 medium 5%')
})

test('a priced model off the ladder is Other, one with no price is left out; a long ladder takes more colours', async ($, on) => {
  const status = engine(on)
  on('process.run', () => ({ value: answer('on pace', 18, { tierOf: { 'claude-fable-5-2': 1, 'claude-sonnet-5-5': 3, 'claude-haiku-5-5': 5 }, premium: null }) }))

  await $.turn.complete(turn('claude-sonnet-5-5', 3))
  await $.turn.complete(turn('claude-haiku-5-5', 0.5))
  await $.turn.complete(turn('claude-opus-5-5', 0.5))
  await $.turn.complete({ ...turn('claude-sonnet-5-5', 1), usage: { model: 'claude-opus-4-8', input_tokens: 0, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } })
  await $.session.measure(measure(18))
  expect(status.at(-1)).toBe('Budget: 2% · usage: Weekly 18%')
  // a place budget.mjs gave no name (an older one): the model alone, by tierOf
  expect(await split($)).toBe('🟠Sonnet 5.5 medium 75% 🟣Haiku 5.5 13% ⚫Other 12%')
})

test('the shares always add up to 100, however the spend divides', async ($, on) => {
  const status = engine(on)
  on('process.run', () => ({ value: answer('ahead', 10) }))

  // 2:2:2:1 is 28.6, 28.6, 28.6, 14.3 %: three points short when rounded down
  await $.turn.complete(turn('claude-fable-5-2', 2))
  await $.turn.complete(turn('claude-opus-5-5', 2))
  await $.turn.complete(turn('claude-sonnet-5-5', 2))
  await $.turn.complete(turn('claude-haiku-5-5', 1))
  await $.session.measure(measure(10))
  const line = await split($)
  const shares = [...line.matchAll(/ (\d+)%/g)].map(m => Number(m[1]))
  expect(shares).toEqual([29, 29, 28, 14])
  expect(shares.reduce((a, b) => a + b, 0)).toBe(100)
})

test('an event with no rate limits at all is let through', async ($, on) => {
  const status = engine(on)
  let runs = 0
  on('process.run', () => (runs++, { value: answer('ahead', 10) }))

  const r = await $.session.measure({ context: { window: 1000000 }, changed: ['context'] } as any)
  expect(r.changed).toEqual(['context'])
  expect(runs).toBe(0)
  expect(status).toEqual([])
})

test('no run without a weekly window, nor again before it moves a point', async ($, on) => {
  const status = engine(on)
  let runs = 0
  on('process.run', () => (runs++, { value: answer('ahead', 10) }))

  await $.session.measure({ context: { window: 1000000 }, rateLimits: [], changed: ['context'] })
  expect(runs).toBe(0)
  expect(status).toEqual([])
  await $.session.measure(measure(10))
  await $.session.measure(measure(10.5))
  expect(runs).toBe(1)
  await $.session.measure(measure(11))
  expect(runs).toBe(2)
})

test('a level that gets worse to stop is one toast with the level words; a little over is none; the line says what is left alone', async ($, on) => {
  const status = engine(on)
  const toasts: string[] = []
  let next = answer('on pace', 18)
  on('process.run', () => ({ value: next }))
  on('ui.toast', (_, e) => (toasts.push(e.text), { value: undefined }))

  await $.session.measure(measure(18))
  expect(toasts).toEqual([])
  // just over: the pane says it, no toast
  next = answer('over', 21, { do: 'medium tasks leave the session\'s model too' })
  await $.session.measure(measure(21))
  expect(toasts).toEqual([])
  next = answer('stop', 96)
  await $.session.measure(measure(96))
  expect(toasts).toEqual(['🔴 close to budget -> the week is nearly used. Wrap up.'])
  expect(status.at(-1)).toBe('Budget: -76% · usage: Weekly 96% Fable 40%')
})

test('what is left in tokens: K, M from a million, the sign in front, 0K under a thousand', () => {
  expect(tokensText(850000)).toBe('850K')
  expect(tokensText(1234567)).toBe('1.2M')
  expect(tokensText(999400)).toBe('999K')
  expect(tokensText(-120000)).toBe('-120K')
  expect(tokensText(-2460000)).toBe('-2.5M')
  expect(tokensText(999)).toBe('0K')
  expect(tokensText(-400)).toBe('0K')
  expect(tokensText(0)).toBe('0K')
  expect(budgetText({ line: 20, all: 10, left: { points: 10, tokens: 850000 } })).toBe('Budget tokens: 850K')
  expect(budgetText({ line: 20, all: 21.5, left: { points: -1.5, tokens: -120000 } })).toBe('Budget tokens: -120K')
  expect(budgetText({ line: 20, all: 20, left: { points: 0, tokens: 0 } })).toBe('Budget tokens: 0K')
  // an estimate from this week's transcripts, before a rate is learned
  expect(budgetText({ line: 60, all: 38, rateFrom: 'estimate', left: { points: 22, tokens: 36100000 } })).toBe('Budget tokens: ~36.1M')
  expect(budgetText({ line: 60, all: 38, rateFrom: 'early', left: { points: 22, tokens: 36100000 } })).toBe('Budget tokens: 36.1M')
})

test('until a rate is learned, the points of the week; a dash only with no figure at all', () => {
  expect(budgetText({ line: 20, all: 15.4, left: { points: 4.6, tokens: null } })).toBe('Budget: 5%')
  expect(budgetText({ line: 20, all: 26, left: { points: -6, tokens: null } })).toBe('Budget: -6%')
  expect(budgetText({ line: 20, all: 20.3, left: { points: -0.3, tokens: null } })).toBe('Budget: 0%')
  // a reading without `left`: from the line and the meter
  expect(budgetText({ line: 46.7, all: 40 })).toBe('Budget: 7%')
  expect(budgetText({})).toBe('Budget: -')
  expect(budgetText(null)).toBe('Budget: -')
})

test('the status line in tokens once budget.mjs has a rate, negative past the line', async ($, on) => {
  const status = engine(on)
  let next = answer('ahead', 10, { rate: 85000 })
  on('process.run', () => ({ value: next }))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget tokens: 850K · usage: Weekly 10% Fable 40%')
  next = answer('throttle', 26, { rate: 85000 })
  await $.session.measure(measure(26))
  expect(status.at(-1)).toBe('Budget tokens: -510K · usage: Weekly 26% Fable 40%')
})

test('with a pace, what is left reads as time: 5 minutes under an hour, 10 from there, whole hours from 10, over past the line', () => {
  expect(timeText(0.74)).toBe('45m')
  expect(timeText(0.02)).toBe('0m')
  expect(timeText(0.99)).toBe('1h')
  expect(timeText(2.17)).toBe('2h 10m')
  expect(timeText(3.02)).toBe('3h')
  expect(timeText(9.99)).toBe('10h')
  expect(timeText(12.4)).toBe('12h')
  expect(timeText(30)).toBe('24h+')
  expect(timeText(-0.66)).toBe('40m')
  // 850K tokens at $8 a million are $6.80: at $3.40 an hour, two hours
  const j = { line: 20, all: 10, left: { points: 10, tokens: 850000 }, tokenUsd: 8e-6, paceUsd: 3.4 }
  expect(budgetText(j)).toBe('Budget: 2h left today')
  expect(budgetText({ ...j, rateFrom: 'estimate' })).toBe('Budget: ~2h left today')
  expect(budgetText({ ...j, left: { points: -2, tokens: -170000 } })).toBe('Budget: 25m over today')
  expect(budgetText({ ...j, left: { points: 0, tokens: -100 } })).toBe('Budget: 0m left today')
  // /pacing-status: the tokens and the pace behind it
  expect(budgetWords(j)).toBe('Budget: 2h left today (850K tokens, at $3.40 an hour)')
  // no pace yet, or an older budget.mjs: the tokens, as before
  expect(budgetText({ ...j, paceUsd: undefined })).toBe('Budget tokens: 850K')
  expect(budgetWords({ ...j, paceUsd: undefined })).toBe('Budget tokens: 850K')
  expect(budgetText({ line: 20, all: 15.4, left: { points: 4.6, tokens: null }, paceUsd: 3.4, tokenUsd: 8e-6 })).toBe('Budget: 5%')
  // a cost in the line's unit
  expect(costText(j, 1.7)).toBe('30m')
  expect(costText({ tokenUsd: 8e-6 }, 2)).toBe('250K tokens')
  expect(costText({}, 2)).toBe('')
  expect(costText(j, 0)).toBe('')
})

test('while the week\'s trend leaves room unused, the time is today\'s and reads as no limit; the room clause gives way first (0.9.89)', async () => {
  const j = { line: 20, all: 10, left: { points: 10, tokens: 850000 }, tokenUsd: 8e-6, paceUsd: 3.4, unused: 21 }
  const over = { ...j, left: { points: -2, tokens: -170000 } }
  expect(budgetText(j)).toBe('Budget: 2h today, room in the week')
  expect(budgetText({ ...j, rateFrom: 'estimate' })).toBe('Budget: ~2h today, room in the week')
  expect(budgetText(over)).toBe('Budget: 25m over today, room in the week')
  expect(budgetText(j, false)).toBe('Budget: 2h today')
  // /pacing-status: the tokens and the pace beside the time, the clause
  // after them, and no figure of what goes unused (the user's word, 0.9.64)
  expect(budgetWords(j)).toBe('Budget: 2h today (850K tokens, at $3.40 an hour), room in the week')
  expect(budgetWords(over)).toBe('Budget: 25m over today (-170K tokens, at $3.40 an hour), room in the week')
  // tokens or points: as before
  expect(budgetText({ ...j, paceUsd: undefined })).toBe('Budget tokens: 850K')
  // the status line: whole where it fits
  const line = { ...j, all: 36, premium: 40, premiumLabel: 'Fable 5.2' }
  expect(statusText(line, [], null, Date.now(), [], LINE_MAX_NARROW)).toBe('Budget: 2h today, room in the week · usage: Weekly 36% Fable 40%')
  // past the room the clause goes, "today" stays
  const long = { ...line, rateFrom: 'estimate', left: { points: -2, tokens: -170000 }, premium: 100 }
  expect(statusText(long, [], null, Date.now(), [], LINE_MAX)).toBe('Budget: ~25m over today, room in the week · usage: Weekly 36% Fable 100%')
  expect(statusText(long, [], null, Date.now(), [], LINE_MAX_NARROW)).toBe('Budget: ~25m over today · usage: Weekly 36% Fable 100%')
  // where it would cost the agents' part a word
  const two = [{ id: 'a' }, { id: 'b' }] as any
  expect(statusText(line, [], null, Date.now(), two, LINE_MAX_NARROW)).toBe('⏳ 2 Subagents running · Budget: 2h today · usage: Weekly 36% Fable 40%')
  // the desktop footer's cut (HEAD_MAX) takes the clause and keeps "today"
  const side = statusText({ ...line, rateFrom: 'estimate' }, [], 1, Date.now(), [], LINE_MAX_NARROW)
  expect(side).toBe('sub · Budget: ~2h today, room in the week · usage: Weekly 36%')
  expect(chars(side.slice(0, side.indexOf(' today') + ' today'.length))).toBeLessThanOrEqual(HEAD_MAX)
})

test('in a session: the status line in time, falling with the session\'s turns; /pacing-status adds the tokens', async ($, on) => {
  const status = engine(on)
  const toasts: string[] = []
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  // 85000 tokens a point at $10 a million; $1.70 an hour
  on('process.run', () => ({ value: answer('ahead', 10, { rate: 85000, tokenUsd: 1e-5, paceUsd: 1.7, unused: 18, reset: RESET }) }))
  await $.session.measure(measure(10))
  // the week's trend leaves 18 % unused: today's figure, no limit
  expect(status.at(-1)).toBe('Budget: 5h today, room in the week · usage: Weekly 10% Fable 40%')
  // $0.85 of the session's own: half an hour
  await $.turn.complete(turn('claude-fable-5-2', 0.85))
  expect(status.at(-1)).toBe('Budget: 4h 30m today, room in the week · usage: Weekly 10% Fable 40%')
  const r = await $.command.run({ command: 'pacing-status' } as any)
  expect(r.text).toContain('Budget: 4h 30m today (765K tokens, at $1.70 an hour), room in the week')
  // no figure of what goes unused (the user's word, 0.9.64)
  expect(r.text.split('\n')[0]).not.toMatch(/18 ?%|unused/)
  expect(r.text).not.toContain('Unused')
})

test('what goes unused at the reset is said nowhere: no toast, nothing in the pane or /pacing-status (the user\'s word, 0.9.64)', async ($, on) => {
  engine(on)
  const toasts: string[] = []
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  storeEngine(on)
  const said = () => new Promise(r => setTimeout(r, 30))
  let next = answer('ahead', 10, { unused: 9, reset: RESET })
  on('process.run', () => ({ value: next }))
  await $.session.measure(measure(10))
  next = answer('ahead', 11, { unused: 18, reset: RESET })
  await $.session.measure(measure(11))
  next = answer('ahead', 14, { unused: 31, reset: RESET })
  await $.session.measure(measure(14))
  next = answer('ahead', 2, { unused: 12, reset: '2026-11-26T12:00:00.000Z' })
  await $.session.measure(measure(2))
  await said()
  expect(toasts).toEqual([])
  const r = await $.command.run({ command: 'pacing-status' } as any)
  expect(r.text).not.toContain('goes unused')
})

test('between readings the session\'s own turns come off Budget tokens, at the reading\'s full-price token; the next reading starts over', async ($, on) => {
  const status = engine(on)
  let next = answer('ahead', 10, { rate: 85000, tokenUsd: 1e-5 })
  on('process.run', () => ({ value: next }))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget tokens: 850K · usage: Weekly 10% Fable 40%')
  // $0.50 at $10 a million: 50K
  await $.turn.complete(turn('claude-fable-5-2', 0.5))
  expect(status.at(-1)).toBe('Budget tokens: 800K · usage: Weekly 10% Fable 40%')
  await $.turn.complete(turn('claude-fable-5-2', 0.25))
  expect(status.at(-1)).toBe('Budget tokens: 775K · usage: Weekly 10% Fable 40%')
  // the meter moved: budget.mjs's figure, which counts those turns, from here
  next = answer('ahead', 11, { rate: 85000, tokenUsd: 1e-5 })
  await $.session.measure(measure(11))
  expect(status.at(-1)).toBe('Budget tokens: 765K · usage: Weekly 11% Fable 40%')
  expect(liveLeft({ left: { points: 1, tokens: 100000 }, tokenUsd: 1e-5 }, 0.2)).toEqual({ left: { points: 1, tokens: 80000 }, tokenUsd: 1e-5 })
  // no full-price token (an older budget.mjs), no figure, nothing spent: as it stands
  const j = { left: { points: 1, tokens: 100000 } }
  expect(liveLeft(j, 0.2)).toBe(j)
  expect(liveLeft({ left: { points: 1, tokens: null }, tokenUsd: 1e-5 }, 0.2).left.tokens).toBe(null)
  expect(liveLeft(null, 0.2)).toBe(null)
})

test('every minute the status line takes the newest shared reading another session wrote; an older one changes nothing', async ($, on) => {
  const status = engine(on)
  const clock = mock.clock(on, { now: T0 })
  let shared = ''
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => ({ value: /[\\/]\.claude[\\/]pacing[\\/]line\.json$/.test(String(e.path)) ? shared : '{}' }))
  on('process.run', () => ({ value: answer('ahead', 10, { rate: 85000, t: '2026-11-13T10:00:00.000Z' }) }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget tokens: 850K · usage: Weekly 10% Fable 40%')
  // another session's reading, newer: taken at the next minute
  shared = JSON.stringify({ t: '2026-11-13T10:05:00.000Z', all: 12, line: 20, ofBudget: 60, usdPerPoint: 1, rateFrom: 'week', left: { points: 8, tokens: 680000 }, premium: 41, premiumAt: null, premiumOut: false })
  await clock.advance(SHARED_EVERY + 1000)
  expect(status.at(-1)).toBe('Budget tokens: 680K · usage: Weekly 12% Fable 41%')
  // an older one, or one without the per-model figure, leaves what is held
  const n = status.length
  shared = JSON.stringify({ t: '2026-11-13T09:00:00.000Z', all: 30, line: 20, left: { points: -10, tokens: -850000 }, premium: 50 })
  await clock.advance(SHARED_EVERY)
  expect(status.length).toBe(n)
  expect(sharedOf(JSON.stringify({ t: '2026-11-13T11:00:00.000Z', all: 13, line: 20, premium: null, premiumAt: null, level: 'over' }))).toEqual({ t: '2026-11-13T11:00:00.000Z', all: 13, line: 20 })
  expect(sharedOf('not json')).toBe(null)
  expect(sharedOf('{"all": 1, "line": 2}')).toBe(null)
})

test('--spent-usd: every dollar of the session and its agents since the last reading that ran; a failed run keeps them for the next', async ($, on) => {
  engine(on)
  const runs: string[][] = []
  let fail = false
  on('process.run', (_, e) => (runs.push([...e.argv]), { value: fail ? { ...answer('ahead', 10), exitCode: 1, stdout: 'bad input' } : answer('ahead', 10) }))
  const usdOf = (argv: string[]) => (argv.includes('--spent-usd') ? argv[argv.indexOf('--spent-usd') + 1] : null)

  // a turn before the first reading: no prices yet, so no flag; it goes with the next
  await $.turn.complete(turn('claude-fable-5-2', 0.5))
  await $.session.measure(measure(10))
  expect(usdOf(runs[0])).toBe(null)
  // $1 of Fable output, $1 of Opus output (a subagent's)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.turn.complete(turn('claude-opus-5-5', 1, 'a1'))
  await $.session.measure(measure(11))
  expect(usdOf(runs[1])).toBe('2.5')
  // the raw count is gone
  expect(runs[1]).not.toContain('--spent')
  // a run that failed: its dollars go with the next one
  await $.turn.complete(turn('claude-fable-5-2', 0.4))
  fail = true
  await $.session.measure(measure(12))
  expect(usdOf(runs[2])).toBe('0.4')
  fail = false
  await $.turn.complete(turn('claude-fable-5-2', 0.4))
  await $.session.measure(measure(13))
  expect(usdOf(runs[3])).toBe('0.8')
  // and nothing twice
  await $.session.measure(measure(14))
  expect(usdOf(runs[4])).toBe(null)
})

test('--spent-usd prices cache reads at their own price; a model with no price counts at the session model\'s', async ($, on) => {
  engine(on)
  const runs: string[][] = []
  on('process.run', (_, e) => (runs.push([...e.argv]), { value: answer('ahead', 10) }))
  const usdOf = (argv: string[]) => (argv.includes('--spent-usd') ? argv[argv.indexOf('--spent-usd') + 1] : null)
  await $.session.measure(measure(10))
  // a long session's turn on Opus 5.5: 400K cache read, 5K input, 2K output
  // is 407K tokens, but $0.08 + $0.02 + $0.04 = $0.14
  await $.turn.complete({ ...turn('claude-opus-5-5', 0), usage: { model: 'claude-opus-5-5', input_tokens: 5000, output_tokens: 2000, cache_read_input_tokens: 400000, cache_creation_input_tokens: 0 } })
  await $.session.measure(measure(11))
  expect(usdOf(runs[1])).toBe('0.14')
  // a subagent on a model the prices do not know: at Opus 5.5's, the session's
  await $.turn.complete({ ...turn('claude-opus-5-5', 0, 'a1'), usage: { model: 'claude-opus-4-8', input_tokens: 0, output_tokens: 1000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } })
  await $.session.measure(measure(12))
  expect(usdOf(runs[2])).toBe('0.02')
})

test('spentUsd: each model at its prices, input, output, cache read and cache write', () => {
  const tokens = { 'claude-opus-5-5': { in: 5000, out: 2000, read: 400000, write: 10000 } }
  const agents = { 'claude-haiku-5-5-20261101': { in: 1e6, out: 1e6, read: 1e6, write: 1e6 } }
  // 0.02 + 0.04 + 0.08 + 0.05, and Haiku 5.5's 0.1 + 0.5 + 0.01 + 0.125
  const cents = (usd: number) => Math.round(usd * 1e6) / 1e6
  expect(cents(spentUsd(tokens, agents, PRICES, 'claude-opus-5-5'))).toBe(0.925)
  // an unknown model at the session's prices; with no session priced, left out
  const odd = { 'claude-mystery-1': { in: 0, out: 1000, read: 0, write: 0 } }
  expect(cents(spentUsd(odd, {}, PRICES, 'claude-fable-5-2'))).toBe(0.04)
  expect(spentUsd(odd, {}, PRICES, null)).toBe(0)
  expect(spentUsd(odd, {}, PRICES, 'claude-mystery-1')).toBe(0)
  // no prices yet (no reading): nothing
  expect(spentUsd(tokens, {}, undefined as any, 'claude-opus-5-5')).toBe(0)
})

test('the width with the longer budget text: the budget and the usage whole, the agents\' count in what is left', () => {
  const now = Date.parse('2026-11-16T12:00:00.000Z')
  const wide = { all: 100, line: 46.7, level: 'throttle', premium: 100, premiumLabel: 'Fable 5.2', premiumAt: null, left: { points: -53.3, tokens: -12345678 } }
  const two = [
    { id: 'i', type: 'pacing:implementer', model: 'claude-opus-5-5', startedAt: now - 120000, step: 'editing' },
    { id: 'r', type: 'pacing:reader', model: 'claude-haiku-5-5', startedAt: now - 180000, step: 'searching' },
  ]
  for (const list of [two.slice(0, 1), two]) {
    for (const self of [null, 'Other']) {
      const s = statusText(wide as any, [], self as any, now, list as any)
      expect(chars(s)).toBeLessThanOrEqual(LINE_MAX)
      expect(s).toContain(' · Budget tokens: -12.3M')
    }
  }
  expect(statusText(wide as any, [], null, now, two as any)).toBe('⏳ 2 Subagents · Budget tokens: -12.3M · usage: Weekly 100% Fable 100%')
  expect(statusText(wide as any, [], null, now, two.slice(0, 1) as any)).toBe('⏳ 1 Subagent · Budget tokens: -12.3M · usage: Weekly 100% Fable 100%')
})

test('a failed run changes nothing and never throws into the session', async ($, on) => {
  const status = engine(on)
  on('process.run', () => ({ value: { ...answer('ahead', 10), exitCode: 1, stdout: 'usage: ...' } }))

  const r = await $.session.measure(measure(10))
  expect(r.changed).toEqual(['rateLimits'])
  expect(status).toEqual([])
})

// ---- the per-model meter in the status line ----

test('a carried per-model figure is current for half an hour; when that meter set the level, the head is the weekly share alone', async ($, on) => {
  const status = engine(on)
  const toasts: string[] = []
  const NOW = Date.parse('2026-11-13T10:00:00.000Z')
  mock.clock(on, { now: NOW })
  // read 20 min ago: still shown as it is
  let next = answer('ahead', 10, { premium: 18, premiumAt: '2026-11-13T09:40:00.000Z', premiumLevel: 'on pace', levelBy: 'all', premiumOfBudget: 90 })
  on('process.run', () => ({ value: next }))
  on('ui.toast', (_, e) => (toasts.push(e.text), { value: undefined }))

  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 18%')
  next = answer('throttle', 11, { premium: 30, premiumAt: null, premiumLevel: 'throttle', levelBy: 'premium', premiumOfBudget: 150, do: 'most work leaves the session\'s model' })
  await $.session.measure(measure(11))
  // no "Fable over 150%": the per-model meter shows as its usage only
  expect(status.at(-1)).toBe('Budget: 9% · usage: Weekly 11% Fable 30%')
  // (the band by the points of the meter that set the level: Fable's 10 over, over budget, 0.9.91)
  expect(toasts).toEqual(['⚠️ within budget -> over budget (Fable\'s meter). Most work goes to Opus 5.5 medium subagents.'])
})

test('the per-model meter\'s model held back at an unchanged level is no toast: the pane says it', async ($, on) => {
  engine(on)
  const toasts: string[] = []
  let next = answer('ahead', 10)
  on('process.run', () => ({ value: next }))
  on('ui.toast', (_, e) => (toasts.push(e.text), { value: undefined }))

  await $.session.measure(measure(10))
  next = answer('ahead', 11, { premium: 30, premiumHeld: true, premiumLevel: 'throttle', premiumOfBudget: 150, do: 'Fable 5.2\'s meter is at throttle: this session belongs on Opus 5.5 high now, and Fable 5.2 is kept for judgment work; a toast tells the user. the session\'s model does nearly everything' })
  await $.session.measure(measure(11))
  next = answer('ahead', 12, { premium: 100, premiumOut: true, premiumLevel: 'stop', premiumOfBudget: 500, do: 'Fable 5.2 is out until the reset' })
  await $.session.measure(measure(12))
  expect(toasts).toEqual([])
})

test('a level toast is due only when the level gets worse to far over or stop, and not where the Switch row says it', () => {
  const was = { level: 'on pace' }
  const prem = { premiumModelId: 'claude-fable-5-2', premiumLabel: 'Fable 5.2', line: 70 }
  expect(levelToastDue(was, { level: 'over' })).toBe(false)
  expect(levelToastDue(was, { level: 'throttle' })).toBe(true)
  expect(levelToastDue(was, { level: 'stop' })).toBe(true)
  expect(levelToastDue({ level: 'stop' }, { level: 'throttle' })).toBe(false)
  expect(levelToastDue({ level: 'throttle' }, { level: 'throttle', premiumHeld: true })).toBe(false)
  // a reading taken at a load is no level the user was told of
  expect(levelToastDue({ level: 'on pace', fromLoad: true }, { level: 'stop' })).toBe(false)
  // on the model that is out, or held 20 points or more over its line: the Switch row
  expect(levelToastDue(was, { ...prem, level: 'throttle', premiumOut: true, premium: 100 }, 'claude-fable-5-2')).toBe(false)
  expect(levelToastDue(was, { ...prem, level: 'throttle', premiumHeld: true, premium: 90 }, 'claude-fable-5-2')).toBe(false)
  // held only 10 over: no row, so the toast
  expect(levelToastDue(was, { ...prem, level: 'throttle', premiumHeld: true, premium: 80 }, 'claude-fable-5-2')).toBe(true)
  // a session on another model: the toast
  expect(levelToastDue(was, { ...prem, level: 'throttle', premiumOut: true, premium: 100 }, 'claude-opus-5-5')).toBe(true)
  // the week nearly used: said on the held model too, and it leads (0.9.58)
  const stop = { ...prem, level: 'stop', premiumHeld: true, premium: 95, recommend: { label: 'Opus 5.5', effort: 'high' } }
  expect(levelToastDue(was, stop, 'claude-fable-5-2')).toBe(true)
  expect(levelToastDue(was, { ...stop, premiumHeld: false, premiumOut: true, premium: 100 }, 'claude-fable-5-2')).toBe(true)
  expect(levelStepText(stop)).toBe('Wrap up.')
  // one piece of advice in two hours (0.9.60): short of stop, MODEL_SAY_GAP
  // since the last advice toast (`saidAt`, by `now`)
  const said = Date.parse('2026-11-15T10:00:00.000Z')
  expect(levelToastDue(was, { level: 'throttle' }, null, said + MODEL_SAY_GAP - 1, said)).toBe(false)
  expect(levelToastDue(was, { level: 'throttle' }, null, said + MODEL_SAY_GAP, said)).toBe(true)
  expect(levelToastDue(was, { level: 'stop' }, null, said + 1, said)).toBe(true)
  expect(levelToastDue(was, stop, 'claude-fable-5-2', said, said)).toBe(true)
  // nothing said yet
  expect(levelToastDue(was, { level: 'throttle' }, null, said)).toBe(true)
  // without `now`: as before, whenever the last was said
  expect(levelToastDue(was, { level: 'throttle' }, null, null, said)).toBe(true)
  expect(levelToastDue(was, { level: 'throttle' }, null, undefined, said)).toBe(true)
  // the gap comes after the rules before it: no rise is no toast after the gap too
  expect(levelToastDue({ level: 'throttle' }, { level: 'throttle' }, null, said + MODEL_SAY_GAP, said)).toBe(false)
})

// ---- the warning after a pause ----

const T0 = Date.parse('2026-11-15T10:00:00.000Z')
// the engine beneath, for a prompt: what entered, and the order things happened in
const prompts = (on: any, order: string[]) => {
  const entered: string[] = []
  on('prompt.submit', (_: unknown, e: any) => (order.push('turn'), entered.push(e.text), { text: e.text }))
  on('ui.toast', (_: unknown, e: any) => (order.push('toast: ' + e.text), { value: undefined }))
  return entered
}
const big = (on: any) => on('process.run', (_: unknown, e: any) => ({ value: e.argv[2] === 'last' ? { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } : answer('ahead', 10) }))

test('after an hour idle a large session gets no toast at the prompt (0.9.81: the notice went), and the prompt goes on unchanged', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const order: string[] = []
  const entered = prompts(on, order)

  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.session.measure(measure(10, [], 420000))
  await clock.advance(85 * 60000)
  const r = await $.prompt.submit({ text: 'go on with the tests', asUser: true })
  expect(r.text).toBe('go on with the tests')
  expect(entered).toEqual(['go on with the tests'])
  expect(order).toEqual(['turn'])
  // nor at a later pause, 250 000 tokens on
  await $.session.measure(measure(10, [], 670000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(62 * 60000)
  await $.prompt.submit({ text: 'later', asUser: true })
  expect(order.filter(o => o.startsWith('toast'))).toEqual([])
})

test('no warning under an hour, under 300 000 tokens, or before any turn', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const order: string[] = []
  prompts(on, order)

  // no turn yet: nothing to measure the pause from
  await $.session.measure(measure(10, [], 420000))
  await clock.advance(3 * 3600000)
  await $.prompt.submit({ text: 'a', asUser: true })
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(59 * 60000)
  await $.prompt.submit({ text: 'b', asUser: true })
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.session.measure(measure(10, [], 299999))
  await clock.advance(2 * 3600000)
  await $.prompt.submit({ text: 'c', asUser: true })
  expect(order).toEqual(['turn', 'turn', 'turn'])
})

test('a pause with a subagent\'s turn in it, a slash command and a prompt after it: no toast', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const order: string[] = []
  prompts(on, order)

  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.session.measure(measure(10, [], 600000))
  await clock.advance(50 * 60000)
  await $.turn.complete(turn('claude-opus-5-5', 1, 'a1'))
  await clock.advance(20 * 60000)
  await $.prompt.submit({ text: '/compact' , asUser: true })
  expect(order).toEqual(['turn'])
  await $.prompt.submit({ text: 'go on', asUser: true })
  expect(order.filter(o => o.startsWith('toast'))).toEqual([])
})

test('a failing toast never stops the prompt', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const entered: string[] = []
  on('prompt.submit', (_: unknown, e: any) => (entered.push(e.text), { text: e.text }))
  on('ui.toast', () => { throw new Error('no toasts here') })

  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.session.measure(measure(10, [], 420000))
  await clock.advance(2 * 3600000)
  const r = await $.prompt.submit({ text: 'still goes', asUser: true })
  expect(r.text).toBe('still goes')
  expect(entered).toEqual(['still goes'])
})

// the kit raises a test's prompt with no origin, so the prompts nobody typed
// are checked here, on the module's own filter
test('prompts nobody typed are not warned: notifications, schedules, peers, a plugin\'s own', () => {
  for (const kind of ['task-notification', 'scheduled-trigger', 'auto-continuation', 'peer', 'coordinator', 'plugin']) expect(unattended({ kind })).toBe(true)
  for (const o of [undefined, { kind: 'composer' }, { kind: 'bridge' }, { kind: 'sdk' }, { kind: 'plugin', asUser: true }]) expect(unattended(o)).toBe(false)
})

// ---- a session another session started ----

test('a side session leads with sub, and shows the weekly meter only', async ($, on) => {
  const status = engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { spawned: true }) }))

  await $.turn.complete(turn('claude-opus-5-5', 9))
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'a1'))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('sub · Budget: 10% · usage: Weekly 10%')
})

test('a side session shows no per-model meter, even when it set the level; a model off the ladder is Other', async ($, on) => {
  const status = engine(on)
  let next = answer('over', 11, { premium: 22, levelBy: 'premium', premiumOfBudget: 110, spawned: true })
  on('process.run', () => ({ value: next }))

  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.session.measure(measure(11))
  // no per-model meter in a side session: the weekly share alone, without the
  // level's word, since that meter set the level
  expect(status.at(-1)).toBe('sub · Budget: 9% · usage: Weekly 11%')
  next = answer('ahead', 12, { spawned: true })
  await $.turn.complete({ ...turn('claude-fable-5-2', 1), usage: { model: 'claude-opus-4-8', input_tokens: 0, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } })
  await $.session.measure(measure(12))
  expect(status.at(-1)).toBe('sub · Budget: 8% · usage: Weekly 12%')
})

test('a session of its own, or one whose start is not known, keeps the plain line', async ($, on) => {
  // CLAUDE_CODE_CHILD_SESSION is set for every command the engine runs, in
  // every session: it must not make a side session of this one
  mock.env(on, { CLAUDE_CODE_CHILD_SESSION: '1' })
  const status = engine(on)
  let next = answer('ahead', 10, { spawned: false })
  on('process.run', () => ({ value: next }))

  await $.turn.complete(turn('claude-opus-5-5', 1))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
  next = answer('ahead', 11, { spawned: null })
  await $.session.measure(measure(11))
  expect(status.at(-1)).toBe('Budget: 9% · usage: Weekly 11% Fable 40%')
  // an older budget.mjs says nothing of it
  next = answer('ahead', 12)
  await $.session.measure(measure(12))
  expect(status.at(-1)).toBe('Budget: 8% · usage: Weekly 12% Fable 40%')
})

test('a side session before its first turn ends takes the model it is set to', async ($, on) => {
  // the case reported: after a reload the session.measure calls of a turn
  // came before its end, and the line went out without Sub Agent
  const status = engine(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('process.run', () => ({ value: answer('ahead', 10, { spawned: true }) }))

  await $.turn.complete(turn('claude-haiku-5-5', 1, 'a1'))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('sub · Budget: 10% · usage: Weekly 10%')
})

test('a side session whose model is not known yet is marked sub at once, and shows no per-model meter', async ($, on) => {
  const status = engine(on)
  on('session.model', () => ({ value: 'opus' }))
  on('process.run', () => ({ value: answer('ahead', 10, { spawned: true }) }))

  await $.turn.complete(turn('claude-opus-5-5', 1, 'a1'))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('sub · Budget: 10% · usage: Weekly 10%')
})

test('the line is redrawn when the main thread\'s turn ends', async ($, on) => {
  const status = engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { spawned: true }) }))

  await $.session.measure(measure(10))
  const before = status.length
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(status.length).toBe(before + 1)
  expect(status.at(-1)).toBe('sub · Budget: 10% · usage: Weekly 10%')
  // a subagent's turn waits for the next measure
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'a1'))
  expect(status.length).toBe(before + 1)
})

// ---- a carried per-model figure is not a current one ----

// the case reported: Fable read at 71 %, then unread for 15 hours while all
// models went from 45 to 49 %; the real meter stood at 90 %
const STALE = { premium: 71, premiumAt: '2026-11-15T01:00:00.000Z', premiumEstimate: 90, premiumLevel: 'throttle', premiumHeld: true, premiumOfBudget: 152,
  needFull: 'the Fable 5.2 figure is 15 h old', do: 'Fable 5.2\'s meter is at throttle: this session belongs on Opus 5.5 high now, and Fable 5.2 is kept for judgment work; a toast tells the user. Medium tasks go to subagents too.' }
const AT_16 = Date.parse('2026-11-15T16:00:00.000Z')

test('a 15-hour-old carried figure: the line shows it plainly; /pacing-status gives its age and the estimate', async ($, on) => {
  const status = engine(on)
  const clock = mock.clock(on, { now: AT_16 })
  let next = answer('over', 49, STALE)
  on('process.run', () => ({ value: next }))
  const full = async () => (await $.command.run({ command: 'pacing-status', args: '' } as any)).text.split('\n')[0]

  await $.session.measure(measure(49))
  expect(status.at(-1)).toBe('Budget: -29% · usage: Weekly 49% Fable 71%')
  expect(status.at(-1)).not.toMatch(/old|est|\(/)
  expect(await full()).toContain('71% Fable 15h ago, est. 90%')
  await clock.advance(20 * 60000)
  await $.session.measure(measure(49))
  expect(status.at(-1)).toBe('Budget: -29% · usage: Weekly 49% Fable 71%')
  // no estimate to give: the age alone, in /pacing-status; under an hour in minutes, past two days in days
  next = answer('over', 50, { ...STALE, premiumEstimate: null, premiumAt: '2026-11-15T15:35:00.000Z' })
  await $.session.measure(measure(50))
  expect(status.at(-1)).toBe('Budget: -30% · usage: Weekly 50% Fable 71%')
  expect(await full()).toContain('71% Fable 45m ago)')
  next = answer('over', 51, { ...STALE, premiumEstimate: 71, premiumAt: '2026-11-12T16:20:00.000Z' })
  await $.session.measure(measure(51))
  expect(await full()).toContain('71% Fable 3d ago)')
})

test('a full reading is asked for beside the next prompt: once per stale figure, again after an hour, never in the prompt\'s own text', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: AT_16 })
  let next = answer('over', 49, STALE)
  on('process.run', () => ({ value: next }))
  const entered: { text: string; context?: readonly string[] }[] = []
  on('prompt.submit', (_: unknown, e: any) => (entered.push({ text: e.text, context: e.context }), { text: e.text, context: e.context }))

  // before any reading there is nothing to ask
  await $.prompt.submit({ text: 'first', asUser: true })
  expect(entered.at(-1)).toEqual({ text: 'first', context: undefined })
  await $.session.measure(measure(49))
  const r = await $.prompt.submit({ text: 'go on with the tests', asUser: true })
  expect(r.text).toBe('go on with the tests')
  expect(entered.at(-1)!.text).toBe('go on with the tests')
  expect(entered.at(-1)!.context).toEqual([
    'Pacing (automatic note, not from the user): the Fable 5.2 figure is 15 h old; it read 71 % then and is about 90 % by estimate. The automatic readings cannot read that meter. Before the next piece of work, take a full reading: run the `pacing` skill with `usage now`, and follow its do: line.',
  ])
  // not again for the same figure
  await $.prompt.submit({ text: 'and the docs', asUser: true })
  expect(entered.at(-1)!.context).toBeUndefined()
  // a slash command is never given it, and does not use it up
  await clock.advance(61 * 60000)
  await $.prompt.submit({ text: '/compact', asUser: true })
  expect(entered.at(-1)!.context).toBeUndefined()
  // nothing came of it in an hour: once more
  await $.prompt.submit({ text: 'next', asUser: true })
  expect(entered.at(-1)!.context?.length).toBe(1)
  // a full reading arrived: the automatic one carries a new figure and asks nothing
  next = answer('over', 50, { premium: 90, premiumAt: '2026-11-15T17:05:00.000Z', premiumHeld: true, needFull: null })
  await $.session.measure(measure(50))
  await $.prompt.submit({ text: 'after the reading', asUser: true })
  expect(entered.at(-1)!.context).toBeUndefined()
  // and when that one goes stale in its turn, it is asked for anew
  next = answer('over', 53, { premium: 90, premiumAt: '2026-11-15T17:05:00.000Z', premiumHeld: true, needFull: 'the Fable 5.2 figure is 3 h old' })
  await $.session.measure(measure(53))
  await $.prompt.submit({ text: 'later', asUser: true })
  expect(entered.at(-1)!.context?.[0]).toContain('the Fable 5.2 figure is 3 h old; it read 90 % then.')
})

test('the note is one block beside the prompt, marked as automatic', async ($, on) => {
  engine(on)
  mock.clock(on, { now: AT_16 })
  on('process.run', () => ({ value: answer('over', 49, STALE) }))
  let got: readonly string[] | undefined
  on('prompt.submit', (_: unknown, e: any) => (got = e.context, { text: e.text, context: e.context }))
  await $.session.measure(measure(49))
  await $.prompt.submit({ text: 'go', asUser: true })
  expect(got?.length).toBe(1)
  expect(got?.[0].startsWith('Pacing (automatic note, not from the user): ')).toBe(true)
})

// ---- one model on two tiers ----

// Fable held: Opus 5.5 high (the fallback) on top, Opus 5.5 medium at tier 2,
// as budget.mjs maps them for the ladder in force
const HELD_MAP = { tierOf: { 'claude-opus-5-5': 1, 'claude-sonnet-5-5': 3, 'claude-fable-5-2': 1, 'claude-haiku-5-5': 4 },
  tierNames: { 1: 'Opus 5.5 high', 2: 'Opus 5.5 medium', 3: 'Sonnet 5.5 medium', 4: 'Haiku 5.5 medium' },
  agentTierOf: { 'claude-opus-5-5': 2, 'claude-sonnet-5-5': 3, 'claude-fable-5-2': 1, 'claude-haiku-5-5': 4 } }

test('the session on the fallback is tier 1; its subagents on the same model are tier 2', async ($, on) => {
  const status = engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { ...HELD_MAP, spawned: true }) }))

  await $.turn.complete(turn('claude-opus-5-5', 6))
  await $.turn.complete(turn('claude-opus-5-5', 3, 'a1'))
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'a2'))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('sub · Budget: 10% · usage: Weekly 10%')
  expect(await split($)).toBe('🟡Opus 5.5 high 60% ⚪Opus 5.5 medium 30% 🟤Haiku 5.5 medium 10%')
})

test('an older budget.mjs without agentTierOf: every turn counts by tierOf, as before', async ($, on) => {
  const status = engine(on)
  on('process.run', () => ({ value: answer('ahead', 10) }))

  await $.turn.complete(turn('claude-fable-5-2', 8))
  await $.turn.complete(turn('claude-opus-5-5', 2, 'a1'))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
  expect(await split($)).toBe('🟡Fable 5.2 high 80% ⚪Opus 5.5 medium 20%')
})

// ---- the line fits the footer the desktop app gives it ----

// The app draws the line in the composer's footer, beside the model and mode
// pickers, and cuts the rest with an ellipsis: about 32 characters while a
// turn runs (the case reported: `🟤Tier 1 Sub Agent - 158% of Fable ...`).
// So the line leads with what matters, and that lead fits the narrow case.
const chars = (s: string) => [...s].length
const head = (s: string) => { const p = s.split(' · '); return p.slice(0, /sub$/.test(p[0]) ? 2 : 1).join(' · ') }
const LONG_MIX = [1, 2, 3, 4, 5, 6, 7, 8].map(tier => ({ tier, share: 12 })).concat([{ tier: 'Other' as any, share: 4 }])
const BASE = { all: 100, line: 46.7, ofBudget: 214, left: { points: -53.3, tokens: -4530500 }, premium: 100, premiumLabel: 'Fable 5.2', premiumAt: null as string | null }
const WORST = [
  // a side session off the ladder, the per-model meter held, three digits
  { j: { ...BASE, level: 'throttle', premiumHeld: true, premiumOfBudget: 999 }, self: 'Other' },
  // the per-model meter out
  { j: { ...BASE, level: 'over', premiumOut: true, premiumOfBudget: 214 }, self: 8 },
  // the per-model meter set the level
  { j: { ...BASE, level: 'throttle', levelBy: 'premium', premiumOfBudget: 999 }, self: 'Other' },
  // stop, which says wrap up
  { j: { ...BASE, level: 'stop', ofBudget: 999, left: { points: -99.9, tokens: -12345678 } }, self: 'Other' },
  // on pace, the longest level word
  { j: { ...BASE, level: 'on pace', ofBudget: 999, left: { points: -99.9, tokens: -12345678 } }, self: 'Other' },
]

test('the lead, a side session\'s tier and the level with its budget share, fits the narrowest footer', async () => {
  const now = Date.parse('2026-11-16T12:00:00.000Z')
  for (const { j, self } of WORST) {
    const s = statusText({ ...j, premiumAt: '2026-11-13T12:00:00.000Z', premiumEstimate: 140 }, LONG_MIX, self, now)
    expect(chars(head(s))).toBeLessThanOrEqual(HEAD_MAX)
  }
  // the case reported, now: the lead within the narrow room, the split after it
  const reported = statusText({ ...BASE, all: 50, premium: 90, level: 'over', ofBudget: 107, left: { points: -3.3, tokens: -280000 }, premiumHeld: true, premiumOfBudget: 158 }, [{ tier: 1, share: 100 }], 1, now)
  // a side session shows no per-model meter
  expect(reported).toBe('sub · Budget tokens: -280K · usage: Weekly 50%')
  expect(chars(head(reported))).toBeLessThanOrEqual(HEAD_MAX)
  // a realistic main session's whole line is shorter than the old form's
  const realistic = statusText({ ...BASE, all: 48, premium: 71, ofBudget: 103, left: { points: -1.3, tokens: -110000 }, level: 'over' }, [{ tier: 1, share: 45 }, { tier: 2, share: 55 }], null, now)
  expect(realistic).toBe('Budget tokens: -110K · usage: Weekly 48% Fable 71%')
  expect(chars(realistic)).toBeLessThan(chars(fullText({ ...BASE, all: 48, premium: 71, ofBudget: 103, left: { points: -1.3, tokens: -110000 }, level: 'over' }, [{ tier: 1, share: 45 }, { tier: 2, share: 55 }], null, now)))
})

test('the order: sub, the budget share, then the usage; no tiers; a cut takes the tail', async () => {
  const now = Date.parse('2026-11-16T12:00:00.000Z')
  const s = statusText({ ...BASE, level: 'throttle', premiumHeld: true, premiumOfBudget: 158, premiumAt: '2026-11-16T09:00:00.000Z', premiumEstimate: 104 },
    [{ tier: 1, share: 60 }, { tier: 2, share: 40 }], null, now)
  const parts = s.split(' · ')
  // the weekly level and share; the per-model meter only as its usage, last
  expect(parts[0]).toBe('Budget tokens: -4.5M')
  expect(parts.join(' · ')).not.toContain('held')
  expect(parts[1]).toBe('usage: Weekly 100% Fable 100%')
  expect(parts.length).toBe(2)
  // a side session: sub first, then the weekly share, no per-model meter
  const side = statusText({ ...BASE, level: 'throttle', premiumHeld: true, premiumOfBudget: 158, premiumAt: '2026-11-16T09:00:00.000Z', premiumEstimate: 104 },
    [{ tier: 1, share: 60 }, { tier: 2, share: 40 }], 2, now).split(' · ')
  expect(side).toEqual(['sub', 'Budget tokens: -4.5M', 'usage: Weekly 100%'])
  // no newline: a footer shows one line
  for (const { j, self } of WORST) expect(statusText(j, LONG_MIX, self, now)).not.toContain('\n')
})

test('/pacing-status shows the whole line in the long form, what to do now and, under them, the usage bars of budget.mjs last', async ($, on) => {
  engine(on)
  let last: any = stdout('', 1).value
  on('process.run', (_: unknown, e: any) => ({ value: e.argv[2] === 'last' ? last : answer('over', 21, { premium: 90, premiumHeld: true, premiumOfBudget: 158, spawned: true, do: 'Fable 5.2 held: Opus 5.5 high' }) }))
  const none = await $.command.run({ command: 'pacing-status', args: '' } as any)
  expect(none.text).toBe('Pacing: no automatic reading yet in this session. /pacing usage takes one now.')

  await $.turn.complete(turn('claude-opus-5-5', 1))
  await $.session.measure(measure(21))
  const r = await $.command.run({ command: 'pacing-status', args: '' } as any)
  // a side session's long form shows no per-model meter either
  const line = 'Pacing: ⚪side session on Opus 5.5 medium - Budget: -1%, ⚪Opus 5.5 medium 100%, (21% Weekly)\nNow: Fable 5.2 held: Opus 5.5 high'
  expect(r.text).toBe(line)
  // with a report: the bars and the sheet under it, in a code block
  last = stdout(REPORT.join('\n') + '\n').value
  const both = await $.command.run({ command: 'pacing-status', args: '' } as any)
  expect(both.text).toBe(line + '\n\n' + ['```', ...REPORT.slice(0, 12), '```'].join('\n'))
  expect(both.isTextDisplayOnly).toBe(true)
  // what to do now is said once, by the line above the bars
  const over = REPORT.map(l => (l.startsWith('Weekly used') ? 'Weekly used 44 %, delta 3 -> over' : l.startsWith('do: ') ? 'do: medium tasks leave the session\'s model too' : l))
  last = stdout(over.join('\n') + '\n').value
  expect((await $.command.run({ command: 'pacing-status', args: '' } as any)).text.split('Now: ').length).toBe(2)
  // /pacing-usage, its other name, shows the same
  expect((await $.command.run({ command: 'pacing-usage', args: '' } as any)).text).toBe((await $.command.run({ command: 'pacing-status', args: '' } as any)).text)
  // a last reading too old to show, and none to be taken: the line, and why there are no bars
  last = stdout('measure: the last reading is 45 min old\n').value
  expect((await $.command.run({ command: 'pacing-status', args: '' } as any)).text).toBe(line + '\n\nNo usage bars: the last reading is 45 min old. `/pacing usage now` takes a new reading.')
})

test('/pacing-status names models, not tier numbers: from an older budget.mjs the model alone; a side session off the ladder by its own model', () => {
  const now = Date.parse('2026-11-16T12:00:00.000Z')
  const j = { ...BASE, level: 'ahead', tierOf: { 'claude-opus-5-5': 2 } }
  expect(fullText(j, [{ tier: 2, share: 70 }, { tier: 7, share: 20 }, { tier: 'Other' as any, share: 10 }], null, now)).toContain('⚪Opus 5.5 70% 🔵Tier 7 20% ⚫Other 10%')
  expect(fullText(j, [], 'Other', now, 'claude-haiku-5-5').startsWith('⚫side session on Haiku 5.5 - Budget tokens: ')).toBe(true)
  expect(fullText({ ...j, tierNames: { 2: 'Opus 5.5 medium' } }, [{ tier: 2, share: 100 }], 2, now).startsWith('⚪side session on Opus 5.5 medium - ')).toBe(true)
})

// ---- the offer to compact ----

const BAND = {
  plugin: 'pacing', component: 'AbovePrompt', requestId: 'pacing', surface: 'desktop',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const
// the engine beneath for the offers: what compacted and with which
// instructions, the toasts, the order of it all, and
// the config file the module reads (never the real one)
const offers = (on: any, opts: { config?: string; compacted?: { tokensBefore?: number; tokensAfter?: number } } = {}) => {
  const seen = { compacts: [] as string[], toasts: [] as string[], order: [] as string[], entered: [] as string[] }
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  // the path as the engine hands it on (it may resolve it); no config: '{}'
  on('fs.read', (_: unknown, e: any) => ({ value: opts.config !== undefined && /[\\/]\.claude[\\/]pacing[\\/]config\.json$/.test(String(e.path)) ? opts.config : '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), seen.order.push('toast'), { value: undefined }))
  on('session.compact', (_: unknown, e: any) => (seen.compacts.push(e.instructions), seen.order.push('compact'),
    { messages: [{ role: 'assistant', text: 'the summary', toolUses: [] }], tokensBefore: opts.compacted?.tokensBefore, tokensAfter: opts.compacted?.tokensAfter ?? 40000 }))
  on('prompt.submit', (_: unknown, e: any) => (seen.order.push('turn'), seen.entered.push(e.text), { text: e.text }))
  return seen
}
// the band's text as drawn now, or undefined; mounted and unmounted again
const bandText = async ($: any) => {
  const ui = await $.ui.mount(BAND)
  const t = await ui.find({ type: 'Text', text: /session is/ })
  await ui.unmount()
  return { text: t?.text as string | undefined }
}

// Live, a press hook that waited 10 s was dropped ("ui.press hook skipped:
// ran past its 10s budget") and the command it had queued with it: /compact
// takes a minute. So the press returns before its command has run.
test('Compact now in the desktop app: the direct call is refused, so /compact runs as if typed, after the press and not within it; while a turn runs a toast says it waits', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  big(on)
  const toasts: string[] = [], fills: string[] = [], runs: string[] = []
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('session.compact', () => { throw new Error('pacing: $.session.compact: not available in a headless (-p / SDK) session yet') })
  // the compaction answers only when the test lets it: a minute, live
  let done = () => {}
  const compacting = new Promise<void>(r => { done = r })
  on('command.run', async (_: unknown, e: any) => { runs.push('/' + e.command + ' ' + e.args); await compacting; return { text: '' } })
  on('prompt.fill', (_: unknown, e: any) => (fills.push(e.text), { isFilled: true }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const said = toasts.length
  const ui = await $.ui.mount(BAND)
  // the next turn runs (the pane's Compact can be pressed meanwhile)
  await $.prompt.submit({ text: 'and on', asUser: true })
  // the press is back with nothing run yet
  await ui.press({ key: 'pacing-compact' })
  expect(runs).toEqual([])
  await clock.advance(1)
  await ui.unmount()
  expect(runs).toEqual(['/compact ' + COMPACT_INSTRUCTIONS])
  expect(toasts.slice(said)).toEqual([])
  expect((await bandText($)).text).toBe(undefined)
  // no compaction started after a while (the session is busy): a toast says it runs when the session is free
  await clock.advance(RUN_WAIT)
  expect(toasts.slice(said)).toEqual([])
  await clock.advance(COMPACT_RUN_WAIT - RUN_WAIT)
  expect(toasts.slice(said)).toEqual(['🗜️ compacting: /compact runs as soon as the session is free.'])
  expect(COMPACT_WAIT_TEXT).toBe('🗜️ compacting: /compact runs as soon as the session is free.')
  done()
  await clock.advance(1)
  expect(fills).toEqual([])
  expect(toasts.slice(said)).toEqual([COMPACT_WAIT_TEXT, '🗜️ compacted.'])
})

// the user's word: the toast that it soon runs is not wanted when it starts right away
test('Compact now that starts right away: no toast that it waits, only that it compacted', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  big(on)
  const toasts: string[] = []
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('session.compact', () => { throw new Error('pacing: $.session.compact: not available in a headless (-p / SDK) session yet') })
  let done = () => {}
  const compacting = new Promise<void>(r => { done = r })
  on('command.run', async () => { await compacting; return { text: '' } })
  on('prompt.fill', () => ({ isFilled: true }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const said = toasts.length
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-compact' })
  await clock.advance(1)
  await ui.unmount()
  // the engine starts the compaction at once: the module's hook on it runs
  try { await $.session.compact({ trigger: 'manual', messages: [] } as any) } catch { /* this engine has none to give */ }
  // a minute of compacting, and nothing said of waiting
  await clock.advance(60000)
  expect(toasts.slice(said)).toEqual([])
  done()
  await clock.advance(1)
  expect(toasts.slice(said)).toEqual(['🗜️ compacted.'])
})

test('Compact now that the engine refuses both ways: its own reason in the toast, /compact in the box', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  big(on)
  const toasts: string[] = [], fills: string[] = []
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('session.compact', () => { throw new Error('Not enough messages to compact.') })
  on('command.run', () => { throw new Error('no such command here') })
  on('prompt.fill', (_: unknown, e: any) => (fills.push(e.text), { isFilled: true }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-compact' })
  await clock.advance(1)
  await ui.unmount()
  expect(fills).toEqual(['/compact'])
  // the engine's own words, whatever they are (the test engine words its own refusal)
  expect(toasts.at(-1)).toMatch(/^❌ the compaction did not start: .+\. \/compact is in the box: press Enter to send it\.$/)
  expect(toasts.at(-1)).not.toContain('turn runs')
  expect(compactFailedText('Not enough messages to compact.', true)).toBe('❌ the compaction did not start: Not enough messages to compact. /compact is in the box: press Enter to send it.')
  expect(compactFailedText('pacing: $.session.compact: not available', true)).toBe('❌ the compaction did not start: $.session.compact: not available. /compact is in the box: press Enter to send it.')
  expect(compactFailedText(undefined, false)).toBe('❌ the compaction did not start. Type /compact to run it.')
  expect(compactFailedText('x'.repeat(200), true)).toHaveLength('❌ the compaction did not start: '.length + 120 + '. /compact is in the box: press Enter to send it.'.length)
})

test('suggest: from 400 000 tokens, a calm row with Compact now; it compacts with the instructions and says the sizes', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  big(on)
  const seen = offers(on, { compacted: { tokensBefore: 420000, tokensAfter: 38000 } })

  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const ui = await $.ui.mount(BAND)
  const text = (await ui.find({ type: 'Text', text: /session is/ }))?.text
  expect(text).toBe('🗜️ This session is 420k tokens. Compacting now makes every later turn cheaper.')
  expect(text).toBe('🗜️ ' + offerText('suggest', 420000))
  await ui.press({ key: 'pacing-compact' })
  await clock.advance(1)
  expect(seen.compacts).toEqual([COMPACT_INSTRUCTIONS])
  expect(COMPACT_INSTRUCTIONS).toContain('the goal; the decisions made and why; the open items, in order; the files and commands that matter; what was tried and ruled out')
  expect(seen.toasts).toEqual(['🗜️ compacted from 420k to 38k tokens.'])
  await ui.unmount()
  // the row is gone after the press
  expect((await bandText($)).text).toBe(undefined)
})

test('urge: from 650 000 tokens, plainer words with what each turn sends again', async ($, on) => {
  engine(on)
  big(on)
  offers(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 700000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const { text } = await bandText($)
  expect(text).toBe('🗜️ This session is 700k tokens, and every turn sends all 700k again. Compact now to cut that.')
})

test('once per level: Not now holds until the session grows by 250 000 more; a new level comes at once', async ($, on) => {
  engine(on)
  big(on)
  const seen = offers(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const first = await $.ui.mount(BAND)
  expect((await first.find({ type: 'Text', text: /session is/ }))?.text).toContain('420k')
  await first.press({ key: 'pacing-not-now' })
  await first.unmount()
  expect(seen.compacts).toEqual([])

  for (const size of [430000, 525000, 645000]) {
    await $.session.measure(measure(10, [], size))
    await $.turn.complete(turn('claude-fable-5-2', 1))
    expect((await bandText($)).text).toBe(undefined)
  }
  await $.session.measure(measure(10, [], 655000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toContain('every turn sends all 655k again')
  // the user's next prompt answers it: gone, and not back until 250 000 on
  await $.prompt.submit({ text: 'go on', asUser: true })
  expect((await bandText($)).text).toBe(undefined)
  for (const size of [760000, 900000]) {
    await $.session.measure(measure(10, [], size))
    await $.turn.complete(turn('claude-fable-5-2', 1))
    expect((await bandText($)).text).toBe(undefined)
  }
  await $.session.measure(measure(10, [], 910000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toContain('every turn sends all 910k again')
})

test('now: a pause is warned of once per size; the next pause at about the same size brings no row and no notice', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = offers(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(50 * 60000)
  expect((await bandText($)).text).toContain('lapses in about 10 minutes')
  await clock.advance(10 * 60000)
  expect((await bandText($)).text).toContain('its cache has lapsed')
  await $.prompt.submit({ text: 'back', asUser: true })
  await $.session.measure(measure(10, [], 450000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(75 * 60000)
  expect((await bandText($)).text).toBe(undefined)
  await $.prompt.submit({ text: 'back again', asUser: true })
  expect(seen.toasts).toEqual([])
  expect(pauseDue(450000, 2, { now: 420000, nowPause: 1 })).toBe(false)
  expect(pauseDue(420000, 1, { now: 420000, nowPause: 1 })).toBe(true)
  expect(pauseDue(670000, 2, { now: 420000, nowPause: 1 })).toBe(true)
  expect(pauseDue(420000, 1, {})).toBe(true)
})

test('never while a turn runs, never before a person has typed, gone after the user\'s own /compact', async ($, on) => {
  engine(on)
  big(on)
  on('command.run', () => ({ text: '' }))
  offers(on)
  // a side session another session drives: its prompt is a peer's
  await $.prompt.submit({ text: 'do the task', origin: { kind: 'peer' } } as any)
  await $.session.measure(measure(10, [], 450000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toBe(undefined)
  // a subagent's turn is no break of the session's
  await $.prompt.submit({ text: 'now me', asUser: true })
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'a1'))
  expect((await bandText($)).text).toBe(undefined)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true } })
  expect(await ui.find({ type: 'Text', text: /session is/ })).toBeFalsy()
  await ui.unmount()
  expect((await bandText($)).text).toContain('450k')
  // the user compacts by hand: the row goes, and the offers start over
  await $.command.run({ command: 'compact', args: '' })
  expect((await bandText($)).text).toBe(undefined)
})

test('a large tool result in the main thread: no toast, and no line about it in /pacing-status (compacting is what the module offers)', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const toasts: string[] = []
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  // the tool answers with as many characters as the call asks for
  on('tool.call', (_: unknown, e: any) => ({ result: {}, text: 'x'.repeat(e.chars || 10) }))
  await $.session.measure(measure(10))
  const said = toasts.length
  // 12 000 tokens, 4 characters a token
  await $.tool.call({ tool: 'Read', file_path: 'big.log', chars: 48000 } as any)
  expect(toasts.slice(said)).toEqual([])
  // small, a subagent's, an agent's answer: nothing
  await $.tool.call({ tool: 'Read', file_path: 'small', chars: 39000 } as any)
  await $.tool.call({ tool: 'Bash', command: 'x', chars: 80000, agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Agent', description: 'd', prompt: 'p', chars: 80000 } as any)
  // further large ones, and none is toasted (the user's word: no messages about tokens used)
  await $.tool.call({ tool: 'mcp__github__get_file_contents', chars: 100000 } as any)
  await clock.advance(15 * 60000)
  await $.tool.call({ tool: 'mcp__github__get_file_contents', chars: 100000 } as any)
  expect(toasts.slice(said)).toEqual([])
  // no large-results text (the user's word: not needed)
  const status = (await $.command.run({ command: 'pacing-status', args: '' } as any)).text
  expect(status).not.toContain('Large results')
  expect(status).not.toContain('Largest results')
})

// ---- what fills the context, and the pane ----
// the engine's breakdown as $.session.usage({ breakdown: 'summary' }) answers it
const BREAKDOWN = {
  categories: [
    { name: 'System prompt', tokens: 3200, color: 'x', isDeferred: false, kind: 'used' },
    { name: 'System tools', tokens: 15400, color: 'x', isDeferred: false, kind: 'used' },
    { name: 'Memory files', tokens: 4100, color: 'x', isDeferred: false, kind: 'used' },
    { name: 'Messages', tokens: 160000, color: 'x', isDeferred: false, kind: 'used' },
    { name: 'MCP tools', tokens: 9000, color: 'x', isDeferred: true, kind: 'deferred' },
    { name: 'Free space', tokens: 650000, color: 'x', isDeferred: false, kind: 'free' },
    { name: 'Autocompact buffer', tokens: 33000, color: 'x', isDeferred: false, kind: 'buffer' },
  ],
  totalTokens: 182700, maxTokens: 1000000, rawMaxTokens: 1000000, autocompactSource: 'auto', percentage: 18,
  gridRows: [], model: 'claude-fable-5-2', memoryFiles: [], mcpTools: [], agents: [],
  autoCompactThreshold: 967000, isAutoCompactEnabled: true, apiUsage: null,
}

test('what fills the context: the total, the Messages row\'s total, the fixed parts; no split of tool results', () => {
  expect(contextLines(BREAKDOWN)).toEqual([
    'Context: 183k of 1M (18%); it compacts by itself at 967k',
    '  Messages 160k',
    '  System tools 15k · Memory files 4k · System prompt 3k',
  ])
  // no breakdown from the engine: nothing
  expect(contextLines(null)).toEqual([])
})

test('/pacing-status adds the context: the Messages total, no large results', async ($, on) => {
  engine(on)
  big(on)
  offers(on)
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  on('tool.call', (_: unknown, e: any) => ({ result: {}, text: 'x'.repeat(e.chars || 10) }))
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 182700))
  await $.tool.call({ tool: 'Read', file_path: '/a/big.log', chars: 80000 } as any)
  const text = (await $.command.run({ command: 'pacing-status', args: '' } as any)).text
  expect(text).toContain('\nContext: 183k of 1M (18%); it compacts by itself at 967k\n  Messages 160k\n')
  expect(text).not.toContain('tool results about')
  expect(text).not.toContain('Largest results')
  expect(text).not.toContain('Large results')
})

const PANE = {
  plugin: 'pacing', component: 'Pane', requestId: 'pacing', surface: 'desktop',
  props: { title: 'Pacing', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const

test('the context figure: against where it compacts, not the model window (0.9.91, the user\'s word: "text saying when it compacts")', () => {
  expect(paneModel({ bd: BREAKDOWN, autoCompact: 750000 }).context).toEqual({ used: '183k', text: '183k, compacts at 750k', at: '750k', left: '567k', tokens: 182700, max: 750000, pct: 24 })
  const set = { ...BREAKDOWN, autocompactSource: 'settings', rawMaxTokens: 433000, maxTokens: 433000, autoCompactThreshold: 400000, totalTokens: 198000, percentage: 46 }
  expect(paneModel({ bd: { ...set, modelWindow: 1000000 }, autoCompact: 400000 }).context).toEqual({ used: '198k', text: '198k, compacts at 400k', at: '400k', left: '202k', tokens: 198000, max: 400000, pct: 50 })
  // Claude Code's own: the point the breakdown gives
  expect(paneModel({ bd: BREAKDOWN, autoCompact: 'auto' }).context.text).toBe('183k, compacts at 967k')
  // no setting given: the size alone
  expect(paneModel({ bd: set }).context).toEqual({ used: '198k', text: '198k', at: '', left: '', tokens: 198000, max: null, pct: null })
})

test('the context bar: its own green up to 300k tokens, then blending to yellow, orange and red at the bar\'s end, some of the green kept all the way', () => {
  expect(CONTEXT_WARM).toBe(300000)
  expect(contextWarmAt(1000000)).toBe(30)
  expect(contextWarmAt(300000)).toBe(null)
  expect(contextWarmAt(null)).toBe(null)
  expect(contextShade(0)).toBe(CONTEXT_FILL)
  // its frame and bar half way back to the green they had (0.9.91: "change context frame color in sci fi to more bland",
  // then "make context not as bland, something in the middle of before")
  expect([ACCENTS.context, CONTEXT_FILL]).toEqual(['#64bba9', '#51bc94'])
  // each stop with 30% of the green kept in it (CONTEXT_KEEP): yellow, orange, red tinted green
  expect(CONTEXT_KEEP).toBe(0.3)
  expect(contextShade(1 / 3)).toBe('#c7c73b')
  expect(contextShade(2 / 3)).toBe('#c89f56')
  expect(contextShade(1)).toBe('#c3656e')
  expect(contextTone(25, 30)).toBe(CONTEXT_FILL)
  expect(contextTone(65, 30)).toBe(contextShade(0.5))
  expect(contextTone(100, 30)).toBe(contextShade(1))
  expect(contextTone(90, null)).toBe(CONTEXT_FILL)
  // (compacting at 1M: a model of a larger window)
  const view = (tokens: number, surface = 'desktop') => nodes(paneView(TABLE, paneModel({ bd: { totalTokens: tokens, maxTokens: 1000000, rawMaxTokens: 1000000, percentage: tokens / 10000, categories: [], modelWindow: 2000000 }, autoCompact: 1000000 }), { surface }))
  const at = (tokens: number) => {
    const v = view(tokens)
    return { figure: v.find(n => n.type === 'Text' && n.props.children === Math.round(tokens / 10000) + '%').props.color, svg: String(v.find(n => n.type === 'Svg' && String(n.props.alt).startsWith('Context')).props.source) }
  }
  // 250k: all its own green, none of the blend
  const low = at(250000)
  expect(low.figure).toBe(CONTEXT_FILL)
  expect(low.svg).toContain(CONTEXT_FILL)
  expect(low.svg).not.toContain(contextShade(((11 + 0.5) / 36 * 100 - 30) / 70))
  // 650k: green up to 300k, the cells past it blending; the figure half way along the blend
  const mid = at(650000)
  expect(mid.figure).toBe(contextShade(0.5))
  expect(mid.svg).toContain(CONTEXT_FILL)
  expect(mid.svg).toContain(contextShade(((11 + 0.5) / 36 * 100 - 30) / 70))
  expect(mid.svg).not.toContain('#f43f5e')
  // full: the last cell all but the end's colour, the figure the end's colour
  const full = at(1000000)
  expect(full.figure).toBe(contextShade(1))
  expect(full.svg).toContain(contextShade(((35 + 0.5) / 36 * 100 - 30) / 70))
  // the terminal's text bar in the figure's colour
  const bar = view(650000, 'terminal').find(n => n.type === 'Text' && /█/.test(String(n.props.children)) && n.props.color === contextShade(0.5))
  expect(bar).toBeTruthy()
})

test('the pane: /pacing-pane opens it; it shows the budget, what to do and the context, with Refresh', async ($, on) => {
  engine(on)
  big(on)
  offers(on)
  const opened: any[] = []
  let usage = 0
  on('session.usage', () => (usage++, { value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  on('ui.open', (_: unknown, e: any) => (opened.push(e), { value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: opened.map(o => ({ id: o.id, title: o.title, isPlaced: true })) }))
  on('tool.call', (_: unknown, e: any) => ({ result: {}, text: 'x'.repeat(e.chars || 10) }))
  const clock = mock.clock(on, { now: T0 })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 182700))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  // before it is opened, a turn's end asks for no breakdown
  expect(usage).toBe(0)
  const r = await $.command.run({ command: 'pacing-pane', args: '' } as any)
  expect(r.text).toBe('Pacing pane opened.')
  expect(opened).toEqual([{ id: PANE_ID, title: PANE_TITLE }])
  const ui = await $.ui.mount(PANE)
  const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text)
  // the time or share left today, the level's chip beside it, the short words under them
  expect(texts.slice(0, 3)).toEqual(['10%', 'Within budget', 'of the week left today'])
  // never in tokens or dollars, and no Now, parts of the context or largest results
  expect(texts.some((s: string) => /tokens|\$|NOW|LARGEST|Messages|by itself/.test(s))).toBe(false)
  // the meters: a figure each, the weekly one with its budget line
  for (const s of ['▸ THIS WEEK', 'Weekly', 'budget line 20%', 'Fable 5.2', '40%']) expect(texts).toContain(s)
  // Models this session: hidden unless /pacing models on (0.9.66)
  expect(texts).not.toContain('▸ MODELS THIS SESSION')
  // the context: how full it is and where it compacts, one figure
  for (const s of ['▸ CONTEXT', '183k', 'compacts at 750k', '24%']) expect(texts).toContain(s)
  expect(texts.some((s: string) => /to go/.test(s))).toBe(false)
  // drawn, on a surface with Svg: the pane's two edges, the ruler under the headline (no dial since 0.9.91), and for the week and the context an edge above, one below and their bars
  const svgs = await ui.findAll({ type: 'Svg' })
  expect(svgs.length).toBe(10)
  for (const s of svgs) { expect(s.props.source.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true); expect(s.props.alt.length).toBeGreaterThan(0) }
  await ui.press({ key: 'pacing-pane-refresh' })
  await clock.advance(1)
  await ui.unmount()
  // the command asked for the context, the first draw again (its reading
  // was under a minute old: not taken again), and Refresh asks for the
  // context and then takes a reading (the engine's windows are a second ask)
  expect(usage).toBe(4)
  // open: each turn's end measures the context again
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(1)
  expect(usage).toBe(5)
})

test('Models this session shows in the pane with /pacing models on (paneModels in config.json), and only then', async ($, on) => {
  engine(on)
  big(on)
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  on('ui.invalidate', () => ({ value: undefined }))
  let cfg = '{}'
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  on('fs.read', (_: unknown, e: any) => ({ value: /config\.json$/.test(String(e.path)) ? cfg : '{}' }))
  const clock = mock.clock(on, { now: T0 })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 182700))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const texts = async () => { const ui = await $.ui.mount(PANE); const t = (await ui.findAll({ type: 'Text' })).map((x: any) => x.text); await ui.unmount(); return t }
  expect(await texts()).not.toContain('▸ MODELS THIS SESSION')
  cfg = '{"paneModels":true}'
  // (the config is read again once CONFIG_FRESH has passed)
  await clock.advance(CONFIG_FRESH + 1)
  const t = await texts()
  for (const s of ['▸ MODELS THIS SESSION', 'Fable 5.2 high', '100%']) expect(t).toContain(s)
})

test('the pane\'s first draw takes fresh figures: the context, and a reading where the last is a minute old or more; later draws do not', async ($, on) => {
  engine(on)
  offers(on)
  const opened: any[] = []
  let usage = 0
  const runs: string[] = []
  on('session.usage', () => (usage++, { value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [{ kind: 'seven_day', percentUsed: 11, resetsAt: RESET }] } }))
  on('ui.open', (_: unknown, e: any) => (opened.push(e), { value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: opened.map(o => ({ id: o.id, title: o.title, isPlaced: true })) }))
  on('process.run', (_: unknown, e: any) => (runs.push(JSON.stringify(e)), { value: answer('ahead', 10) }))
  const clock = mock.clock(on, { now: T0 })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 182700))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const before = runs.filter(r => r.includes('budget.mjs')).length
  await clock.advance(5 * 60000)
  await $.command.run({ command: 'pacing-pane', args: '' } as any)
  const ui = await $.ui.mount(PANE)
  await clock.advance(1)
  // the command's ask, the first draw's, and the reading's windows
  expect(usage).toBe(3)
  expect(runs.filter(r => r.includes('budget.mjs')).length).toBe(before + 1)
  await ui.unmount()
  const again = await $.ui.mount(PANE)
  await clock.advance(1)
  await again.unmount()
  expect(usage).toBe(3)
})

// Refresh only while a figure is stale (0.9.66, the user's word)
test('the pane\'s Refresh shows only while a figure is stale: none on a fresh reading; the pane redraws itself with it once REFRESH_STALE has passed', async ($, on) => {
  engine(on)
  offers(on)
  const opened: any[] = []
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [{ kind: 'seven_day', percentUsed: 11, resetsAt: RESET }] } }))
  on('ui.open', (_: unknown, e: any) => (opened.push(e), { value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: opened.map(o => ({ id: o.id, title: o.title, isPlaced: true })) }))
  on('process.run', () => ({ value: answer('ahead', 10, { t: new Date(T0).toISOString() }) }))
  const clock = mock.clock(on, { now: T0 })
  const refresh = async () => {
    const ui = await $.ui.mount(PANE)
    const keys = (await ui.findAll({ type: 'Button' })).map((b: any) => b.key ?? b.props?.key)
    await ui.unmount()
    return keys.includes('pacing-pane-refresh')
  }
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 182700))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.command.run({ command: 'pacing-pane', args: '' } as any)
  await clock.advance(1)
  expect(await refresh()).toBe(false)
  // idle: nothing else draws the pane, so it sets one redraw for the moment it turns stale
  await clock.advance(REFRESH_STALE - 60000)
  expect(await refresh()).toBe(false)
  await clock.advance(62000)
  expect(await refresh()).toBe(true)
})

test('staleIn: no reading, failing readings or one REFRESH_STALE old are stale now; a carried per-model figure turns stale PREM_STALE after it was read; one used up does not count', () => {
  const at = (ms: number) => new Date(T0 + ms).toISOString()
  expect(staleIn(null, T0, false)).toBe(0)
  expect(staleIn({ t: at(0) }, T0, true)).toBe(0)
  expect(staleIn({ t: at(0) }, T0, false)).toBe(REFRESH_STALE)
  expect(staleIn({ t: at(-REFRESH_STALE) }, T0, false)).toBe(0)
  expect(staleIn({ t: at(0), premium: 40, premiumAt: null }, T0, false)).toBe(REFRESH_STALE)
  expect(staleIn({ t: at(0), premium: 40, premiumAt: at(-PREM_STALE + 5 * 60000) }, T0, false)).toBe(5 * 60000)
  expect(staleIn({ t: at(0), premium: 40, premiumAt: at(-2 * PREM_STALE) }, T0, false)).toBe(0)
  expect(staleIn({ t: at(0), premium: 100, premiumOut: true, premiumAt: at(-2 * PREM_STALE) }, T0, false)).toBe(REFRESH_STALE)
})

test('a pane the engine does not place: /pacing-pane says why', async ($, on) => {
  engine(on)
  offers(on)
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 } } }))
  on('ui.open', () => ({ value: { isPlaced: false, reason: 'too narrow' } }))
  expect((await $.command.run({ command: 'pacing-pane', args: '' } as any)).text).toBe('Pacing pane: not shown (too narrow).')
  // the pane before any reading or turn
  const ui = await $.ui.mount(PANE)
  // (no auto-compact row since 0.9.91; Refresh small text at the pane's end)
  expect((await ui.findAll({ type: 'Text' })).map((t: any) => t.text)).toEqual(['No reading yet in this session: /pacing usage takes one.', '▸ CONTEXT', 'Not measured yet; it shows after the next turn.', 'Refresh'])
  expect((await ui.findAll({ type: 'Button' })).map((b: any) => b.key ?? b.props?.key)).toEqual(['pacing-pane-refresh'])
  // dim, plain: small text (0.9.91, the user's word: "small refresh text")
  expect((await ui.findAll({ type: 'Button' })).map((b: any) => [b.props?.dimColor, b.props?.plain])).toEqual([[true, true]])
  await ui.unmount()
})

test('the pane on a surface without Svg, and minimized: the same figures as rows of blocks; the glance has the budget and the week', async ($, on) => {
  engine(on)
  big(on)
  offers(on)
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  mock.clock(on, { now: T0 })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 182700))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.command.run({ command: 'pacing-pane', args: '' } as any)
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' } as any)
  expect((await term.findAll({ type: 'Svg' })).length).toBe(0)
  const texts = (await term.findAll({ type: 'Text' })).map((t: any) => t.text)
  expect(texts.some((s: string) => /^█+░+$/.test(s))).toBe(true)
  for (const s of ['183k', 'compacts at 750k']) expect(texts).toContain(s)
  await term.unmount()
  const glance = await $.ui.mount({ ...PANE, props: { ...PANE.props, placement: 'widget' } } as any)
  // (the budget's short words, as Modern's widget: 0.9.91)
  expect((await glance.findAll({ type: 'Text' })).map((t: any) => t.text)).toEqual(['10% of the week left today', 'Weekly 10%'])
  expect((await glance.findAll({ type: 'Button' })).length).toBe(0)
  await glance.unmount()
})

test('/pacing-pane with no view attached waits for one and opens when it attaches (0.9.77)', async ($, on) => {
  engine(on)
  offers(on)
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 } } }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.delete', () => ({ value: undefined }))
  const opened: string[] = []
  let surfaces: string[] = []
  on('session.surfaces', () => ({ value: surfaces }))
  on('session.attach', (_: unknown, e: any) => ({ ...e }))
  let reason = ''
  on('ui.open', (_: unknown, e: any) => (opened.push(e.id), { value: reason ? { isPlaced: false, reason } : { isPlaced: true } }))
  expect((await $.command.run({ command: 'pacing-pane', args: '' } as any)).text).toBe(PANE_WAIT_TEXT)
  expect(opened).toEqual([])
  surfaces = ['desktop']
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([PANE_ID])
  // a surface listed, but the open meets none yet: it waits the same way
  reason = 'no-surface: no surface is attached ($.session.surfaces() is empty)'
  expect((await $.command.run({ command: 'pacing-pane', args: '' } as any)).text).toBe(PANE_WAIT_TEXT)
  reason = ''
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID])
})

test('the pane opens by itself at a session\'s start; closed by the person it stays closed, until /pacing-pane', async ($, on) => {
  engine(on)
  offers(on)
  const opened: any[] = []
  const store = new Map<string, unknown>()
  on('store.get', (_: unknown, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: unknown, e: any) => (store.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_: unknown, e: any) => (store.delete(e.key), { value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 } } }))
  on('ui.open', (_: unknown, e: any) => (opened.push(e.id), { value: { isPlaced: true } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID])
  // only the person closing pacing's own pane counts (the test kit raises no ui.close of a person's)
  expect(closedByPerson({ id: 'other', origin: { kind: 'person' } })).toBe(false)
  expect(closedByPerson({ id: PANE_ID, origin: { kind: 'plugin' } })).toBe(false)
  expect(closedByPerson({ id: PANE_ID, origin: { kind: 'unload' } })).toBe(false)
  expect(closedByPerson({ id: PANE_ID, origin: { kind: 'person' } })).toBe(true)
  // closed by the person: the next start leaves it closed
  store.set(PANE_CLOSED, true)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID])
  // asked for again: open, and by itself from then on
  await $.command.run({ command: 'pacing-pane', args: '' } as any)
  expect(store.has(PANE_CLOSED)).toBe(false)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID])
})

// the user's word (0.9.65): it stopped opening side panes for a while when switching sessions
test('the pane opened at the start but left undrawn as too narrow is opened again at the person\'s next prompt, which places it; a notification\'s prompt does not', async ($, on) => {
  engine(on)
  offers(on)
  const opened: any[] = []
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 } } }))
  let placed = false
  on('ui.open', (_: unknown, e: any) => (opened.push(e.id), { value: placed ? { isPlaced: true } : { isPlaced: false, reason: 'opened unasked: 144 columns, 98 now' } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID])
  expect(paneTooNarrow('opened unasked: 144 columns, 98 now')).toBe(true)
  expect(paneTooNarrow('no-surface: no surface is attached')).toBe(false)
  // a background task's notification is nobody's prompt: it waits
  await $.prompt.submit({ text: '<task-notification>done</task-notification>', origin: { kind: 'task-notification' } } as any)
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID])
  // the person's prompt places it at any width
  placed = true
  await $.prompt.submit({ text: 'go on', asUser: true })
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID, PANE_ID])
  // placed: not opened again
  await $.prompt.submit({ text: 'and on', asUser: true })
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID, PANE_ID])
})

test('the pane waits for a surface: with none attached at the start nothing is opened, so no no-surface line; the surface that attaches opens it, once; closed by the person meanwhile, not at all', async ($, on) => {
  engine(on)
  offers(on)
  const opened: any[] = []
  const store = new Map<string, unknown>()
  on('store.get', (_: unknown, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: unknown, e: any) => (store.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_: unknown, e: any) => (store.delete(e.key), { value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 } } }))
  on('ui.open', (_: unknown, e: any) => (opened.push(e.id), { value: { isPlaced: true } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  let surfaces: string[] = []
  on('session.surfaces', () => ({ value: surfaces }))
  on('session.attach', (_: unknown, e: any) => ({ ...e }))
  const clock = mock.clock(on, { now: T0 })
  // the app attaches its page after the start: none yet, and no open
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([])
  // a surface that attaches while there is still none listed: still waiting
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([])
  // attached: opened, and once
  surfaces = ['desktop']
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([PANE_ID])
  await $.session.attach({ clientId: 'desktop:second' } as any)
  expect(opened).toEqual([PANE_ID])
  // a start with a surface there already opens at once, as before
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID, PANE_ID])
  // waiting, and closed by the person meanwhile: the surface that attaches opens nothing
  surfaces = []
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  store.set(PANE_CLOSED, true)
  surfaces = ['desktop']
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([PANE_ID, PANE_ID])
  // a surface there without an attach raised: the next prompt opens the pane that waited
  store.delete(PANE_CLOSED)
  surfaces = []
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  await $.prompt.submit({ text: 'go on', asUser: true })
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID, PANE_ID])
  surfaces = ['desktop']
  await $.prompt.submit({ text: 'go on', asUser: true })
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID])
  await $.prompt.submit({ text: 'go on', asUser: true })
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID])
})

// The pane on returning to a session (0.9.85). The user's words: "pane
// loaded several times ... happened when i entered the session when being
// away for a while", and "another session did not open the pane at all and
// was gone", then "it did however now open pane when revisiting session,
// but not when i came back to app".
test('a burst of redraws is one draw, REDRAW_AFTER after the first ask (0.9.85)', async ($, on) => {
  engine(on)
  let drawn = 0
  on('ui.invalidate', () => (drawn++, { value: undefined }))
  on('session.end', (_: unknown, e: any) => ({ ...e }))
  const clock = mock.clock(on, { now: T0 })
  for (let i = 0; i < 3; i++) await $.session.end({ reason: 'clear', sessionId: 's' + i } as any)
  expect(drawn).toBe(0)
  await clock.advance(REDRAW_AFTER - 1)
  expect(drawn).toBe(0)
  await clock.advance(1)
  expect(drawn).toBe(1)
  await clock.advance(REDRAW_AFTER * 10)
  expect(drawn).toBe(1)
  // a later ask is a draw of its own
  await $.session.end({ reason: 'clear', sessionId: 's9' } as any)
  await clock.advance(REDRAW_AFTER)
  expect(drawn).toBe(2)
})

test('a pane back within PANE_BACK of its last draw draws what is held; past it, or its reading stale, it takes fresh figures (paneBack, 0.9.85)', () => {
  expect(paneBack(T0, -Infinity, 60000)).toBe('open')
  expect(paneBack(T0 + PANE_BACK, T0, 60000)).toBe('open')
  expect(paneBack(T0 + PANE_BACK - 1, T0, 60000)).toBe('held')
  expect(paneBack(T0 + 5 * 60000, T0, 0)).toBe('stale')
})

test('the person back in the session: a view detaching and attaching and the pane drawn again take no reading and no context, and draw at most twice (0.9.85)', async ($, on) => {
  engine(on)
  // (offers' own, but for ui.invalidate, which this test counts)
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.toast', () => ({ value: undefined }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  const opened: any[] = []
  let usage = 0
  let drawn = 0
  const runs: string[] = []
  on('session.usage', () => (usage++, { value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [{ kind: 'seven_day', percentUsed: 11, resetsAt: RESET }] } }))
  on('ui.open', (_: unknown, e: any) => (opened.push(e), { value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: opened.map(o => ({ id: o.id, title: o.title, isShown: true, isPlaced: true })) }))
  on('ui.invalidate', () => (drawn++, { value: undefined }))
  let surfaces = ['desktop']
  on('session.surfaces', () => ({ value: surfaces }))
  on('session.attach', (_: unknown, e: any) => ({ ...e }))
  on('session.detach', (_: unknown, e: any) => ({ ...e }))
  on('process.run', (_: unknown, e: any) => (runs.push(JSON.stringify(e)), { value: answer('ahead', 10, { t: new Date(T0 + 5 * 60000).toISOString() }) }))
  const clock = mock.clock(on, { now: T0 })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 182700))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(5 * 60000)
  await $.command.run({ command: 'pacing-pane', args: '' } as any)
  const ui = await $.ui.mount(PANE)
  await clock.advance(REDRAW_AFTER * 5)
  await ui.unmount()
  const usageThen = usage
  const runsThen = runs.filter(r => r.includes('budget.mjs')).length
  // away a while, and back: the app's view goes and comes again, and the pane is drawn
  surfaces = []
  await $.session.detach({ clientId: 'desktop:default', reason: 'detach' } as any)
  await clock.advance(5 * 60000)
  const drawnThen = drawn
  surfaces = ['desktop']
  await $.session.attach({ clientId: 'desktop:default' } as any)
  const back = await $.ui.mount(PANE)
  await clock.advance(REDRAW_AFTER * 5)
  await back.unmount()
  expect(usage).toBe(usageThen)
  expect(runs.filter(r => r.includes('budget.mjs')).length).toBe(runsThen)
  // the mount's draw, and one more at most
  expect(drawn - drawnThen).toBeLessThanOrEqual(1)
  expect(opened.length).toBe(1)
})

test('a pane that waits at the start (no view yet) is asked for every PANE_RETRY_EVERY until placed, though no session.attach comes; for PANE_RETRY_FOR at most; closed by the person, never (0.9.85)', async ($, on) => {
  engine(on)
  offers(on)
  const opened: any[] = []
  const store = new Map<string, unknown>()
  on('store.get', (_: unknown, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: unknown, e: any) => (store.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_: unknown, e: any) => (store.delete(e.key), { value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 } } }))
  let reason = ''
  on('ui.open', (_: unknown, e: any) => (opened.push(e.id), { value: reason ? { isPlaced: false, reason } : { isPlaced: true } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  let surfaces: string[] = []
  on('session.surfaces', () => ({ value: surfaces }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([])
  await clock.advance(PANE_RETRY_EVERY)
  expect(opened).toEqual([])
  // the app's view came before the module: no attach is raised, the next try opens it
  surfaces = ['desktop']
  await clock.advance(PANE_RETRY_EVERY)
  expect(opened).toEqual([PANE_ID])
  // placed: no more tries
  await clock.advance(PANE_RETRY_EVERY * 5)
  expect(opened).toEqual([PANE_ID])
  // undrawn (too narrow) at every try: asked for until PANE_RETRY_FOR, then left to the next prompt
  reason = 'opened unasked: 144 columns, 98 now'
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened.length).toBe(2)
  await clock.advance(PANE_RETRY_FOR + PANE_RETRY_EVERY)
  const tried = opened.length
  expect(tried).toBeGreaterThan(2)
  expect(tried).toBeLessThanOrEqual(2 + PANE_RETRY_FOR / PANE_RETRY_EVERY)
  await clock.advance(PANE_RETRY_FOR)
  expect(opened.length).toBe(tried)
  // waiting, and closed by the person meanwhile: the tries open nothing and stop
  reason = ''
  surfaces = []
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  store.set(PANE_CLOSED, true)
  surfaces = ['desktop']
  await clock.advance(PANE_RETRY_FOR)
  expect(opened.length).toBe(tried)
})

test('a pane the app dropped is opened again at a surface attaching and at the next look; a pane still listed (the panel hidden, undrawn) is left; closed by the person, never; no look while no surface is attached (0.9.85)', async ($, on) => {
  engine(on)
  offers(on)
  const opened: any[] = []
  const store = new Map<string, unknown>()
  on('store.get', (_: unknown, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: unknown, e: any) => (store.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_: unknown, e: any) => (store.delete(e.key), { value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 } } }))
  let listed: any[] = []
  let looked = 0
  on('ui.open', (_: unknown, e: any) => (opened.push(e.id), listed = [{ id: e.id, title: e.title, isShown: true, isFocused: false, isPlaced: true }], { value: { isPlaced: true } }))
  on('ui.panes', () => (looked++, { value: listed }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  let surfaces: string[] = ['desktop']
  on('session.surfaces', () => ({ value: surfaces }))
  on('session.attach', (_: unknown, e: any) => ({ ...e }))
  on('session.detach', (_: unknown, e: any) => ({ ...e }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID])
  // up: the looks open nothing
  await clock.advance(PANE_WATCH_EVERY * 3)
  expect(opened).toEqual([PANE_ID])
  expect(looked).toBeGreaterThanOrEqual(3)
  // the person back in the app, the pane gone from the list: the next look opens it, once
  listed = []
  await clock.advance(PANE_WATCH_EVERY)
  expect(opened).toEqual([PANE_ID, PANE_ID])
  await clock.advance(PANE_WATCH_EVERY * 3)
  expect(opened).toEqual([PANE_ID, PANE_ID])
  // still listed but not drawn (the side panel hidden, a view too narrow): left, by the looks and by an attach
  listed = [{ id: PANE_ID, title: PANE_TITLE, isShown: false, isFocused: false, isPlaced: false }]
  await clock.advance(PANE_WATCH_EVERY * 3)
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([PANE_ID, PANE_ID])
  // gone, and a surface attaching: opened at once
  listed = []
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID])
  // closed by the person: neither the looks nor an attach open it
  store.set(PANE_CLOSED, true)
  listed = []
  await clock.advance(PANE_WATCH_EVERY * 3)
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID])
  // no surface attached: no look at all
  store.delete(PANE_CLOSED)
  surfaces = []
  await $.session.detach({ clientId: 'desktop:default', reason: 'detach' } as any)
  const before = looked
  await clock.advance(PANE_WATCH_EVERY * 5)
  expect(looked).toBe(before)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID])
  // the view attaching again: the pane, and the looks again
  surfaces = ['desktop']
  await $.session.attach({ clientId: 'desktop:default' } as any)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID, PANE_ID])
  await clock.advance(PANE_WATCH_EVERY)
  expect(looked).toBeGreaterThan(before + 1)
})

test('the look stops once the person closed the pane, and /pacing-pane starts it again (0.9.87)', async ($, on) => {
  engine(on)
  offers(on)
  const opened: any[] = []
  const store = new Map<string, unknown>()
  on('store.get', (_: unknown, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: unknown, e: any) => (store.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_: unknown, e: any) => (store.delete(e.key), { value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 } } }))
  let listed: any[] = []
  let looked = 0
  on('ui.open', (_: unknown, e: any) => (opened.push(e.id), listed = [{ id: e.id, title: e.title, isShown: true, isFocused: false, isPlaced: true }], { value: { isPlaced: true } }))
  on('ui.panes', () => (looked++, { value: listed }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] }))
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await clock.advance(1)
  expect(opened).toEqual([PANE_ID])
  // closed by the person (the kit raises no ui.close: its mark, and the pane gone from the list)
  store.set(PANE_CLOSED, true)
  listed = []
  await clock.advance(PANE_WATCH_EVERY)
  const stopped = looked
  await clock.advance(PANE_WATCH_EVERY * 6)
  expect(looked).toBe(stopped)
  expect(opened).toEqual([PANE_ID])
  // /pacing-pane: opened, and the looks again
  await $.command.run({ command: 'pacing-pane', args: '' } as any)
  expect(store.has(PANE_CLOSED)).toBe(false)
  expect(opened).toEqual([PANE_ID, PANE_ID])
  await clock.advance(PANE_WATCH_EVERY * 3)
  expect(looked).toBeGreaterThanOrEqual(stopped + 3)
  // the app drops it again: the next look opens it
  listed = []
  await clock.advance(PANE_WATCH_EVERY)
  expect(opened).toEqual([PANE_ID, PANE_ID, PANE_ID])
})

// Live, another plugin's session.compact hook ran first and skipped pacing's:
// a typed /compact went unseen, and the old offer stood at the old size.
test('a compaction pacing does not hear: the context falling by half between two measures ends the row, and the offers start over', async ($, on) => {
  engine(on)
  big(on)
  offers(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 450000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toContain('450k')
  // no session.compact reaches pacing; the next measure is small
  await $.session.measure(measure(10, [], 40000))
  expect((await bandText($)).text).toBe(undefined)
  // grown again to 450k: offered again, as after a compaction it heard
  await $.session.measure(measure(10, [], 450000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toContain('450k')
  // a drop that is no compaction: the row stays
  await $.session.measure(measure(10, [], 420000))
  expect((await bandText($)).text).toContain('450k')
  expect(COMPACT_DROP).toBe(50000)
  expect(compactedBetween(350000, 40000)).toBe(true)
  expect(compactedBetween(90000, 40000)).toBe(true)
  expect(compactedBetween(80000, 40000)).toBe(false)
  expect(compactedBetween(350000, 200000)).toBe(false)
  expect(compactedBetween(null, 40000)).toBe(false)
})

test('now: left idle, the row warns 10 minutes before the cache lapses and again once it has; Compact now works between turns', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = offers(on, { compacted: { tokensBefore: 420000, tokensAfter: 41000 } })

  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  // the suggest row first; the user lets it be
  expect((await bandText($)).text).toContain('Compacting now makes every later turn cheaper')
  await clock.advance(49 * 60000)
  expect((await bandText($)).text).toContain('Compacting now makes every later turn cheaper')
  await clock.advance(1 * 60000)
  expect((await bandText($)).text).toBe('💤 This session is 420k tokens, and its cache lapses in about 10 minutes. Then the next turn stores all of it again. Compacting now is cheaper.')
  expect((await bandText($)).text).toBe('💤 ' + nowText(420000, false))
  await clock.advance(10 * 60000)
  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /session is/ }))?.text).toBe('💤 This session is 420k tokens and its cache has lapsed, so the next turn stores all of it again. Compacting first is cheaper.')
  await ui.press({ key: 'pacing-compact' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.compacts).toEqual([COMPACT_INSTRUCTIONS])
  expect(seen.toasts).toEqual(['🗜️ compacted from 420k to 41k tokens.'])
  // the prompt after it: no second notice of the pause
  const r = await $.prompt.submit({ text: 'back again', asUser: true })
  expect(r.text).toBe('back again')
  expect(seen.toasts.length).toBe(1)
})

test('now, Not now: the row goes and the lapse does not bring it back; the notice after the pause is not repeated', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = offers(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(50 * 60000)
  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /session is/ }))?.text).toContain('lapses in about 10 minutes')
  await ui.press({ key: 'pacing-not-now' })
  await ui.unmount()
  await clock.advance(20 * 60000)
  expect((await bandText($)).text).toBe(undefined)
  const r = await $.prompt.submit({ text: 'as I typed it', asUser: true })
  expect(r.text).toBe('as I typed it')
  expect(seen.compacts).toEqual([])
  expect(seen.toasts).toEqual([])
})

test('now: a prompt before the lapse ends the timers; a small session sets none', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  offers(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(20 * 60000)
  await $.prompt.submit({ text: 'quick one', asUser: true })
  await clock.advance(50 * 60000)
  expect((await bandText($)).text).toBe(undefined)

  await $.session.measure(measure(10, [], 120000))
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'all of it', toolUses: [] }] } as any)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(70 * 60000)
  expect((await bandText($)).text).toBe(undefined)
})

test('off: no row, no timers, and no toast after the pause (0.9.81: the notice at the prompt went)', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = offers(on, { config: JSON.stringify({ compactAsk: false }) })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 540000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toBe(undefined)
  await clock.advance(70 * 60000)
  expect((await bandText($)).text).toBe(undefined)
  const r = await $.prompt.submit({ text: 'after lunch', asUser: true })
  expect(seen.compacts).toEqual([])
  expect(seen.toasts).toEqual([])
  expect(r.text).toBe('after lunch')
})

test('an older engine without the band, the timers or compaction: nothing throws, no toast, the prompt unchanged', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const order: string[] = []
  const entered = prompts(on, order)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 540000))
  // no ui.invalidate and no session.compact beneath: nothing throws
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(70 * 60000)
  const r = await $.prompt.submit({ text: 'later', asUser: true })
  expect(r.text).toBe('later')
  expect(entered.at(-1)).toBe('later')
  expect(order.filter(o => o.startsWith('toast')).length).toBe(0)
})

test('each level in words that say which side of the budget line the week is', async () => {
  // the pane's words (0.9.81): its levelText in lower case, one set wherever a level is said
  expect(['ahead', 'on pace', 'over', 'throttle', 'stop'].map(levelPhrase)).toEqual(['within budget', 'within budget', 'close to budget', 'far over budget', 'the week is nearly used'])
  // the pane's headline by the week's own points (0.9.91, the user's bands): close up to 5 over, over up to 10, far over past it
  const paneWords = [[10, 20, 'ahead'], [21, 20, 'over'], [27, 20, 'throttle'], [32, 20, 'throttle'], [96, 80, 'stop']].map(([all, line, level]) => paneModel({ j: { all, line, level, weekLevel: level } as any }))
  expect(paneWords.map(m => m.levelText.split(' · ')[0])).toEqual(['Within budget', 'Close to budget', 'Over budget', 'Far over budget', 'The week is nearly used'])
  expect(paneWords.map(m => m.tone)).toEqual(['ok', 'close', 'over', 'far', 'stop'])
  expect(TONE_WORDS).toEqual({ ok: 'Within budget', close: 'Close to budget', over: 'Over budget', far: 'Far over budget', stop: 'The week is nearly used' })
  // within and close to budget the words are the levels' own
  expect(['ahead', 'over', 'stop'].map(levelPhrase)).toEqual([0, 1, 4].map(i => paneWords[i].levelText.split(' · ')[0]).map(w => w[0].toLowerCase() + w.slice(1)))
  // a level the module does not know yet is shown as it comes
  expect(levelPhrase('hold')).toBe('hold')
})

// ---- subagents at work ----

// the engine beneath for agents: each spawn answered with the model and an
// id, the engine's list of agents (null: an engine without one), the toasts
const agentEngine = (on: any, opts: { list?: () => { id: string; status: string }[] | null; config?: string } = {}) => {
  const seen = { toasts: [] as string[], n: 0 }
  on('agent.spawn', (_: unknown, e: any) => ({ model: e.model === 'haiku' ? 'claude-haiku-5-5' : e.model === 'opus' ? 'claude-opus-5-5' : 'claude-sonnet-5-5', agentId: 'ag' + (++seen.n) }))
  on('agent.list', () => {
    const l = opts.list ? opts.list() : []
    if (l === null) throw new Error('no list')
    return { value: l.map(a => ({ description: '', type: 'x', ...a })) }
  })
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => ({ value: opts.config !== undefined && /[\\/]\.claude[\\/]pacing[\\/]config\.json$/.test(String(e.path)) ? opts.config : '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  return seen
}
const spawn = ($: any, type: string, model = 'haiku', background = false, description = 'a task') =>
  $.agent.spawn({ prompt: 'p', description, subagentType: type, model, background } as any)

test('one agent: a toast when it starts, the line leads with the count, the assignment in the toasts, a toast when it ends, then the plain line', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })

  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
  await spawn($, 'pacing:reader')
  expect(seen.toasts).toEqual(['▶️ reader is running "a task" on Haiku 5.5.'])
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  // it refreshes while it runs
  await clock.advance(3 * 60000)
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  expect(seen.toasts.at(-1)).toMatch(/^✅ reader is done with "a task" after 3m, \d+k tokens; nothing else is running\.$/)
  // the plain line again, the agent's spend in its tier split
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
})

test('with the pane on show: no toast that an agent started, still runs or is done (the pane lists them)', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  let panes: any[] = [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }]
  on('ui.panes', () => ({ value: panes }))
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  await clock.advance(6 * 60000)
  expect(seen.toasts).toEqual([])
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  expect(seen.toasts).toEqual([])
  // behind another tab, or waiting undrawn: the pane shows nothing, so the toasts are back
  panes = [{ id: PANE_ID, title: PANE_TITLE, isShown: false, isFocused: false, isPlaced: true }]
  await spawn($, 'pacing:reader')
  expect(seen.toasts.at(-1)).toMatch(/^▶️ reader is running/)
})
test('several agents: counted in the line; no toast while they run (0.9.81: the one every 5 minutes went); the line follows as each ends', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const live = new Set(['ag1', 'ag2'])
  const seen = agentEngine(on, { list: () => [...live].map(id => ({ id, status: 'running' })) })

  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  await clock.advance(40 * 1000)
  await spawn($, 'pacing:implementer', 'opus')
  expect(seen.toasts.at(-1)).toBe('▶️ implementer is running "a task" on Opus 5.5; reader is also running.')
  // two that "are running" with their times, beside the budget: the usage has no room
  expect(status.at(-1)).toBe('⏳ 2 Subagents running · Budget: 10% · usage: Weekly 10% Fable 40%')

  const said = seen.toasts.length
  await clock.advance(4 * 60000 + 30 * 1000)
  await clock.advance(5 * 60000)
  expect(seen.toasts.length).toBe(said)
  expect(seen.toasts.filter(t => t.includes('still running:') || t.startsWith('⏳'))).toEqual([])

  live.delete('ag1')
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  expect(seen.toasts.at(-1)).toMatch(/^✅ reader is done with "a task" after 10m, \d+k tokens; implementer is still running\.$/)
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
})

test('the count never sticks: the main turn ends its foreground agents, the engine\'s list ends the rest, a new session starts with none', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const live = new Set(['ag1', 'ag2'])
  agentEngine(on, { list: () => [...live].map(id => ({ id, status: 'running' })) })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'pacing-status' } }))

  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  await spawn($, 'general-purpose', 'sonnet', true)
  // the main turn ends: the foreground reader with it, though no end was heard
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(status.at(-1)).toMatch(/^⏳ 1 Subagent running · Budget: 10%/)
  // the engine lists the background one as done: gone at the next refresh
  live.clear()
  await clock.advance(30 * 1000)
  expect(status.at(-1)).toMatch(/^Budget: 10% · usage: Weekly 10% Fable 40%$/)

  live.add('ag3')
  await spawn($, 'pacing:verifier')
  expect(status.at(-1)).toMatch(/^⏳ 1 Subagent running/)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await $.session.measure(measure(11))
  expect(status.at(-1)).not.toContain('⏳')
})

test('a background agent after the turn ended: a row above the prompt, under the offer to compact, never over it', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const live = new Set(['ag1'])
  agentEngine(on, { list: () => [...live].map(id => ({ id, status: 'running' })) })
  on('session.compact', () => ({ messages: [{ role: 'assistant', text: 's', toolUses: [] }], tokensAfter: 40000 }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  let paneUp = false
  on('ui.panes', () => ({ value: paneUp ? [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] : [] }))

  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await spawn($, 'pacing:researcher', 'sonnet', true)
  await clock.advance(2 * 60000)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const ui = await $.ui.mount(BAND)
  const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text)
  await ui.unmount()
  expect(texts).toEqual(['🗜️ This session is 420k tokens. Compacting now makes every later turn cheaper.', 'In the background: ⏳ researcher is running: a task 2m'])
  // while a turn runs, neither shows
  const busy = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true } })
  expect(await busy.find({ type: 'Text' })).toBeFalsy()
  await busy.unmount()
  // with pacing's pane in view the row goes: the pane lists the agent (the user's word, 0.9.80)
  paneUp = true
  const panes = await $.ui.mount(BAND)
  const left = (await panes.findAll({ type: 'Text' })).map((t: any) => t.text)
  await panes.unmount()
  expect(left).toEqual(['🗜️ This session is 420k tokens. Compacting now makes every later turn cheaper.'])
})

test('notify off: no toasts; the line still shows the agents', async ($, on) => {
  const status = engine(on)
  big(on)
  mock.clock(on, { now: T0 })
  const seen = agentEngine(on, { config: JSON.stringify({ agentNotices: false }), list: () => [{ id: 'ag1', status: 'running' }] })
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  expect(seen.toasts).toEqual([])
})

// (two hours of the mock clock take about 2 s alone and passed 5 s while the
// release ran its three checks at once, at 0.9.50 and twice at 0.9.51: its
// own, longer, time)
test('an older engine without the agents list or timers: the line still counts, and a background agent is let go after two hours', { timeoutMs: 20000 }, async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  agentEngine(on, { list: () => null })
  await $.session.measure(measure(10))
  await spawn($, 'general-purpose', 'sonnet', true)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(status.at(-1)).toMatch(/^⏳ 1 Subagent running/)
  await clock.advance(121 * 60000)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(status.at(-1)).toMatch(/^Budget: 10% · usage: Weekly 10% Fable 40%$/)
})

// the whole line within LINE_MAX while agents run, at every level and length
const A = (type: string, mins: number, model = 'claude-haiku-5-5', effort?: string, description?: string) => ({ id: type + mins, type, model, effort, description, startedAt: T0 - mins * 60000, background: false })
const LONGEST_MIX = [1, 2, 3, 4, 5, 6, 7, 8].map(tier => ({ tier, share: 12 })).concat([{ tier: 'Other' as any, share: 4 }])
const FAR = { all: 100, line: 46.7, ofBudget: 214, left: { points: -53.3, tokens: -4530500 }, level: 'throttle', premium: 100, premiumLabel: 'Fable 5.2', premiumAt: null }
const SETS = {
  one: [A('pacing:reader', 3, 'claude-haiku-5-5', 'medium')],
  two: [A('pacing:reader', 3), A('pacing:implementer', 1, 'claude-opus-5-5', 'high')],
  six: [A('general-purpose', 12), A('someplugin:very-long-agent-name', 9), A('pacing:implementer', 7), A('pacing:verifier', 5), A('Explore', 3), A('pacing:researcher', 1)],
}
// the same agents, each with an assignment, a step and a history
const LONG_TASK = 'Auto-reload on plugin update when the desktop app has installed a new version of the plugin'
const described = (list: any[], description = LONG_TASK) => list.map(a => ({ ...a, description, step: 'on the web', runs: [4 * 60000, 5 * 60000, 6 * 60000] }))

test('with 1, 2, 3 and 6 agents, long names and assignments, far over budget: the line keeps within 75, or 70 in the desktop app, and holds their count, the budget and the usage', async () => {
  const longest = { [LINE_MAX]: '', [LINE_MAX_NARROW]: '' } as Record<number, string>
  const three = [...SETS.two, A('pacing:verifier', 0.5)]
  for (const max of [LINE_MAX, LINE_MAX_NARROW]) {
    for (const plain of [SETS.one, SETS.two, three, SETS.six]) {
      for (const list of [plain, described(plain), described(plain, 'Read the logs')]) {
        for (const [j, self] of [[FAR, null], [FAR, 'Other'], [{ ...FAR, level: 'stop', ofBudget: 999, left: { points: -99.9, tokens: -12345678 } }, 'Other'], [{ ...FAR, level: 'ahead', ofBudget: 77, left: { points: 10.7, tokens: 850000 } }, 1]] as const) {
          const s = statusText(j as any, LONGEST_MIX, self as any, T0, list as any, max)
          if (chars(s) > chars(longest[max])) longest[max] = s
          expect(chars(s)).toBeLessThanOrEqual(max)
          expect(s.startsWith('⏳') || s.includes(' · ⏳')).toBe(true)
          // their count, never a name: who runs is the toasts', the row's and /pacing-status's
          expect(s).toMatch(new RegExp('(⏳ ' + list.length + ' Subagents?( running)?|⏳' + list.length + ') · '))
          expect(list.some(a => s.includes(roleOf(a.type)))).toBe(false)
          expect(s).toContain(budgetText(j))
          expect(s).toContain('usage: Weekly ')
          // the agents, then the budget share, then the usage: a cut by the app takes the least important end
          expect(s.indexOf('⏳')).toBeLessThan(s.indexOf('Budget'))
          expect(s.indexOf('Budget')).toBeLessThan(s.indexOf('usage:'))
        }
      }
    }
  }
  // the width: a line of 75 characters was seen whole in a footer; the desktop app's footer in a normal window has room for about 70
  expect(LINE_MAX).toBe(75)
  expect(LINE_MAX_NARROW).toBe(70)
  expect(longest[LINE_MAX]).toBe('⏳ 1 Subagent running · Budget tokens: -4.5M · usage: Weekly 100% Fable 100%')
  expect(longest[LINE_MAX_NARROW]).toBe('sub · ⏳ 1 Subagent running · Budget tokens: -4.5M · usage: Weekly 100%')
  // more than one beside the longest budget: without "running"; in less room the bare count; in less still the bare count all the same, past the room, the budget and the usage whole
  const farthest = { ...FAR, left: { points: -99.9, tokens: -12345678 } } as any
  expect(statusText(farthest, [], null, T0, SETS.two as any, LINE_MAX_NARROW)).toBe('⏳ 2 Subagents · Budget tokens: -12.3M · usage: Weekly 100% Fable 100%')
  expect(statusText(farthest, [], null, T0, SETS.two as any, 60)).toBe('⏳2 · Budget tokens: -12.3M · usage: Weekly 100% Fable 100%')
  expect(statusText(farthest, [], null, T0, SETS.two as any, 40)).toBe('⏳2 · Budget tokens: -12.3M · usage: Weekly 100% Fable 100%')
  expect(statusText(farthest, [], null, T0, [], 40)).toBe('Budget tokens: -12.3M · usage: Weekly 100% Fable 100%')
  // the line never shows an assignment, whatever the room; where one shows (the toasts, the row) it is never longer than TASK_MAX
  expect(TASK_MAX).toBe(60)
  expect(agentPart(described(SETS.one as any), T0, 500)).toBe('⏳ 1 Subagent running')
  expect(backgroundText(described(SETS.one as any), T0, 500)).toBe('In the background: ⏳ reader: Auto-reload on plugin update when the desktop app has insta…, on the web ~60%, 3m')
  expect(roleOf('general-purpose')).toBe('general')
  expect(roleOf('someplugin:very-long-agent-name')).toBe('very-long-a…')
})
test('the toasts and the row are one line each, within 120, however many run and however long the assignment; Agent only for more than one', async () => {
  const six = SETS.six as any
  const twelve = [...six, ...six.map((a: any) => ({ ...a, id: a.id + 'b' }))]
  expect(MSG_MAX).toBe(120)
  for (const list of [six, described(six), twelve, described(twelve)]) {
    const msgs = [startedText(list[1], list), doneText(list[1], 9 * 60000, 123456, list.slice(2)), backgroundText(list, T0), backgroundText(list, T0, 40)]
    for (const m of msgs) {
      expect(chars(m)).toBeLessThanOrEqual(MSG_MAX)
      expect(m).not.toContain('\n')
    }
  }
  // an agent without a description has no assignment part
  expect(startedText(SETS.one[0] as any, SETS.one as any)).toBe('▶️ reader is running on Haiku 5.5 medium.')
  expect(startedText(SETS.two[1] as any, SETS.two as any)).toBe('▶️ implementer is running on Opus 5.5 high; reader is also running.')
  expect(doneText(six[1], 9 * 60000, 123456, six.slice(2))).toBe('✅ very-long-a… is done after 9m, 123k tokens; 4 Subagents are still running.')
  expect(doneText(SETS.two[0] as any, 60000, 1000, [SETS.two[1]] as any)).toBe('✅ reader is done after 1m, 1k tokens; implementer is still running.')
  expect(backgroundText(six, T0, 43)).toBe('⏳ 6 Subagents are running in the background')
  // a long assignment: who else runs goes first, then the assignment's end
  const long = described(SETS.two as any)
  expect(startedText(long[1], long)).toBe('▶️ implementer is running "Auto-reload on plugin update when the desktop app has insta…" on Opus 5.5 high.')
  expect(doneText(long[1], 3 * 60000, 41000, [long[0]])).toBe('✅ implementer is done with "Auto-reload on plugin update when the desktop app has insta…" after 3m.')
})
// ---- an estimate of a running agent's progress ----

test('the estimate: none under three runs, the median of the rest, never above 95 % while it runs', async () => {
  const m = 60000
  expect(estimateOf([], 3 * m)).toBe(null)
  expect(estimateOf([5 * m, 5 * m], 3 * m)).toBe(null)
  expect(estimateOf([4 * m, 5 * m, 6 * m], 3 * m)).toBe(60)
  // the median, not the mean: one long run does not drag it
  expect(estimateOf([4 * m, 5 * m, 6 * m, 60 * m], 3 * m)).toBe(55)
  expect(median([1, 9, 2])).toBe(2)
  expect(median([1, 2, 3, 10])).toBe(2.5)
  expect(estimateOf([4 * m, 5 * m, 6 * m], 5 * m)).toBe(95)
  expect(estimateOf([4 * m, 5 * m, 6 * m], 50 * m)).toBe(95)
})

test('the log keeps only the recent runs of each type', async () => {
  let runs: number[] = []
  for (let i = 1; i <= 25; i++) runs = keepRuns(runs, i)
  expect(runs.length).toBe(RUNS_KEPT)
  expect(runs[0]).toBe(6)
  expect(runs.at(-1)).toBe(25)
})

// three earlier reader runs of 4, 5 and 6 minutes
const HISTORY = { 'pacing:reader': [4 * 60000, 5 * 60000, 6 * 60000] }

// an implementer two minutes into "Auto-reload on plugin update", editing,
// 60 % by its type's history; a reader and a verifier beside it
const IMPL = { id: 'i', type: 'pacing:implementer', model: 'claude-fable-5-2', effort: 'high', description: 'Auto-reload on plugin update', startedAt: T0 - 2 * 60000, background: false, runs: [3 * 60000, 200000, 4 * 60000], step: 'editing' } as any
const READER = { id: 'r', type: 'pacing:reader', model: 'claude-haiku-5-5', effort: 'medium', description: 'Read the test logs', startedAt: T0 - 3 * 60000, background: false, runs: HISTORY['pacing:reader'], step: 'searching' } as any
const VERIFIER = { id: 'v', type: 'pacing:verifier', model: 'claude-haiku-5-5', effort: 'medium', description: 'Run the suite', startedAt: T0 - 30000, background: false, runs: [], step: null } as any
const J77 = { ...FAR, level: 'ahead', ofBudget: 77, left: { points: 10.7, tokens: 850000 } } as any
// the same implementer where its kind has no finished runs yet: no usual length, no time left
const FIRST = { ...IMPL, runs: [] } as any

test('the forms the user approved: the line with the count alone (0.9.13), the toasts with the assignment, word for word after the icon', async () => {
  // the status line: how many run, nothing of who they are or what they do
  expect(statusText(J77, [], null, T0, [IMPL])).toBe('⏳ 1 Subagent running · Budget tokens: 850K · usage: Weekly 100% Fable 100%')
  expect(agentPart([{ ...IMPL, step: null, runs: [] }], T0, 80)).toBe('⏳ 1 Subagent running')
  expect(agentPart([{ ...IMPL, part: { done: 2, total: 4, said: true } }, READER], T0, 80)).toBe('⏳ 2 Subagents running')
  // the toasts keep the assignment
  expect(startedText(FIRST, [FIRST])).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high.')
  // and the others of the same shape
  expect(startedText(FIRST, [FIRST, READER])).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high; reader is also running.')
  expect(startedText(FIRST, [FIRST, READER, VERIFIER])).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high; reader and verifier are also running.')
  expect(startedText(FIRST, [FIRST, READER, VERIFIER, { ...VERIFIER, id: 'w' }])).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high; 3 Subagents are also running.')
  expect(doneText(IMPL, 3 * 60000, 41000, [])).toBe('✅ implementer is done with "Auto-reload on plugin update" after 3m, 41k tokens; nothing else is running.')
  expect(doneText(IMPL, 3 * 60000, 41000, [READER])).toBe('✅ implementer is done with "Auto-reload on plugin update" after 3m, 41k tokens; reader is still running.')
  expect(doneText(IMPL, 3 * 60000, 41000, [READER, VERIFIER, { ...VERIFIER, id: 'w' }])).toBe('✅ implementer is done with "Auto-reload on plugin update" after 3m, 41k tokens; 3 Subagents are still running.')
})

test('the agent part as the room shrinks: the count with "running", then without it, then the bare count; side sessions counted in', async () => {
  const one = [IMPL], two = [IMPL, READER], three = [IMPL, READER, VERIFIER]
  expect(agentPart(one, T0, 200)).toBe('⏳ 1 Subagent running')
  expect(agentPart(one, T0, 20)).toBe('⏳ 1 Subagent running')
  expect(agentPart(one, T0, 19)).toBe('⏳ 1 Subagent')
  expect(agentPart(one, T0, 12)).toBe('⏳ 1 Subagent')
  expect(agentPart(one, T0, 11)).toBe('⏳1')
  expect(agentPart(two, T0, 21)).toBe('⏳ 2 Subagents running')
  expect(agentPart(two, T0, 20)).toBe('⏳ 2 Subagents')
  expect(agentPart(two, T0, 13)).toBe('⏳ 2 Subagents')
  expect(agentPart(two, T0, 12)).toBe('⏳2')
  expect(agentPart(three, T0, 80)).toBe('⏳ 3 Subagents running')
  expect(agentPart([], T0, 80)).toBe('')
  // nothing of a name, a step, a time, a progress or an assignment, at any width
  for (let room = 2; room <= 160; room++) {
    for (const list of [one, two, three]) {
      const p = agentPart(list, T0, room)
      expect(chars(p)).toBeLessThanOrEqual(Math.max(room, 2))
      expect(p).toMatch(/^⏳( \d+ Subagents?( running)?|\d+)$/)
    }
  }
})

test('the line in a terminal (75) and in the desktop app (70): the budget and the usage always whole, the agents in what is left', async () => {
  const two = [IMPL, READER]
  const J = { all: 36, premium: 40, premiumLabel: 'Fable 5.2', left: { points: 10.7, tokens: 850000 }, level: 'ahead' } as any
  // the terminal
  expect(statusText(J, [], null, T0, [])).toBe('Budget tokens: 850K · usage: Weekly 36% Fable 40%')
  expect(statusText(J, [], null, T0, [IMPL])).toBe('⏳ 1 Subagent running · Budget tokens: 850K · usage: Weekly 36% Fable 40%')
  expect(statusText(J77, [], null, T0, [IMPL, READER, VERIFIER])).toBe('⏳ 3 Subagents running · Budget tokens: 850K · usage: Weekly 100% Fable 100%')
  // the desktop app: only "running" goes, never the budget or the usage
  expect(statusText(J, [], null, T0, [], LINE_MAX_NARROW)).toBe('Budget tokens: 850K · usage: Weekly 36% Fable 40%')
  expect(statusText(J, [], null, T0, [IMPL], LINE_MAX_NARROW)).toBe('⏳ 1 Subagent · Budget tokens: 850K · usage: Weekly 36% Fable 40%')
  expect(statusText(J, [], null, T0, two, LINE_MAX_NARROW)).toBe('⏳ 2 Subagents · Budget tokens: 850K · usage: Weekly 36% Fable 40%')
  expect(statusText({ ...J, left: { points: -2, tokens: -120000 } }, [], null, T0, two, LINE_MAX_NARROW)).toBe('⏳ 2 Subagents · Budget tokens: -120K · usage: Weekly 36% Fable 40%')
  // before a rate is learned, the points: "Budget:" without the word tokens
  expect(statusText({ ...J, left: { points: 4.6, tokens: null } }, [], null, T0, [IMPL], LINE_MAX_NARROW)).toBe('⏳ 1 Subagent running · Budget: 5% · usage: Weekly 36% Fable 40%')
  // the usage whole beside the longest budget, in a terminal too: the agents give way
  const ten = Array.from({ length: 10 }, (_, i) => ({ ...READER, id: 'r' + i }))
  expect(statusText({ ...FAR, left: { points: -99.9, tokens: -12345678 } } as any, [], null, T0, ten)).toBe('⏳ 10 Subagents · Budget tokens: -12.3M · usage: Weekly 100% Fable 100%')
  // a side session's "sub" where it costs the agents nothing
  expect(statusText({ ...J, spawned: true }, [], null, T0, [], LINE_MAX_NARROW)).toBe('sub · Budget tokens: 850K · usage: Weekly 36%')
  expect(statusText({ ...J, spawned: true }, [], null, T0, [IMPL], LINE_MAX_NARROW)).toBe('sub · ⏳ 1 Subagent running · Budget tokens: 850K · usage: Weekly 36%')
  expect(statusText({ ...J, spawned: true, left: { points: -2, tokens: -120000 } }, [], null, T0, two, LINE_MAX_NARROW)).toBe('sub · ⏳ 2 Subagents running · Budget tokens: -120K · usage: Weekly 36%')
  expect(statusText({ ...J, spawned: true, left: { points: -99.9, tokens: -12345678 } }, [], null, T0, two, LINE_MAX_NARROW)).toBe('⏳ 2 Subagents running · Budget tokens: -12.3M · usage: Weekly 36%')
  // the room by the surfaces that draw the session: the narrowest counts
  expect(lineMaxOf(['terminal'])).toBe(LINE_MAX)
  expect(lineMaxOf(['desktop'])).toBe(LINE_MAX_NARROW)
  expect(lineMaxOf(['terminal', 'desktop'])).toBe(LINE_MAX_NARROW)
  expect(lineMaxOf(['mobile'])).toBe(LINE_MAX_NARROW)
  expect(lineMaxOf(['vscode'])).toBe(LINE_MAX)
  expect(lineMaxOf([])).toBe(LINE_MAX)
  expect(lineMaxOf(undefined)).toBe(LINE_MAX)
})

test('an agent without a description has no assignment part, in the line, the row or the toasts', async () => {
  const bare = [{ ...READER, description: undefined }]
  expect(agentPart(bare, T0, 80)).toBe('⏳ 1 Subagent running')
  expect(statusText(J77, [], null, T0, bare)).toBe('⏳ 1 Subagent running · Budget tokens: 850K · usage: Weekly 100% Fable 100%')
  expect(startedText(bare[0], bare)).toBe('▶️ reader is running on Haiku 5.5 medium, about 5m.')
  expect(doneText(bare[0], 3 * 60000, 41000, [])).toBe('✅ reader is done after 3m, 41k tokens; nothing else is running.')
  expect(backgroundText(bare, T0)).toBe('In the background: ⏳ reader searching ~60%, 3m')
  // a description over several lines is one line, where it shows
  expect(backgroundText([{ ...READER, description: 'Read\n  the logs', step: null, runs: [] }], T0)).toBe('In the background: ⏳ reader is running: Read the logs 3m')
})

test('the row above the prompt shrinks in one order, one line within 120', async () => {
  const two = [IMPL, READER], three = [IMPL, READER, VERIFIER]
  // the row above the prompt keeps the assignment: it has more room than the status line
  expect(backgroundText([IMPL], T0)).toBe('In the background: ⏳ implementer: Auto-reload on plugin update, editing ~60%, 2m')
  expect(backgroundText([{ ...IMPL, step: null, runs: [] }], T0)).toBe('In the background: ⏳ implementer is running: Auto-reload on plugin update 2m')
  expect(backgroundText(two, T0)).toBe('In the background: ⏳ implementer: Auto-reload on plugin update, editing 2m, ⏳ reader: Read the test logs, searching 3m')
  expect(backgroundText(two, T0, 117)).toBe('In the background: ⏳ implementer is running: Auto-reload on plugin up… 2m, ⏳ reader is running: Read the test logs 3m')
  expect(backgroundText(two, T0, 75)).toBe('In the background: ⏳ implementer is running 2m, ⏳ reader is running 3m')
  expect(backgroundText(two, T0, 60)).toBe('In the background: ⏳ implementer, ⏳ reader')
  expect(backgroundText(two, T0, 41)).toBe('⏳ 2 Subagents are running')
  expect(backgroundText(two, T0, 24)).toBe('⏳ 2 Subagents')
  for (const m of [backgroundText(three, T0), backgroundText(two, T0, 50)]) {
    expect(chars(m)).toBeLessThanOrEqual(MSG_MAX)
    expect(m).not.toContain('\n')
  }
  expect(stepOf('Grep')).toBe('searching')
  expect(stepOf('Bash')).toBe('running')
  expect(stepOf('mcp__x__y')).toBe('a tool')
})
test('in a session: the history from the store gives the estimate, the agent\'s own tool call its step, its end the next history', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  let store: any = JSON.parse(JSON.stringify(HISTORY))
  on('store.get', (_: unknown, e: any) => ({ value: e.key === 'agentRuns' ? JSON.parse(JSON.stringify(store)) : undefined }))
  on('store.set', (_: unknown, e: any) => { if (e.key === 'agentRuns') store = e.value; return { value: undefined } })
  on('tool.call', () => ({ result: {} }))

  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  await clock.advance(3 * 60000)
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  await $.tool.call({ tool: 'Grep', pattern: 'x', agentId: 'ag1' } as any)
  await clock.advance(2 * 60000)
  // capped at 95 % at the median and past it; no toast while it runs
  expect(seen.toasts.at(-1)).toBe('▶️ reader is running "a task" on Haiku 5.5, about 5m.')
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  // /pacing-status: the same order, and the model the agent runs on
  expect((await $.command.run({ command: 'pacing-status', args: '' } as any)).text.split('\n')[1]).toBe('Running: reader: a task, searching ~95%, 5m (Haiku 5.5)')
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  expect(store['pacing:reader']).toEqual([4 * 60000, 5 * 60000, 6 * 60000, 5 * 60000])
})

test('an engine without a store: no estimate, the time as before', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  await clock.advance(3 * 60000)
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
})

// ---- an offer to switch the session's model or effort ----

const REC_OPUS_HIGH = { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'high' }
const switchReading = (extra: Record<string, unknown> = {}) => answer('ahead', 10, { premiumModelId: 'claude-fable-5-2', recommend: { model: 'claude-fable-5-2', label: 'Fable 5.2', effort: 'high' }, ...extra })
// the engine beneath for a switch: the commands run, what the session runs
// on (it follows /model and /effort), the box filled, the toasts, the config
// (`read`: what the session read answers instead; `failRun` may change as the test goes)
const switchEngine = (on: any, opts: { model?: string; effort?: string; config?: string; failRun?: boolean | (() => boolean); sticky?: boolean; busy?: Promise<void>; read?: () => string | undefined } = {}) => {
  const seen = { runs: [] as string[], fills: [] as string[], toasts: [] as string[], ms: [] as (number | undefined)[], model: opts.model ?? 'claude-fable-5-2', effort: opts.effort ?? 'high' }
  on('command.run', async (_: unknown, e: any) => {
    if (typeof opts.failRun === 'function' ? opts.failRun() : opts.failRun) throw new Error('no such command here')
    seen.runs.push('/' + e.command + ' ' + e.args)
    // a busy session runs a queued command only once it is free
    if (opts.busy) await opts.busy
    if (!opts.sticky && e.command === 'model') seen.model = e.args
    if (!opts.sticky && e.command === 'effort') seen.effort = e.args
    return { text: 'ok' }
  })
  on('session.model', () => ({ value: opts.read ? opts.read() : seen.model }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'CLAUDE_EFFORT' ? seen.effort : e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => ({ value: opts.config !== undefined && /[\\/]\.claude[\\/]pacing[\\/]config\.json$/.test(String(e.path)) ? opts.config : '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), seen.ms.push(e.timeoutMs), { value: undefined }))
  on('prompt.fill', (_: unknown, e: any) => (seen.fills.push(e.text), { isFilled: true }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  return seen
}
const switchText = async ($: any) => {
  const ui = await $.ui.mount(BAND)
  const t = await ui.find({ type: 'Text' })
  await ui.unmount()
  return t?.text as string | undefined
}

test('the switch: another model only in words, for a session on the per-model meter\'s model while it is out or held 20 points or more over its line; a row only for more effort than recommended', async () => {
  const base = { premiumModelId: 'claude-fable-5-2', premiumLabel: 'Fable 5.2', recommend: REC_OPUS_HIGH, line: 70 }
  expect(switchOffer({ ...base, premiumOut: true }, 'claude-fable-5-2', 'high')).toMatchObject({ kind: 'out', urgent: true, say: true, icon: '🔴', text: 'Pick Opus 5.5 high in the model menu: Fable 5.2 is out until the reset.' })
  expect(HELD_SWITCH_AT).toBe(20)
  expect(switchOffer({ ...base, premiumHeld: true, premium: 90 }, 'claude-fable-5-2', 'high')).toMatchObject({ kind: 'held', urgent: true, say: true, icon: '⚠️', text: 'Pick Opus 5.5 high in the model menu: Fable 5.2\'s meter is over its budget line. Fable stays for hard tasks.' })
  // held only 10 points over: the subagents take the work, nothing said
  expect(switchOffer({ ...base, premiumHeld: true, premium: 80 }, 'claude-fable-5-2', 'high')).toBe(null)
  // out or held, on another model: nothing
  expect(switchOffer({ ...base, premiumOut: true }, 'claude-sonnet-5-5', 'high')).toBe(null)
  expect(switchOffer({ ...base, premiumHeld: true, premium: 90 }, 'claude-sonnet-5-5', 'high')).toBe(null)
  // another model than recommended, nothing out or held: nothing (the plugin moves work to subagents itself)
  const medium = { ...base, recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }
  expect(switchOffer(medium, 'claude-fable-5-2', 'high')).toBe(null)
  // the recommended model at more effort than recommended: the effort row, calm
  expect(switchOffer(medium, 'claude-opus-5-5', 'high')).toMatchObject({ kind: 'effort', urgent: false, say: false, icon: '🔁', model: 'claude-opus-5-5', effort: 'medium',
    text: 'Switch to medium effort: the reading recommends it.' })
  expect(switchOffer({ ...medium, all: 92 }, 'claude-opus-5-5', 'max')?.text).toBe('Switch to medium effort: the week is 22 points over its budget line.')
  expect(switchOffer({ ...medium, all: 60 }, 'claude-opus-5-5', 'high')?.text).toBe('Switch to medium effort: the reading recommends it.')
  // less effort than recommended, or the same: left alone
  expect(switchOffer(medium, 'claude-opus-5-5', 'low')).toBe(null)
  expect(switchOffer(medium, 'claude-opus-5-5', 'medium')).toBe(null)
  const step = { ...base, recommend: { model: 'claude-fable-5-2', label: 'Fable 5.2', effort: 'high' }, effortStep: { model: 'claude-fable-5-2', label: 'Fable 5.2', effort: 'medium' } }
  expect(switchOffer(step, 'claude-fable-5-2', 'high')).toBe(null)
  expect(switchOffer({ ...base, recommend: REC_OPUS_HIGH }, 'claude-opus-5-5', 'high')).toBe(null)
  expect(switchOffer(base, null as any, 'high')).toBe(null)
  expect(MODEL_SAY_GAP).toBe(2 * 60 * 60 * 1000)
})

test('Fable out: a toast that names the model menu, once per suggestion; no row, no Switch, no command', async ($, on) => {
  engine(on)
  mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading({ premiumOut: true, recommend: REC_OPUS_HIGH }) }))
  const seen = switchEngine(on, { effort: 'medium' })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.toasts).toEqual(['🔴 Pick Opus 5.5 high in the model menu: Fable 5.2 is out until the reset.'])
  expect(seen.ms).toEqual([TOAST_LONG])
  expect(await switchText($)).toBe(undefined)
  expect(await bandKeys($)).toEqual([])
  // the next turn's end says it no more
  await $.session.measure(measure(11))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.toasts.length).toBe(1)
  expect(seen.runs).toEqual([])
})

// 0.9.81 to 0.9.89 a session below the model above the ladder was told in
// a toast that it has room (budget.mjs recommends it for the session:
// premiumOff with recommend on that model). 0.9.90, the user's word: "there
// was a toast about switching to fable, though all those were gone".
const FABLE_ROOM = { premiumOff: true, premiumModelId: 'claude-fable-5-2', premiumLabel: 'Fable 5.2', recommend: { model: 'claude-fable-5-2', label: 'Fable 5.2', effort: 'high' }, line: 70, premium: 30 }
test('Fable has room: no offer for a session on another model, nor on Fable, out, held or on the ladder; however large the session', async () => {
  expect(switchOffer(FABLE_ROOM, 'claude-opus-5-5', 'high')).toBe(null)
  expect(switchOffer(FABLE_ROOM, 'claude-sonnet-5-5', 'medium')).toBe(null)
  expect(switchOffer(FABLE_ROOM, 'claude-fable-5-2', 'high')).toBe(null)
  expect(switchOffer({ ...FABLE_ROOM, premiumOut: true }, 'claude-opus-5-5', 'high')).toBe(null)
  expect(switchOffer({ ...FABLE_ROOM, premiumHeld: true }, 'claude-opus-5-5', 'high')).toBe(null)
  expect(switchOffer({ ...FABLE_ROOM, recommend: REC_OPUS_HIGH }, 'claude-opus-5-5', 'high')).toBe(null)
  expect(switchOffer({ ...FABLE_ROOM, premiumOff: false }, 'claude-opus-5-5', 'high')).toBe(null)
  expect(switchOffer(FABLE_ROOM, 'claude-opus-5-5', 'high', SWITCH_LARGE)).toBe(null)
})

test('Fable has room and the session runs on Opus: no toast and no row, that day or the next; nothing kept in the store, no command (0.9.90)', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading(FABLE_ROOM) }))
  const store: Record<string, unknown> = {}
  on('session.id', () => ({ value: 'local_s1' }))
  on('store.get', (_: unknown, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: unknown, e: any) => { store[e.key] = e.value; return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete store[e.key]; return { value: undefined } })
  const seen = switchEngine(on, { model: 'claude-opus-5-5', effort: 'high' })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(seen.toasts).toEqual([])
  expect(await switchText($)).toBe(undefined)
  expect(await bandKeys($)).toEqual([])
  // the next day, MODEL_SAY_GAP long past: nothing either
  await clock.advance(24 * 3600000)
  await $.session.measure(measure(11))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(seen.toasts).toEqual([])
  expect(await switchText($)).toBe(undefined)
  expect(await bandKeys($)).toEqual([])
  expect(Object.keys(store).filter(k => k.startsWith('room:'))).toEqual([])
  expect(seen.runs).toEqual([])
})

test('Fable held far, after Fable out: another suggestion, said only once MODEL_SAY_GAP has passed since the last', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let next = switchReading({ premiumOut: true, recommend: REC_OPUS_HIGH })
  on('process.run', () => ({ value: next }))
  const seen = switchEngine(on, { effort: 'medium' })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.toasts).toEqual(['🔴 Pick Opus 5.5 high in the model menu: Fable 5.2 is out until the reset.'])
  // held 20 points over its line (premium 40, line 20): a new suggestion, within the gap
  next = switchReading({ premiumHeld: true, recommend: REC_OPUS_HIGH })
  await clock.advance(31 * 60000)
  await $.session.measure(measure(11))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.toasts.length).toBe(1)
  expect(await switchText($)).toBe(undefined)
  // two hours after the first: said
  await clock.advance(MODEL_SAY_GAP - 31 * 60000)
  await $.session.measure(measure(12))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.toasts).toEqual(['🔴 Pick Opus 5.5 high in the model menu: Fable 5.2 is out until the reset.',
    '⚠️ Pick Opus 5.5 high in the model menu: Fable 5.2\'s meter is over its budget line. Fable stays for hard tasks.'])
  expect(seen.ms).toEqual([TOAST_LONG, TOAST_LONG])
  expect(await bandKeys($)).toEqual([])
  expect(seen.runs).toEqual([])
})

// One piece of advice in two hours (0.9.60): the toast that recommends a
// model and the level's keep one MODEL_SAY_GAP between them; the week nearly
// used waits for neither
test('one advice toast in MODEL_SAY_GAP: after a model is recommended a level risen to far over is no toast, after the gap it is and holds the next model toast back; the week nearly used always is', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let next = switchReading({ premiumOut: true, recommend: REC_OPUS_HIGH })
  on('process.run', () => ({ value: next }))
  const seen = switchEngine(on, { effort: 'medium' })
  // a reading at `pct`, `after` the last
  const reading = async (pct: number, extra: Record<string, unknown>, after = 31 * 60000) => {
    next = switchReading(extra)
    await clock.advance(after)
    await $.session.measure(measure(pct))
  }
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const model = '🔴 Pick Opus 5.5 high in the model menu: Fable 5.2 is out until the reset.'
  expect(seen.toasts).toEqual([model])
  // within two hours: far over is no toast; nor is a fall
  // (the words by the week's points over its line 20, the pane's bands: 0.9.91)
  await reading(11, { level: 'throttle', all: 27 })
  await reading(12, { level: 'over', all: 23 })
  expect(seen.toasts).toEqual([model])
  // two hours after the model toast, far over again: the toast
  await reading(13, { level: 'throttle', all: 27 }, MODEL_SAY_GAP - 62 * 60000)
  expect(seen.toasts).toEqual([model, '⚠️ close to budget -> over budget. Most work goes to Opus 5.5 medium subagents.'])
  // which holds a new model suggestion back for two hours
  await reading(14, { level: 'throttle', all: 27, premiumHeld: true, recommend: REC_OPUS_HIGH })
  await $.turn.complete(turn('claude-fable-5-2', 1))
  // and a rise again within them
  await reading(15, { level: 'over', all: 23 })
  await reading(16, { level: 'throttle', all: 32 })
  expect(seen.toasts.length).toBe(2)
  // the week nearly used: said inside the gap
  await reading(17, { level: 'stop' }, 60000)
  expect(seen.toasts.slice(2)).toEqual(['🔴 far over budget -> the week is nearly used. Wrap up.'])
  expect(seen.runs).toEqual([])
})

test('Fable out or held is nothing for a session the turns show on another model, whatever the session read says', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let next = switchReading({ premiumOut: true, recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } })
  on('process.run', () => ({ value: next }))
  // the session read says Fable 5.2; the turns' usage names Sonnet 5.5 (what the module goes by)
  const seen = switchEngine(on, { effort: 'high' })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-sonnet-5-5', 1))
  expect(await switchText($)).toBe(undefined)
  next = switchReading({ premiumHeld: true, recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } })
  await clock.advance(31 * 60000)
  await $.session.measure(measure(11))
  await $.turn.complete(turn('claude-sonnet-5-5', 1))
  expect(await switchText($)).toBe(undefined)
  expect(seen.toasts).toEqual([])
  expect(seen.runs).toEqual([])
})

// The user found a switch too many commands: only the part that differs runs.
test('Switch runs only what differs from what the session runs on: a model already set needs no /model, so the effort row runs /effort alone', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  const seen = switchEngine(on, { effort: 'high' })
  await $.prompt.submit({ text: 'work on', asUser: true })
  // the session is set to Opus 5.5 already (typed)
  await $.command.run({ command: 'model', args: 'claude-opus-5-5' } as any)
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  seen.runs.length = 0
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-switch' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.runs).toEqual(['/effort medium'])
  expect(seen.toasts.at(-1)).toBe('🔁 this session now runs on Opus 5.5 medium.')
  expect(await switchText($)).toBe(undefined)
})

// The effort row keeps the model: its press never needs the session's model
test('the effort row with the session\'s model not to be learned (no model on the request, a session read that fails or names none): the press runs /effort alone, and where it cannot run the box gets /effort', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let next = switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } })
  on('process.run', () => ({ value: next }))
  // no turn.step and no /model typed: only the turn's usage names Opus 5.5
  let read: () => string | undefined = () => { throw new Error('no session read here') }
  let fail = false
  const seen = switchEngine(on, { effort: 'high', read: () => read(), failRun: () => fail })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe('🔁 Switch to medium effort: the reading recommends it.')
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-switch' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.runs).toEqual(['/effort medium'])
  // no read-back: the commands are trusted
  await clock.advance(READ_BACK_LAG)
  expect(seen.toasts.at(-1)).toBe('🔁 this session now runs on Opus 5.5 medium.')
  // a new recommendation; the session read names nothing, and the command cannot run
  next = switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'low' } })
  read = () => undefined
  fail = true
  await clock.advance(31 * 60000)
  await $.session.measure(measure(11))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe('🔁 Switch to low effort: the reading recommends it.')
  const again = await $.ui.mount(BAND)
  await again.press({ key: 'pacing-switch' })
  await clock.advance(1)
  await again.unmount()
  expect(seen.fills).toEqual(['/effort low'])
  expect(seen.toasts.at(-1)).toBe('🔁 press Enter to switch to low effort.')
  expect(seen.runs).toEqual(['/effort medium'])
  expect([...seen.runs, ...seen.fills].filter(c => c.startsWith('/model'))).toEqual([])
})

test('what the main thread\'s last request carried counts as what the session runs on; a subagent\'s does not', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  // the session read says Fable 5.2 and CLAUDE_EFFORT medium
  const seen = switchEngine(on, { effort: 'medium' })
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null } as any })
  const step = async (extra: Record<string, unknown>) => {
    const s = ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, ...extra })
    for await (const _ of s) { /* drained */ }
  }
  await $.prompt.submit({ text: 'work on', asUser: true })
  await step({ model: 'claude-opus-5-5', effort: 'high' })
  // a subagent on another model and effort changes nothing
  await step({ model: 'claude-haiku-5-5', effort: 'low', agentId: 'a1' })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe('🔁 Switch to medium effort: the reading recommends it.')
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-switch' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.runs).toEqual(['/effort medium'])
})

test('a session on another model than the reading recommends gets no row, nothing out or held: the subagents take the work', async ($, on) => {
  engine(on)
  mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  switchEngine(on, { effort: 'medium' })
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null } as any })
  await $.prompt.submit({ text: 'work on', asUser: true })
  for await (const _ of ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, model: 'claude-fable-5-2', effort: 'high' })) { /* drained */ }
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(await switchText($)).toBe(undefined)
})

test('more effort than recommended, on the model the reading recommends: the effort row, dim, with a secondary Switch; less effort is no row', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  // the week 22 points over its line of 20
  on('process.run', () => ({ value: switchReading({ all: 42, recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  const seen = switchEngine(on, { model: 'claude-opus-5-5', effort: 'high' })
  await $.prompt.submit({ text: 'work on', asUser: true })
  // set to Opus 5.5 low by the commands (typed): less than recommended, no row
  await $.command.run({ command: 'model', args: 'claude-opus-5-5' } as any)
  await $.command.run({ command: 'effort', args: 'low' } as any)
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe(undefined)
  expect(await bandKeys($)).toEqual([])
  // high: more than recommended, the row
  await $.command.run({ command: 'effort', args: 'high' } as any)
  await $.turn.complete(turn('claude-opus-5-5', 1))
  seen.runs.length = 0
  const ui = await $.ui.mount(BAND)
  const t = await ui.find({ type: 'Text' })
  expect(t?.text).toBe('🔁 Switch to medium effort: the week is 22 points over its budget line.')
  expect([t?.props?.dimColor, t?.props?.color]).toEqual([true, undefined])
  expect((await ui.find({ type: 'Button', key: 'pacing-switch' }))?.props?.variant).toBe('secondary')
  await ui.unmount()
  expect(await bandKeys($)).toEqual(['pacing-switch', 'pacing-switch-not-now'])
  const pressed = await $.ui.mount(BAND)
  await pressed.press({ key: 'pacing-switch' })
  await clock.advance(1)
  await pressed.unmount()
  expect(seen.runs).toEqual(['/effort medium'])
  expect(seen.toasts.at(-1)).toBe('🔁 this session now runs on Opus 5.5 medium.')
})

test('Switch while the session is busy: the press is back at once, a toast says the switch waits, and it runs when the session is free', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  let free = () => {}
  const seen = switchEngine(on, { model: 'claude-opus-5-5', effort: 'high', busy: new Promise<void>(r => { free = r }) })
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null } as any })
  await $.prompt.submit({ text: 'work on', asUser: true })
  for await (const _ of ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, model: 'claude-opus-5-5', effort: 'high' })) { /* drained */ }
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  const said = seen.toasts.length
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-switch' })
  await ui.unmount()
  // nothing ran within the press, and the row is gone
  expect(seen.runs).toEqual([])
  expect(await switchText($)).toBe(undefined)
  await clock.advance(1)
  expect(seen.runs).toEqual(['/effort medium'])
  expect(seen.toasts.slice(said)).toEqual([])
  await clock.advance(RUN_WAIT)
  expect(seen.toasts.slice(said)).toEqual(['🔁 the switch to Opus 5.5 medium runs as soon as the session is free.'])
  expect(switchWaitText(REC_OPUS_HIGH)).toBe('🔁 the switch to Opus 5.5 high runs as soon as the session is free.')
  free()
  await clock.advance(1)
  expect(seen.runs).toEqual(['/effort medium'])
  expect(seen.toasts.slice(said)).toEqual(['🔁 the switch to Opus 5.5 medium runs as soon as the session is free.', '🔁 this session now runs on Opus 5.5 medium.'])
  // a switch that ran at once says nothing of waiting
  expect(RUN_WAIT).toBe(1500)
})

test('another model said in a large session says what a switch costs and to compact first; a small one, a model that is out and the effort row do not', () => {
  const base = { premiumModelId: 'claude-fable-5-2', premiumLabel: 'Fable 5.2', prices: PRICES, premiumHeld: true, premium: 95, line: 73.3, recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }
  const plain = 'Pick Opus 5.5 medium in the model menu: Fable 5.2\'s meter is over its budget line. Fable stays for hard tasks.'
  expect(SWITCH_LARGE).toBe(200000)
  // 250 000 tokens at Opus 5.5's $5 a million to store: $1.25
  expect(switchOffer(base, 'claude-fable-5-2', 'high', 250000)).toMatchObject({ kind: 'held', urgent: true, say: true, compactFirst: true,
    text: plain + ' A switch stores this session\'s 250k tokens again: compact first.' })
  expect(switchOffer({ ...base, tokenUsd: 8e-6 }, 'claude-fable-5-2', 'high', 250000)?.text)
    .toBe(plain + ' A switch stores this session\'s 250k tokens again (about 156K tokens of the budget): compact first.')
  expect(switchOffer({ ...base, tokenUsd: 8e-6, paceUsd: 2.5 }, 'claude-fable-5-2', 'high', 250000)?.text)
    .toBe(plain + ' A switch stores this session\'s 250k tokens again (about 30m of the budget): compact first.')
  // under 200 000 tokens, or a size not known: as before
  expect(switchOffer(base, 'claude-fable-5-2', 'high', 199999)).toMatchObject({ compactFirst: false, text: plain })
  expect(switchOffer(base, 'claude-fable-5-2', 'high')).toMatchObject({ compactFirst: false, text: plain })
  // out: the compaction would run on the model that is out
  expect(switchOffer({ ...base, premiumHeld: false, premiumOut: true }, 'claude-fable-5-2', 'high', 250000)).toMatchObject({ kind: 'out', compactFirst: false })
  // the effort row keeps the model: nothing stored again
  expect(switchOffer({ ...base, premiumHeld: false }, 'claude-opus-5-5', 'high', 250000)).toMatchObject({ kind: 'effort', compactFirst: false, text: 'Switch to medium effort: the reading recommends it.' })
})

test('once per suggestion: Not now holds until the recommendation changes', async ($, on) => {
  engine(on)
  let next = switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } })
  on('process.run', () => ({ value: next }))
  const clock = mock.clock(on, { now: T0 })
  const seen = switchEngine(on, { model: 'claude-opus-5-5', effort: 'high' })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text' }))?.text).toBe('🔁 Switch to medium effort: the reading recommends it.')
  await ui.press({ key: 'pacing-switch-not-now' })
  await ui.unmount()
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe(undefined)
  // a new recommendation is a new suggestion
  next = switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'low' } })
  await clock.advance(31 * 60000)
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe('🔁 Switch to low effort: the reading recommends it.')
  expect(seen.runs).toEqual([])
})

test('the switch that cannot run fills the box for the user to send; one that did not take says so', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  const seen = switchEngine(on, { model: 'claude-opus-5-5', effort: 'high', failRun: true })
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null } as any })
  await $.prompt.submit({ text: 'work on', asUser: true })
  for await (const _ of ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, model: 'claude-opus-5-5', effort: 'high' })) { /* drained */ }
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-switch' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.fills).toEqual(['/effort medium'])
  expect(seen.toasts.at(-1)).toBe('🔁 press Enter to switch to medium effort.')
  expect(switchedText(REC_OPUS_HIGH, 'claude-fable-5-2', 'high')).toBe('❌ the switch did not take; the session still runs on Fable 5.2. The model menu does it: Opus 5.5, effort high.')
})

test('one row at a time: Fable out is a toast, and the offer to compact has the band; a calm effort row waits behind the offer', async ($, on) => {
  engine(on)
  let next = switchReading({ premiumOut: true, recommend: REC_OPUS_HIGH })
  on('process.run', () => ({ value: next }))
  const clock = mock.clock(on, { now: T0 })
  const seen = switchEngine(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.toasts).toEqual(['🔴 Pick Opus 5.5 high in the model menu: Fable 5.2 is out until the reset.'])
  expect(await switchText($)).toBe('🗜️ This session is 420k tokens. Compacting now makes every later turn cheaper.')
  // the session on Opus 5.5 high, medium recommended: the effort row, under the offer
  next = switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } })
  await clock.advance(31 * 60000)
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe('🗜️ This session is 420k tokens. Compacting now makes every later turn cheaper.')
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-not-now' })
  await ui.unmount()
  expect(await switchText($)).toBe('🔁 Switch to medium effort: the reading recommends it.')
})

test('off, a session nobody typed in, or a reading without a recommendation: no switch row', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: switchReading({ premiumOut: true, recommend: REC_OPUS_HIGH }) }))
  switchEngine(on, { config: JSON.stringify({ switchAsk: false }) })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(await switchText($)).toBe(undefined)
})

test('a side session another session drives gets no switch row', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: switchReading({ premiumOut: true, recommend: REC_OPUS_HIGH }) }))
  switchEngine(on)
  await $.prompt.submit({ text: 'do the task', origin: { kind: 'peer' } } as any)
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(await switchText($)).toBe(undefined)
})

// the engine's store and the session's id, for what the module keeps
const storeEngine = (on: any) => {
  const store: Record<string, any> = {}
  on('session.id', () => ({ value: 'local_s1' }))
  on('store.get', (_: unknown, e: any) => ({ value: store[e.key] === undefined ? undefined : JSON.parse(JSON.stringify(store[e.key])) }))
  on('store.set', (_: unknown, e: any) => { store[e.key] = JSON.parse(JSON.stringify(e.value)); return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete store[e.key]; return { value: undefined } })
  return store
}
const FABLE_MEDIUM = { model: 'claude-fable-5-2', label: 'Fable 5.2', effort: 'medium' }

test('Switch: a read-back that names another model is read again after a moment, the commands trusted; the menu may lag where the model changed; the row does not come back', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  const clock = mock.clock(on, { now: T0 })
  // the engine goes on naming Fable 5.2 and CLAUDE_EFFORT high after the commands ran
  const seen = switchEngine(on, { effort: 'high', sticky: true })
  const store = storeEngine(on)
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null } as any })
  await $.prompt.submit({ text: 'work on', asUser: true })
  for await (const _ of ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, model: 'claude-opus-5-5', effort: 'high' })) { /* drained */ }
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-switch' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.runs).toEqual(['/effort medium'])
  // right after the press: no failure said, and no word yet
  expect(seen.toasts).toEqual([])
  await clock.advance(READ_BACK_LAG)
  expect(seen.toasts).toEqual(['🔁 this session now runs on Opus 5.5 medium.'])
  expect(switchKept(store['switch:local_s1'])).toEqual({ model: 'claude-opus-5-5', effort: 'medium' })
  // the next turn's usage names the model from here; the effort stays as set
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe(undefined)
  expect(switchKept(store['switch:local_s1'])).toEqual({ model: null, effort: 'medium' })
  // a command that answered with an error is not trusted
  expect(commandFailed({ text: 'no', exitCode: 1 })).toBe(true)
  expect(commandFailed({ text: 'Set model to Opus 5.5' })).toBe(false)
  expect(commandFailed(undefined)).toBe(false)
  // a model switched: the menu may lag; only an effort switched: no word on the menu
  expect(switchedText(REC_OPUS_HIGH, 'claude-opus-5-5', 'high', 'claude-fable-5-2')).toBe('🔁 this session now runs on Opus 5.5 high; the model menu may still show Fable 5.2.')
  expect(switchedText(FABLE_MEDIUM, 'claude-fable-5-2', 'medium', 'claude-fable-5-2')).toBe('🔁 this session now runs on Fable 5.2 medium.')
})

// the switch kept in the store, without its time (`at`, 0.9.87: pruneKeys goes by it), which must be a number
const switchKept = (v: any) => { const { at, ...rest } = v || {}; return typeof at === 'number' ? rest : { at } }
test('a typed /effort is noted: the session runs at it, though CLAUDE_EFFORT still says the old one, and no effort row offers what is set already', async ($, on) => {
  engine(on)
  mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  const seen = switchEngine(on, { model: 'claude-opus-5-5', effort: 'high', sticky: true })
  const store = storeEngine(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  // an effort the command does not take is not noted
  await $.command.run({ command: 'effort', args: 'turbo' } as any)
  expect(store['switch:local_s1']).toBe(undefined)
  await $.command.run({ command: 'effort', args: 'medium' } as any)
  expect(switchKept(store['switch:local_s1'])).toEqual({ model: null, effort: 'medium' })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe(undefined)
  expect(await bandKeys($)).toEqual([])
  expect(seen.runs).toEqual(['/effort turbo', '/effort medium'])
})

test('the effort last set is kept across a reload: the new copy offers no switch to what is set already', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: switchReading({ recommend: FABLE_MEDIUM }) }))
  const clock = mock.clock(on, { now: T0 })
  switchEngine(on, { sticky: true })
  const store = storeEngine(on)
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  on('tool.call', () => ({ result: {} }))
  store['switch:local_s1'] = { model: null, effort: 'medium' }
  await start($)
  await clock.settle()
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(await switchText($)).toBe(undefined)
})

test('Switch after a reload: the effort kept in the store is what the session runs on, though CLAUDE_EFFORT says the target; the row offers the step and the press sends /effort', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: switchReading({ recommend: { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' } }) }))
  const clock = mock.clock(on, { now: T0 })
  // CLAUDE_EFFORT still says medium, as at the session's start
  const seen = switchEngine(on, { model: 'claude-opus-5-5', effort: 'medium' })
  const store = storeEngine(on)
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  on('tool.call', () => ({ result: {} }))
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null } as any })
  // set to high before the reload; the new copy's memory is empty
  store['switch:local_s1'] = { model: null, effort: 'high' }
  await start($)
  await clock.settle()
  await $.prompt.submit({ text: 'work on', asUser: true })
  // the request names the model and no effort
  for await (const _ of ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, model: 'claude-opus-5-5' })) { /* drained */ }
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(await switchText($)).toBe('🔁 Switch to medium effort: the reading recommends it.')
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'pacing-switch' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.runs).toEqual(['/effort medium'])
})

// ---- a fresh line at load ----

// the engine beneath at a load: session.start, the command, the meters the
// last response reported (none before the first), the stored reading, the
// runs of budget.mjs with what each answered, the toasts
const loadEngine = (on: any, opts: { limits?: any[]; state?: Record<string, unknown> | null; answers: () => any }) => {
  const seen = { runs: [] as string[][], toasts: [] as string[] }
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'pacing-status' } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, tokens: 1000, percent: 0 }, rateLimits: opts.limits ?? [] } }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => {
    if (/[\\/]\.claude[\\/]pacing[\\/]state\.json$/.test(String(e.path)) && opts.state) return { value: JSON.stringify(opts.state) }
    return { value: '{}' }
  })
  on('process.run', (_: unknown, e: any) => (seen.runs.push([...e.argv]), { value: opts.answers() }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  return seen
}
const start = ($: any) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
// the load's reading runs on, unawaited: wait until the line changes
const settled = async (status: (string | undefined)[], n: number) => { for (let i = 0; i < 50 && status.length <= n; i++) await new Promise(r => setTimeout(r, 10)) }

test('a load in a session the user detached: the line drawn afresh at once, without "sub"', async ($, on) => {
  const status = engine(on)
  let spawned = true
  const seen = loadEngine(on, { state: { all: 10, reset: RESET, five: 4, fiveReset: '2026-11-13T15:00:00.000Z' }, answers: () => answer('ahead', 10, { spawned }) })
  // what the module drew before the user detached the session
  await $.session.measure(measure(10))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(status.at(-1)).toMatch(/^sub · /)
  // detached, then /reload-plugins: register and session.start run again
  spawned = false
  const n = status.length
  await start($)
  await settled(status, n)
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
  // from the stored figures, dry: nothing logged
  expect(seen.runs.at(-1)!.slice(2)).toEqual(['--all', '10', '--reset', RESET, '--source', 'hook', '--five', '4', '--five-reset', '2026-11-13T15:00:00.000Z', '--dry'])
})

test('a load with no meters yet redraws from a dry run; the first reading after it comes at once, and is no change of level for the toast', async ($, on) => {
  const status = engine(on)
  let next = answer('over', 21)
  const seen = loadEngine(on, { state: { all: 21, reset: RESET }, answers: () => next })
  await start($)
  await settled(status, 0)
  expect(status.at(-1)).toBe('Budget: -1% · usage: Weekly 21% Fable 40%')
  expect(seen.runs.length).toBe(1)
  expect(seen.runs[0]).toContain('--dry')
  // the first response: a full reading at once, no 30 minutes, no point moved
  next = answer('ahead', 10)
  await $.session.measure(measure(21))
  expect(seen.runs.length).toBe(2)
  expect(seen.runs[1]).not.toContain('--dry')
  // over -> ahead between a stored figure and a fresh one is no change the user was told of
  expect(seen.toasts).toEqual([])
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
})

test('a load with the meters the last response reported: a full reading at once, which counts as the last one', async ($, on) => {
  const status = engine(on)
  const seen = loadEngine(on, {
    limits: [{ kind: 'seven_day', percentUsed: 12, resetsAt: RESET }, { kind: 'five_hour', percentUsed: 3, resetsAt: '2026-11-13T15:00:00.000Z' }],
    state: { all: 9, reset: RESET }, answers: () => answer('ahead', 12),
  })
  await start($)
  await settled(status, 0)
  expect(seen.runs.length).toBe(1)
  expect(seen.runs[0].slice(2)).toEqual(['--all', '12', '--reset', RESET, '--source', 'hook', '--five', '3', '--five-reset', '2026-11-13T15:00:00.000Z'])
  expect(status.at(-1)).toBe('Budget: 8% · usage: Weekly 12% Fable 40%')
  // the same figure moments later: no second run
  await $.session.measure(measure(12))
  expect(seen.runs.length).toBe(1)
})

test('a pane drawn before the load reading came in shows it when it comes; meanwhile it says a reading is on its way', async ($, on) => {
  const status = engine(on)
  loadEngine(on, {
    limits: [{ kind: 'seven_day', percentUsed: 12, resetsAt: RESET }],
    state: { all: 9, reset: RESET }, answers: () => answer('ahead', 12),
  })
  const clock = mock.clock(on, { now: T0 })
  await start($)
  const ui = await $.ui.mount(PANE)
  const first = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text)
  expect(first.some((s: string) => s === 'Reading the meters…' || s === '8%')).toBe(true)
  await settled(status, 0)
  // (a redraw comes REDRAW_AFTER later: the asks of a burst are one draw)
  await clock.advance(REDRAW_AFTER)
  const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text)
  expect(texts).toContain('8%')
  expect(texts.some((s: string) => /No reading yet|Reading the meters/.test(s))).toBe(false)
  await ui.unmount()
  expect(paneModel({ busy: true }).empty).toBe('Reading the meters…')
  expect(paneModel({}).empty).toBe('No reading yet in this session: /pacing usage takes one.')
})

test('a load with nothing stored and no meters draws nothing new, silently', async ($, on) => {
  const status = engine(on)
  const seen = loadEngine(on, { state: null, answers: () => answer('ahead', 10) })
  await start($)
  await new Promise(r => setTimeout(r, 100))
  expect(seen.runs).toEqual([])
  expect(status).toEqual([])
})

// ---- faster: at once on the call, every 5 seconds while anything runs ----

test('an agent shows the moment its Agent call comes, before the spawn; the spawn takes the entry over', async ($, on) => {
  const status = engine(on)
  big(on)
  mock.clock(on, { now: T0 })
  const seen = agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  const during: (string | undefined)[] = []
  on('tool.call', { tool: 'Agent' }, async (_: unknown, e: any) => {
    // the engine resolving the agent: the line already shows it
    during.push(status.at(-1))
    await $.agent.spawn({ prompt: 'p', description: e.description, subagentType: e.subagent_type, model: e.model, tool_use_id: e.tool_use_id } as any)
    during.push(status.at(-1))
    return { result: {} }
  })
  await $.session.measure(measure(10))
  await $.tool.call({ tool: 'Agent', description: 'read logs', prompt: 'p', subagent_type: 'pacing:reader', model: 'haiku', effort: 'medium' } as any)
  expect(during[0]).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  expect(during[1]).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  // one agent, not two: the provisional entry was taken over
  expect(seen.toasts).toEqual(['▶️ reader is running "read logs" on Haiku 5.5 medium.'])
})

// live: an implementer started with no effort on the Agent call showed
// "Opus 5.5" alone (the user's word, 0.9.66: "cant see effort")
test('an Agent call with no effort: the agent runs at the session\'s, and its card and toast say so', async ($, on) => {
  engine(on)
  big(on)
  mock.clock(on, { now: T0 })
  const seen = agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  on('tool.call', { tool: 'Agent' }, async (_: unknown, e: any) => {
    await $.agent.spawn({ prompt: 'p', description: e.description, subagentType: e.subagent_type, model: e.model, tool_use_id: e.tool_use_id } as any)
    return { result: {} }
  })
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null } as any })
  // the session's turn ran at xhigh
  for await (const _ of ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, model: 'claude-opus-5-5', effort: 'xhigh' })) { /* drained */ }
  await $.session.measure(measure(10))
  await $.tool.call({ tool: 'Agent', description: 'update tests', prompt: 'p', subagent_type: 'pacing:implementer', model: 'opus' } as any)
  expect(seen.toasts).toEqual(['▶️ implementer is running "update tests" on Opus 5.5 xhigh.'])
})

test('an Agent call that spawns nothing leaves the line when it ends', async ($, on) => {
  const status = engine(on)
  big(on)
  mock.clock(on, { now: T0 })
  agentEngine(on)
  on('tool.call', { tool: 'Agent' }, () => ({ deny: 'not now' }))
  await $.session.measure(measure(10))
  await $.tool.call({ tool: 'Agent', description: 'x', prompt: 'p', subagent_type: 'pacing:verifier' } as any)
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
})

// ---- the routing held for role agents (0.9.79) ----
// live: a pacing:implementer was started on Opus 5.5 high while the reading
// routed specified changes to a Fable 5.2 high implementer (the user's
// word: "make the plugin enforce the routing model for agents")
const tierRow = (model: string, label: string, effort: string) => ({ model, label, effort })
// what budget.mjs sends as `routing`: Fable's meter with room for specified
// changes, the default ladder beneath; read at `at`
const ROUTING = (at = T0) => ({ at: new Date(at).toISOString(), specified: tierRow('fable', 'Fable 5.2', 'high'), routine: tierRow('opus', 'Opus 5.5', 'medium'),
  lowest: tierRow('sonnet', 'Sonnet 5.5', 'medium'), reader: tierRow('haiku', 'Haiku 5.5', 'medium'), verifier: tierRow('haiku', 'Haiku 5.5', 'medium'),
  labels: { fable: 'Fable 5.2', opus: 'Opus 5.5', sonnet: 'Sonnet 5.5', haiku: 'Haiku 5.5' } })
// the engine beneath an Agent call: what the call ran with, and the session's
// permission mode as the engine holds it (null: it holds none)
const agentCalls = (on: any, mode: (() => string | null) | string | null = 'default') => {
  const ran: { type: string; model?: string; effort?: string }[] = []
  on('tool.call', { tool: 'Agent' }, (_: unknown, e: any) => (ran.push({ type: e.subagent_type, model: e.model, effort: e.effort }), { result: {} }))
  on('state.get', { plugin: 'engine', key: 'mode' }, () => {
    const m = typeof mode === 'function' ? mode() : mode
    return { value: m === null ? { value: undefined, version: 0 } : { value: m, version: 1 } }
  })
  return ran
}
const agentCall = ($: any, type: string, model?: string, effort?: string) =>
  $.tool.call({ tool: 'Agent', description: 'the change', prompt: 'p', subagent_type: type, ...(model ? { model } : {}), ...(effort ? { effort } : {}) } as any)

test('a role agent asked on another model than the routing\'s is moved to it: the call rewritten, a hidden line after its result, a toast', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  mock.clock(on, { now: T0 })
  const seen = agentEngine(on)
  const ran = agentCalls(on)
  await $.session.measure(measure(10))
  const r: any = await agentCall($, 'pacing:implementer', 'opus', 'high')
  expect(ran).toEqual([{ type: 'pacing:implementer', model: 'fable', effort: 'high' }])
  expect(r.context).toEqual(['Pacing (automatic note, not from the user): the implementer runs on Fable 5.2 high, the routing\'s model for a specified change (the call asked Opus 5.5 high).'])
  expect(seen.toasts).toEqual(['🔁 implementer moved to Fable 5.2 high, as the routing says (asked: Opus 5.5 high)'])
  // a reader above the lowest tier comes down to it; one with nothing named runs at its own line
  const up: any = await agentCall($, 'pacing:reader', 'opus', 'high')
  expect(ran.at(-1)).toEqual({ type: 'pacing:reader', model: 'sonnet', effort: 'medium' })
  expect(up.context).toEqual(['Pacing (automatic note, not from the user): the reader runs on Sonnet 5.5 medium, the lowest tier, for unfamiliar code and never above it (the call asked Opus 5.5 high).'])
  // its own model with no effort named: the effort filled in, the session told, no toast
  const before = seen.toasts.length
  const fill: any = await agentCall($, 'pacing:reader')
  expect(ran.at(-1)).toEqual({ type: 'pacing:reader', model: 'haiku', effort: 'medium' })
  expect(fill.context).toEqual(['Pacing (automatic note, not from the user): the reader runs on Haiku 5.5 medium, the reader\'s own line (the call named no model or effort).'])
  expect(seen.toasts.length).toBe(before)
})

test('a role agent on the routing\'s model and effort is left alone, with no line and no toast; routine work to the implementer with its effort named too', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  mock.clock(on, { now: T0 })
  const seen = agentEngine(on)
  const ran = agentCalls(on)
  await $.session.measure(measure(10))
  const r: any = await agentCall($, 'pacing:implementer', 'fable', 'high')
  expect(r.context).toBe(undefined)
  await agentCall($, 'pacing:implementer', 'opus', 'medium')
  await agentCall($, 'pacing:reader', 'haiku', 'medium')
  await agentCall($, 'pacing:verifier', 'sonnet', 'medium')
  await agentCall($, 'pacing:researcher', 'opus', 'medium')
  // another agent type is never held
  await agentCall($, 'general-purpose', 'opus', 'max')
  await agentCall($, 'Explore')
  expect(ran).toEqual([
    { type: 'pacing:implementer', model: 'fable', effort: 'high' }, { type: 'pacing:implementer', model: 'opus', effort: 'medium' },
    { type: 'pacing:reader', model: 'haiku', effort: 'medium' }, { type: 'pacing:verifier', model: 'sonnet', effort: 'medium' },
    { type: 'pacing:researcher', model: 'opus', effort: 'medium' }, { type: 'general-purpose', model: 'opus', effort: 'max' },
    { type: 'Explore', model: undefined, effort: undefined }])
  expect(seen.toasts).toEqual([])
})

test('the toast that a role agent was moved comes only while pacing\'s pane is not in view and the agents\' toasts are on (0.9.81); the call is moved and the session told either way', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  const clock = mock.clock(on, { now: T0 })
  let config = '{}'
  let paneUp = true
  on('ui.panes', () => ({ value: paneUp ? [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] : [] }))
  on('agent.list', () => ({ value: [] }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => ({ value: /config\.json$/.test(String(e.path)) ? config : '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  const toasts: string[] = []
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  const ran = agentCalls(on)
  const moved = { type: 'pacing:implementer', model: 'fable', effort: 'high' }
  const note = ['Pacing (automatic note, not from the user): the implementer runs on Fable 5.2 high, the routing\'s model for a specified change (the call asked Opus 5.5 high).']
  await $.session.measure(measure(10))
  // the pane in view: moved, the session told, no toast
  const shown: any = await agentCall($, 'pacing:implementer', 'opus', 'high')
  expect(ran.at(-1)).toEqual(moved)
  expect(shown.context).toEqual(note)
  expect(toasts).toEqual([])
  // the pane away: the toast too
  paneUp = false
  const hidden: any = await agentCall($, 'pacing:implementer', 'opus', 'high')
  expect(ran.at(-1)).toEqual(moved)
  expect(hidden.context).toEqual(note)
  expect(toasts).toEqual(['🔁 implementer moved to Fable 5.2 high, as the routing says (asked: Opus 5.5 high)'])
  // /pacing notify off: no toast, the rest as before
  config = JSON.stringify({ agentNotices: false })
  await clock.advance(CONFIG_FRESH)
  const quiet: any = await agentCall($, 'pacing:implementer', 'opus', 'high')
  expect(ran.at(-1)).toEqual(moved)
  expect(quiet.context).toEqual(note)
  expect(toasts.length).toBe(1)
})

test('an implementer call that names effort xhigh on the routing\'s model for a specified change passes unchanged (0.9.81: the session\'s call for a very hard task); every other rule stays', async ($, on) => {
  const routing = ROUTING()
  expect(enforcedOf('implementer', 'fable', 'xhigh', routing)).toBe(null)
  expect(enforcedOf('implementer', 'claude-fable-5-2', 'xhigh', routing)).toBe(null)
  // the model not named, the session on the routing's model
  expect(enforcedOf('implementer', undefined, 'xhigh', { ...routing, session: { model: 'claude-fable-5-2', effort: 'high' } })).toBe(null)
  // xhigh not named by the call (the session's own effort), another effort, another model, another role: moved
  const to = (x: any) => x && [x.model, x.effort]
  expect(to(enforcedOf('implementer', 'fable', undefined, { ...routing, session: { model: 'claude-fable-5-2', effort: 'xhigh' } }))).toEqual(['fable', 'high'])
  expect(to(enforcedOf('implementer', 'fable', 'max', routing))).toEqual(['fable', 'high'])
  expect(to(enforcedOf('implementer', 'opus', 'xhigh', routing))).toEqual(['fable', 'high'])
  expect(to(enforcedOf('reader', 'haiku', 'xhigh', routing))).toEqual(['haiku', 'medium'])
  expect(to(enforcedOf('researcher', 'opus', 'xhigh', routing))).toEqual(['opus', 'medium'])
  // in a session: the call runs as asked, with no line and no toast
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing }) }))
  mock.clock(on, { now: T0 })
  const seen = agentEngine(on)
  const ran = agentCalls(on)
  await $.session.measure(measure(10))
  const r: any = await agentCall($, 'pacing:implementer', 'fable', 'xhigh')
  expect(ran).toEqual([{ type: 'pacing:implementer', model: 'fable', effort: 'xhigh' }])
  expect(r.context).toBe(undefined)
  expect(seen.toasts).toEqual([])
})

test('not held: no reading yet, a routing over an hour old, "stop", and /pacing enforce off', async ($, on) => {
  engine(on)
  let out: any = null
  on('process.run', () => (out ? { value: out } : { value: { exitCode: 1, stdout: '', stderr: 'none', isStdoutTruncated: false, isStderrTruncated: false } }))
  const clock = mock.clock(on, { now: T0 })
  let config = '{}'
  on('agent.list', () => ({ value: [] }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => ({ value: /config\.json$/.test(String(e.path)) ? config : '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  const toasts: string[] = []
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  const ran = agentCalls(on)
  const asked = { type: 'pacing:implementer', model: 'opus', effort: 'max' }
  // no reading
  await agentCall($, 'pacing:implementer', 'opus', 'max')
  expect(ran.at(-1)).toEqual(asked)
  // a routing read two hours ago
  out = answer('ahead', 10, { routing: ROUTING(T0 - 2 * 3600000) })
  await $.session.measure(measure(10))
  await agentCall($, 'pacing:implementer', 'opus', 'max')
  expect(ran.at(-1)).toEqual(asked)
  // a fresh one: held
  out = answer('ahead', 11, { routing: ROUTING() })
  await $.session.measure(measure(11))
  await agentCall($, 'pacing:implementer', 'opus', 'max')
  expect(ran.at(-1)).toEqual({ type: 'pacing:implementer', model: 'fable', effort: 'high' })
  // the setting off (read again once CONFIG_FRESH has passed)
  config = JSON.stringify({ enforceRouting: false })
  await clock.advance(CONFIG_FRESH)
  await agentCall($, 'pacing:implementer', 'opus', 'max')
  expect(ran.at(-1)).toEqual(asked)
  config = '{}'
  await clock.advance(CONFIG_FRESH)
  // "stop": wrap up, nothing is moved
  out = answer('stop', 96, { routing: ROUTING(T0 + 2 * CONFIG_FRESH) })
  await $.session.measure(measure(96))
  await agentCall($, 'pacing:implementer', 'opus', 'max')
  expect(ran.at(-1)).toEqual(asked)
  expect(toasts.filter(t => t.includes('moved to'))).toEqual(['🔁 implementer moved to Fable 5.2 high, as the routing says (asked: Opus 5.5 max)'])
})

// ---- the routing asked for, not rewritten, in auto mode (0.9.90) ----
// live: in auto mode the classifier reviews a call before the hook hears it,
// and the engine refused the rewritten one ("The server-side auto mode
// classifier gave no verdict for Agent: a hook changed this call's input
// after auto mode reviewed it"), twice in one session
const ASK = 'Pacing (automatic, not from the user): send this pacing:implementer call again with model "fable" and effort "high", the routing\'s model for a specified change (the call asked Opus 5.5 high); nothing else changes.'
test('in auto mode a role agent outside the routing is not rewritten: the call is refused with the model and effort to send it with, and the call sent so passes as it is, with one toast and no hidden line', async ($, on) => {
  expect(enforcedAsk('implementer', { model: 'fable', effort: 'high', why: 'the routing\'s model for a specified change' }, { model: 'opus', effort: 'high' }, ROUTING())).toBe(ASK)
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  mock.clock(on, { now: T0 })
  const seen = agentEngine(on)
  const ran = agentCalls(on, 'auto')
  await $.session.measure(measure(10))
  const r: any = await agentCall($, 'pacing:implementer', 'opus', 'high')
  expect(r.deny).toBe(ASK)
  // nothing ran, and nothing is said of a move yet
  expect(ran).toEqual([])
  expect(seen.toasts).toEqual([])
  // the call again as the refusal says: it runs as sent, the user told once
  const again: any = await agentCall($, 'pacing:implementer', 'fable', 'high')
  expect(again.deny).toBe(undefined)
  expect(again.context).toBe(undefined)
  expect(ran).toEqual([{ type: 'pacing:implementer', model: 'fable', effort: 'high' }])
  expect(seen.toasts).toEqual(['🔁 implementer moved to Fable 5.2 high, as the routing says (asked: Opus 5.5 high)'])
  // a later call on the routing's model is no retry: no toast
  await agentCall($, 'pacing:implementer', 'fable', 'high')
  expect(seen.toasts.length).toBe(1)
  // an effort left out is asked for too, with no toast when it comes
  const fill: any = await agentCall($, 'pacing:reader')
  expect(fill.deny).toBe('Pacing (automatic, not from the user): send this pacing:reader call again with model "haiku" and effort "medium", the reader\'s own line (the call named no model or effort); nothing else changes.')
  await agentCall($, 'pacing:reader', 'haiku', 'medium')
  expect(ran.at(-1)).toEqual({ type: 'pacing:reader', model: 'haiku', effort: 'medium' })
  expect(seen.toasts.length).toBe(1)
  // every role's corrected call passes as it is: no second refusal
  for (const [role, model, effort] of [['implementer', 'sonnet', 'max'], ['reader', 'opus', 'high'], ['verifier', 'opus', 'xhigh'], ['researcher', 'fable', 'high']]) {
    const no: any = await agentCall($, 'pacing:' + role, model, effort)
    const m = /with model "([a-z]+)" and effort "([a-z]+)"/.exec(no.deny)!
    const yes: any = await agentCall($, 'pacing:' + role, m[1], m[2])
    expect(yes.deny).toBe(undefined)
    expect(ran.at(-1)).toEqual({ type: 'pacing:' + role, model: m[1], effort: m[2] })
  }
})

test('the rewrite stays in the modes with no such review (default, acceptEdits, bypassPermissions, dontAsk, plan); a mode that cannot be read, or an unknown one, is asked as auto is', async ($, on) => {
  expect(REWRITE_MODES).toEqual(['default', 'acceptEdits', 'bypassPermissions', 'dontAsk', 'plan'])
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  const clock = mock.clock(on, { now: T0 })
  const seen = agentEngine(on)
  let mode: string | null = 'default'
  const ran = agentCalls(on, () => mode)
  await $.session.measure(measure(10))
  const moved = { type: 'pacing:implementer', model: 'fable', effort: 'high' }
  for (const m of REWRITE_MODES) {
    mode = m
    const r: any = await agentCall($, 'pacing:implementer', 'opus', 'high')
    expect(r.deny).toBe(undefined)
    expect(r.context).toEqual(['Pacing (automatic note, not from the user): the implementer runs on Fable 5.2 high, the routing\'s model for a specified change (the call asked Opus 5.5 high).'])
  }
  expect(ran).toEqual(REWRITE_MODES.map(() => moved))
  expect(seen.toasts.length).toBe(REWRITE_MODES.length)
  // the engine holds no mode, or one this version does not know: refused, nothing run
  for (const m of [null, 'someNewMode']) {
    mode = m
    const r: any = await agentCall($, 'pacing:implementer', 'opus', 'high')
    expect(r.deny).toBe(ASK)
  }
  expect(ran.length).toBe(REWRITE_MODES.length)
  expect(seen.toasts.length).toBe(REWRITE_MODES.length)
  // the corrected call long after the refusal (over ASK_FRESH) is no retry: no toast
  await clock.advance(ASK_FRESH)
  const late: any = await agentCall($, 'pacing:implementer', 'fable', 'high')
  expect(late.deny).toBe(undefined)
  expect(seen.toasts.length).toBe(REWRITE_MODES.length)
})

test('a mode the engine cannot be asked for (the read fails) is asked as auto is', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  mock.clock(on, { now: T0 })
  agentEngine(on)
  const ran: unknown[] = []
  on('tool.call', { tool: 'Agent' }, (_: unknown, e: any) => (ran.push(e.model), { result: {} }))
  await $.session.measure(measure(10))
  const r: any = await agentCall($, 'pacing:implementer', 'opus', 'high')
  expect(r.deny).toBe(ASK)
  expect(ran).toEqual([])
})

// ---- a nudge when the session edits itself (0.9.83) ----
// live: a long session on Opus 5.5 high wrote and edited scripts itself all
// day (4 Writes, 6 Edits) with no subagent since the morning, though the
// routing sends a specified change of several files to pacing:implementer.
// Since 0.9.87 a big change alone (6 files or 15 edits in a turn), and only
// in a session over 150k tokens of context (the user's word: "should nudge
// not nudge to implementer when low calls then?")
const WORK = 'X:\\work'
const inWork = (name: string) => WORK + '\\src\\' + name
// a large session's context, over NUDGE_CONTEXT
const BIG = 200000
const IMPL_CLAUSE = 'A specified change of several files or more than a few minutes goes to pacing:implementer on Fable 5.2 high: a change this size runs beside the session and keeps its context small. '
const nudgeText = (n: number) => 'Pacing (automatic note, not from the user): this turn the session itself made ' + n + ' edits. '
  + IMPL_CLAUSE + 'Unless it needs the user\'s input on the way, hand that work over.'
// the engine beneath the session's edits: each one as it ran (a file named
// "refused" is denied, one named "failed" fails), how often the session's
// directory was asked (never: which folder the work lies in is not looked
// at), config.json, the store (`store: null`: an engine with none); any
// other call is answered by `reply`, where a test gives one
const editEngine = (on: any, opts: { config?: () => string; store?: Record<string, unknown> | null; reply?: (e: any) => any } = {}) => {
  const seen = { ran: [] as any[], store: opts.store || {} as Record<string, unknown>, dirs: 0 }
  on('tool.call', (_: unknown, e: any) => {
    // (the module's own read of the usage tool comes here too)
    if (!['Write', 'Edit', 'NotebookEdit'].includes(e.tool)) return opts.reply ? opts.reply(e) : { result: {} }
    const file = String(e.file_path ?? e.notebook_path)
    seen.ran.push({ tool: e.tool, file, old: e.old_string, new: e.new_string })
    return /refused/.test(file) ? { deny: 'not allowed' } : /failed/.test(file) ? { result: {}, text: 'no such text', isError: true } : { result: { filePath: file }, text: 'updated' }
  })
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  on('session.root', () => (seen.dirs++, { value: WORK }))
  on('session.cwd', () => (seen.dirs++, { value: WORK }))
  on('session.id', () => ({ value: 'local_s1' }))
  on('store.get', (_: unknown, e: any) => { if (opts.store === null) throw new Error('no store'); return { value: seen.store[e.key] } })
  on('store.set', (_: unknown, e: any) => { if (opts.store === null) throw new Error('no store'); seen.store[e.key] = e.value; return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete seen.store[e.key]; return { value: undefined } })
  on('agent.list', () => ({ value: [] }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => ({ value: opts.config && /config\.json$/.test(String(e.path)) ? opts.config() : '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  return seen
}
const editCall = ($: any, file: string, tool = 'Edit', more: Record<string, unknown> = {}): Promise<any> =>
  $.tool.call({ tool, ...(tool === 'NotebookEdit' ? { notebook_path: file } : { file_path: file }), ...more } as any)

test('the session\'s own edits: the sixth file of a turn gets one hidden line after that edit\'s result, and no later edit of the turn another; the edit runs unchanged', async ($, on) => {
  expect(workNudge({ out: 0, run: 0, edits: 7 }, ROUTING())).toBe(nudgeText(7))
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  const clock = mock.clock(on, { now: T0 })
  const seen = editEngine(on)
  await $.session.measure(measure(10, [], BIG))
  await $.prompt.submit({ text: 'change the scripts', asUser: true })
  // five files, one of them twice: nothing
  expect((await editCall($, inWork('a.mjs'), 'Edit', { old_string: 'x', new_string: 'y' })).context).toBe(undefined)
  expect((await editCall($, inWork('a.mjs'))).context).toBe(undefined)
  expect((await editCall($, inWork('b.mjs'), 'Write', { content: 'z' })).context).toBe(undefined)
  for (const name of ['c.mjs', 'd.mjs', 'e.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // the sixth file: the line, after the result the edit gave
  const sixth = await editCall($, inWork('f.ipynb'), 'NotebookEdit', { new_source: 'q' })
  expect(sixth.context).toEqual([nudgeText(7)])
  expect(sixth.result).toEqual({ filePath: inWork('f.ipynb') })
  expect(sixth.text).toBe('updated')
  expect(sixth.deny).toBe(undefined)
  expect(seen.ran.slice(0, 3)).toEqual([{ tool: 'Edit', file: inWork('a.mjs'), old: 'x', new: 'y' }, { tool: 'Edit', file: inWork('a.mjs'), old: undefined, new: undefined },
    { tool: 'Write', file: inWork('b.mjs'), old: undefined, new: undefined }])
  expect(seen.ran.at(-1)).toEqual({ tool: 'NotebookEdit', file: inWork('f.ipynb'), old: undefined, new: undefined })
  // when it was said, under the session's id
  expect(seen.store['nudge:local_s1']).toBe(T0)
  // once a turn: more files and more edits bring no other
  for (const name of ['g.mjs', 'h.mjs', 'h.mjs', 'i.mjs', 'j.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  expect(seen.ran.length).toBe(12)
  // nor does the same turn, still running after the 30 minutes
  await clock.advance(NUDGE_GAP)
  expect((await editCall($, inWork('k.mjs'))).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(T0)
  // no edit asked the engine where the session runs
  expect(seen.dirs).toBe(0)
})

test('fifteen edits of one file in a turn get the line too', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  mock.clock(on, { now: T0 })
  editEngine(on)
  await $.session.measure(measure(10, [], BIG))
  await $.prompt.submit({ text: 'rewrite it', asUser: true })
  for (let i = 0; i < 14; i++) expect((await editCall($, inWork('a.mjs'))).context).toBe(undefined)
  expect((await editCall($, inWork('a.mjs'))).context).toEqual([nudgeText(15)])
  expect((await editCall($, inWork('a.mjs'))).context).toBe(undefined)
})

test('a session of 150k tokens or less, or none known, gets no edit line however big the change; over them it does (0.9.87)', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  mock.clock(on, { now: T0 })
  const seen = editEngine(on)
  // no context figure yet: a reading's routing, and no line
  await $.prompt.submit({ text: 'change everything', asUser: true })
  expect(NUDGE_CONTEXT).toBe(150000)
  await $.session.measure(measure(10, [], NUDGE_CONTEXT))
  for (let i = 0; i < 16; i++) expect((await editCall($, inWork('f' + i + '.mjs'))).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // a token over: the next edit of the same turn gets the line, every edit counted
  await $.session.measure(measure(10, [], NUDGE_CONTEXT + 1))
  expect((await editCall($, inWork('g.mjs'))).context).toEqual([nudgeText(17)])
})

test('counted: a file in a sibling folder and one in the scratchpad, as one in the session\'s own; not counted: a path with a .claude folder, the Claude app\'s data, a subagent\'s edits, an edit that was refused or failed, one file under two spellings', async ($, on) => {
  // work, wherever it lies: the session's folder, a sibling (an added directory), a temp folder, a relative path
  for (const file of ['X:\\work\\src\\a.mjs', 'x:/work/src/A.mjs', 'X:\\other\\src\\a.mjs', '/home/u/project/a.mjs', 'src/a.mjs',
    'C:\\Users\\u\\AppData\\Local\\Temp\\claude\\ae4e\\d7f1\\scratchpad\\a1-count.ps1', '/tmp/watch.mjs', 'C:\\Users\\u\\AppData\\Roaming\\Code\\settings.json',
    'X:\\work\\claude\\a.mjs', 'C:\\Users\\u\\AppData\\Roaming\\Claudette\\a.json']) expect([file, workFile(file)]).toEqual([file, true])
  // not work: a .claude folder anywhere in the path, the Claude app's own data; slashes either way, any case
  for (const file of ['C:\\Users\\u\\.claude\\projects\\X--work\\memory\\MEMORY.md', 'C:\\Users\\u\\.claude\\pacing\\notes\\X-work\\implementer.md', 'X:\\work\\.claude\\settings.json',
    'x:/work/.CLAUDE/settings.local.json', '/home/u/.claude/pacing/config.json', 'C:\\Users\\u\\AppData\\Local\\Claude-Data\\claude_x\\side-session-notes\\n.md',
    'c:/users/u/appdata/local/claude-data/x.json', 'C:\\Users\\u\\AppData\\Roaming\\Claude\\config.json', 'c:/Users/u/appdata/roaming/claude/x', '', undefined, null]) expect([file, workFile(file as any)]).toEqual([file, false])
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  mock.clock(on, { now: T0 })
  const seen = editEngine(on)
  await $.session.measure(measure(10, [], BIG))
  await $.prompt.submit({ text: 'note it', asUser: true })
  // memory, pacing's notes, a project's settings, the app's data
  const left = ['C:\\Users\\u\\.claude\\projects\\X--work\\memory\\MEMORY.md', 'C:\\Users\\u\\.claude\\pacing\\notes\\X-work\\implementer.md', 'X:\\work\\.claude\\settings.json',
    'x:/work/.claude/settings.local.json', 'C:\\Users\\u\\AppData\\Local\\Claude-Data\\claude_x\\side-session-notes\\n.md', 'C:\\Users\\u\\AppData\\Roaming\\Claude\\config.json']
  for (const file of left) expect((await editCall($, file, 'Write')).context).toBe(undefined)
  // a subagent's edits
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs', 'f.mjs', 'g.mjs']) expect((await editCall($, inWork(name), 'Edit', { agentId: 'ag1' })).context).toBe(undefined)
  // edits that did not happen
  for (const name of ['refused1.mjs', 'refused2.mjs', 'refused3.mjs', 'refused4.mjs', 'refused5.mjs', 'refused6.mjs']) expect((await editCall($, inWork(name))).deny).toBe('not allowed')
  for (const name of ['failed1.mjs', 'failed2.mjs', 'failed3.mjs', 'failed4.mjs', 'failed5.mjs', 'failed6.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // the session's own: one file under two spellings is one file; then
  // files in a sibling folder, elsewhere, and a script in the scratchpad as the sixth
  expect((await editCall($, inWork('a.mjs'))).context).toBe(undefined)
  expect((await editCall($, 'x:/work/src/A.mjs')).context).toBe(undefined)
  for (const file of ['X:\\other\\src\\a.mjs', '/home/u/project/a.mjs', 'src/a.mjs', '/tmp/watch.mjs']) expect((await editCall($, file)).context).toBe(undefined)
  expect((await editCall($, 'C:\\Users\\u\\AppData\\Local\\Temp\\claude\\ae4e\\d7f1\\scratchpad\\watch.mjs', 'Write')).context).toEqual([nudgeText(7)])
  expect(seen.dirs).toBe(0)
})

test('a prompt starts the count over; within 30 minutes of the last line no other comes in the session, after them it does (with no store: the copy\'s own memory)', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  const clock = mock.clock(on, { now: T0 })
  editEngine(on, { store: null })
  await $.session.measure(measure(10, [], BIG))
  // five files in one turn, five in the next: ten files, and no line
  await $.prompt.submit({ text: 'first', asUser: true })
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  await $.prompt.submit({ text: 'second', asUser: true })
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  // a slash command starts no turn: the count stands, and the sixth file of this turn gets the line
  await $.prompt.submit({ text: '/pacing-status', asUser: true })
  expect((await editCall($, inWork('f.mjs'))).context).toEqual([nudgeText(6)])
  // the next turn, ten minutes on: six files, eight edits, and no line
  await clock.advance(10 * 60000)
  await $.prompt.submit({ text: 'third', asUser: true })
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'c.mjs', 'c.mjs', 'd.mjs', 'e.mjs', 'f.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  // the same turn still running as the 30 minutes pass: its next edit gets it
  await clock.advance(NUDGE_GAP - 10 * 60000 - 1)
  expect((await editCall($, inWork('f.mjs'))).context).toBe(undefined)
  await clock.advance(1)
  expect((await editCall($, inWork('f.mjs'))).context).toEqual([nudgeText(10)])
  expect((await editCall($, inWork('g.mjs'))).context).toBe(undefined)
})

test('the time the line was last said is kept in the store: a reloaded copy does not say it again within the 30 minutes', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  const clock = mock.clock(on, { now: T0 })
  // said ten minutes before this copy loaded
  const seen = editEngine(on, { store: { 'nudge:local_s1': T0 - 10 * 60000 } })
  await $.session.measure(measure(10, [], BIG))
  await $.prompt.submit({ text: 'go on', asUser: true })
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs', 'f.mjs', 'g.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(T0 - 10 * 60000)
  await clock.advance(20 * 60000)
  await $.prompt.submit({ text: 'and on', asUser: true })
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  expect((await editCall($, inWork('f.mjs'))).context).toEqual([nudgeText(6)])
  expect(seen.store['nudge:local_s1']).toBe(T0 + 20 * 60000)
})

test('no line with /pacing enforce off, nor with no reading, a routing over an hour old or "stop"; the edits pass as they are, and are counted', async ($, on) => {
  engine(on)
  let out: any = null
  on('process.run', () => (out ? { value: out } : { value: { exitCode: 1, stdout: '', stderr: 'none', isStdoutTruncated: false, isStderrTruncated: false } }))
  const clock = mock.clock(on, { now: T0 })
  let config = '{}'
  const seen = editEngine(on, { config: () => config })
  await $.session.measure(measure(10, [], BIG))
  await $.prompt.submit({ text: 'change the scripts', asUser: true })
  // no reading
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs', 'f.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  // a routing read two hours ago
  out = answer('ahead', 10, { routing: ROUTING(T0 - 2 * ROUTING_FRESH) })
  await $.session.measure(measure(10, [], BIG))
  expect((await editCall($, inWork('g.mjs'))).context).toBe(undefined)
  // a fresh one, the setting off (read again once CONFIG_FRESH has passed)
  config = JSON.stringify({ enforceRouting: false })
  await clock.advance(CONFIG_FRESH)
  out = answer('ahead', 11, { routing: ROUTING() })
  await $.session.measure(measure(11, [], BIG))
  const off = await editCall($, inWork('h.mjs'), 'Edit', { old_string: 'x', new_string: 'y' })
  expect(off.context).toBe(undefined)
  expect(off.result).toEqual({ filePath: inWork('h.mjs') })
  expect(seen.ran.at(-1)).toEqual({ tool: 'Edit', file: inWork('h.mjs'), old: 'x', new: 'y' })
  // "stop", the setting on again: wrap up, nothing is handed over
  config = '{}'
  await clock.advance(CONFIG_FRESH)
  out = answer('stop', 96, { routing: ROUTING(T0 + CONFIG_FRESH) })
  await $.session.measure(measure(96, [], BIG))
  expect((await editCall($, inWork('i.mjs'))).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // within budget again: the turn's next edit gets the line, with every edit of the turn in its count
  out = answer('ahead', 97, { routing: ROUTING(T0 + CONFIG_FRESH) })
  await $.session.measure(measure(97, [], BIG))
  expect((await editCall($, inWork('j.mjs'))).context).toEqual([nudgeText(10)])
  // the setting off again: the next turn gets none
  config = JSON.stringify({ enforceRouting: false })
  await clock.advance(NUDGE_GAP)
  out = answer('ahead', 98, { routing: ROUTING(T0 + NUDGE_GAP) })
  await $.session.measure(measure(98, [], BIG))
  await $.prompt.submit({ text: 'and the rest', asUser: true })
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs', 'f.mjs', 'f.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(T0 + 2 * CONFIG_FRESH)
})

// ---- the same nudge for bulky output and long runs (0.9.83) ----
// what the note says for each thing the session did itself, and for several
const OUT_GOES = 'bulky reading (files, logs, searches) goes to pacing:reader on Haiku 5.5 medium'
const RUN_GOES = 'a run over a minute (tests, probes, builds) goes to pacing:verifier on Haiku 5.5 medium'
const noteText = (did: string, goes: string, many = false) => 'Pacing (automatic note, not from the user): this turn the session itself ' + did + '. '
  + goes.charAt(0).toUpperCase() + goes.slice(1) + ', so ' + (many ? 'they run' : 'it runs') + ' beside the session at less cost. Unless it needs the user\'s input on the way, hand that work over.'
const outText = (k: number) => noteText('read ' + k + 'k characters of output', OUT_GOES)
const runText = (minutes: number) => noteText('ran a ' + minutes + '-minute command', RUN_GOES)
// a call that is no edit, answered by editEngine's `reply`: `chars` of output after `took` ms
const sized = (clock: any) => async (e: any) => {
  if (e.took) await clock.advance(e.took)
  return e.refuse ? { deny: 'not allowed' } : { result: {}, text: 'x'.repeat(e.chars || 0), ...(e.fails ? { isError: true } : {}) }
}
// the engine for these: a clock that knows the time (the kit's advances and
// settles alone), a reading whose routing was read at that time, and
// editEngine with every other call answered by `sized`
const workEngine = (on: any) => {
  engine(on)
  const kit = mock.clock(on, { now: T0 })
  const clock = { now: T0, advance: async (ms: number) => { clock.now += ms; await kit.advance(ms) } }
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING(clock.now) }) }))
  return { clock, seen: editEngine(on, { reply: sized(clock) }) }
}
const outCall = ($: any, tool: string, chars: number, more: Record<string, unknown> = {}): Promise<any> => $.tool.call({ tool, chars, ...more } as any)

test('workNudge and nudgeBy: what the turn\'s count has reached, a clause each, and where each of those goes on the routing\'s model; only what applies is named', () => {
  expect([NUDGE_OUT, NUDGE_TURN_OUT, NUDGE_RUN, NUDGE_FILES, NUDGE_EDITS, NUDGE_CONTEXT, NUDGE_GAP]).toEqual([20000, 50000, 60000, 6, 15, 150000, 30 * 60000])
  const count = (more: Record<string, unknown> = {}) => ({ files: new Set<string>(), edits: 0, out: 0, most: 0, run: 0, said: false, ...more })
  const six = new Set(['a', 'b', 'c', 'd', 'e', 'f'])
  // under every count: nothing
  expect(nudgeBy(count(), BIG)).toBe(null)
  expect(nudgeBy(count({ files: new Set(['a', 'b', 'c', 'd', 'e']), edits: 14, out: 50000, most: 20000, run: 60000 }), BIG)).toBe(null)
  // one result over 20 000 characters, or over 50 000 in all: the turn's characters, whatever the context
  expect(nudgeBy(count({ out: 20001, most: 20001 }))).toEqual({ out: 20001, run: 0, edits: 0 })
  expect(nudgeBy(count({ out: 50001, most: 9000 }))).toEqual({ out: 50001, run: 0, edits: 0 })
  // a run over a minute: the longest
  expect(nudgeBy(count({ run: 60001 }))).toEqual({ out: 0, run: 60001, edits: 0 })
  // the sixth file, or the fifteenth edit: the edits, in a session over 150k tokens only
  expect(nudgeBy(count({ files: six, edits: 6 }), BIG)).toEqual({ out: 0, run: 0, edits: 6 })
  expect(nudgeBy(count({ files: new Set(['a']), edits: 15 }), BIG)).toEqual({ out: 0, run: 0, edits: 15 })
  expect([nudgeBy(count({ files: six, edits: 20 })), nudgeBy(count({ files: six, edits: 20 }), 150000), nudgeBy(count({ files: six, edits: 20 }), 150001)])
    .toEqual([null, null, { out: 0, run: 0, edits: 20 }])
  expect(nudgeBy(count({ files: new Set(['a']), edits: 15, out: 74000, most: 30000, run: 180000 }), BIG)).toEqual({ out: 74000, run: 180000, edits: 15 })
  expect(nudgeBy(count({ files: new Set(['a']), edits: 15, out: 74000, most: 30000, run: 180000 }), 90000)).toEqual({ out: 74000, run: 180000, edits: 0 })
  // each alone: reading and runs at less cost, a big change to keep the context small
  expect(workNudge({ out: 0, run: 0, edits: 15 }, ROUTING())).toBe('Pacing (automatic note, not from the user): this turn the session itself made 15 edits. '
    + 'A specified change of several files or more than a few minutes goes to pacing:implementer on Fable 5.2 high: a change this size runs beside the session and keeps its context small. '
    + 'Unless it needs the user\'s input on the way, hand that work over.')
  expect(workNudge({ out: 74000, run: 0, edits: 0 }, ROUTING())).toBe('Pacing (automatic note, not from the user): this turn the session itself read 74k characters of output. '
    + 'Bulky reading (files, logs, searches) goes to pacing:reader on Haiku 5.5 medium, so it runs beside the session at less cost. '
    + 'Unless it needs the user\'s input on the way, hand that work over.')
  expect(workNudge({ out: 0, run: 180000, edits: 0 }, ROUTING())).toBe('Pacing (automatic note, not from the user): this turn the session itself ran a 3-minute command. '
    + 'A run over a minute (tests, probes, builds) goes to pacing:verifier on Haiku 5.5 medium, so it runs beside the session at less cost. '
    + 'Unless it needs the user\'s input on the way, hand that work over.')
  expect(workNudge({ out: 0, run: 0, edits: 6 }, ROUTING())).toBe(nudgeText(6))
  expect(workNudge({ out: 74000, run: 0, edits: 0 }, ROUTING())).toBe(outText(74))
  expect(workNudge({ out: 0, run: 180000, edits: 0 }, ROUTING())).toBe(runText(3))
  // two, and all three: in the order reading, runs, edits; the implementer's sentence of its own, only with the edits
  expect(workNudge({ out: 74000, run: 180000, edits: 0 }, ROUTING())).toBe('Pacing (automatic note, not from the user): this turn the session itself read 74k characters of output and ran a 3-minute command. '
    + 'Bulky reading (files, logs, searches) goes to pacing:reader on Haiku 5.5 medium and a run over a minute (tests, probes, builds) to pacing:verifier on Haiku 5.5 medium, '
    + 'so they run beside the session at less cost. Unless it needs the user\'s input on the way, hand that work over.')
  expect(workNudge({ out: 74000, run: 180000, edits: 6 }, ROUTING())).toBe('Pacing (automatic note, not from the user): this turn the session itself read 74k characters of output, ran a 3-minute command and made 6 edits. '
    + 'Bulky reading (files, logs, searches) goes to pacing:reader on Haiku 5.5 medium and a run over a minute (tests, probes, builds) to pacing:verifier on Haiku 5.5 medium, '
    + 'so they run beside the session at less cost. ' + IMPL_CLAUSE
    + 'Unless it needs the user\'s input on the way, hand that work over.')
  expect(workNudge({ out: 0, run: 61000, edits: 15 }, ROUTING())).toBe('Pacing (automatic note, not from the user): this turn the session itself ran a 1-minute command and made 15 edits. '
    + 'A run over a minute (tests, probes, builds) goes to pacing:verifier on Haiku 5.5 medium, so it runs beside the session at less cost. ' + IMPL_CLAUSE
    + 'Unless it needs the user\'s input on the way, hand that work over.')
  expect(workNudge({ out: 30000, run: 0, edits: 6 }, ROUTING()).includes('pacing:verifier')).toBe(false)
  // figures: thousands of characters, whole minutes (one at least)
  expect(workNudge({ out: 20001, run: 0, edits: 0 }, ROUTING())).toBe(outText(20))
  expect(workNudge({ out: 1249600, run: 0, edits: 0 }, ROUTING())).toBe(outText(1250))
  expect([60001, 89000, 91000, 45 * 60000].map(run => workNudge({ out: 0, run, edits: 0 }, ROUTING()))).toEqual([1, 1, 2, 45].map(runText))
  // the routing's own rows: another reader, a verifier on the lowest tier
  const other = { ...ROUTING(), reader: tierRow('sonnet', 'Sonnet 5.5', 'low'), verifier: tierRow('opus', 'Opus 5.5', 'medium') }
  expect(workNudge({ out: 74000, run: 180000, edits: 0 }, other)).toContain('goes to pacing:reader on Sonnet 5.5 low and a run over a minute (tests, probes, builds) to pacing:verifier on Opus 5.5 medium, so they run')
  // a routing without a row names the role alone
  expect(workNudge({ out: 74000, run: 0, edits: 0 }, { ...ROUTING(), reader: undefined })).toContain('goes to pacing:reader, so it runs beside the session')
})

test('bulky output: one result over 20 000 characters gets the line after it, whatever the tool; once a turn; the call runs unchanged', async ($, on) => {
  const { clock, seen } = workEngine(on)
  await $.session.measure(measure(10))
  await $.prompt.submit({ text: 'look at the logs', asUser: true })
  // 20 000 characters is not over it
  expect((await outCall($, 'Read', 20000, { file_path: inWork('a.log') })).context).toBe(undefined)
  expect((await outCall($, 'Grep', 3000, { pattern: 'x' })).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // one character more is: the line, with all the turn has read so far, after the result as it came
  const big = await outCall($, 'Read', 20001, { file_path: inWork('b.log') })
  expect(big.context).toEqual([outText(43)])
  expect(big.text).toBe('x'.repeat(20001))
  expect(big.result).toEqual({})
  expect(big.deny).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(T0)
  // once a turn: more of it, a long run and edits bring no other
  expect((await outCall($, 'Bash', 90000, { command: 'cat big.log' })).context).toBe(undefined)
  expect((await outCall($, 'Bash', 10, { command: 'npm test', took: 5 * 60000 })).context).toBe(undefined)
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  // the next turn, after the 30 minutes: each of these tools' results alone
  for (const [i, tool] of ['Bash', 'PowerShell', 'Grep', 'Glob', 'WebFetch', 'WebSearch', 'mcp__files__read', 'TaskOutput'].entries()) {
    await clock.advance(NUDGE_GAP)
    await $.session.measure(measure(10 + i))
    await $.prompt.submit({ text: 'and again', asUser: true })
    expect([tool, (await outCall($, tool, 25000)).context]).toEqual([tool, [outText(25)]])
  }
  // a failed call's text is read too
  await clock.advance(NUDGE_GAP)
  await $.session.measure(measure(20))
  await $.prompt.submit({ text: 'and once more', asUser: true })
  const failed = await outCall($, 'Bash', 31000, { command: 'npm test', fails: true })
  expect([failed.isError, failed.context]).toEqual([true, [outText(31)]])
})

test('bulky output: the turn\'s results adding up to over 50 000 characters get the line; a prompt starts the sum over; not counted: a subagent\'s results, a refused call, an agent\'s report, a skill\'s text, a tool search, the module\'s own reads', async ($, on) => {
  const { seen } = workEngine(on)
  await $.session.measure(measure(10))
  await $.prompt.submit({ text: 'first', asUser: true })
  // 45 000 in this turn, and a new turn: the sum starts over
  for (const tool of ['Read', 'Bash', 'Grep']) expect((await outCall($, tool, 15000)).context).toBe(undefined)
  await $.prompt.submit({ text: 'second', asUser: true })
  // what is no reading of the session's own
  for (let i = 0; i < 4; i++) expect((await outCall($, 'Read', 60000, { file_path: inWork('big.log'), agentId: 'ag1' })).context).toBe(undefined)
  expect((await outCall($, 'Bash', 60000, { command: 'cat big.log', agentId: 'ag1', took: 5 * 60000 })).context).toBe(undefined)
  expect((await outCall($, 'Read', 60000, { file_path: inWork('big.log'), refuse: true })).deny).toBe('not allowed')
  expect((await outCall($, 'Agent', 60000, { description: 'the logs', prompt: 'p' })).context).toBe(undefined)
  for (const tool of ['Workflow', 'Skill', 'ToolSearch', USAGE_TOOL, SESSIONS_TOOL]) expect([tool, (await outCall($, tool, 60000)).context]).toEqual([tool, undefined])
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // the session's own: 50 000 in all is not over it
  for (const tool of ['Read', 'Bash', 'PowerShell']) expect((await outCall($, tool, 15000)).context).toBe(undefined)
  expect((await outCall($, 'Grep', 5000)).context).toBe(undefined)
  // one more character is
  expect((await outCall($, 'Glob', 1)).context).toEqual([outText(50)])
  expect((await outCall($, 'Read', 60000)).context).toBe(undefined)
})

test('a long run: a foreground Bash or PowerShell call that took over 60 seconds gets the line; not a background run, a subagent\'s run, a refused call or another tool that took as long', async ($, on) => {
  const { clock, seen } = workEngine(on)
  await $.session.measure(measure(10))
  await $.prompt.submit({ text: 'run the suite', asUser: true })
  // 60 seconds is not over it
  expect((await outCall($, 'Bash', 100, { command: 'npm test', took: 60000 })).context).toBe(undefined)
  // a run in the background, however long it is before it answers
  expect((await outCall($, 'Bash', 100, { command: 'npm run dev', run_in_background: true, took: 5 * 60000 })).context).toBe(undefined)
  expect((await outCall($, 'PowerShell', 100, { command: 'npm run dev', run_in_background: true, took: 5 * 60000 })).context).toBe(undefined)
  // a subagent's run, a refused call, a tool that is no shell
  expect((await outCall($, 'Bash', 100, { command: 'npm test', took: 5 * 60000, agentId: 'ag1' })).context).toBe(undefined)
  expect((await outCall($, 'Bash', 100, { command: 'npm test', took: 5 * 60000, refuse: true })).deny).toBe('not allowed')
  for (const tool of ['Read', 'WebFetch', 'mcp__build__run']) expect((await outCall($, tool, 100, { took: 5 * 60000 })).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // a millisecond over the minute: the line, after the result as it came
  const ran = await outCall($, 'Bash', 100, { command: 'npm test', took: 60001 })
  expect(ran.context).toEqual([runText(1)])
  expect(ran.text).toBe('x'.repeat(100))
  expect(seen.store['nudge:local_s1']).toBe(clock.now)
  expect(clock.now).toBe(T0 + 60000 + 7 * 5 * 60000 + 60001)
  // once a turn
  expect((await outCall($, 'Bash', 100, { command: 'npm test', took: 3 * 60000 })).context).toBe(undefined)
  // the next turn, after the 30 minutes: PowerShell, three minutes; a failed run counts as one that passed
  await clock.advance(NUDGE_GAP)
  await $.session.measure(measure(11))
  await $.prompt.submit({ text: 'and the build', asUser: true })
  expect((await outCall($, 'PowerShell', 100, { command: 'npm run build', took: 3 * 60000 + 20000 })).context).toEqual([runText(3)])
  await clock.advance(NUDGE_GAP)
  await $.session.measure(measure(12))
  await $.prompt.submit({ text: 'and the suite again', asUser: true })
  const failed = await outCall($, 'Bash', 100, { command: 'npm test', took: 2 * 60000, fails: true })
  expect([failed.isError, failed.context]).toEqual([true, [runText(2)]])
})

test('several at once: one call that ran three minutes and gave 74 000 characters names both; within 30 minutes of the last line nothing, and the first call after them names all the turn has reached', async ($, on) => {
  const { clock, seen } = workEngine(on)
  await $.session.measure(measure(10))
  await $.prompt.submit({ text: 'run the suite', asUser: true })
  expect((await outCall($, 'Bash', 74000, { command: 'npm test', took: 3 * 60000 })).context).toEqual([
    noteText('read 74k characters of output and ran a 3-minute command', OUT_GOES + ' and ' + RUN_GOES.replace(' goes to ', ' to '), true)])
  const saidAt = T0 + 3 * 60000
  expect(seen.store['nudge:local_s1']).toBe(saidAt)
  // the next turn, within the 30 minutes: edits, reading and a run, and no line
  await clock.advance(5 * 60000)
  await $.session.measure(measure(11, [], BIG))
  await $.prompt.submit({ text: 'now change it', asUser: true })
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs', 'f.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  expect((await outCall($, 'Read', 74000, { file_path: inWork('big.log') })).context).toBe(undefined)
  expect((await outCall($, 'Bash', 0, { command: 'npm test', took: 2 * 60000 })).context).toBe(undefined)
  expect(seen.store['nudge:local_s1']).toBe(saidAt)
  // the same turn as the 30 minutes pass: its next call, a small one, gets the line with all three
  await clock.advance(NUDGE_GAP - 7 * 60000 - 1)
  expect((await outCall($, 'Glob', 10)).context).toBe(undefined)
  await clock.advance(1)
  expect((await outCall($, 'Glob', 10)).context).toEqual([
    noteText('read 74k characters of output, ran a 2-minute command and made 6 edits', OUT_GOES + ' and ' + RUN_GOES.replace(' goes to ', ' to '), true)
      .replace('at less cost. ', 'at less cost. ' + IMPL_CLAUSE)])
  expect(seen.store['nudge:local_s1']).toBe(saidAt + NUDGE_GAP)
  expect((await outCall($, 'Read', 74000)).context).toBe(undefined)
})

test('bulky output and long runs: no line with /pacing enforce off, with no reading or at "stop"; the count goes on, and the next call gets it once those hold', async ($, on) => {
  engine(on)
  let out: any = null
  on('process.run', () => (out ? { value: out } : { value: { exitCode: 1, stdout: '', stderr: 'none', isStdoutTruncated: false, isStderrTruncated: false } }))
  const kit = mock.clock(on, { now: T0 })
  const clock = { now: T0, advance: async (ms: number) => { clock.now += ms; await kit.advance(ms) } }
  let config = '{}'
  const seen = editEngine(on, { config: () => config, reply: sized(clock) })
  await $.prompt.submit({ text: 'look at the logs', asUser: true })
  // no reading
  expect((await outCall($, 'Read', 30000)).context).toBe(undefined)
  expect((await outCall($, 'Bash', 30000, { command: 'npm test', took: 2 * 60000 })).context).toBe(undefined)
  // "stop": wrap up, nothing is handed over
  out = answer('stop', 96, { routing: ROUTING(clock.now) })
  await $.session.measure(measure(96))
  expect((await outCall($, 'Read', 30000)).context).toBe(undefined)
  // a fresh routing, the setting off
  config = JSON.stringify({ enforceRouting: false })
  await clock.advance(CONFIG_FRESH)
  out = answer('ahead', 11, { routing: ROUTING(clock.now) })
  await $.session.measure(measure(11))
  const off = await outCall($, 'Bash', 30000, { command: 'npm test', took: 3 * 60000 })
  expect(off.context).toBe(undefined)
  expect(off.text).toBe('x'.repeat(30000))
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // the setting on again: the turn's next call gets the line, with all the turn has read and its longest run
  config = '{}'
  await clock.advance(CONFIG_FRESH)
  out = answer('ahead', 12, { routing: ROUTING(clock.now) })
  await $.session.measure(measure(12))
  expect((await outCall($, 'Grep', 0)).context).toEqual([
    noteText('read 120k characters of output and ran a 3-minute command', OUT_GOES + ' and ' + RUN_GOES.replace(' goes to ', ' to '), true)])
})

test('every 5 seconds while an agent runs; the timer stops when nothing runs', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  const drawn = status.length
  await clock.advance(5000)
  expect(status.length).toBe(drawn + 1)
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  await clock.advance(5000)
  expect(status.length).toBe(drawn + 2)
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  const n = status.length
  await clock.advance(60000)
  expect(status.length).toBe(n)
})

test('in the desktop app the line keeps within 70: the count without "running", the budget and the usage whole; a terminal alone keeps 75', async ($, on) => {
  const status = engine(on)
  // a learned rate: the budget in tokens, 850K
  on('process.run', () => ({ value: answer('ahead', 10, { rate: 85000 }) }))
  mock.clock(on, { now: T0 })
  agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }, { id: 'ag2', status: 'running' }] })
  let surfaces = ['terminal', 'desktop']
  let asked = 0
  on('session.surfaces', () => (asked++, { value: surfaces }))
  on('session.detach', (_: unknown, e: any) => ({ ...e }))
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget tokens: 850K · usage: Weekly 10% Fable 40%')
  await spawn($, 'pacing:reader')
  expect(status.at(-1)).toBe('⏳ 1 Subagent · Budget tokens: 850K · usage: Weekly 10% Fable 40%')
  await spawn($, 'pacing:implementer')
  expect(status.at(-1)).toBe('⏳ 2 Subagents · Budget tokens: 850K · usage: Weekly 10% Fable 40%')
  // asked once, and kept
  await $.session.measure(measure(10))
  expect(asked).toBe(1)
  // the desktop app detaches: asked again, the terminal's room
  surfaces = ['terminal']
  await $.session.detach({ clientId: 'desktop:default' } as any)
  expect(asked).toBe(2)
  expect(status.at(-1)).toBe('⏳ 2 Subagents running · Budget tokens: 850K · usage: Weekly 10% Fable 40%')
})

// the app's list_sessions, as a tool answers it: this session is local_main
const sessionEngine = (on: any, rows: () => any[]) => {
  const seen = { polls: 0, toasts: [] as string[] }
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'pacing-status' } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, tokens: 1000, percent: 0 }, rateLimits: [] } }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'CLAUDE_CODE_HOST_SESSION_ID' ? 'local_main' : e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  on('agent.list', () => ({ value: [] }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag1' }))
  on('tool.call', (_: unknown, e: any) => {
    if (e.tool === 'mcp__ccd_session_mgmt__list_sessions') { seen.polls++; return { result: { content: [{ type: 'text', text: JSON.stringify(rows()) }] } } }
    return { result: {} }
  })
  return seen
}
const row = (id: string, isRunning: boolean, startedBy = 'local_main') => ({ sessionId: id, name: 'pacing-' + id, title: 'Task ' + id, isRunning, isArchived: false, startedBy })

test('a side session this session started: in the line while it works, a toast when it starts and when it ends its turn', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let running = false
  const seen = sessionEngine(on, () => [row('s1', running), row('other', true, 'local_someone')])
  await $.session.measure(measure(10))
  // the model starts one: watched from the next refresh on
  running = true
  await $.tool.call({ tool: 'mcp__ccd_session__start_session', title: 'Task s1', initiation: 'user_asked' } as any)
  await clock.advance(5000)
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  expect(seen.toasts).toEqual(['▶️ side session Task s1 is running.'])
  await clock.advance(20000)
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  // its turn ends: gone at the next poll
  running = false
  await clock.advance(15000)
  expect(seen.toasts.at(-1)).toBe('✅ side session Task s1 ended its turn after 35s; nothing else is running.')
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
  // a session another one started is not this one's
  expect(status.join('\n')).not.toContain('other')
})

test('at load, side sessions already working show without a toast; an agent and a side session are one count of Subagents', async ($, on) => {
  const status = engine(on)
  big(on)
  mock.clock(on, { now: T0 })
  const seen = sessionEngine(on, () => [row('s1', true)])
  await $.session.measure(measure(10))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await new Promise(r => setTimeout(r, 50))
  expect(seen.toasts).toEqual([])
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  await $.agent.spawn({ prompt: 'p', description: 'x', subagentType: 'pacing:reader', model: 'haiku' } as any)
  expect(status.at(-1)).toBe('⏳ 2 Subagents running · Budget: 10% · usage: Weekly 10% Fable 40%')
})

test('no side sessions: one look at load, then none, however long the session runs', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = sessionEngine(on, () => [])
  await $.session.measure(measure(10))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  await new Promise(r => setTimeout(r, 50))
  expect(seen.polls).toBe(1)
  await $.prompt.submit({ text: 'go', asUser: true } as any).catch(() => {})
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(10 * 60000)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.polls).toBe(1)
})

test('a side session counts as a subagent in the line; the toasts name it by its short title', async () => {
  const a = { id: 'a', type: 'pacing:reader', startedAt: T0 - 60000 } as any
  const s = { id: 's', kind: 'session', type: 'pacing-pace-fable-met-4', label: 'Pacing: pace Fable meter…', startedAt: T0 - 120000 } as any
  expect(countText([a, s])).toBe('2 Subagents')
  expect(agentPart([s], T0, 80)).toBe('⏳ 1 Subagent running')
  expect(agentPart([s], T0, 12)).toBe('⏳ 1 Subagent')
  expect(agentPart([a, s], T0, 80)).toBe('⏳ 2 Subagents running')
  expect(agentPart([a, s], T0, 13)).toBe('⏳ 2 Subagents')
  expect(agentPart([a, s], T0, 3)).toBe('⏳2')
  // with the budget, within the width
  expect(statusText({ all: 36, ofBudget: 77, left: { points: 10.7, tokens: 850000 }, level: 'ahead' } as any, [], null, T0, [s])).toBe('⏳ 1 Subagent running · Budget tokens: 850K · usage: Weekly 36%')
  expect(statusText({ all: 99, ofBudget: 214, left: { points: -53.3, tokens: -4530500 }, level: 'throttle' } as any, [], null, T0, [a, s], LINE_MAX_NARROW)).toBe('⏳ 2 Subagents running · Budget tokens: -4.5M · usage: Weekly 99%')
  expect(chars(statusText({ ...FAR, level: 'throttle' } as any, [], 'Other' as any, T0, [a, s, { ...s, id: 't' }]))).toBeLessThanOrEqual(LINE_MAX)
  expect(sessionDoneText(s, 120000, [a])).toBe('✅ side session Pacing: pace Fable meter… ended its turn after 2m; reader is still running.')
})
test('the app\'s list_sessions answer as a module gets it: the rows from its text, or from its content items', async () => {
  const rows = [{ sessionId: 'local_a', isRunning: true, startedBy: 'local_main', title: 'A task' }]
  const live = { text: JSON.stringify(rows), result: [{ type: 'text', text: JSON.stringify(rows) }] }
  expect(sessionRows(live)).toEqual(rows)
  expect(sessionRows({ result: [{ type: 'text', text: JSON.stringify(rows) }] })).toEqual(rows)
  expect(sessionRows({ result: { content: [{ type: 'text', text: JSON.stringify(rows) }] } })).toEqual(rows)
  expect(sessionRows({ deny: 'no' })).toEqual([])
  expect(sessionRows({ text: 'not json' })).toEqual([])
  expect(workingSessions(rows, 'local_main').length).toBe(1)
  expect(workingSessions(rows, 'local_other')).toEqual([])
})

// ---- a new version: the new-version row ----

// the engine beneath: the manifest as it stands
// on disk (a test changes them as the app's sync would), the session's id,
// the config file, the module's store, the slash commands run (none should
// be), the prompt box filled (never) and the toasts
const manifestOf = (version: string) => JSON.stringify({ name: 'pacing', version })
const reloadEngine = (on: any, opts: { config?: string; store?: Record<string, unknown> } = {}) => {
  const seen = { runs: [] as string[], toasts: [] as string[], fills: [] as string[], store: { ...(opts.store ?? {}) } as Record<string, unknown>, manifest: manifestOf('0.9.10') as string | null }
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'pacing-status' } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, tokens: 1000, percent: 0 }, rateLimits: [] } }))
  on('session.id', () => ({ value: 'local_s1' }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => {
    const p = String(e.path)
    if (/[\\/]\.claude-plugin[\\/]plugin\.json$/.test(p)) {
      if (seen.manifest === null) throw new Error('ENOENT')
      return { value: seen.manifest }
    }
    return { value: opts.config !== undefined && /[\\/]\.claude[\\/]pacing[\\/]config\.json$/.test(p) ? opts.config : '{}' }
  })
  on('command.run', (_: unknown, e: any) => {
    seen.runs.push('/' + e.command + (e.args ? ' ' + e.args : ''))
    return { text: 'ran' }
  })
  on('store.get', (_: unknown, e: any) => ({ value: seen.store[e.key] }))
  on('store.set', (_: unknown, e: any) => { seen.store[e.key] = e.value; return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete seen.store[e.key]; return { value: undefined } })
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  on('prompt.fill', (_: unknown, e: any) => (seen.fills.push(e.text), { isFilled: true }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  return seen
}
// the new-version row's text as drawn now, or undefined
const reloadRow = async ($: any) => {
  const ui = await $.ui.mount(BAND)
  const r = await ui.find({ type: 'Text', text: /is installed/ })
  await ui.unmount()
  return r?.text as string | undefined
}
// the buttons of the band as drawn now, by key
const bandKeys = async ($: any) => {
  const ui = await $.ui.mount(BAND)
  const keys = (await ui.findAll({ type: 'Button' })).map((b: any) => b.key ?? b.props?.key)
  await ui.unmount()
  return keys
}
// a button of the row pressed, and what it started settled
const pressRow = async ($: any, clock: any, key: string) => {
  const ui = await $.ui.mount(BAND)
  await ui.press({ key })
  await ui.unmount()
  await clock.settle()
}
// a session loaded as 0.9.10 that a person has typed in, its turn ended
const loadedAndTyped = async ($: any, clock: any) => {
  await start($)
  await clock.settle()
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(RELOAD_AFTER_TURN)
}
// loaded and typed in, and the slow timer has found 0.9.11: the row is up
const rowUp = async ($: any, clock: any, seen: any) => {
  await loadedAndTyped($, clock)
  seen.manifest = manifestOf('0.9.11')
  await clock.advance(RELOAD_CHECK_EVERY)
}
const ROW_11 = '📦 Pacing 0.9.11 is installed: type /reload-plugins to load it, or open a new session.'
const ROW_12 = '📦 Pacing 0.9.12 is installed: type /reload-plugins to load it, or open a new session.'

test('the new version\'s words, and the version a manifest names', async () => {
  expect(reloadText('0.9.11')).toBe(ROW_11)
  expect(versionOf(manifestOf('0.9.11'))).toBe('0.9.11')
  // half-written during a sync, or no version in it: none
  expect(versionOf('{ "name": "pacing", "vers')).toBe(null)
  expect(versionOf('')).toBe(null)
  expect(versionOf('{"name":"pacing"}')).toBe(null)
  expect(versionOf('{"version":11}')).toBe(null)
})

test('the version unchanged: nothing, at a turn\'s end or on the slow timer', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on)
  await loadedAndTyped($, clock)
  await clock.advance(4 * RELOAD_CHECK_EVERY)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(RELOAD_AFTER_TURN)
  expect(seen.runs).toEqual([])
  expect(seen.toasts).toEqual([])
  expect(await reloadRow($)).toBe(undefined)
})

test('a new version: the row at the first look that sees it, the text and Not now only, nothing run and nothing filled', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on)
  await loadedAndTyped($, clock)
  expect(await reloadRow($)).toBe(undefined)
  // the app's sync puts 0.9.11 in the folder; the slow timer finds it
  seen.manifest = manifestOf('0.9.11')
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(await reloadRow($)).toBe(ROW_11)
  expect(await bandKeys($)).toEqual(['pacing-reload-not-now'])
  expect(seen.runs).toEqual([])
  expect(seen.fills).toEqual([])
  expect(seen.toasts).toEqual([])
  // every later look: nothing more, the row stays
  await clock.advance(6 * RELOAD_CHECK_EVERY)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(RELOAD_AFTER_TURN)
  expect(seen.runs).toEqual([])
  expect(seen.fills).toEqual([])
  expect(seen.toasts).toEqual([])
  expect(await reloadRow($)).toBe(ROW_11)
  // the next version takes its place, the same way
  seen.manifest = manifestOf('0.9.12')
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(await reloadRow($)).toBe(ROW_12)
  expect(await bandKeys($)).toEqual(['pacing-reload-not-now'])
})

test('a new version found as a turn ends: the row right after the turn', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on)
  await loadedAndTyped($, clock)
  seen.manifest = manifestOf('0.9.11')
  await $.turn.start({ text: 'next', turnId: 't2' } as any)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(RELOAD_AFTER_TURN)
  expect(await reloadRow($)).toBe(ROW_11)
  expect(seen.runs).toEqual([])
})

test('a load says nothing of a version: a new session, or a reload the person typed', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  // a mark an earlier copy's Reload button left (0.9.14, 0.9.15) means nothing now
  const seen = reloadEngine(on, { store: { 'reload:local_s1': { version: '0.9.10', at: T0 - 1000 } } })
  await start($)
  await clock.settle()
  expect(seen.toasts).toEqual([])
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(3 * RELOAD_CHECK_EVERY)
  expect(seen.toasts).toEqual([])
  expect(await reloadRow($)).toBe(undefined)
})

test('reloaded in another session (0.9.84): the row stays here at every look, until Not now', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on)
  await rowUp($, clock, seen)
  expect(await reloadRow($)).toBe(ROW_11)
  // this copy notes no version of its own
  expect(seen.store['version:local_s1']).toBe(undefined)
  // another session reloaded into 0.9.11 (a copy before 0.9.84 said so here)
  seen.store['reloadedTo'] = '0.9.11'
  await clock.advance(3 * RELOAD_CHECK_EVERY)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(RELOAD_AFTER_TURN)
  expect(await reloadRow($)).toBe(ROW_11)
  // the next version, reloaded elsewhere at once: the row here all the same
  seen.manifest = manifestOf('0.9.12')
  seen.store['reloadedTo'] = '0.9.12'
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(await reloadRow($)).toBe(ROW_12)
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(await reloadRow($)).toBe(ROW_12)
  // Not now still hides it, for that version
  await pressRow($, clock, 'pacing-reload-not-now')
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(await reloadRow($)).toBe(undefined)
  expect(seen.toasts).toEqual([])
  expect(seen.runs).toEqual([])
})

test('the session\'s own reload: the copy loaded as the new version has no row, and tells the others nothing', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  // what a copy before 0.9.84 left for this session
  const seen = reloadEngine(on, { store: { 'version:local_s1': '0.9.10' } })
  seen.manifest = manifestOf('0.9.11')
  await start($)
  await clock.settle()
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(RELOAD_AFTER_TURN)
  await clock.advance(3 * RELOAD_CHECK_EVERY)
  expect(await reloadRow($)).toBe(undefined)
  expect(seen.store['reloadedTo']).toBe(undefined)
  expect(seen.toasts).toEqual([])
})

test('Not now hides the row for that version only', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on)
  await rowUp($, clock, seen)
  await pressRow($, clock, 'pacing-reload-not-now')
  expect(await reloadRow($)).toBe(undefined)
  await clock.advance(3 * RELOAD_CHECK_EVERY)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(RELOAD_AFTER_TURN)
  expect(await reloadRow($)).toBe(undefined)
  expect(seen.runs).toEqual([])
  expect(seen.toasts).toEqual([])
  // the next version shows it again
  seen.manifest = manifestOf('0.9.12')
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(await reloadRow($)).toBe(ROW_12)
})

test('an unreadable manifest is no change, and is read again later', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on)
  await loadedAndTyped($, clock)
  // half-written during a sync, then missing, then without a version
  for (const text of ['{ "name": "pacing", "vers', null, '{"name":"pacing"}']) {
    seen.manifest = text
    await clock.advance(RELOAD_CHECK_EVERY)
    await $.turn.complete(turn('claude-fable-5-2', 1))
    await clock.advance(RELOAD_AFTER_TURN)
  }
  expect(await reloadRow($)).toBe(undefined)
  expect(seen.toasts).toEqual([])
  // written whole: found at the next look
  seen.manifest = manifestOf('0.9.11')
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(await reloadRow($)).toBe(ROW_11)
})

test('the new-version notice is always the row (0.9.81): a config.json with autoReload false gets the row too, and no toast', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on, { config: JSON.stringify({ autoReload: false }) })
  await rowUp($, clock, seen)
  expect(seen.toasts).toEqual([])
  expect(await reloadRow($)).toBe(ROW_11)
  expect(seen.runs).toEqual([])
  seen.manifest = manifestOf('0.9.12')
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(seen.toasts).toEqual([])
  expect(await reloadRow($)).toBe(ROW_12)
})

test('a side session nobody types in is left alone', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on)
  await start($)
  await clock.settle()
  await $.prompt.submit({ text: 'do the task', origin: { kind: 'peer' } } as any)
  await $.turn.complete(turn('claude-fable-5-2', 1))
  seen.manifest = manifestOf('0.9.11')
  await clock.advance(3 * RELOAD_CHECK_EVERY)
  expect(seen.runs).toEqual([])
  expect(seen.toasts).toEqual([])
  expect(await reloadRow($)).toBe(undefined)
})

// ---- every meter, read by the module itself ----

// the desktop app's get_usage answer, as a module gets it (verified live):
// `text`, JSON, and `result`, the tool's content as { type, text } items
const USAGE = {
  plan: {
    windows: [
      { label: '5-hour limit', percentUsed: 12, resetsAt: '2026-11-13T15:00:00.000Z' },
      { label: 'Weekly · all models', percentUsed: 36, resetsAt: RESET },
      { label: 'Weekly · Fable', percentUsed: 41, resetsAt: RESET },
    ],
    extraUsage: { enabled: true, spent: 12.4, monthlyLimit: 50, currency: 'EUR' },
  },
  context: { tokensUsed: 120000, percentUsed: 12, categories: [{ name: 'Messages', tokens: 80000 }, { name: 'System tools', tokens: 25759 }, { name: 'MCP tools', tokens: 13768 }] },
}
const usageAnswer = (u: unknown = USAGE) => ({ text: JSON.stringify(u), result: [{ type: 'text', text: JSON.stringify(u) }] })
const FULL_ARGS = ['--premium', '41', '--context', '12', '--context-tokens', '120000', '--categories', 'Messages=80000,System tools=25759,MCP tools=13768',
  '--extra-spent', '12.4', '--extra-limit', '50', '--extra-currency', 'EUR']
// the engine beneath where the app's usage tool answers: the calls of it, the runs of budget.mjs
const usageEngine = (on: any, opts: { usage?: () => unknown; config?: string; answers?: (argv: string[]) => any } = {}) => {
  const seen = { calls: 0, runs: [] as string[][], toasts: [] as string[] }
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => ({ value: opts.config !== undefined && /[\\/]\.claude[\\/]pacing[\\/]config\.json$/.test(String(e.path)) ? opts.config : '{}' }))
  on('tool.call', (_: unknown, e: any) => {
    if (e.tool !== USAGE_TOOL) return { result: {} }
    seen.calls++
    const u = opts.usage ? opts.usage() : USAGE
    if (u === null) throw new Error('no such tool')
    return usageAnswer(u)
  })
  on('process.run', (_: unknown, e: any) => (seen.runs.push([...e.argv]), { value: opts.answers ? opts.answers([...e.argv]) : answer('ahead', 36, { premium: 41, needFull: null, full: true }) }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  return seen
}

test('the usage tool\'s answer as a module gets it: every meter, the per-model window by the config\'s name', async () => {
  const m = usageOf(usageAnswer())!
  expect(m).toEqual({ all: 36, reset: RESET, premium: 41, perModel: true, five: 12, fiveReset: '2026-11-13T15:00:00.000Z', context: 12, contextTokens: 120000,
    categories: 'Messages=80000,System tools=25759,MCP tools=13768', extra: { spent: 12.4, limit: 50, currency: 'EUR' } })
  // from the text alone, or from the content items alone
  expect(usageOf({ text: JSON.stringify(USAGE) })).toEqual(m)
  expect(usageOf({ result: { content: [{ type: 'text', text: JSON.stringify(USAGE) }] } })).toEqual(m)
  // another model's window, a plan without one, and premium none
  expect(usageOf(usageAnswer(), 'opus')!.premium).toBeNull()
  expect(usageOf(usageAnswer(), null as any)!.premium).toBeNull()
  const opus = { ...USAGE, plan: { ...USAGE.plan, windows: [...USAGE.plan.windows, { label: 'Weekly · Opus', percentUsed: 7, resetsAt: RESET }] } }
  expect(usageOf(usageAnswer(opus), 'opus')!.premium).toBe(7)
  // extra usage only when it is on; a category name with a comma cannot split in two; one without tokens is left out
  const odd = { plan: { windows: USAGE.plan.windows, extraUsage: { enabled: false, spent: 0, monthlyLimit: 50, currency: 'EUR' } },
    context: { tokensUsed: 9000, categories: [{ name: 'Skills, agents', tokens: 4000.4 }, { name: 'Broken' }, { name: '', tokens: 3 }] } }
  expect(usageOf(usageAnswer(odd))).toEqual({ all: 36, reset: RESET, premium: 41, perModel: true, five: 12, fiveReset: '2026-11-13T15:00:00.000Z', context: null, contextTokens: 9000,
    categories: 'Skills agents=4000', extra: null })
  // a reset time in seconds since the epoch is handed on as a date
  const secs = { plan: { windows: [{ label: 'Weekly · all models', percentUsed: 5, resetsAt: Date.parse(RESET) / 1000 }] } }
  expect(usageOf(usageAnswer(secs))!.reset).toBe(RESET)
  // nothing to read: no weekly window, a refusal, text that is no JSON, no answer
  expect(usageOf(usageAnswer({ plan: { windows: [USAGE.plan.windows[0]] } }))).toBeNull()
  expect(usageOf({ deny: 'no' })).toBeNull()
  expect(usageOf({ text: 'not json' })).toBeNull()
  expect(usageOf({ result: {} })).toBeNull()
  expect(usageOf(undefined)).toBeNull()
})

test('where the usage tool answers, the reading is a full one: its own meters go to budget.mjs as the skill hands them, with the session\'s model', async ($, on) => {
  const status = engine(on)
  const seen = usageEngine(on)

  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.session.measure(measure(35.6, [{ kind: 'five_hour', percentUsed: 11, resetsAt: '2026-11-13T14:59:00.000Z' }]))
  expect(seen.calls).toBe(1)
  expect(seen.runs.length).toBe(1)
  // the tool's figures, not the engine's two windows; no --spent-usd yet: the
  // prices come with a reading, so a turn before the first one is priced and
  // handed over with the next
  expect(seen.runs[0].slice(2)).toEqual(['--all', '36', '--reset', RESET, '--source', 'hook', '--five', '12', '--five-reset', '2026-11-13T15:00:00.000Z',
    ...FULL_ARGS, '--session', 'claude-fable-5-2'])
  expect(status.at(-1)).toBe('Budget: -16% · usage: Weekly 36% Fable 41%')
})

test('a plan without the per-model window, extra usage off, no context: - for the meter and nothing made up', async ($, on) => {
  engine(on)
  const seen = usageEngine(on, { usage: () => ({ plan: { windows: [USAGE.plan.windows[1]], extraUsage: { enabled: false } } }) })
  await $.session.measure(measure(36, [{ kind: 'five_hour', percentUsed: 11, resetsAt: '2026-11-13T14:59:00.000Z' }]))
  // the 5-hour window the tool lacks comes from the engine's
  expect(seen.runs[0].slice(2)).toEqual(['--all', '36', '--reset', RESET, '--source', 'hook', '--five', '11', '--five-reset', '2026-11-13T14:59:00.000Z', '--premium', '-'])
})

test('one tool call per reading: none while the meter stands still, one every 10 minutes', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = usageEngine(on)
  await $.session.measure(measure(36))
  await $.session.measure(measure(36.4))
  await $.session.measure(measure(36.9))
  expect(seen.calls).toBe(1)
  await $.session.measure(measure(37))
  expect(seen.calls).toBe(2)
  await clock.advance(9 * 60000)
  await $.session.measure(measure(37))
  expect(seen.calls).toBe(2)
  await clock.advance(60000)
  await $.session.measure(measure(37))
  expect(seen.calls).toBe(3)
  expect(seen.runs.length).toBe(3)
})

test('the fallback: a tool that is absent, fails or reads as nothing gives the plain reading, the note beside the prompt included', async ($, on) => {
  const status = engine(on)
  mock.clock(on, { now: AT_16 })
  let usage: unknown = null
  const seen = usageEngine(on, { usage: () => usage, answers: () => answer('over', 49, STALE) })
  const entered: (readonly string[] | undefined)[] = []
  on('prompt.submit', (_: unknown, e: any) => (entered.push(e.context), { text: e.text, context: e.context }))

  // the call throws: a terminal session without the app
  await $.session.measure(measure(49))
  expect(seen.calls).toBe(1)
  expect(seen.runs.length).toBe(1)
  expect(seen.runs[0].slice(2)).toEqual(['--all', '49', '--reset', RESET, '--source', 'hook'])
  expect(status.at(-1)).toBe('Budget: -29% · usage: Weekly 49% Fable 71%')
  await $.prompt.submit({ text: 'go on', asUser: true })
  expect(entered.at(-1)?.[0]).toContain('take a full reading: run the `pacing` skill with `usage now`')
  // an answer with no weekly window, and one that is no JSON
  usage = { plan: { windows: [] } }
  await $.session.measure(measure(50))
  expect(seen.runs[1].slice(2)).toEqual(['--all', '50', '--reset', RESET, '--source', 'hook'])
  usage = 'unreadable'
  await $.session.measure(measure(51))
  expect(seen.runs[2].slice(2)).toEqual(['--all', '51', '--reset', RESET, '--source', 'hook'])
})

test('figures budget.mjs refuses: the plain reading in the same go, never none', async ($, on) => {
  const status = engine(on)
  const seen = usageEngine(on, { answers: argv => (argv.includes('--premium') ? { ...answer('ahead', 10), exitCode: 1, stdout: 'bad input' } : answer('ahead', 10)) })
  await $.session.measure(measure(10))
  expect(seen.runs.length).toBe(2)
  expect(seen.runs[0]).toContain('--premium')
  expect(seen.runs[1].slice(2)).toEqual(['--all', '10', '--reset', RESET, '--source', 'hook'])
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
})

test('a full reading asks the session for nothing: no note beside the prompt', async ($, on) => {
  engine(on)
  mock.clock(on, { now: AT_16 })
  // budget.mjs answers a reading that was handed --premium with needFull null (tests/auto.test.mjs)
  const seen = usageEngine(on)
  const entered: (readonly string[] | undefined)[] = []
  on('prompt.submit', (_: unknown, e: any) => (entered.push(e.context), { text: e.text, context: e.context }))
  await $.session.measure(measure(36))
  expect(seen.runs[0]).toContain('--premium')
  await $.prompt.submit({ text: 'go on', asUser: true })
  expect(entered).toEqual([undefined])
})

test('at a load with no meters from the engine yet, the usage tool gives a logged reading at once', async ($, on) => {
  const status = engine(on)
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, tokens: 1000, percent: 0 }, rateLimits: [] } }))
  const seen = usageEngine(on)
  await start($)
  await settled(status, 0)
  expect(seen.runs.length).toBe(1)
  expect(seen.runs[0]).not.toContain('--dry')
  expect(seen.runs[0].slice(2, 6)).toEqual(['--all', '36', '--reset', RESET])
  expect(status.at(-1)).toBe('Budget: -16% · usage: Weekly 36% Fable 41%')
  // it counts as the last one: the same figure from the engine moments later runs nothing
  await $.session.measure(measure(36))
  expect(seen.runs.length).toBe(1)
})

test('when an agent finishes: one reading if the last is 5 minutes old, none if it is newer', async ($, on) => {
  const status = engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = usageEngine(on)
  on('agent.spawn', (_: unknown, e: any) => ({ model: 'claude-haiku-5-5', agentId: e.description }))
  on('agent.list', () => ({ value: ['a1', 'a2', 'a3'].map(id => ({ id, description: '', type: 'x', status: 'running' })) }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, tokens: 1000, percent: 0 }, rateLimits: [{ kind: 'seven_day', percentUsed: 36, resetsAt: RESET }] } }))

  await $.session.measure(measure(36))
  expect(seen.runs.length).toBe(1)
  await spawn($, 'general-purpose', 'haiku', false, 'a1')
  await clock.advance(4 * 60000)
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'a1'))
  await clock.settle()
  expect(seen.runs.length).toBe(1)
  await spawn($, 'general-purpose', 'haiku', false, 'a2')
  await clock.advance(60000)
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'a2'))
  await clock.settle()
  expect(seen.runs.length).toBe(2)
  expect(seen.runs[1]).toContain('--premium')
  expect(seen.calls).toBe(2)
  expect(status.at(-1)).toBe('Budget: -16% · usage: Weekly 36% Fable 41%')
  // and that one counts as the last: another agent a minute later reads nothing
  await spawn($, 'general-purpose', 'haiku', false, 'a3')
  await clock.advance(60000)
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'a3'))
  await clock.settle()
  expect(seen.runs.length).toBe(2)
})

// ---- each finished task of a role agent, on record ----

// the engine beneath: the agents' list with their tokens and effort, the
// runs of config.mjs with what each answered, the session's own effort
const recordEngine = (on: any, opts: { rows?: () => any[]; out?: () => string; effort?: () => string | undefined } = {}) => {
  const seen = { records: [] as string[][], n: 0, entered: [] as (readonly string[] | undefined)[] }
  on('agent.spawn', (_: unknown, e: any) => ({ model: e.model === 'opus' ? 'claude-opus-5-5' : 'claude-haiku-5-5', agentId: e.resume ? e.resume.agentId : 'ag' + (++seen.n) }))
  on('agent.list', () => ({ value: (opts.rows ? opts.rows() : []).map(a => ({ description: '', type: 'x', status: 'running', ...a })) }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : e.name === 'CLAUDE_EFFORT' && opts.effort ? opts.effort() : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('process.run', (_: unknown, e: any) => {
    if (!String(e.argv[1]).endsWith('/config.mjs')) return { value: answer('ahead', 10) }
    seen.records.push([...e.argv])
    return { value: { exitCode: 0, stdout: (opts.out ? opts.out() : 'recorded: x') + '\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('prompt.submit', (_: unknown, e: any) => (seen.entered.push(e.context), { text: e.text, context: e.context }))
  return seen
}
const FRESH_LINE = 'the next implementer task goes to a fresh agent (5 tasks or 150k tokens reached)'

test('the record\'s words: the role of a type, a model\'s short name, the line about a fresh agent', async () => {
  expect(roleFor('pacing:implementer')).toBe('implementer')
  expect(roleFor('reader')).toBe('reader')
  expect(roleFor('general-purpose')).toBeNull()
  expect(roleFor('other:reader')).toBeNull()
  expect(roleFor('Explore')).toBeNull()
  expect(shortModel('claude-haiku-5-5')).toBe('haiku')
  expect(shortModel('claude-fable-5-2-20261001')).toBe('fable')
  expect(shortModel('opus')).toBe('opus')
  expect(freshOf('recorded: implementer ag1, task 1, 296k tokens; ' + FRESH_LINE + '\n')).toBe(FRESH_LINE)
  expect(freshOf('recorded: implementer ag1, task 1, 41k tokens\n')).toBeNull()
  expect(freshNote([FRESH_LINE])).toBe('Pacing (automatic note, not from the user): the next implementer task goes to a fresh agent (5 tasks or 150k tokens reached). Start a new agent of that role for it, not the kept one.')
  expect(freshNote([])).toBeNull()
  // 0.9.77: a role fresh by default is no note; "fresh is cheaper" leaves the kept one a task that builds on its last
  expect(freshOf('recorded; the next verifier task goes to a fresh agent (a verifier starts fresh by default; keep this one only for a task that builds on its last)')).toBeNull()
  const cheaper = 'the next implementer task goes to a fresh agent (fresh is cheaper for this role, 184k tokens a run against 207k resumed; keep this one only for a task that builds on its last)'
  expect(freshOf('recorded; ' + cheaper)).toBe(cheaper)
  expect(freshNote([cheaper])).toBe('Pacing (automatic note, not from the user): ' + cheaper + '. Start a new agent of that role for it, unless the task builds on the kept one\'s last.')
})

test('a role agent\'s finished task is recorded by the module: role, id, model, effort, the tokens the engine\'s list has and what the run spent', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = recordEngine(on, { rows: () => [{ id: 'ag1', tokenCount: 41200, model: 'claude-opus-5-5', effort: 'medium' }], out: () => 'recorded: implementer ag1, task 1, 41k tokens' })
  on('tool.call', { tool: 'Agent' }, async (_: unknown, e: any) => {
    await $.agent.spawn({ prompt: 'p', description: e.description, subagentType: e.subagent_type, model: e.model, tool_use_id: e.tool_use_id } as any)
    return { result: {} }
  })

  await $.session.measure(measure(10))
  await $.tool.call({ tool: 'Agent', tool_use_id: 'tu1', description: 'the change', prompt: 'p', subagent_type: 'pacing:implementer', model: 'opus', effort: 'high' } as any)
  await clock.advance(60000)
  // the run's usage: every request of it summed
  await $.turn.complete({ ...turn('claude-opus-5-5', 1, 'ag1'), usage: { model: 'claude-opus-5-5', input_tokens: 1200, output_tokens: 8000, cache_read_input_tokens: 350000, cache_creation_input_tokens: 9100 } } as any)
  await clock.settle()
  expect(seen.records.length).toBe(1)
  expect(seen.records[0][0]).toBe('node')
  expect(seen.records[0][1].endsWith('/skills/pacing/scripts/config.mjs')).toBe(true)
  // the Agent call's effort before the list's; the tokens as the list has them, not the run's summed usage;
  // that summed usage as what the task spent, input, output, cache read, cache write
  expect(seen.records[0].slice(2)).toEqual(['agent', 'implementer', 'ag1', 'opus', 'high', '41200', '--spent', '1200,8000,350000,9100'])
  // nothing is due: the session is told nothing
  await $.prompt.submit({ text: 'next', asUser: true })
  expect(seen.entered).toEqual([undefined])
})

test('the session hears of a record only when a fresh agent is due: one hidden line beside the next prompt, once', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let out = 'recorded: implementer ag1, task 5, 96k tokens; ' + FRESH_LINE
  const seen = recordEngine(on, { rows: () => [{ id: 'ag1', tokenCount: 96000, effort: 'high' }, { id: 'ag2', tokenCount: 20000, effort: 'medium' }], out: () => out })

  await $.session.measure(measure(10))
  await spawn($, 'pacing:implementer', 'opus')
  await clock.advance(60000)
  await $.turn.complete(turn('claude-opus-5-5', 1, 'ag1'))
  await clock.settle()
  expect(seen.records[0].slice(2, 8)).toEqual(['agent', 'implementer', 'ag1', 'opus', 'high', '96000'])
  // a slash command does not carry it, and does not use it up
  await $.prompt.submit({ text: '/compact', asUser: true })
  expect(seen.entered.at(-1)).toBeUndefined()
  const r = await $.prompt.submit({ text: 'and the docs', asUser: true })
  expect(r.text).toBe('and the docs')
  expect(seen.entered.at(-1)).toEqual(['Pacing (automatic note, not from the user): ' + FRESH_LINE + '. Start a new agent of that role for it, not the kept one.'])
  await $.prompt.submit({ text: 'go on', asUser: true })
  expect(seen.entered.at(-1)).toBeUndefined()
  // a record that names no fresh agent adds nothing
  out = 'recorded: reader ag2, task 1, 20k tokens'
  await spawn($, 'pacing:reader')
  await clock.advance(60000)
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag2'))
  await clock.settle()
  expect(seen.records.length).toBe(2)
  await $.prompt.submit({ text: 'more', asUser: true })
  expect(seen.entered.at(-1)).toBeUndefined()
})

test('the line about a fresh agent rides on a background agent\'s notification too, and goes when a fresh agent of that role started meanwhile', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = recordEngine(on, { rows: () => [{ id: 'ag1', tokenCount: 160000, effort: 'high' }, { id: 'ag2', tokenCount: 160000, effort: 'high' }], out: () => 'recorded: x; ' + FRESH_LINE })

  await $.session.measure(measure(10))
  await spawn($, 'pacing:implementer', 'opus', true)
  await clock.advance(60000)
  await $.turn.complete(turn('claude-opus-5-5', 1, 'ag1'))
  await clock.settle()
  await $.prompt.submit({ text: '<task-notification>', origin: { kind: 'task-notification' } } as any)
  expect(seen.entered.at(-1)?.length).toBe(1)
  // the kept agent resumed for one more task: due again, and still due after
  await $.agent.spawn({ prompt: 'p', description: 'one more', subagentType: 'pacing:implementer', resume: { agentId: 'ag1' } } as any)
  await clock.advance(60000)
  await $.turn.complete(turn('claude-opus-5-5', 1, 'ag1'))
  await clock.settle()
  // resumed with no Agent call: the effort it started with is not known here, the list's is
  expect(seen.records[1].slice(2, 8)).toEqual(['agent', 'implementer', 'ag1', 'opus', 'high', '160000'])
  // a fresh implementer starts before any prompt: nothing left to say
  await spawn($, 'pacing:implementer', 'opus')
  await $.prompt.submit({ text: 'go on', asUser: true })
  expect(seen.entered.at(-1)).toBeUndefined()
})

test('no record without what it needs: another kind of agent, a stopped run, no token count, no effort; the session\'s effort serves an agent that names none', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let rows: any[] = [{ id: 'ag1', tokenCount: 30000 }, { id: 'ag2', tokenCount: 30000 }, { id: 'ag3' }, { id: 'ag4', tokenCount: 30000 }]
  let effort: string | undefined
  const seen = recordEngine(on, { rows: () => rows, effort: () => effort })
  const run = async (type: string, id: string, more: Record<string, unknown> = {}) => {
    await spawn($, type)
    await clock.advance(60000)
    await $.turn.complete({ ...turn('claude-haiku-5-5', 1, id), ...more } as any)
    await clock.settle()
  }

  await $.session.measure(measure(10))
  await run('general-purpose', 'ag1')
  await run('pacing:reader', 'ag2', { isAborted: true, reason: 'aborted' })
  await run('pacing:reader', 'ag3')
  // no effort anywhere: the call named none, the list has none, the session's is not known
  await run('pacing:reader', 'ag4')
  expect(seen.records).toEqual([])
  effort = 'xhigh'
  rows = [{ id: 'ag5', tokenCount: 30000 }]
  await run('pacing:verifier', 'ag5')
  expect(seen.records.map(r => r.slice(2, 8))).toEqual([['agent', 'verifier', 'ag5', 'haiku', 'xhigh', '30000']])
})

test('the tokens the refresh saw while the agent ran serve when the list has let it go at its end', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let rows: any[] = [{ id: 'ag1', status: 'running', tokenCount: 52000, effort: 'medium' }]
  const seen = recordEngine(on, { rows: () => rows })
  await $.session.measure(measure(10))
  await spawn($, 'pacing:researcher')
  await clock.advance(31000)
  rows = []
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  await clock.settle()
  expect(seen.records.map(r => r.slice(2, 8))).toEqual([['agent', 'researcher', 'ag1', 'haiku', 'medium', '52000']])
})

test('what a run spent goes on record as four whole numbers; no usage, no --spent', async () => {
  expect(spentOf({ model: 'm', input_tokens: 10, output_tokens: 20.4, cache_read_input_tokens: 30 } as any)).toEqual({ in: 10, out: 20.4, read: 30, write: 0 })
  expect(spentOf(undefined)).toBeNull()
  expect(recordArgv('/p', 'reader', 'a1', 'haiku', 'medium', 41000.6, { in: 10, out: 20.4, read: 30, write: 0 }).slice(2)).toEqual(['agent', 'reader', 'a1', 'haiku', 'medium', '41001', '--spent', '10,20,30,0'])
  expect(recordArgv('/p', 'reader', 'a1', 'haiku', 'medium', 41000, null).slice(2)).toEqual(['agent', 'reader', 'a1', 'haiku', 'medium', '41000'])
  expect(recordArgv('/p', 'reader', 'a1', 'haiku', 'medium', 41000, { in: -1, out: 0, read: 0, write: 0 }).slice(2)).toEqual(['agent', 'reader', 'a1', 'haiku', 'medium', '41000'])
})

// ---- reports the module answers itself ----

const REPORT = [
  'last reading 11-15 10:00, 5 min ago (automatic, full), not read now',
  'not in it: context, extra usage · /pacing usage now takes a new one',
  '5-hour     ██░░░░░░░░░░░░░░░░░░  12 %  resets 13:00',
  'Weekly     ██████░░│░░░░░░░░░░░  30 % / 47 % pace · resets in 4d 2h',
  'Fable 5.2  ███████░│░░░░░░░░░░░  35 % / 47 % pace · read 11-15 10:00',
  '',
  'tier  model              takes now · level ahead',
  '────  ─────────────────  ───────────────────────────────────────────',
  '1     Fable 5.2 high     the session: judgment, medium, routine,',
  '                         trivial work',
  '',
  'The weekly meter at 30 % is 17 points under today\'s allowed 47 %.',
  '',
  'day 4 of 8 (calendar days), 2.9 days elapsed, 4.1 days to reset',
  'Weekly used 30 %, delta -16.7, Fable 5.2 35 % -> ahead',
  'do: the session\'s model does nearly everything',
  'next session: Fable 5.2 high',
]
const stdout = (text: string, exitCode = 0) => ({ value: { exitCode, stdout: text, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
const run = ($: any, command: string) => $.command.run({ command, args: '' } as any)

test('the usage report as the command shows it: the bars and the sheet in a code block, and what to do only where that is the point', async () => {
  const text = usageText(REPORT.join('\r\n'))
  expect(text.split('\n')[0]).toBe('```')
  expect(text.split('\n').at(-1)).toBe('```')
  // every line of the block as the script printed it, in its own row, nothing after "day N of M"
  expect(text.split('\n').slice(1, -1)).toEqual(REPORT.slice(0, 12))
  expect(text).not.toContain('day 4 of 8')
  expect(text).not.toContain('Now:')
  const over = REPORT.map(l => (l.startsWith('Weekly used') ? 'Weekly used 44 %, delta 3 -> over (raised by the trend)' : l.startsWith('do: ') ? 'do: medium tasks leave the session\'s model too' : l))
  expect(usageText(over.join('\n')).split('\n').at(-1)).toBe('Now: medium tasks leave the session\'s model too')
  // a model the session should leave: the fact and the row that offers it, never the steps
  const out = REPORT.map(l => (l.startsWith('do: ') ? 'do: Fable 5.2 is out until the reset: this session belongs on Opus 5.5 high now; a toast tells the user (without the hooks module: model menu Opus 5.5, effort high). the session\'s model does nearly everything' : l))
  expect(usageText(out.join('\n')).split('\n').at(-1)).toBe('Now: Fable 5.2 is out until the reset: this session belongs on Opus 5.5 high now; a toast tells the user. the session\'s model does nearly everything')
  expect(measureWhy('measure: the last reading is 31 min old\n')).toBe('the last reading is 31 min old')
  expect(measureWhy(REPORT.join('\n'))).toBeNull()
})

test('the module registers its commands; /pacing-usage is another name for /pacing-status, left out of the typeahead; before a reading both show the report of budget.mjs last, for the person alone', async ($, on) => {
  engine(on)
  const names: string[] = []
  const immediate: string[] = []
  const runs: string[][] = []
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: unknown, e: any) => (names.push(e.name), e.immediate && immediate.push(e.name), { value: { command: e.name } }))
  on('command.describe', (_: unknown, e: any) => ({ description: e.description, argumentHint: e.argumentHint, isHidden: e.isHidden }))
  on('process.run', (_: unknown, e: any) => (runs.push([...e.argv]), stdout(REPORT.join('\n') + '\n')))
  await start($)
  expect(names).toEqual(['pacing-status', 'pacing-usage', 'pacing-help', 'pacing-guide', 'pacing-doctor', 'pacing-saved', 'pacing-pane'])
  // the reports wait for a turn's end: answered mid-turn, their text would stay in the requests
  expect(immediate).toEqual(['pacing-status'])
  // only /pacing-status is listed: the other name is hidden, the rest are not
  const listed = async (command: string) => (await ($.command as any).describe({ command, description: 'd', isHidden: false, immediate: false, provider: { plugin: 'pacing', tier: 'user' } })).isHidden
  expect(await listed('pacing-usage')).toBe(true)
  expect(await listed('pacing-status')).toBe(false)
  expect(await listed('pacing-saved')).toBe(false)

  const r = await run($, 'pacing-usage')
  expect(runs.length).toBe(1)
  expect(runs[0][1].endsWith('/skills/pacing/scripts/budget.mjs')).toBe(true)
  expect(runs[0].slice(2)).toEqual(['last'])
  expect(r.isTextDisplayOnly).toBe(true)
  expect(r.context).toBeUndefined()
  expect(r.text).toBe(['```', ...REPORT.slice(0, 12), '```'].join('\n'))
  const same = await run($, 'pacing-status')
  expect(same.text).toBe(r.text)
  expect(same.isTextDisplayOnly).toBe(true)
})

test('/pacing-status (and /pacing-usage) with a reading too old to show: the module measures first where the usage tool answers, and says why where it does not', async ($, on) => {
  const status = engine(on)
  let fresh = false
  let usage: unknown = USAGE
  const seen = usageEngine(on, { usage: () => usage, answers: argv => {
    if (argv[2] === 'last') return stdout(fresh ? REPORT.join('\n') + '\n' : 'measure: the last reading is 45 min old\n').value
    fresh = true
    return answer('ahead', 36, { premium: 41 })
  } })

  // before any reading, with no tool: nothing to show, and why
  usage = null
  const first = await run($, 'pacing-status')
  expect(first.text).toBe('Pacing: no reading to show (the last reading is 45 min old). `/pacing usage now` takes a new one.')
  expect(first.isTextDisplayOnly).toBe(true)
  usage = USAGE
  seen.runs.length = 0
  const r = await run($, 'pacing-usage')
  expect(seen.runs.map(a => a[2])).toEqual(['last', '--all', 'last'])
  expect(seen.runs[1]).toContain('--premium')
  // the session's line from the reading it took, then the bars
  expect(r.text.startsWith('Pacing: Budget: -16%')).toBe(true)
  expect(r.text).toContain('\n\n```\nlast reading 11-15 10:00')
  // the reading it took is the session's reading now
  expect(status.at(-1)).toBe('Budget: -16% · usage: Weekly 36% Fable 41%')
  // without the tool and with no window from the engine there is nothing to measure with
  fresh = false
  usage = null
  const none = await run($, 'pacing-usage')
  expect(none.text.startsWith('Pacing: Budget: -16%')).toBe(true)
  expect(none.text.endsWith('\n\nNo usage bars: the last reading is 45 min old. `/pacing usage now` takes a new reading.')).toBe(true)
  expect(none.isTextDisplayOnly).toBe(true)
})

test('/pacing-help and /pacing-guide show what config.mjs prints, whole and for the person alone; a failure says where to ask', async ($, on) => {
  engine(on)
  const guide = Array.from({ length: 476 }, (_, i) => (i % 9 ? 'line ' + i + ' of the guide' : '| tier | model | takes |')).join('\n')
  const runs: string[][] = []
  let fail = false
  on('process.run', (_: unknown, e: any) => (runs.push([...e.argv]), fail ? stdout('', 1) : stdout((e.argv[3] === 'full' ? guide : 'Pacing, the short help.\n\n## Setup') + '\n')))

  const help = await run($, 'pacing-help')
  expect(runs[0][1].endsWith('/skills/pacing/scripts/config.mjs')).toBe(true)
  expect(runs[0].slice(2)).toEqual(['help'])
  expect(help.text).toBe('Pacing, the short help.\n\n## Setup')
  expect(help.isTextDisplayOnly).toBe(true)
  const full = await run($, 'pacing-guide')
  expect(runs[1].slice(2)).toEqual(['help', 'full'])
  // 476 lines, every one, in order
  expect(full.text.split('\n').length).toBe(476)
  expect(full.text).toBe(guide)
  expect(full.isTextDisplayOnly).toBe(true)
  fail = true
  expect((await run($, 'pacing-help')).text).toBe('Pacing: the help could not be read. `/pacing help` asks the session for it.')
  expect((await run($, 'pacing-guide')).text).toBe('Pacing: the guide could not be read. `/pacing help full` asks the session for it.')
})

test('/pacing-doctor shows the self-check whole in a code block, a failed check too; /pacing-saved runs saved.mjs against the session\'s model', async ($, on) => {
  engine(on)
  const runs: string[][] = []
  let code = 1
  let text = 'ok    version     running 0.9.12\nFAIL  settings    config.json does not parse -> run /pacing reset\n\n1 failed check: see above.\n'
  on('process.run', (_: unknown, e: any) => (runs.push([...e.argv]), stdout(text, code)))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  // doctor exits 1 on a failed check: its lines are shown all the same
  const doc = await run($, 'pacing-doctor')
  expect(runs[0][1].endsWith('/skills/pacing/scripts/doctor.mjs')).toBe(true)
  expect(runs[0].length).toBe(2)
  expect(doc.text).toBe('```\n' + text.trim() + '\n```')
  expect(doc.isTextDisplayOnly).toBe(true)
  text = ''
  expect((await run($, 'pacing-doctor')).text).toBe('Pacing: the self-check could not run. `/pacing doctor` asks the session for it.')

  code = 0
  const line = 'Delegation this week: 2 tasks; on Opus 5.5 they would have cost 2.9× as much (about 66% less).'
  text = line + '\n'
  runs.length = 0
  const sv = await run($, 'pacing-saved')
  expect(runs[0][1].endsWith('/skills/pacing/scripts/saved.mjs')).toBe(true)
  expect(runs[0].slice(2)).toEqual(['--session', 'claude-opus-5-5'])
  expect(sv.text).toBe(line)
  expect(sv.isTextDisplayOnly).toBe(true)
  // detail: the table in a code block, its columns kept
  const table = 'by role and model, against Opus 5.5:\n  role    model      tasks  tokens  saved\n  reader  Haiku 5.5      1       -    97%'
  text = line + '\n\n' + table + '\n'
  const det = await $.command.run({ command: 'pacing-saved', args: 'detail' } as any)
  expect(runs[1].slice(2)).toEqual(['--session', 'claude-opus-5-5', '--detail'])
  expect(det.text).toBe(line + '\n\n```\n' + table + '\n```')
  // saved.mjs refusing the model: again without it; refusing that too: where to ask
  code = 1
  runs.length = 0
  expect((await run($, 'pacing-saved')).text).toBe('Pacing: the savings could not be read. `/pacing saved` asks the session for it.')
  expect(runs.map(r => r.slice(2))).toEqual([['--session', 'claude-opus-5-5'], []])
})

test('/pacing-status is for the person alone, as the other reports', async ($, on) => {
  engine(on)
  const r = await run($, 'pacing-status')
  expect(r.text).toBe('Pacing: no automatic reading yet in this session. /pacing usage takes one now.')
  expect(r.isTextDisplayOnly).toBe(true)
})

// ---- real progress: the parts an agent says it has finished ----

test('the parts off an agent\'s own call: `config.mjs part <done> <total>` in Bash, or its to-do list where it said none', async () => {
  const bash = (command: string) => ({ tool: 'Bash', command })
  expect(partOf(bash('node "C:/p/skills/pacing/scripts/config.mjs" part 2 4'))).toEqual({ done: 2, total: 4, said: true })
  expect(partOf(bash('node /p/scripts/config.mjs part 0 3 && echo ok'))).toEqual({ done: 0, total: 3, said: true })
  expect(partText({ part: partOf(bash('node x/config.mjs part 4 4')) })).toBe('step 4 of 4')
  // as the agents run it: before a command they run anyway, joined with ";"
  expect(partOf(bash('node "C:/p/skills/pacing/scripts/config.mjs" part 3 5; node --test tests/budget.test.mjs'))).toEqual({ done: 3, total: 5, said: true })
  expect(partOf(bash('cd /x/app; node "C:/p/skills/pacing/scripts/config.mjs" part 1 5; git status'))).toEqual({ done: 1, total: 5, said: true })
  // not a part: more done than there are, none in all, another command, another script's words
  const was = { done: 1, total: 4, said: true }
  expect(partOf(bash('node x/config.mjs part 5 4'), was)).toBe(was)
  expect(partOf(bash('node x/config.mjs part 0 0'), was)).toBe(was)
  expect(partOf(bash('node x/config.mjs agents'), was)).toBe(was)
  expect(partOf(bash('echo part 2 4'), null)).toBeNull()
  expect(partOf({ tool: 'Read', file_path: 'config.mjs part 2 4' }, null)).toBeNull()
  // the build's to-do list, the whole list in each call
  const todos = { tool: 'TodoWrite', todos: [{ content: 'a', status: 'completed' }, { content: 'b', status: 'in_progress' }, { content: 'c', status: 'pending' }] }
  expect(partOf(todos, null)).toEqual({ done: 1, total: 3 })
  expect(partOf(todos, { done: 0, total: 5 })).toEqual({ done: 1, total: 3 })
  // what the agent said itself stands over its list
  expect(partOf(todos, was)).toBe(was)
  expect(partText({})).toBe('')
})

test('step 2 of 4 shows where the estimate did: the row and /pacing-status; the line keeps the count alone', async () => {
  const a = { ...IMPL, part: { done: 2, total: 4, said: true } }
  // the row and the status line with the budget
  expect(backgroundText([a], T0)).toBe('In the background: ⏳ implementer: Auto-reload on plugin update, editing step 2 of 4, 2m')
  // two that pass 120 with them: the part and the estimate go first, for both
  expect(backgroundText([a, READER], T0)).toBe('In the background: ⏳ implementer: Auto-reload on plugin update, editing 2m, ⏳ reader: Read the test logs, searching 3m')
  // in the line, the count alone
  expect(statusText(J77, [], null, T0, [a])).toBe('⏳ 1 Subagent running · Budget tokens: 850K · usage: Weekly 100% Fable 100%')
  expect(statusText(J77, [], null, T0, [a, { ...READER, part: { done: 1, total: 3 } }])).toBe('⏳ 2 Subagents running · Budget tokens: 850K · usage: Weekly 100% Fable 100%')
})

test('in a session: an agent\'s Bash call says its parts, and /pacing-status shows them in place of the estimate', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  let store: any = JSON.parse(JSON.stringify(HISTORY))
  on('store.get', (_: unknown, e: any) => ({ value: e.key === 'agentRuns' ? JSON.parse(JSON.stringify(store)) : undefined }))
  on('store.set', (_: unknown, e: any) => { if (e.key === 'agentRuns') store = e.value; return { value: undefined } })
  on('tool.call', () => ({ result: {} }))
  const second = async () => (await $.command.run({ command: 'pacing-status', args: '' } as any)).text.split('\n').slice(1)

  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  await clock.advance(3 * 60000)
  // no part said yet: the estimate by time, with its note
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  expect((await second())[1]).toMatch(/^~ is a rough estimate/)
  // the main thread running the same command is nobody's progress
  await $.tool.call({ tool: 'Bash', command: 'node x/config.mjs part 3 4' } as any)
  expect((await second())[0]).toContain('~60%')
  await $.tool.call({ tool: 'Bash', command: 'node "/p/skills/pacing/scripts/config.mjs" part 1 3', agentId: 'ag1' } as any)
  await clock.advance(5000)
  expect((await second())[0]).toBe('Running: reader: a task, running step 1 of 3, 3m (Haiku 5.5)')
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  await $.tool.call({ tool: 'Grep', pattern: 'x', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Bash', command: 'node "/p/skills/pacing/scripts/config.mjs" part 2 3', agentId: 'ag1' } as any)
  await clock.advance(2 * 60000 - 5000)
  expect(seen.toasts.filter(t => t.startsWith('⏳'))).toEqual([])
  // no estimate shown, so no note about one
  expect(await second()).toEqual(['Running: reader: a task, running step 2 of 3, 5m (Haiku 5.5)', 'Now: the default split'])
})

// ---- running agents across a reload ----

// the engine beneath for a reload: the session's id and the module's store
const keptEngine = (on: any) => {
  const store: Record<string, any> = {}
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  on('session.id', () => ({ value: 'local_s1' }))
  on('store.get', (_: unknown, e: any) => ({ value: store[e.key] === undefined ? undefined : JSON.parse(JSON.stringify(store[e.key])) }))
  on('store.set', (_: unknown, e: any) => { store[e.key] = JSON.parse(JSON.stringify(e.value)); return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete store[e.key]; return { value: undefined } })
  on('tool.call', () => ({ result: {} }))
  return store
}

test('a reload in the middle of a run: the agent keeps its role, step, time and task, in the line, in /pacing-status and in its end\'s toast', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  const store = keptEngine(on)
  await $.session.measure(measure(10))
  await spawn($, 'pacing:implementer', 'opus', false, 'Auto-reload on plugin update')
  await $.tool.call({ tool: 'Edit', agentId: 'ag1' } as any)
  await clock.advance(2 * 60000)
  const before = status.at(-1)
  expect(before).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  expect(store['agents:local_s1']).toEqual([{ id: 'ag1', type: 'pacing:implementer', description: 'Auto-reload on plugin update', model: 'claude-opus-5-5', background: false, startedAt: T0, step: 'editing', slot: 0 }])
  // /reload-plugins: the module's memory of the agents starts over, and session.start runs again
  const n = status.length
  await start($)
  await clock.settle()
  // drawn again from what was kept, not left over
  expect(status.length).toBeGreaterThan(n)
  expect(status.at(-1)).toBe(before)
  // its time goes on from its start, not from the reload
  await clock.advance(3 * 60000)
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  // /pacing-status has its name, task, step and time
  await clock.advance(2 * 60000)
  expect((await $.command.run({ command: 'pacing-status', args: '' } as any)).text.split('\n')[1]).toBe('Running: implementer: Auto-reload on plugin update, editing 7m (Opus 5.5)')
  // its end: the toast with the task, and the store let go
  await $.turn.complete(turn('claude-opus-5-5', 1, 'ag1'))
  await clock.settle()
  expect(seen.toasts.at(-1)).toMatch(/^✅ implementer is done with "Auto-reload on plugin update" after 7m/)
  expect(store['agents:local_s1']).toBe(undefined)
})

test('an agent the engine no longer runs at the reload is dropped; without its list, none comes back', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const live = new Set(['ag1', 'ag2'])
  let list = true
  agentEngine(on, { list: () => (list ? [...live].map(id => ({ id, status: 'running' })) : null) })
  const store = keptEngine(on)
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader', 'haiku', true)
  await spawn($, 'pacing:verifier', 'haiku', true)
  expect(store['agents:local_s1'].map((a: any) => a.id)).toEqual(['ag1', 'ag2'])
  await clock.advance(60000)
  live.delete('ag2')
  await start($)
  await clock.settle()
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
  expect(store['agents:local_s1'].map((a: any) => a.id)).toEqual(['ag1'])
  // an engine that cannot say which run: none is shown as running
  list = false
  await start($)
  await clock.settle()
  await $.session.measure(measure(10))
  expect(status.at(-1)).toBe('Budget: 10% · usage: Weekly 10% Fable 40%')
})

// ---- a toast by its kind ----

test('every toast leads with the icon of its kind where "Pacing: " stood, and keeps its words after it', async () => {
  expect(ICON).toEqual({ started: '▶️', done: '✅', still: '⏳', worse: '⚠️', stop: '🔴', better: '🟢', switched: '🔁', failed: '❌',
    waiting: '📦', compacted: '🗜️', pause: '💤', room: '💡' })
  const side = { id: 's1', kind: 'session', label: 'Task s1', startedAt: T0 - 35000 } as any
  const texts: [string, string][] = [
    ['▶️', startedText(FIRST, [FIRST])],
    ['▶️', sessionStartedText(row('s1', true), [])],
    ['✅', doneText(IMPL, 3 * 60000, 41000, [])],
    ['✅', sessionDoneText(side, 35000, [])],
    ['🔁', switchedText(REC_OPUS_HIGH, 'claude-opus-5-5', 'high')],
    ['❌', switchedText(REC_OPUS_HIGH, 'claude-fable-5-2', 'high')],
    ['📦', reloadText('0.9.12')],
    ['🗜️', compactedText(320000, 40000)],
    ['🗜️', compactedText(0, 0)],
  ]
  for (const [icon, text] of texts) {
    expect(text.startsWith(icon + ' ')).toBe(true)
    expect(text).not.toContain('Pacing:')
    // the width counts the icon
    expect(chars(text)).toBeLessThanOrEqual(MSG_MAX)
  }
  // the words as they were, after the icon
  expect(texts[0][1]).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high.')
  expect(texts[1][1]).toBe('▶️ side session Task s1 is running.')
  expect(texts[2][1]).toBe('✅ implementer is done with "Auto-reload on plugin update" after 3m, 41k tokens; nothing else is running.')
  expect(texts[3][1]).toBe('✅ side session Task s1 ended its turn after 35s; nothing else is running.')
  expect(texts[4][1]).toBe('🔁 this session now runs on Opus 5.5 high.')
  expect(texts[5][1]).toBe('❌ the switch did not take; the session still runs on Fable 5.2. The model menu does it: Opus 5.5, effort high.')
  expect(texts[6][1]).toBe('📦 Pacing 0.9.12 is installed: type /reload-plugins to load it, or open a new session.')
  expect(texts[7][1]).toBe('🗜️ compacted from 320k to 40k tokens.')
  expect(texts[8][1]).toBe('🗜️ compacted.')
  // a reading's state in one colour: stop or the model out, over the line, within it
  expect(levelIcon({ level: 'stop' })).toBe('🔴')
  expect(levelIcon({ level: 'ahead', premiumOut: true })).toBe('🔴')
  expect(levelIcon({ level: 'throttle' })).toBe('⚠️')
  expect(levelIcon({ level: 'over' })).toBe('⚠️')
  expect(levelIcon({ level: 'ahead', premiumHeld: true })).toBe('⚠️')
  expect(levelIcon({ level: 'on pace' })).toBe('🟢')
  expect(levelIcon({ level: 'ahead' })).toBe('🟢')
})

test('in a session: each toast with its icon, the routine ones for the engine\'s 4 seconds, what must not be missed for 15', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const shown: { text: string; ms: number | undefined }[] = []
  let next = answer('on pace', 18)
  on('process.run', () => ({ value: next }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag1' }))
  on('agent.list', () => ({ value: [{ id: 'ag1', description: '', type: 'x', status: 'running' }] }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (shown.push({ text: e.text, ms: e.timeoutMs }), { value: undefined }))
  expect(TOAST_LONG).toBe(15000)

  await $.session.measure(measure(18))
  await spawn($, 'pacing:reader')
  expect(shown.at(-1)).toEqual({ text: '▶️ reader is running "a task" on Haiku 5.5.', ms: undefined })
  await clock.advance(5 * 60000)
  expect(shown.at(-1)).toEqual({ text: '▶️ reader is running "a task" on Haiku 5.5.', ms: undefined })
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  expect(shown.at(-1)!.text).toMatch(/^✅ reader is done with "a task" after 5m, \d+k tokens; nothing else is running\.$/)
  expect(shown.at(-1)!.ms).toBe(15000)
  // (the look at the meters its end started is over)
  await clock.settle()
  // the level: a little over is none; far over the line, the week nearly used
  const before = shown.length
  next = answer('over', 21, { do: 'medium tasks leave the session\'s model too' })
  await $.session.measure(measure(21))
  expect(shown.length).toBe(before)
  next = answer('throttle', 26, { do: 'most work leaves the session\'s model' })
  await $.session.measure(measure(26))
  // (6 over the line 20: over budget, the pane's band, 0.9.91)
  expect(shown.at(-1)).toEqual({ text: '⚠️ close to budget -> over budget. Most work goes to Opus 5.5 medium subagents.', ms: 15000 })
  next = answer('stop', 96, { do: 'wrap up, the week is nearly used' })
  await $.session.measure(measure(96))
  expect(shown.at(-1)).toEqual({ text: '🔴 over budget -> the week is nearly used. Wrap up.', ms: 15000 })
  // back under it, the per-model meter over its line, then that model out: none
  const said = shown.length
  next = answer('ahead', 10, { do: 'the session\'s model does nearly everything' })
  await $.session.measure(measure(10))
  next = answer('ahead', 11, { premiumHeld: true, do: 'Fable 5.2\'s meter is over its budget line' })
  await $.session.measure(measure(11))
  next = answer('ahead', 12, { premiumOut: true, do: 'Fable 5.2 is out until the reset' })
  await $.session.measure(measure(12))
  expect(shown.length).toBe(said)
  // and none of them says "Pacing:"
  expect(shown.filter(t => t.text.includes('Pacing:'))).toEqual([])
})

// ---- an estimate of the time left ----

test('the time left: from the parts said, else from the history of that kind of run; nothing without a basis or past the estimate', async () => {
  const m = 60000
  // parts: the time so far per part done, times the parts left
  const parts = { ...IMPL, startedAt: T0 - 12 * m, part: { done: 2, total: 4, said: true } }
  expect(leftOf(parts, T0)).toBe(12 * m)
  expect(leftOf({ ...parts, part: { done: 3, total: 4 } }, T0)).toBe(4 * m)
  // the parts stand over the history (three runs of 20 minutes would say 8)
  expect(leftOf({ ...parts, runs: [20 * m, 20 * m, 20 * m] }, T0)).toBe(12 * m)
  // every part done: the report is what is left
  expect(leftOf({ ...parts, part: { done: 4, total: 4 } }, T0)).toBe(0)
  // no part done yet says nothing about the pace: the history, where there is one
  expect(leftOf({ ...parts, runs: [], part: { done: 0, total: 4 } }, T0)).toBeNull()
  expect(leftOf({ ...parts, runs: [20 * m, 20 * m, 20 * m], part: { done: 0, total: 4 } }, T0)).toBe(8 * m)
  // history: the median of three runs or more, less the time run
  const hist = { ...IMPL, startedAt: T0 - 12 * m, runs: [20 * m, 20 * m, 20 * m] }
  expect(leftOf(hist, T0)).toBe(8 * m)
  expect(leftOf({ ...hist, runs: [300 * m, 300 * m, 300 * m] }, T0)).toBe(288 * m)
  // no basis: two runs are no history, a side session has none
  expect(leftOf({ ...hist, runs: [20 * m, 20 * m] }, T0)).toBeNull()
  expect(leftOf({ id: 's', kind: 'session', label: 'Task s1', startedAt: T0 - m, runs: [] }, T0)).toBeNull()
  // past the estimate: no figure, never a negative one
  expect(leftOf({ ...hist, startedAt: T0 - 25 * m }, T0)).toBeNull()
  expect(leftOf({ ...hist, startedAt: T0 - 20 * m }, T0)).toBeNull()
  // the usual length, for the start toast
  expect(usualText(hist)).toBe('about 20m')
  expect(usualText({ runs: [20000, 30000, 40000] })).toBe('under 1m')
  expect(usualText({ runs: [20 * m, 20 * m] })).toBe('')
})

test('the start toast with the usual length; the first thing to go at 120 characters', async () => {
  const m = 60000
  const hist = { ...IMPL, startedAt: T0 - 12 * m, runs: [20 * m, 20 * m, 20 * m] }
  // the start toast: the usual length of that kind of run, where three runs say one
  expect(startedText(IMPL, [IMPL])).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high, about 3m.')
  expect(startedText(hist, [hist])).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high, about 20m.')
  expect(startedText(IMPL, [IMPL, READER])).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high, about 3m; reader is also running.')
  // it goes before who else runs does
  expect(startedText(IMPL, [IMPL, READER, VERIFIER])).toBe('▶️ implementer is running "Auto-reload on plugin update" on Fable 5.2 high; reader and verifier are also running.')
  expect(chars(startedText(IMPL, [IMPL, READER, VERIFIER]))).toBeLessThanOrEqual(MSG_MAX)
  // the status line and the row above the prompt do not have it
  expect(agentPart([hist], T0, LINE_MAX)).toBe('⏳ 1 Subagent running')
  expect(backgroundText([hist], T0)).toBe('In the background: ⏳ implementer: Auto-reload on plugin update, editing ~60%, 12m')
})

test('the pane says the budget as time left today, never in tokens or dollars; past the line, as time over', () => {
  const base = { all: 50, line: 73.3, level: 'ok', tokenUsd: 0.000008, paceUsd: 14.05, left: { points: 23.3, tokens: 16600000 } }
  // the time is an estimate: "Est." in the words under it, never at the figure (0.9.91, the user's word: "dont put Est. at numbers, just under in text"); Modern's words short
  expect(paneModel({ j: base }).budget).toEqual({ big: '9h 30m', sub: 'Est. left to use today to stay on budget', short: 'Est. left today' })
  // (no "~" at the figure: "Est." says it)
  expect(paneModel({ j: { ...base, rateFrom: 'estimate' } }).budget!.big).toBe('9h 30m')
  expect(paneModel({ j: { ...base, level: 'over', left: { points: -5, tokens: -1200000 } } }).budget).toEqual({ big: '40m', sub: 'Est. over today\'s budget', short: 'Est. over today' })
  // the week's trend leaves room unused: today's time is no limit (0.9.89),
  // and no figure of what goes unused
  expect(paneModel({ j: { ...base, unused: 21 } }).budget).toEqual({ big: '9h 30m', sub: 'Est. left to use today; room in the week', short: 'Est. left today · room in the week' })
  expect(paneModel({ j: { ...base, unused: 21, left: { points: -5, tokens: -1200000 } } }).budget).toEqual({ big: '40m', sub: 'Est. over today\'s budget; room in the week', short: 'Est. over today · room in the week' })
  expect(paneModel({ j: { all: 50, line: 60, level: 'ok', unused: 21 } }).budget).toEqual({ big: '10%', sub: 'of the week left to use today; room in the week', short: 'of the week left today · room in the week' })
  // no pace: the points of the week, no estimate
  expect(paneModel({ j: { all: 50, line: 60, level: 'ok' } }).budget).toEqual({ big: '10%', sub: 'of the week left to use today to stay on budget', short: 'of the week left today' })
  expect(paneModel({ j: { all: 70, line: 60, level: 'over' } }).budget).toEqual({ big: '10%', sub: 'of the week over today\'s budget', short: 'of the week over today' })
  // the top area is the week alone: a level the per-model meter set does not
  // show there (weekLevel; without it, the week's figure against its line)
  expect(paneModel({ j: { ...base, all: 55, line: 73.3, level: 'over', weekLevel: 'ahead', levelBy: 'premium', premium: 80, premiumLabel: 'Fable 5.2' } }).levelText).toBe('Within budget')
  expect(paneModel({ j: { ...base, all: 55, line: 73.3, level: 'over', levelBy: 'premium', premium: 80, premiumLabel: 'Fable 5.2' } }).level).toBe('ok')
  expect(paneModel({ j: { ...base, all: 76, line: 73.3, level: 'over', weekLevel: 'over' } }).levelText).toBe('Close to budget · +3')
  // the words follow the week's own points over its line, not a level a
  // trend or Fable raised (live: 23 against 20 at throttle read "far over")
  const raised = paneModel({ j: { ...base, all: 23, line: 20, level: 'throttle', weekLevel: 'throttle' } })
  expect([raised.level, raised.levelText]).toEqual(['throttle', 'Close to budget · +3'])
  expect(paneModel({ j: { ...base, all: 28, line: 20, level: 'throttle', weekLevel: 'throttle' } }).levelText).toBe('Over budget · +8')
  expect(paneModel({ j: { ...base, all: 31, line: 20, level: 'throttle', weekLevel: 'throttle' } }).levelText).toBe('Far over budget · +11')
  expect(paneModel({ j: { ...base, all: 25.4, line: 20, level: 'throttle', weekLevel: 'throttle' } }).levelText).toBe('Close to budget · +5')
  expect(paneModel({ j: { ...base, all: 20.2, line: 20, level: 'over', weekLevel: 'over' } }).levelText).toBe('Close to budget · +1')
  expect(paneModel({ j: { ...base, all: 20, line: 20, level: 'over', weekLevel: 'over' } }).levelText).toBe('Within budget')
  expect(paneModel({ j: { ...base, all: 18, line: 20, level: 'throttle', weekLevel: 'throttle' } }).levelText).toBe('Within budget')
  expect(paneModel({ j: { ...base, all: 96, line: 80, level: 'stop', weekLevel: 'stop' } }).levelText).toBe('The week is nearly used')
  // drawn in a chip beside the figure in the band's colour (0.9.91: an over-budget headline was drawn green), the
  // figure white; Sci Fi and Modern the same
  const tree = nodes(paneView(TABLE, raised, { surface: 'desktop' }))
  expect(tree.find(n => n.type === 'Text' && n.props.children === 'Close to budget · +3').props.color).toBe(toneColor(raised))
  expect(tree.find(n => n.type === 'Box' && n.props.borderStyle === 'round').props.borderColor).toBe(toneColor(raised))
  expect(tree.find(n => n.type === 'Text' && n.props.size === 'title').props.color).toBe(undefined)
  // one scale by the points, linear within each band (the user's words: "close to budget should be a gradient from
  // normal color to next amber", "so 5-10 is amber to orange gradient and 10+ orange to red gradient"): green on the
  // line, amber at 5, orange at 10, red from 20 and at stop
  expect(TONE_STOPS).toEqual([[0, SUCCESS_HEX], [5, '#fbbf24'], [10, ORANGE], [20, LEVEL_COLORS.stop]])
  expect([0, 5, 10, 20, 35].map(toneShade)).toEqual([SUCCESS_HEX, '#fbbf24', ORANGE, LEVEL_COLORS.stop, LEVEL_COLORS.stop])
  for (const [by, a, b] of [[3, 0, 5], [7.5, 5, 10], [15, 10, 20]]) expect([toneShade(a), toneShade(b)]).not.toContain(toneShade(by))
  expect(toneShade(2.5)).toBe('#' + [0x22, 0xc5, 0x5e].map((x, i) => Math.round(x + ([0xfb, 0xbf, 0x24][i] - x) / 2).toString(16).padStart(2, '0')).join(''))
  expect(raised.toneBy).toBe(3)
  expect(toneColor(raised)).toBe(toneShade(3))
  expect(toneColor({ tone: 'over', toneBy: 8 })).toBe(toneShade(8))
  expect(toneColor({ tone: 'stop', toneBy: 2 })).toBe(LEVEL_COLORS.stop)
  // the level alone, no points: its band's top
  expect(TONE_COLORS).toEqual({ ok: SUCCESS_HEX, close: '#fbbf24', over: ORANGE, far: LEVEL_COLORS.stop, stop: LEVEL_COLORS.stop })
  expect(toneColor({ tone: 'close' })).toBe(TONE_COLORS.close)
  for (const [all, tone] of [[18, 'ok'], [23, 'close'], [28, 'over'], [31, 'far'], [96, 'stop']] as const) {
    const m = paneModel({ j: { ...base, all, line: all === 96 ? 80 : 20, level: all === 96 ? 'stop' : 'throttle', weekLevel: all === 96 ? 'stop' : 'throttle' } })
    const chip = nodes(modernView(TABLE, m, { surface: 'desktop' })).find(n => n.type === 'Box' && n.props.borderStyle === 'round')
    expect([m.tone, chip.props.borderColor, chip.props.children[0].props.children]).toEqual([tone, toneColor(m), m.levelText])
  }
  // the model held by its own meter: the week's words stay; its meter has its
  // line, drawn loud; its words say only what changes, never the figures the
  // bar shows (the user's word, 0.9.65)
  const held = paneModel({ j: { ...base, level: 'ahead', weekLevel: 'ahead', all: 55, line: 73.3, premium: 83, premiumHeld: true, premiumLabel: 'Fable 5.2' } })
  expect(held.levelText).toBe('Within budget')
  expect(held.level).toBe('ok')
  // (Modern's sub-row: the line's words, its state, its reset; 0.9.91)
  expect(held.meters[1]).toEqual({ label: 'Fable 5.2', pct: 83, line: 73.3, loud: true, over: true, kind: 'premium', lineText: 'line 73 % today', state: 'held', reset: '', note: 'Fable is saved for hard tasks. Other work uses other models.' })
  const under = paneModel({ j: { ...base, level: 'ahead', all: 55, line: 73.3, premium: 60, premiumLabel: 'Fable 5.2' } })
  expect(under.meters[1]).toEqual({ label: 'Fable 5.2', pct: 60, line: 73.3, loud: true, over: false, kind: 'premium', lineText: 'line 73 % today', state: 'takes hard tasks', reset: '', note: '' })
  const little = paneModel({ j: { ...base, level: 'ahead', all: 55, line: 73.3, premium: 76, premiumLabel: 'Fable 5.2' } })
  // a little over: no words, the bar's OVER tag shows it (the user's word)
  expect(little.meters[1].note).toBe('')
  const out = paneModel({ j: { ...base, level: 'ahead', all: 55, line: 73.3, premium: 100, premiumOut: true, premiumLabel: 'Fable 5.2' } })
  expect(out.meters[1].note).toBe('Fable is used up until the weekly reset.')
  expect(out.meters[1].state).toBe('out until the reset')
  // its level raised by its trend (line.mjs floorOf, kept for the per-model meter): the same words as the toast
  // and the start line give that level (0.9.87); a level its figure gives says nothing more
  const trended = paneModel({ j: { ...base, level: 'ahead', all: 55, line: 73.3, premium: 60, premiumLevel: 'throttle', premiumLabel: 'Fable 5.2' } })
  expect(trended.meters[1].note).toBe('Fable is far over budget by its trend: it runs past 100% before the reset.')
  expect(paneModel({ j: { ...base, level: 'ahead', all: 55, line: 73.3, premium: 76, premiumLevel: 'throttle', premiumLabel: 'Fable 5.2' } }).meters[1].note).toBe('Fable is far over budget by its trend: it runs past 100% before the reset.')
  expect(paneModel({ j: { ...base, level: 'ahead', all: 55, line: 73.3, premium: 76, premiumLevel: 'over', premiumLabel: 'Fable 5.2' } }).meters[1].note).toBe('')
  // drawn: the week's tick under the line, a tag saying OVER past it
  // under the line: drawn as the weekly bar is, no tag (the user's word)
  expect(barSvg([{ pct: 60, color: '#22d3ee' }], 73.3, 480, 34, true)).toBe(barSvg([{ pct: 60, color: '#22d3ee' }], 73.3, 480, 34))
  const loud = barSvg([{ pct: 83, color: '#fbbf24' }], 73.3, 480, 34, true)
  expect(loud).toContain('>OVER +10<')
  // still, not pulsing (the user's word)
  expect(loud).not.toContain('<animate')
  // a terminal: the line as ┃ in its place
  expect(barText([{ pct: 50, color: '#fff' }], 10, 80)).toBe('█████░░┃░░')
  // the context: one figure, and where it compacts
  expect(paneModel({ bd: { totalTokens: 171000, maxTokens: 1000000, percentage: 17.1, categories: [] }, autoCompact: 300000 }).context).toEqual({ used: '171k', text: '171k, compacts at 300k', at: '300k', left: '129k', tokens: 171000, max: 300000, pct: 57 })
})

test('a run done has a check mark in its robot\'s place: a ring and a tick, still, at the robot\'s size (0.9.91)', () => {
  const svg = checkSvg()
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"')).toBe(true)
  expect(svg).toContain(SUCCESS_HEX)
  expect(svg).not.toContain('<animate')
  expect(ROBOT_SIZE).toBe(24)
  expect(DONE_MARK).toBe('✓')
})

test('every section has a frame of its own, above and below, in its accent', () => {
  const seen = new Set<string>()
  for (const kind of FRAMES) for (const bottom of [false, true]) {
    const svg = frameSvg(kind, bottom, '#a78bfa')
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(svg).toContain('#a78bfa')
    expect(svg).not.toMatch(/NaN|undefined/)
    seen.add(svg)
  }
  expect(seen.size).toBe(8)
})

// ---- the review's defects (0.9.38) ----

test('readings that keep failing: after three in a row one toast names /pacing-doctor, the line leads with a mark and the pane says so; a good one clears it', async ($, on) => {
  const status = engine(on)
  const toasts: string[] = []
  let fail = false
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('process.run', () => ({ value: fail ? { ...answer('ahead', 10), exitCode: 1, stdout: '', stderr: 'node:internal\nSyntaxError: bad state.json\n' } : answer('ahead', 10) }))
  await $.session.measure(measure(10))
  const plain = 'Budget: 10% · usage: Weekly 10% Fable 40%'
  expect(status.at(-1)).toBe(plain)
  fail = true
  await $.session.measure(measure(11))
  await $.session.measure(measure(12))
  // two failures: nothing said yet, the line as it was
  expect(toasts).toEqual([])
  expect(status.at(-1)).toBe(plain)
  await $.session.measure(measure(13))
  expect(FAIL_SAY).toBe(3)
  expect(toasts).toEqual(['❌ pacing could not take a reading, 3 tries in a row (SyntaxError: bad state.json): the status line shows older figures. /pacing-doctor says what is wrong.'])
  expect(toasts[0]).toBe(failedText(3, 'SyntaxError: bad state.json'))
  expect(status.at(-1)).toBe('⚠️ old figures · ' + plain)
  // a fourth failure: no second toast
  await $.session.measure(measure(14))
  expect(toasts.length).toBe(1)
  fail = false
  await $.session.measure(measure(15))
  expect(status.at(-1)).toBe(plain)
  // the mark gives way where the line has no room, and the pane's note leads
  expect(staleLine('x'.repeat(60), 70)).toBe('⚠️ ' + 'x'.repeat(60))
  expect(staleLine('x'.repeat(70), 70)).toBe('x'.repeat(70))
  expect(paneModel({ failing: true }).notes[0]).toBe(FAILED_NOTE)
  expect(paneModel({}).notes).toEqual([])
})

test('one reading at a time: while an agent\'s end has a reading in flight, a measure that is due starts no second one', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, tokens: 1000, percent: 0 }, rateLimits: [{ kind: 'seven_day', percentUsed: 10, resetsAt: RESET }] } }))
  let runs = 0, held = false
  let open = () => {}
  const gate = new Promise<void>(r => { open = r })
  on('process.run', async (_: unknown, e: any) => {
    if (!e.argv.some((a: string) => String(a).endsWith('budget.mjs'))) return { value: { exitCode: 0, stdout: '', stderr: '' } }
    runs++
    if (held) await gate
    return { value: answer('ahead', 10) }
  })
  await $.session.measure(measure(10))
  expect(runs).toBe(1)
  await spawn($, 'pacing:reader')
  await clock.advance(AGENT_GAP + 1000)
  held = true
  // the agent ends: its reading starts and waits on budget.mjs
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  await new Promise(r => setTimeout(r, 50))
  expect(runs).toBe(2)
  // the meter moved a point meanwhile: due, and it runs none beside the first
  await $.session.measure(measure(11))
  await $.session.measure(measure(12))
  expect(runs).toBe(2)
  open()
  await new Promise(r => setTimeout(r, 50))
  held = false
  // the first is in: the next due one runs
  await $.session.measure(measure(13))
  expect(runs).toBe(3)
})

test('a /clear starts the conversation\'s memory over: the offer goes, no pause notice for the old size, and the ending session\'s keys leave the store', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = offers(on)
  const store: Record<string, unknown> = { 'version:s1': '0.9.10', 'switch:s1': { effort: 'high' }, 'agents:s1': [{ id: 'x' }], 'version:s2': '0.9.10' }
  on('store.get', (_: unknown, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: unknown, e: any) => { store[e.key] = e.value; return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete store[e.key]; return { value: undefined } })
  on('session.end', (_: unknown, e: any) => ({ sessionId: e.sessionId }))
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toContain('420k')
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: {} } as any)
  expect((await bandText($)).text).toBe(undefined)
  expect(Object.keys(store).filter(k => k.endsWith(':s1'))).toEqual([])
  expect(store['version:s2']).toBe('0.9.10')
  // two hours on, the first prompt of the new conversation: nothing of 420k tokens idle
  await clock.advance(2 * 3600000)
  expect((await bandText($)).text).toBe(undefined)
  const said = seen.toasts.length
  await $.prompt.submit({ text: 'something new', asUser: true })
  expect(seen.toasts.slice(said)).toEqual([])
})

test('a session that ends for good deletes its keys and keeps its memory (a reload may follow in another)', async ($, on) => {
  engine(on)
  big(on)
  offers(on)
  const store: Record<string, unknown> = { 'version:s1': '0.9.10', 'switch:s1': { effort: 'high' }, 'unused': { week: 'w', step: 10 } }
  on('store.get', (_: unknown, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: unknown, e: any) => { store[e.key] = e.value; return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete store[e.key]; return { value: undefined } })
  on('session.end', (_: unknown, e: any) => ({ sessionId: e.sessionId }))
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 's1', resume: {} } as any)
  expect(store).toEqual({ 'unused': { week: 'w', step: 10 } })
})

test('a notification\'s prompt while the person is away does not end "someone is here": the offer comes at that turn\'s end', async ($, on) => {
  engine(on)
  big(on)
  offers(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 200000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toBe(undefined)
  // a background agent is done: its notification starts a turn nobody typed
  await $.prompt.submit({ text: 'an agent is done', origin: { kind: 'task-notification' } } as any)
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toContain('420k')
})

test('at a load, once a day: the version keys and reloadedTo that versions before 0.9.84 left, and the room keys of 0.9.81 to 0.9.89, are deleted; other keys stay', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = reloadEngine(on, { store: { 'version:local_s1': '0.9.10', 'version:old1': '0.9.3', 'version:old2': '0.9.9', 'version:other': '0.9.10', 'reloadedTo': '0.9.10',
    // (the day of the room toast, 0.9.81 to 0.9.89: this session's own too)
    'room:local_s1': '2026-11-15', 'room:other': '2026-11-14', 'switch:old1': { effort: 'high' }, agentRuns: {} } })
  on('store.keys', () => ({ value: Object.keys(seen.store) }))
  await start($)
  await clock.settle()
  expect(Object.keys(seen.store).filter(k => k.startsWith('version:') || k.startsWith('room:'))).toEqual([])
  expect(seen.store['reloadedTo']).toBe(undefined)
  // (a switch kept with no time is given the prune's, 0.9.87)
  expect(seen.store['switch:old1']).toEqual({ effort: 'high', at: T0 })
  expect(seen.store[PRUNED]).toBe(T0)
  // within the day: a key written again (a session still on an older copy) stays until the next pass
  seen.store['reloadedTo'] = '0.9.10'
  await clock.advance(RELOAD_CHECK_EVERY)
  expect(seen.store['reloadedTo']).toBe('0.9.10')
})

test('at a load, once a day: the keys of a session not seen for PRUNE_AFTER go, all of them, by the times they carry; never this session\'s own (0.9.87)', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const DAY = 24 * 3600000, old = T0 - PRUNE_AFTER - 1
  expect(PRUNE_AFTER).toBe(3 * DAY)
  const seen = reloadEngine(on, { store: {
    // a session that ended without session.end four days ago: every key goes
    'nudge:gone': old, 'room:gone': '2026-11-10', 'switch:gone': { model: null, effort: 'high', at: old }, 'agents:gone': [{ id: 'a1', startedAt: old }],
    'tasks:gone': [{ id: 't1', startedAt: old - DAY, endedAt: old }],
    // one with an old switch but a nudge yesterday: kept, all of it
    'switch:alive': { effort: 'low', at: old }, 'nudge:alive': T0 - DAY,
    // this session's own, however old
    'nudge:local_s1': old, 'switch:local_s1': { effort: 'medium', at: old },
    // a switch kept before 0.9.87, with no time: given the prune's
    'switch:quiet': { effort: 'high' },
    agentRuns: {}, unused: { week: 'w' } } })
  on('store.keys', () => ({ value: Object.keys(seen.store) }))
  await start($)
  await clock.settle()
  expect(Object.keys(seen.store).filter(k => k.endsWith(':gone'))).toEqual([])
  expect([seen.store['switch:alive'], seen.store['nudge:alive']]).toEqual([{ effort: 'low', at: old }, T0 - DAY])
  expect([seen.store['nudge:local_s1'], seen.store['switch:local_s1']]).toEqual([old, { effort: 'medium', at: old }])
  expect(seen.store['switch:quiet']).toEqual({ effort: 'high', at: T0 })
  expect([seen.store.agentRuns, seen.store.unused]).toEqual([{}, { week: 'w' }])
  // the times each kind of key carries
  expect([keyTime('nudge:', 5), keyTime('switch:', { at: 7 }), keyTime('switch:', { effort: 'high' }),
    keyTime('agents:', [{ startedAt: 3 }, { startedAt: 9 }]), keyTime('tasks:', [{ startedAt: 3, endedAt: 12 }]), keyTime('agents:', []), keyTime('nudge:', 'x')])
    .toEqual([5, 7, null, 9, 12, null, null])
})

test('a reset that has passed is no failure: between the weekly reset and the next response there is nothing to read, and nothing is said', async ($, on) => {
  const status = engine(on)
  const toasts: string[] = []
  let passed = false
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('process.run', () => ({ value: passed
    ? { ...answer('ahead', 10), exitCode: 1, stdout: 'no reading was taken: --reset 2026-11-19T12:00:00.000Z has passed (now 2026-11-19T12:03:00.000Z)\n' }
    : answer('ahead', 10) }))
  await $.session.measure(measure(10))
  const plain = status.at(-1)
  passed = true
  for (const pct of [11, 12, 13, 14]) await $.session.measure(measure(pct))
  expect(toasts).toEqual([])
  expect(status.at(-1)).toBe(plain)
})

// ---- the hooks module's second review ----

// the engine beneath for what is kept in the store: the session's id, and a
// store that says what was written, how many writes were under way at once,
// and can hold one write of the agents back (`hold`)
const countedStore = (on: any) => {
  const seen = { store: {} as Record<string, any>, sets: [] as string[], ids: 0, flying: 0, most: 0, hold: null as null | Promise<void> }
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  on('session.id', () => (seen.ids++, { value: 'local_s1' }))
  on('store.get', (_: unknown, e: any) => ({ value: seen.store[e.key] === undefined ? undefined : JSON.parse(JSON.stringify(seen.store[e.key])) }))
  on('store.set', async (_: unknown, e: any) => {
    seen.flying++
    seen.most = Math.max(seen.most, seen.flying)
    // the list as it was when the write was made
    const value = JSON.parse(JSON.stringify(e.value))
    if (seen.hold && String(e.key).startsWith('agents:')) { const held = seen.hold; seen.hold = null; await held }
    seen.store[e.key] = value
    seen.sets.push(e.key)
    seen.flying--
    return { value: undefined }
  })
  on('store.delete', (_: unknown, e: any) => { delete seen.store[e.key]; return { value: undefined } })
  return seen
}

// Read, Grep and Bash take turns with every tool call of an agent: each was
// a $.session.id() and a $.store.set of every agent
test('the agents kept in the store: a new step alone waits for the next refresh and is written once; a part said is written at once', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }] })
  const seen = countedStore(on)
  on('tool.call', () => ({ result: {} }))
  const writes = () => seen.sets.filter(k => k === 'agents:local_s1').length
  await $.session.measure(measure(10))
  await spawn($, 'pacing:implementer', 'opus', false, 'the task')
  await clock.settle()
  // its start is written
  expect(writes()).toBe(1)
  const asked = seen.ids
  await $.tool.call({ tool: 'Read', file_path: 'a.ts', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Grep', pattern: 'x', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'ag1' } as any)
  await clock.settle()
  // three steps: no write, and the session's id not asked for
  expect(writes()).toBe(1)
  expect(seen.ids).toBe(asked)
  expect(seen.store['agents:local_s1'][0].step).toBe(undefined)
  // the next refresh writes the step it stands at, once
  await clock.advance(5000)
  expect(writes()).toBe(2)
  expect(seen.store['agents:local_s1'][0].step).toBe('running')
  // a refresh with no step moved writes nothing
  await clock.advance(10000)
  expect(writes()).toBe(2)
  // a part said: at once
  await $.tool.call({ tool: 'Bash', command: 'node "/p/skills/pacing/scripts/config.mjs" part 1 3', agentId: 'ag1' } as any)
  await clock.settle()
  expect(writes()).toBe(3)
  expect(seen.store['agents:local_s1'][0].part).toEqual({ done: 1, total: 3, said: true })
})

// the writes were started and not waited for: an older list could land last
test('the agents kept in the store: one write at a time, and the last one holds the latest list', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  agentEngine(on, { list: () => [{ id: 'ag1', status: 'running' }, { id: 'ag2', status: 'running' }, { id: 'ag3', status: 'running' }] })
  const seen = countedStore(on)
  await $.session.measure(measure(10))
  // the first agent's write is held back in the store
  let release = () => {}
  seen.hold = new Promise<void>(r => { release = r })
  await spawn($, 'pacing:reader', 'haiku', true)
  // two more start while it is under way
  await spawn($, 'pacing:verifier', 'haiku', true)
  await spawn($, 'pacing:researcher', 'haiku', true)
  expect(seen.store['agents:local_s1']).toBe(undefined)
  expect(seen.flying).toBe(1)
  release()
  await clock.settle()
  // never two at once; the one write after it took the list as it stood then
  expect(seen.most).toBe(1)
  expect(seen.sets.filter(k => k === 'agents:local_s1').length).toBe(2)
  expect(seen.store['agents:local_s1'].map((a: any) => a.id)).toEqual(['ag1', 'ag2', 'ag3'])
})

// the engine beneath for pacing's files: how often the home folder was asked
// for and config.json read; `config` is the file as it stands now
const countedFiles = (on: any, config: () => string) => {
  const seen = { home: 0, config: 0, toasts: [] as string[] }
  on('env.get', (_: unknown, e: any) => { if (e.name === 'USERPROFILE') seen.home++; return { value: e.name === 'USERPROFILE' ? '/home/test' : undefined } })
  on('fs.read', (_: unknown, e: any) => {
    if (!/[\\/]\.claude[\\/]pacing[\\/]config\.json$/.test(String(e.path))) return { value: '{}' }
    seen.config++
    return { value: config() }
  })
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  return seen
}

test('config.json is read once for a main turn\'s end, whatever asks; the home folder is asked for once', async ($, on) => {
  engine(on)
  big(on)
  mock.clock(on, { now: T0 })
  const seen = countedFiles(on, () => '{}')
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  const before = seen.config
  // the turn's end asks whether the switch offer is on, then the offers to compact
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.config - before).toBe(1)
  expect((await bandText($)).text).toContain('420k')
  // a second turn's end: once again, and the home folder still asked for once
  await $.session.measure(measure(10, [], 430000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.config - before).toBe(2)
  expect(seen.home).toBe(1)
})

test('a setting changed during a turn holds at that turn\'s end, though it was read a moment before', async ($, on) => {
  engine(on)
  big(on)
  // the clock stands still: what was read stays fresh by the clock
  mock.clock(on, { now: T0 })
  let config = '{}'
  const seen = countedFiles(on, () => config)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 100000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(seen.config).toBeGreaterThan(0)
  // `/pacing compact off`, in the next turn
  config = JSON.stringify({ compactAsk: false })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toBe(undefined)
  // and on again
  config = '{}'
  await $.session.measure(measure(10, [], 425000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toContain('425k')
})

test('between turns config.json is kept for 3 seconds: asked again within them it is not read, after them it is, and a change holds from then', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let config = '{}'
  const seen = countedFiles(on, () => config)
  let n = 0
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag' + (++n) }))
  on('agent.list', () => ({ value: [1, 2, 3].map(i => ({ id: 'ag' + i, status: 'running', description: '', type: 'x' })) }))
  await $.session.measure(measure(10))
  const before = seen.config
  // each start asks whether the toasts about agents are on
  await spawn($, 'pacing:reader', 'haiku', true)
  await spawn($, 'pacing:verifier', 'haiku', true)
  expect(seen.config - before).toBeLessThan(2)
  expect(seen.toasts.filter(t => t.startsWith('▶️')).length).toBe(2)
  // `/pacing notify off` from another session: read again once the 3 seconds are over
  config = JSON.stringify({ agentNotices: false })
  const mid = seen.config
  await clock.advance(CONFIG_FRESH)
  await spawn($, 'pacing:researcher', 'haiku', true)
  expect(seen.config - mid).toBe(1)
  expect(seen.toasts.filter(t => t.startsWith('▶️')).length).toBe(2)
  expect(CONFIG_FRESH).toBe(3000)
})

test('the texts of a tool\'s answer are read in one place: `text`, then the content\'s texts', () => {
  expect(textsOf({ text: 'a', result: [{ type: 'text', text: 'b' }, { type: 'image' }, null, { type: 'text', text: 'c' }] })).toEqual(['a', 'b', 'c'])
  expect(textsOf({ result: { content: [{ type: 'text', text: 'b' }] } })).toEqual(['b'])
  expect(textsOf({ text: 7, result: 'x' })).toEqual([])
  expect(textsOf(null)).toEqual([])
  // both readers go by it: the rows of the sessions list and the meters, from a content block
  expect(sessionRows({ result: { content: [{ type: 'text', text: 'not json' }, { type: 'text', text: '[{"sessionId":"s1"}]' }] } })).toEqual([{ sessionId: 's1' }])
  const usage = JSON.stringify({ plan: { windows: [{ label: 'Weekly · all models', percentUsed: 12, resetsAt: RESET }] } })
  expect(usageOf({ text: 'not json', result: [{ type: 'text', text: usage }] })!.all).toBe(12)
})

// the actions stood inside the drawing, written anew at every draw
test('the band only draws: drawn twice nothing has run and the row stands; Compact now pressed in both drawings is one compaction', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  big(on)
  const seen = offers(on, { compacted: { tokensBefore: 420000, tokensAfter: 38000 } })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const one = await $.ui.mount(BAND)
  const two = await $.ui.mount({ ...BAND, requestId: 'pacing-2' } as any)
  expect((await one.find({ type: 'Text', text: /session is/ }))?.text).toContain('420k')
  expect((await two.find({ type: 'Text', text: /session is/ }))?.text).toContain('420k')
  await clock.advance(1)
  expect(seen.compacts).toEqual([])
  expect(seen.toasts).toEqual([])
  // both pressed before the first has run
  await one.press({ key: 'pacing-compact' })
  await two.press({ key: 'pacing-compact' })
  await clock.advance(1)
  await one.unmount()
  await two.unmount()
  expect(seen.compacts).toEqual([COMPACT_INSTRUCTIONS])
  expect(seen.toasts).toEqual(['🗜️ compacted from 420k to 38k tokens.'])
  expect((await bandText($)).text).toBe(undefined)
})

// a measure is the session's own: its input names no agent
test('a measure that fell by half ends the row whatever else its input carries', async ($, on) => {
  engine(on)
  big(on)
  offers(on)
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 450000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect((await bandText($)).text).toContain('450k')
  await $.session.measure({ ...measure(10, [], 40000), agentId: 'a1' } as any)
  expect((await bandText($)).text).toBe(undefined)
})

// ---- the pane's drawings ----

// every drawing named its filter "glow": in one document url(#glow) meant
// the first drawing's, and its region cut the others' glow
test('each drawing has names of its own, from its kind and its input: none shared, each one defined where it is used', () => {
  const bars = [barSvg([{ pct: 60, color: '#22d3ee' }], 73.3), barSvg([{ pct: 18, color: '#34d399' }]), barSvg([{ pct: 83, color: '#fbbf24' }], 73.3, 480, 34, true)]
  const robots = [robotSvg('#22d3ee', 0), robotSvg('#a78bfa', 1)]
  const all = [...bars, ...robots]
  const names = all.map(svg => [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]))
  // what a drawing uses, it defines itself
  all.forEach((svg, i) => { for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(names[i]).toContain(m[1]) })
  const flat = names.flat()
  // (no dial since 0.9.91)
  expect(flat.length).toBe(5)
  expect(new Set(flat).size).toBe(flat.length)
  expect(flat.filter(n => n === 'glow' || n === 'heart')).toEqual([])
  expect(names[0][0]).toMatch(/^glow-bar-[0-9a-z]+$/)
  expect(names[2][0]).toMatch(/^glow-loud-[0-9a-z]+$/)
  expect(names[bars.length][0]).toMatch(/^halo-robot-[0-9a-z]+$/)
  // a hash of the input, no counter: the same input, the same name and text
  expect(drawingId('bar', [{ pct: 60 }], 73.3)).toBe(drawingId('bar', [{ pct: 60 }], 73.3))
  expect(drawingId('bar', [{ pct: 60 }], 73.3)).not.toBe(drawingId('bar', [{ pct: 61 }], 73.3))
  expect(drawingId('ring', 1)).toMatch(/^ring-[0-9a-z]+$/)
  expect(robotSvg('#22d3ee', 0)).toBe(robotSvg('#22d3ee', 0))
  // another colour, another name
  expect(robotSvg('#22d3ef', 0)).not.toContain(names[bars.length][0])
})

test('a drawing is built once for the same input, and the last 64 are kept', () => {
  const bar = barSvg([{ pct: 41, color: '#22d3ee' }], 50)
  const kept = builtCount(), done = buildsDone()
  expect(barSvg([{ pct: 41, color: '#22d3ee' }], 50)).toBe(bar)
  expect(robotSvg('#22d3ee', 3)).toBe(robotSvg('#22d3ee', 3))
  // the bar was not built again, the robot once for its two draws
  expect(buildsDone()).toBe(done + 1)
  expect(builtCount()).toBe(kept + 1)
  // an argument left out and its default given: the same drawing
  expect(barSvg([{ pct: 41, color: '#22d3ee' }], 50, 480, 34)).toBe(bar)
  for (let i = 0; i < MEMO_MAX + 10; i++) rulerSvg(100 + i)
  expect(builtCount()).toBe(MEMO_MAX)
  expect(MEMO_MAX).toBe(64)
  // one that left is built again, the same
  const before = buildsDone()
  expect(barSvg([{ pct: 41, color: '#22d3ee' }], 50)).toBe(bar)
  expect(buildsDone()).toBe(before + 1)
  expect(builtCount()).toBe(MEMO_MAX)
  // a pane drawn twice from the same model builds its drawings once
  const m = paneModel({ j: { all: 50, line: 73.3, level: 'ok' }, running: ['reader is running 3m'], mix: [{ name: 'Opus 5.5 high', share: 100 }] as any })
  paneView(TABLE, m, { surface: 'desktop', now: T0 })
  const drawn = buildsDone()
  paneView(TABLE, m, { surface: 'desktop', now: T0 + 5000 })
  expect(buildsDone()).toBe(drawn)
})

test('nothing blurred is animated: the robot\'s eyes and light glow by a gradient', () => {
  const robot = robotSvg('#22d3ee', 0)
  const moving = [robot, frameSvg('agents', false, '#f472b6')]
  for (const svg of moving) {
    // no shape under a filter holds an animation, and none stands in a filtered group
    expect(svg).not.toMatch(/<(?:rect|circle|path|line|polygon)[^>]*filter="url\([^>]*[^/]>\s*<animate/)
    for (const group of svg.matchAll(/<g filter="[^"]+">([\s\S]*?)<\/g>/g)) expect(group[1]).not.toContain('<animate')
  }
  // the robot still blinks, pulses, talks and scans, with no filter at all
  expect(robot).not.toContain('<filter')
  expect(robot).not.toContain('filter=')
  expect(robot).toContain('<radialGradient id="halo-robot-')
  expect([...robot.matchAll(/<animate /g)].length).toBe(18)
})

// ---- the dial that jumped (a robot's blink since 0.9.91: the dial went) ----

// the begins of a drawing's animations, each with its duration
const begins = (svg: string) => [...svg.matchAll(/dur="([\d.]+)s" begin="(-?[\d.]+)s"/g)].map(m => [+m[1], +m[2]])
const hundredth = (n: number) => Math.round(n * 100) / 100

test('where an animation stands comes from the clock: a drawing handed over 5 seconds later is 5 seconds further on, and nothing else in it moved', () => {
  const dial = robotSvg('#22d3ee', 0)
  // as built: the antenna's light, the eyes' blink, the mouth's bars, the scan line
  expect([...new Set(begins(dial).map(x => x[0]))]).toEqual([1.4, 3.6, 0.9, 2.8])
  const first = phased(dial, T0 + 12300), second = phased(dial, T0 + 17300)
  const a = begins(first), b = begins(second)
  expect(a.length).toBe(18)
  a.forEach(([dur, begin], i) => {
    expect(begin <= 0 && begin > -dur).toBe(true)
    // (a begin is the negative of how far into its turn the animation is)
    expect(hundredth((((begin - b[i][1]) % dur) + dur) % dur)).toBe(hundredth(5 % dur))
  })
  expect(first).not.toBe(second)
  const still = (svg: string) => svg.replace(/begin="-?[\d.]+s"/g, 'begin=""')
  expect(still(first)).toBe(still(dial))
  expect(still(second)).toBe(still(dial))
  // the same moment, the same text; within the rounding too
  expect(phased(dial, T0 + 12300)).toBe(first)
  expect(phased(dial, T0 + 12310)).toBe(first)
  // a tenth of a second for the slow turns, a twentieth for the quick ones; a whole turn is its start
  expect(phaseOf(90, 0, 12345)).toBe(12.3)
  expect(phaseOf(4, 0, 1234)).toBe(1.25)
  expect(phaseOf(4, 0, 3990)).toBe(0)
  expect(phaseOf(3.6, 0.37, 370)).toBe(0)
  expect(phaseOf(3.6, 0.37, 0)).toBe(3.25)
  // a robot's staggered animations each keep their own delay
  expect(begins(phased(robotSvg('#22d3ee', 1), 1000)).slice(0, 2)).toEqual([[1.4, -0.65], [3.6, -0.65]])
  // no time (a still picture), or nothing that moves: as built
  expect(phased(dial, 0)).toBe(dial)
  expect(phased(dial, undefined as any)).toBe(dial)
  const bar = barSvg([{ pct: 60, color: '#22d3ee' }], 73.3)
  expect(phased(bar, T0)).toBe(bar)
})

// an element table that keeps what it is handed, to read a tree by
const TABLE = Object.fromEntries(['Box', 'Text', 'Button', 'Svg'].map(type => [type, (props: any) => ({ type, props })])) as any
const nodes = (node: any, out: any[] = []): any[] => {
  if (!node || typeof node !== 'object') return out
  out.push(node)
  for (const child of [node.props?.children].flat()) nodes(child, out)
  return out
}
// An agent's row (0.9.80): every text of it is a Button with the one press.
// The words' Button of each row (its key the agent's id alone, no part's
// suffix), and the Text a part holds (the Text itself where there is no press)
const agentWords = (tree: any[]): any[] => tree.filter(n => n.type === 'Button' && /^pacing-agent-/.test(String(n.props.key)) && !/-(steps|prog|tag|time|out-\d+)$/.test(String(n.props.key)))
const textOf = (n: any): any => (n && n.type === 'Button' ? n.props.children : n)
// every Box of a mounted drawing with its hover (the tree as drawn: a found
// element's props do not carry it)
const drawnBoxes = async (ui: any): Promise<any[]> => {
  const walk = (n: any, out: any[] = []): any[] => {
    if (!n || typeof n !== 'object') return out
    if (Array.isArray(n)) { for (const c of n) walk(c, out); return out }
    if (n.type === 'Box') out.push({ ...(n.props ?? {}), hover: n.hover ?? n.props?.hover })
    walk(n.children ?? n.props?.children, out)
    return out
  }
  return walk(await ui.drawn())
}
// the hover cards of a mounted drawing (0.9.83), each a list of its Texts in
// order as [text, colour, maxLines] (the tree as drawn: a card is a Box drawn
// display none)
const drawnAll = (n: any, out: any[] = []): any[] => {
  if (Array.isArray(n)) { for (const c of n) drawnAll(c, out); return out }
  if (!n || typeof n !== 'object') return out
  out.push(n)
  drawnAll(n.children ?? n.props?.children, out)
  return out
}
const drawnSay = (n: any): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(drawnSay).join('') : n && typeof n === 'object' ? drawnSay(n.children ?? n.props?.children) : '')
const drawnCards = async (ui: any): Promise<any[][]> => drawnAll(await ui.drawn()).filter(n => n.type === 'Box' && (n.props ?? {}).display === 'none')
  .map(box => drawnAll(box.children ?? box.props?.children).filter(n => n.type === 'Text').map(n => [drawnSay(n).replace(/\u200b/g, ''), (n.props ?? {}).color, (n.props ?? {}).maxLines]))

test('the Sci Fi headline has no dial (0.9.91, the user\'s word: "remove reactor dial in scifi"), arranged as Modern\'s: the figure with the level\'s chip, the short words under them', () => {
  const j = { all: 50, line: 73.3, level: 'ok', tokenUsd: 0.000008, paceUsd: 14.05, left: { points: 23.3, tokens: 16600000 } }
  const tree = nodes(paneView(TABLE, paneModel({ j }), { surface: 'desktop', now: T0 }))
  const texts = tree.filter(n => n.type === 'Text').map(n => n.props.children)
  expect(texts.slice(0, 3)).toEqual(['9h 30m', 'Within budget', 'Est. left today'])
  expect(texts.some(x => /stay on budget|●/.test(String(x)))).toBe(false)
  expect(tree.some(n => n.type === 'Box' && n.props.alignItems === 'center' && n.props.flexDirection === 'column')).toBe(false)
  expect(tree.filter(n => n.type === 'Svg' && (n.props.width === 124 || /viewBox="0 0 160 160"/.test(n.props.source)))).toEqual([])
})

test('the pane drawn again 5 seconds on: an agent\'s robot goes on from where it was', () => {
  const m = paneModel({ running: [{ id: 'a1', text: 'reader: the logs', words: 'reader: the logs', prog: '', time: '1m', on: 'Haiku 5.5 medium', bar: null }] as any })
  const robotOf = (now: number) => nodes(paneView(TABLE, m, { surface: 'desktop', now })).find(n => n.type === 'Svg' && n.props.alt === 'An agent at work').props
  const first = robotOf(T0 + 12300), second = robotOf(T0 + 17300)
  expect([first.width, first.height]).toEqual([ROBOT_SIZE, ROBOT_SIZE])
  const a = begins(first.source), b = begins(second.source)
  a.forEach(([dur, begin], i) => expect(hundredth((((begin - b[i][1]) % dur) + dur) % dur)).toBe(hundredth(5 % dur)))
  const still = (svg: string) => svg.replace(/begin="-?[\d.]+s"/g, 'begin=""')
  expect(still(second.source)).toBe(still(first.source))
})

// ---- background tasks in the pane ----

test('a background task is a call that answers with a task id: a shell, a monitor, a workflow; its end is its notification\'s word', () => {
  // Bash in the background, by the call or by Ctrl+B: its description, else its command
  expect(taskStarted({ tool: 'Bash', command: 'npm run dev', description: 'Run the dev server', run_in_background: true }, { result: { stdout: '', backgroundTaskId: 'b1' } }))
    .toEqual({ id: 'b1', kind: 'shell', what: 'Run the dev server', lasts: null })
  expect(taskStarted({ tool: 'Bash', command: 'npm  run\n dev' }, { result: { backgroundTaskId: 'b2', backgroundedByUser: true } }))
    .toEqual({ id: 'b2', kind: 'shell', what: 'npm run dev', lasts: null })
  expect(taskStarted({ tool: 'PowerShell', command: 'Get-Content -Wait log.txt' }, { result: { backgroundTaskId: 'p1' } })!.kind).toBe('shell')
  // a long command is cut
  expect(taskStarted({ tool: 'Bash', command: 'x'.repeat(200) }, { result: { backgroundTaskId: 'b3' } })!.what).toHaveLength(TASK_MAX)
  // a monitor with its own time limit, and one without
  expect(taskStarted({ tool: 'Monitor', description: 'the deploy log', command: 'tail -f deploy.log', timeout_ms: 300000 }, { result: { taskId: 'm1', timeoutMs: 300000 } }))
    .toEqual({ id: 'm1', kind: 'monitor', what: 'the deploy log', lasts: 300000 })
  expect(taskStarted({ tool: 'Monitor', description: 'the queue' }, { result: { taskId: 'm2', timeoutMs: 0, persistent: true } })!.lasts).toBe(null)
  // a workflow by its name
  expect(taskStarted({ tool: 'Workflow', name: 'review' }, { result: { status: 'async_launched', taskId: 'w1', workflowName: 'Review the branch' } }))
    .toEqual({ id: 'w1', kind: 'workflow', what: 'Review the branch', lasts: null })
  // not one: a foreground call, a refused one, another tool, an agent (it is among the agents)
  expect(taskStarted({ tool: 'Bash', command: 'ls' }, { result: { stdout: 'a' } })).toBe(null)
  expect(taskStarted({ tool: 'Bash', command: 'ls', run_in_background: true }, { deny: 'no' })).toBe(null)
  expect(taskStarted({ tool: 'Read', file_path: 'a' }, { result: { taskId: 'x' } })).toBe(null)
  expect(taskStarted({ tool: 'Agent', run_in_background: true }, { result: { agentId: 'ag1' } })).toBe(null)
  expect(taskStarted({ tool: 'Bash' }, null)).toBe(null)
  // the notification's text
  const note = (id: string, status: string) => '<task-notification>\n<task-id>' + id + '</task-id>\n<status>' + status + '</status>\n<summary>Background command "Run the dev server" ' + status + '</summary>\n</task-notification>'
  expect(taskEnded(note('b1', 'completed'))).toEqual({ id: 'b1', state: 'done' })
  expect(taskEnded(note('b1', 'failed'))).toEqual({ id: 'b1', state: 'failed' })
  expect(taskEnded(note('b1', 'killed'))).toEqual({ id: 'b1', state: 'stopped' })
  expect(taskEnded('<task_id> b1 </task_id><status> Completed </status>')).toEqual({ id: 'b1', state: 'done' })
  // no end: no status, a word that is none, no id, no text
  expect(taskEnded('<task-id>m1</task-id><summary>a line of the log</summary>')).toBe(null)
  expect(taskEnded(note('m1', 'running'))).toBe(null)
  expect(taskEnded('<status>completed</status>')).toBe(null)
  expect(taskEnded(undefined)).toBe(null)
  // the rows: oldest first, a finished one for its minute
  const list = [{ id: 'b', kind: 'monitor', what: 'the log', startedAt: T0 + 60000 }, { id: 'a', kind: 'shell', what: 'the server', startedAt: T0, state: 'failed', endedAt: T0 + 90000 }]
  expect(taskRows(list, T0 + 120000)).toEqual([{ kind: 'shell', what: 'the server', state: 'failed', time: '2m' }, { kind: 'monitor', what: 'the log', state: 'running', time: '1m' }])
  expect(taskRows(list, T0 + 90000 + TASK_DONE_FOR)).toEqual([{ kind: 'monitor', what: 'the log', state: 'running', time: '2m' }])
  expect(TASK_DONE_FOR).toBe(60000)
})

// the engine beneath for background tasks: Bash answers a call in the
// background with a task id, Monitor and Workflow with theirs; the store
const taskEngine = (on: any) => {
  const seen = { store: {} as Record<string, any>, toasts: [] as string[], n: 0 }
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.end', (_: unknown, e: any) => ({ sessionId: e.sessionId }))
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  on('session.id', () => ({ value: 'local_s1' }))
  on('store.get', (_: unknown, e: any) => ({ value: seen.store[e.key] === undefined ? undefined : JSON.parse(JSON.stringify(seen.store[e.key])) }))
  on('store.set', (_: unknown, e: any) => { seen.store[e.key] = JSON.parse(JSON.stringify(e.value)); return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete seen.store[e.key]; return { value: undefined } })
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  on('tool.call', (_: unknown, e: any) => ({
    text: '',
    result: e.tool === 'Bash' && e.run_in_background ? { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg' + (++seen.n) }
      : e.tool === 'Monitor' ? { taskId: 'mon' + (++seen.n), timeoutMs: e.timeout_ms || 0 }
      : e.tool === 'TaskStop' ? { message: 'stopped', task_id: e.task_id, task_type: 'local_bash' }
      : {},
  }))
  return seen
}
const notification = (id: string, status: string) => ({
  text: '<task-notification>\n<task-id>' + id + '</task-id>\n<status>' + status + '</status>\n<summary>Background command ' + status + '</summary>\n</task-notification>',
  origin: { kind: 'task-notification' },
} as any)
// the pane's texts as drawn now, from the Background tasks heading on: the
// section folded at first is opened by a press on its row (0.9.91), and
// stays open
const taskTexts = async ($: any, surface = 'desktop') => {
  const textsOf = async () => {
    const ui = await $.ui.mount({ ...PANE, surface } as any)
    const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => String(t.text))
    if (texts.some(t => /^▸ BACKGROUND TASKS · \d+ RUNNING$/.test(t))) await ui.press({ key: 'pacing-pane-tasks' })
    await ui.unmount()
    return texts
  }
  let texts = await textsOf()
  if (texts.some(t => /^▸ BACKGROUND TASKS/.test(t))) texts = await textsOf()
  const at = texts.findIndex(t => /^▾ BACKGROUND TASKS · \d+ RUNNING$/.test(t))
  // (the Refresh button's text, at the heading's end, is not a task)
  return at < 0 ? null : texts.slice(at + 1).filter((t: any) => t !== 'Refresh')
}

test('background tasks at the foot of the pane: the kind, what it is and how long it has run; a finished one its minute with how it ended, then gone; no toasts', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = taskEngine(on)
  // none: no section
  expect(await taskTexts($)).toBe(null)
  await $.tool.call({ tool: 'Bash', command: 'npm run dev', description: 'Run the dev server', run_in_background: true } as any)
  await clock.advance(2 * 60000)
  await $.tool.call({ tool: 'Monitor', description: 'the deploy log', command: 'tail -f deploy.log', timeout_ms: 0 } as any)
  // a call in the foreground is none, nor is a subagent's own
  await $.tool.call({ tool: 'Bash', command: 'ls' } as any)
  await $.tool.call({ tool: 'Bash', command: 'sleep 100', run_in_background: true, agentId: 'ag1' } as any)
  await clock.advance(60000)
  // folded at first: one row, "Background tasks · 2 running" (0.9.91, the user's word: "background tasks collapsed")
  const folded = await $.ui.mount(PANE)
  const shut = (await folded.findAll({ type: 'Text' })).map((t: any) => String(t.text))
  await folded.unmount()
  expect(shut.slice(shut.indexOf('▸ BACKGROUND TASKS · 2 RUNNING')).filter((t: string) => t !== 'Refresh')).toEqual(['▸ BACKGROUND TASKS · 2 RUNNING'])
  expect(await taskTexts($)).toEqual(['shell', 'Run the dev server', '3m', 'monitor', 'the deploy log', '1m'])
  // the terminal: the same rows as text
  expect(await taskTexts($, 'terminal')).toEqual(['shell', 'Run the dev server', '3m', 'monitor', 'the deploy log', '1m'])
  expect(seen.store['tasks:local_s1'].map((t: any) => [t.id, t.kind])).toEqual([['bg1', 'shell'], ['mon2', 'monitor']])
  // the shell ends: its notification, delivered as a prompt
  await $.prompt.submit(notification('bg1', 'failed'))
  await clock.settle()
  expect(await taskTexts($)).toEqual(['shell', 'Run the dev server', '✗ failed · 3m', 'monitor', 'the deploy log', '1m'])
  await clock.advance(30000)
  expect(await taskTexts($)).toEqual(['shell', 'Run the dev server', '✗ failed · 3m', 'monitor', 'the deploy log', '2m'])
  // its minute over: gone, from the store too
  await clock.advance(30000)
  await clock.settle()
  expect(await taskTexts($)).toEqual(['monitor', 'the deploy log', '2m'])
  expect(seen.store['tasks:local_s1'].map((t: any) => t.id)).toEqual(['mon2'])
  // a notification of a task not listed (a subagent's, an agent) changes nothing
  await $.prompt.submit(notification('ag1', 'completed'))
  expect(await taskTexts($)).toEqual(['monitor', 'the deploy log', '2m'])
  // TaskStop ends the monitor; the notification after it is no second end
  await $.tool.call({ tool: 'TaskStop', task_id: 'mon2' } as any)
  await clock.advance(20000)
  await $.prompt.submit(notification('mon2', 'killed'))
  expect(await taskTexts($)).toEqual(['monitor', 'the deploy log', '■ stopped · 2m'])
  await clock.advance(40000)
  await clock.settle()
  expect(await taskTexts($)).toBe(null)
  expect(seen.store['tasks:local_s1']).toBe(undefined)
  expect(seen.toasts).toEqual([])
})

test('background tasks across a reload, a /clear and the session\'s end: kept under the session, kept in a new conversation, the key deleted at the end', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = taskEngine(on)
  await $.tool.call({ tool: 'Bash', command: 'npm run dev', description: 'Run the dev server', run_in_background: true } as any)
  await $.tool.call({ tool: 'Bash', command: 'npm test', description: 'Run the tests', run_in_background: true } as any)
  await clock.advance(60000)
  await $.prompt.submit(notification('bg2', 'completed'))
  await clock.settle()
  expect(seen.store['tasks:local_s1'].length).toBe(2)
  // /reload-plugins: this memory starts over and session.start runs again
  await clock.advance(30000)
  await start($)
  await clock.settle()
  expect(await taskTexts($)).toEqual(['shell', 'Run the dev server', '2m', 'shell', 'Run the tests', '✓ done · 1m'])
  // the finished one's minute counts on from its end, not from the reload
  await clock.advance(30000)
  await clock.settle()
  expect(await taskTexts($)).toEqual(['shell', 'Run the dev server', '2m'])
  // a /clear: the tasks are the process's, and stay; the old id's key goes
  await $.session.end({ reason: 'clear', sessionId: 'local_s1', resume: {} } as any)
  expect(seen.store['tasks:local_s1']).toBe(undefined)
  expect(await taskTexts($)).toEqual(['shell', 'Run the dev server', '2m'])
  // written again at the next prompt, under the id the session has then
  await $.prompt.submit({ text: 'something new', asUser: true })
  await clock.settle()
  expect(seen.store['tasks:local_s1'].map((t: any) => t.id)).toEqual(['bg1'])
  // the session ends for good: the key is deleted
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'local_s1', resume: {} } as any)
  expect(seen.store['tasks:local_s1']).toBe(undefined)
})

test('a monitor whose own time limit passed a minute ago with no word leaves the list', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  taskEngine(on)
  await $.tool.call({ tool: 'Monitor', description: 'the deploy log', command: 'tail -f deploy.log', timeout_ms: 300000 } as any)
  await clock.advance(5 * 60000 + 30000)
  expect(await taskTexts($)).toEqual(['monitor', 'the deploy log', '6m'])
  await clock.advance(60000)
  await clock.settle()
  expect(await taskTexts($)).toBe(null)
})

// ---- an agent's transcript from its row ----

test('a press on an agent\'s row in the terminal\'s pane opens that agent\'s transcript; a refusal opens pacing\'s transcript pane; a side session\'s row is text', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = { toasts: [] as string[] }
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag1' }))
  on('agent.list', () => ({ value: [{ id: 'ag1', status: 'running', taskStatus: 'running', description: 'read the logs', type: 'x' }] }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  // the pane is on show, so the agents' own toasts stay away
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  const views: any[] = [], opened: any[] = []
  let deny: string | undefined
  on('ui.view', (_: unknown, e: any) => (views.push(e), { value: deny ? { deny } : {} }))
  on('ui.open', (_: unknown, e: any) => (opened.push(e), { value: { isPlaced: true } }))
  on('session.messages', () => ({ value: [{ role: 'user', text: 'read the logs', toolUses: [] }] }))
  // a side session this one started, working
  on('tool.call', (_: unknown, e: any) => (e.tool === SESSIONS_TOOL
    ? { result: {}, text: JSON.stringify([{ sessionId: 'local_side', title: 'Fix the docs build', startedBy: 'local_host', isRunning: true }]) } : { result: {} }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'CLAUDE_CODE_HOST_SESSION_ID' ? 'local_host' : e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader', 'haiku', true, 'read the logs')
  await $.tool.call({ tool: 'mcp__ccd_session__start_session' } as any)
  await clock.advance(20000)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' } as any)
  const buttons = (await ui.findAll({ type: 'Button' })).map((b: any) => b.key ?? b.props?.key)
  // one Button, the subagent's; the side session has none
  expect(buttons.filter((k: string) => k.startsWith('pacing-agent-'))).toEqual(['pacing-agent-ag1'])
  const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text)
  expect(texts.filter((s: string) => s.includes('side session'))).toEqual(['🤖 side session Fix the docs build is running 20s, Fix the docs build'])
  await ui.press({ key: 'pacing-agent-ag1' })
  expect(views).toEqual([{ agentId: 'ag1' }])
  expect(opened).toEqual([])
  // the engine says why not: pacing's own pane instead, and no toast
  deny = 'the tasks list shows none for it.'
  await ui.press({ key: 'pacing-agent-ag1' })
  await clock.settle()
  await ui.unmount()
  expect(views.length).toBe(2)
  expect(opened.map(o => [o.id, o.title])).toEqual([[AGENT_PANE_ID, AGENT_PANE_TITLE]])
  expect(seen.toasts).toEqual([])
  expect(viewDeniedText(undefined)).toBe('❌ the agent\'s transcript did not open.')
  expect(viewDeniedText('x'.repeat(200))).toHaveLength('❌ the agent\'s transcript did not open: '.length + 80 + 1)
})

test('on a desktop a press opens pacing\'s transcript pane, which follows the agent; once the view is refused there it is not asked again', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = { toasts: [] as string[] }
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag1' }))
  let status = 'running'
  on('agent.list', () => ({ value: [{ id: 'ag1', status, taskStatus: status, description: 'read the logs', type: 'x', model: 'claude-haiku-5-5', effort: 'medium' }] }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  const views: any[] = [], opened: any[] = [], reads: any[] = []
  on('ui.view', (_: unknown, e: any) => (views.push(e), { value: { deny: 'no press in an app that switches views' } }))
  let placed = true
  on('ui.open', (_: unknown, e: any) => (opened.push(e), { value: placed ? { isPlaced: true } : { isPlaced: false, reason: 'no surface' } }))
  let said = [{ role: 'user', text: 'Read the logs', toolUses: [] }, { role: 'assistant', text: 'Reading.', toolUses: [{ tool: 'Read', input: { file_path: '/l/a.log' } }] }]
  on('session.messages', (_: unknown, e: any) => (reads.push(e), { value: said }))
  on('tool.call', () => ({ result: {} }))
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader', 'haiku', true, 'read the logs')
  // (a file it changes: no line under its row, 0.9.81)
  await $.tool.call({ tool: 'Edit', file_path: '/a/readings.mjs', agentId: 'ag1' } as any)
  await clock.advance(20000)
  const agentButtons = async (ui: any) => (await ui.findAll({ type: 'Button' })).map((b: any) => b.key ?? b.props?.key).filter((k: string) => String(k).startsWith('pacing-agent-'))
  // the desktop: the row is a Button now, and each text under its words another (0.9.80)
  let ui = await $.ui.mount(PANE)
  expect(await agentButtons(ui)).toEqual(['pacing-agent-ag1', 'pacing-agent-ag1-tag', 'pacing-agent-ag1-time'])
  await ui.press({ key: 'pacing-agent-ag1' })
  await clock.settle()
  // the transcript is read after the pane opens, a few awaits later: once failed
  // under a loaded machine with a single settle
  for (let i = 0; i < 10 && !reads.length; i++) await clock.settle()
  expect(views).toEqual([{ agentId: 'ag1' }])
  expect(opened.map(o => o.id)).toEqual([AGENT_PANE_ID])
  expect(reads).toEqual([{ agentId: 'ag1', last: AGENT_LAST }])
  expect(seen.toasts).toEqual([])
  // the pane: its words, how it stands, the rows
  // (drawn anew at each look: this test stubs ui.invalidate)
  const shown = async () => { const pane = await $.ui.mount({ ...PANE, requestId: AGENT_PANE_ID } as any); const s = (await pane.findAll({ type: 'Text' })).map((t: any) => t.text); await pane.unmount(); return s }
  expect(await shown()).toEqual(['▸ AGENT', 'read the logs', 'Running · Haiku 5.5 medium', '▸ TASK', 'Read the logs', '▸ TRANSCRIPT', 'Reading.', '⚙ Read: /l/a.log'])
  // pressed again: straight to the pane, the view not asked again
  await ui.press({ key: 'pacing-agent-ag1' })
  await clock.settle()
  expect(views.length).toBe(1)
  expect(opened.length).toBe(2)
  // the whole agent opens it (0.9.80): a press on its time, on its model tag
  await ui.press({ key: 'pacing-agent-ag1-time' })
  await clock.settle()
  expect(opened.map(o => o.id)).toEqual([AGENT_PANE_ID, AGENT_PANE_ID, AGENT_PANE_ID])
  await ui.press({ key: 'pacing-agent-ag1-tag' })
  await clock.settle()
  expect(opened.map(o => o.id)).toEqual([AGENT_PANE_ID, AGENT_PANE_ID, AGENT_PANE_ID, AGENT_PANE_ID])
  expect(views.length).toBe(1)
  // a pane that cannot be placed: one toast says why
  placed = false
  await ui.press({ key: 'pacing-agent-ag1' })
  await clock.settle()
  await ui.unmount()
  expect(seen.toasts).toEqual(['❌ the agent\'s transcript did not open: no surface.'])
  placed = true
  // the agent calls a tool: read again after AGENT_READ_GAP, once for a burst
  const readsBefore = reads.length
  said = [...said, { role: 'assistant', text: 'Done: 2 errors.', toolUses: [] }]
  status = 'completed'
  await $.tool.call({ tool: 'Grep', pattern: 'x', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Grep', pattern: 'y', agentId: 'ag1' } as any)
  expect(reads.length).toBe(readsBefore)
  await clock.advance(AGENT_READ_GAP)
  await clock.settle()
  expect(reads.length).toBe(readsBefore + 1)
  expect(await shown()).toEqual(['▸ AGENT', 'read the logs', 'Finished · Haiku 5.5 medium', '▸ TASK', 'Read the logs', '▸ TRANSCRIPT', 'Reading.', '⚙ Read: /l/a.log', 'Done: 2 errors.'])
})

test('an agent\'s row as it is drawn: the robot beside a Button that holds its words; on the terminal the Button alone; without an id, text as before', () => {
  const m = paneModel({ running: [{ id: 'ag1', text: 'reader: read the logs, searching 3m (Haiku 5.5)' }, { id: null, text: 'side session Fix the docs 1m' }, 'verifier is running 40s'] as any })
  const pressed: string[] = []
  const tree = nodes(paneView(TABLE, m, { surface: 'desktop', onAgent: (id: string) => pressed.push(id) }))
  const buttons = tree.filter(n => n.type === 'Button' && String(n.props.key).startsWith('pacing-agent-'))
  expect(buttons.map(b => [b.props.key, b.props.label, b.props.plain])).toEqual([['pacing-agent-ag1', 'reader: read the logs, searching 3m (Haiku 5.5)', true]])
  buttons[0].props.onPress()
  expect(pressed).toEqual(['ag1'])
  // three robots, one beside each row, as before
  expect(tree.filter(n => n.type === 'Svg' && n.props.alt === 'An agent at work').length).toBe(3)
  const texts = tree.filter(n => n.type === 'Text').map(n => n.props.children)
  expect(texts).toContain('side session Fix the docs 1m')
  expect(texts).toContain('verifier is running 40s')
  // the terminal: the same words, the robot as a character
  const term = nodes(paneView(TABLE, m, { surface: 'terminal', onAgent: () => {} }))
  expect(term.filter(n => n.type === 'Button' && String(n.props.key).startsWith('pacing-agent-')).map(n => n.props.label)).toEqual(['🤖 reader: read the logs, searching 3m (Haiku 5.5)'])
  expect(term.filter(n => n.type === 'Text').map(n => n.props.children)).toContain('🤖 verifier is running 40s')
  // nothing to press with: text
  expect(nodes(paneView(TABLE, m, { surface: 'desktop' })).filter(n => n.type === 'Button' && String(n.props.key).startsWith('pacing-agent-'))).toEqual([])
})

// 0.9.80, the user's word after a press on an agent in 0.9.79: "you should
// probably be able to click entire agent and not just text line"
test('the whole agent opens its transcript: every text of its row is a plain Button with the one press, the row a hover scope on the desktop; the robot and the bar are drawings beside them; nothing to press with, text as before', () => {
  const m = paneModel({ running: [
    { id: 'a1', text: 'reader: read the logs, searching step 2 of 4, 3m', words: 'reader: read the logs, searching', prog: '2/4', time: '3m', model: null, on: 'Haiku 5.5 medium', bar: { done: 2, total: 4 }, out: ['Changing pane.mjs', '3 tests passed'], outAt: 10 },
    { id: null, text: 'side session Fix the docs 1m', words: 'side session Fix the docs', prog: '', time: '1m', model: null, on: '', bar: null },
  ] as any })
  const pressed: string[][] = []
  const onAgent = (id: string, words: string) => pressed.push([id, words])
  const ofAgent = (tree: any[]) => tree.filter(n => n.type === 'Button' && String(n.props.key).startsWith('pacing-agent-'))
  const tree = nodes(paneView(TABLE, m, { surface: 'desktop', onAgent }))
  const parts = ofAgent(tree)
  expect(parts.map(b => [b.props.key, b.props.label, b.props.plain])).toEqual([
    ['pacing-agent-a1', 'reader: read the logs, searching', true],
    ['pacing-agent-a1-prog', textOf(parts[1]).props.children, true],
    ['pacing-agent-a1-tag', 'Haiku 5.5 medium', true],
    ['pacing-agent-a1-time', '3m', true],
  ])
  expect(String(parts[1].props.label).trim()).toBe('2/4')
  expect([...String(parts[1].props.label)].length).toBe(PROG_CELLS)
  // each holds one Text, so it is drawn as the text was
  expect(parts.every(b => b.props.children.type === 'Text')).toBe(true)
  // no box of its output under the row (0.9.81), though the row carries lines
  expect(tree.filter(n => n.type === 'Box' && n.props.backgroundColor === OUT_FILL)).toEqual([])
  expect(tree.filter(n => n.type === 'Text').map(n => String(n.props.children)).filter(t => /Changing pane\.mjs|3 tests passed/.test(t))).toEqual([])
  // one press, whichever part it lands on
  for (const b of parts) b.props.onPress()
  expect(pressed).toEqual(parts.map(() => ['a1', 'reader: read the logs, searching']))
  // the row: a hover scope with the agent's colour under it; the side session's row has none
  const cards = tree.filter(n => n.type === 'Box' && n.props.key != null)
  expect(cards.map(b => [b.props.key, Object.keys(b.props.hover), b.props.minWidth])).toEqual([['pacing-agent-box-a1', ['backgroundColor'], 0]])
  expect(cards[0].props.hover.backgroundColor).toMatch(new RegExp('^rgba\\(\\d+,\\d+,\\d+,' + AGENT_HOVER + '\\)$'))
  expect(tree.filter(n => n.type === 'Box' && n.props.hover).length).toBe(1)
  // in it the robot and the bar, drawings: no Button holds one
  expect(nodes(cards[0]).filter(n => n.type === 'Svg').map(n => n.props.alt)).toEqual(['An agent at work', 'Step 2 of 4'])
  expect(parts.flatMap(b => nodes(b)).some(n => n.type === 'Svg')).toBe(false)
  // the terminal: its steps too, no output lines, no scope
  pressed.length = 0
  const term = nodes(paneView(TABLE, m, { surface: 'terminal', onAgent }))
  const lines = ofAgent(term)
  expect(lines.map(b => [b.props.key, b.props.label, b.props.plain])).toEqual([
    ['pacing-agent-a1', '🤖 reader: read the logs, searching step 2 of 4, 3m (Haiku 5.5 medium)', true],
    ['pacing-agent-a1-steps', '   ' + stepsText({ done: 2, total: 4 }), true],
  ])
  expect(lines.slice(1).map(b => b.props.children.props.wrap)).toEqual(['truncate-end'])
  expect(term.filter(n => n.type === 'Text').map(n => String(n.props.children)).filter(t => /│|Changing pane\.mjs|3 tests passed/.test(t))).toEqual([])
  for (const b of lines) b.props.onPress()
  expect(pressed).toEqual(lines.map(() => ['a1', 'reader: read the logs, searching step 2 of 4, 3m (Haiku 5.5 medium)']))
  expect(term.filter(n => n.type === 'Box' && (n.props.key != null || n.props.hover)).length).toBe(0)
  // nothing to press with: no Button of an agent's, no scope, the same texts
  for (const surface of ['desktop', 'terminal']) {
    const plain = nodes(paneView(TABLE, m, { surface }))
    expect(ofAgent(plain)).toEqual([])
    expect(plain.filter(n => n.type === 'Box' && (n.props.key != null || n.props.hover)).length).toBe(0)
    const texts = plain.filter(n => n.type === 'Text').map(n => n.props.children)
    for (const b of surface === 'desktop' ? parts : lines) expect(texts).toContain(b.props.children.props.children)
  }
})

// ---- an agent's hover card and its own colour (0.9.81) ----

// the user's word: "add hover tooltip to agents to see their full text of
// current task"
test('briefOf and fullOf: a text with its whitespace folded, cut at FULL_MAX; the card\'s task whole, its rows and the call under way last; none for a side session', () => {
  expect(FULL_MAX).toBe(800)
  expect(briefOf('  You are the implementer.\n\n   Make the change.  ')).toBe('You are the implementer. Make the change.')
  expect(briefOf(undefined)).toBe('')
  expect(briefOf({ type: 'shutdown_request' })).toBe('')
  const long = briefOf('word '.repeat(400))
  expect([...long].length).toBe(FULL_MAX)
  expect(long.endsWith('…')).toBe(true)
  const DESC = 'Rework the whole settings page so that every toggle is saved at once and the page says so'
  expect(DESC.length).toBeGreaterThan(TASK_MAX)
  // before its first call: the description alone (a step's word is no row)
  expect(fullOf({ description: DESC, step: null })).toEqual({ task: DESC, rows: [] })
  expect(fullOf({ description: DESC, step: 'editing' })).toEqual({ task: DESC, rows: [] })
  // its rows (0.9.84): what it said, its runs of calls with their lines, the call under way last (the latest started)
  const feed = feedSaid(feedCall(feedCall([], { tool: 'Read', file_path: '/a/readings.mjs' }, {}), { tool: 'Edit', file_path: '/a/readings.mjs', old_string: 'a\nb', new_string: 'c' }, {}), 'Now the tests.')
  const A = { description: DESC, step: 'editing', feed, under: [{ text: 'Reading a.mjs' }, { text: 'Running npm test' }] }
  expect(fullOf(A)).toEqual({ task: DESC, rows: [
    { kind: 'calls', text: 'Read readings.mjs, edited readings.mjs', add: 1, del: 2 },
    { kind: 'said', text: 'Now the tests.' },
    { kind: 'now', text: 'Running npm test' },
  ] })
  // a run that ended has no call under way
  expect(fullOf(A, true)!.rows.map((r: any) => r.kind)).toEqual(['calls', 'said'])
  // CARD_ROWS at most, the call under way among them
  const many = Array.from({ length: CARD_ROWS }, (_, i) => ({ said: 'Line ' + i }))
  const full = fullOf({ description: DESC, feed: many, under: [{ text: 'Reading z.mjs' }] })!
  expect(full.rows.length).toBe(CARD_ROWS)
  expect([full.rows[0].text, full.rows.at(-1)!.text]).toEqual(['Line 1', 'Reading z.mjs'])
  // the brief it was given is no part of the card
  expect(fullOf({ description: DESC, brief: 'The brief.', step: null })).toEqual({ task: DESC, rows: [] })
  // rows without a description make a card; a step's word alone does not
  expect(fullOf({ description: '', under: [{ text: 'Reading a.mjs' }] })).toEqual({ task: '', rows: [{ kind: 'now', text: 'Reading a.mjs' }] })
  expect(fullOf({ description: '', step: 'editing' })).toBe(null)
  expect(fullOf({ kind: 'session', description: 'Fix the docs build' })).toBe(null)
  expect(fullOf(null)).toBe(null)
})

// the user's word (0.9.84): "agent tooltip should show this", the app's own view of an agent
test('underText: the call under way in its own words, by the kind of tool; a part report says nothing; cut at STEP_MAX', () => {
  // a shell call: its description, else its command, on one line
  // (with a description, the description itself, a common leading verb in its -ing form, 0.9.84)
  expect(underText({ tool: 'Bash', command: 'node --test tests/*.test.mjs', description: 'Run node tests and kit tests' })).toBe('Running node tests and kit tests')
  expect(underText({ tool: 'Bash', command: 'node   --test\n tests/*.test.mjs' })).toBe('Running node --test tests/*.test.mjs')
  expect(underText({ tool: 'PowerShell', command: 'Get-ChildItem', description: ' List  the folder ' })).toBe('Listing the folder')
  const verbs = ['Run', 'Read', 'Check', 'Build', 'Test', 'Install', 'List', 'Find', 'Search', 'Fetch', 'Write', 'Edit', 'Start', 'Stop', 'Commit', 'Show', 'Get', 'Copy', 'Move', 'Delete']
  expect(verbs.map(v => ingOf(v + ' it'))).toEqual(['Running', 'Reading', 'Checking', 'Building', 'Testing', 'Installing', 'Listing', 'Finding', 'Searching', 'Fetching', 'Writing', 'Editing', 'Starting', 'Stopping', 'Committing', 'Showing', 'Getting', 'Copying', 'Moving', 'Deleting'].map(w => w + ' it'))
  // already in -ing form, another first word, a verb inside a longer word or a cmdlet, alone, or lower case
  expect([ingOf('Running the suite'), ingOf('Compile the docs'), ingOf('Get-ChildItem x'), ingOf('Runner check'), ingOf('Build'), ingOf('run it'), ingOf('Readme fix')]).toEqual(['Running the suite', 'Compile the docs', 'Get-ChildItem x', 'Runner check', 'Building', 'running it', 'Readme fix'])
  expect(underText({ tool: 'Bash' })).toBe('Running a command')
  // a file: its name
  expect(underText({ tool: 'Read', file_path: 'X:\\pacing\\pacing\\hooks\\readings.test.ts', offset: 3112, limit: 120 })).toBe('Reading readings.test.ts')
  expect(underText({ tool: 'Edit', file_path: 'X:/pacing/pacing/hooks/readings.mjs' })).toBe('Editing readings.mjs')
  expect(underText({ tool: 'NotebookEdit', notebook_path: '/a/b/n.ipynb' })).toBe('Editing n.ipynb')
  expect(underText({ tool: 'Write', file_path: '/a/b/new.mjs' })).toBe('Writing new.mjs')
  expect([underText({ tool: 'Read' }), underText({ tool: 'Edit' }), underText({ tool: 'Write', file_path: 7 })]).toEqual(['Reading a file', 'Editing a file', 'Writing a file'])
  // a search, the web, anything else
  expect(underText({ tool: 'Grep', pattern: 'stepOf\\(' })).toBe('Searching for stepOf\\(')
  expect(underText({ tool: 'Glob', pattern: '**/*.test.mjs' })).toBe('Searching for **/*.test.mjs')
  expect(underText({ tool: 'WebSearch', query: ' plugin  hooks api ' })).toBe('Searching for plugin hooks api')
  expect(underText({ tool: 'Grep' })).toBe('Searching')
  expect(underText({ tool: 'WebFetch', url: 'https://docs.example.com/en/hooks?x=1' })).toBe('Fetching docs.example.com')
  expect(underText({ tool: 'WebFetch' })).toBe('Fetching a page')
  expect([underText({ tool: 'TodoWrite', todos: [] }), underText({ tool: 'mcp__x__lookup' }), underText({ tool: 'Agent', description: 'd' })]).toEqual(['Using TodoWrite', 'Using lookup', 'Using Agent'])
  expect([underText(null), underText({}), underText(undefined)]).toEqual(['', '', ''])
  // a part report is none: alone, with no description or one that says the part and no more
  const PART = 'node "C:/Users/u/.claude/plugins/pacing/skills/pacing/scripts/config.mjs" part 1 3'
  expect(underText({ tool: 'Bash', command: PART })).toBe('')
  expect(underText({ tool: 'PowerShell', command: 'node X:\\p\\scripts\\config.mjs part 0 2' })).toBe('')
  for (const description of ['Report part 1 of 3', 'Mark part 1 done', 'Say that part 2 of 3 is finished', 'part 1/3', 'Pacing: step 1 of 3', 'Reporting part 0 of 2 first'])
    expect([description, underText({ tool: 'Bash', command: PART, description })]).toEqual([description, ''])
  // joined to another command: that command
  expect(underText({ tool: 'Bash', command: PART + '; cd X:/pacing && npm test' })).toBe('Running cd X:/pacing; npm test')
  expect(underText({ tool: 'Bash', command: PART + ' && npm test', description: 'Report part 1 of 3' })).toBe('Running npm test')
  expect(underText({ tool: 'Bash', command: PART, description: 'Part 1 done: the tests pass' })).toBe('Part 1 done: the tests pass')
  // never longer than STEP_MAX
  expect(STEP_MAX).toBe(80)
  const long = underText({ tool: 'Bash', command: 'x'.repeat(200) })
  expect([[...long].length, long.endsWith('…')]).toEqual([STEP_MAX, true])
})

test('callsWith and callsText: a run of calls in a few words, each kind in the order it first came, one thing by its name and several by their count; failures; the lines its edits added and took out', () => {
  const run = (calls: any[]) => calls.reduce((g, [e, r]) => callsWith(g, e, r), null)
  const sh = (description = '') => [{ tool: 'Bash', command: 'npm test', description }, {}]
  // the picture's rows
  expect(callsText(run([sh(), [{ tool: 'Read', file_path: 'X:/p/readings.mjs' }, {}]]))).toBe('Ran a command, read readings.mjs')
  const six = run([sh(), sh(), [{ tool: 'Bash', command: 'npm test' }, { isError: true }], sh(), sh(), sh()])
  expect([callsText(six), six.failed]).toEqual(['Ran 6 commands, 1 failed', 1])
  expect(callsText(run([sh(), sh()]))).toBe('Ran 2 commands')
  // one file by its name, the same file again still one, several by their count
  expect(callsText(run([[{ tool: 'Read', file_path: '/a/x.mjs' }, {}], [{ tool: 'Read', file_path: '/a/x.mjs', offset: 9 }, {}]]))).toBe('Read x.mjs')
  expect(callsText(run([[{ tool: 'Read', file_path: '/a/x.mjs' }, {}], [{ tool: 'Read', file_path: '/a/y.mjs' }, {}], sh()]))).toBe('Read 2 files, ran a command')
  expect(callsText(run([[{ tool: 'Edit', file_path: '/a/x.mjs', old_string: 'a', new_string: 'b' }, {}], [{ tool: 'Write', file_path: '/a/y.mjs', content: 'c' }, {}]]))).toBe('Edited 2 files')
  expect(callsText(run([[{ tool: 'Grep', pattern: 'workFile' }, {}]]))).toBe('Searched for workFile')
  expect(callsText(run([[{ tool: 'Grep', pattern: 'a' }, {}], [{ tool: 'Glob', pattern: '*.md' }, {}], [{ tool: 'WebSearch', query: 'q' }, {}]]))).toBe('Searched for 3 patterns')
  expect(callsText(run([[{ tool: 'WebFetch', url: 'https://a.example.com/x' }, {}]]))).toBe('Fetched a.example.com')
  expect(callsText(run([[{ tool: 'TodoWrite', todos: [] }, {}], [{ tool: 'SendMessage', to: 'main' }, {}]]))).toBe('Used 2 tools')
  expect(callsText(run([[{ tool: 'Read' }, {}]]))).toBe('Read a file')
  // a refusal is a failure too
  expect(callsText(run([[{ tool: 'Edit', file_path: '/a/x.mjs', old_string: 'a', new_string: 'b' }, { deny: 'no' }]]))).toBe('Edited x.mjs, 1 failed')
  // the lines: an Edit's new_string added and old_string taken out, a Write's content added; a failed edit none
  const lines = run([
    [{ tool: 'Edit', file_path: '/a/x.mjs', old_string: 'a\nb\nc', new_string: 'a\nb' }, {}],
    [{ tool: 'Write', file_path: '/a/y.mjs', content: '1\n2\n3\n4\n' }, {}],
    [{ tool: 'Edit', file_path: '/a/z.mjs', old_string: 'x\ny', new_string: 'z' }, { isError: true }],
  ])
  expect([lines.add, lines.del, lines.failed]).toEqual([6, 3, 1])
  // a part report is no call: the run as it was
  const g = run([sh()])
  expect(callsWith(g, { tool: 'Bash', command: 'node "/p/scripts/config.mjs" part 1 3' }, {})).toBe(g)
  expect([callsText(null), callsText(run([]))]).toEqual(['', ''])
})

test('saidOf, feedCall and feedSaid: a message is its first line; calls join the run before them; the last CARD_ROWS kept, the list handed in left as it was', () => {
  expect(saidOf('Now the tests.\n\nThen the docs.')).toBe('Now the tests.')
  expect(saidOf('\n  ## Part 1 is **done**  \nmore')).toBe('Part 1 is done')
  expect(saidOf('- `npm test` passes')).toBe('npm test passes')
  expect([saidOf(''), saidOf('  \n '), saidOf(undefined), saidOf({ text: 'x' })]).toEqual(['', '', '', ''])
  expect([...saidOf('y'.repeat(400))].length).toBe(SAID_MAX)
  // calls join the run before them; a message ends it
  let feed = feedCall(undefined, { tool: 'Bash', command: 'a' }, {})
  feed = feedCall(feed, { tool: 'Read', file_path: '/a/b.mjs' }, {})
  expect(feed.length).toBe(1)
  const before = feed
  feed = feedSaid(feed, 'Now the tests.')
  expect(before.length).toBe(1)
  feed = feedCall(feed, { tool: 'Bash', command: 'b' }, {})
  expect(feed.map((r: any) => r.said || callsText(r.calls))).toEqual(['Ran a command, read b.mjs', 'Now the tests.', 'Ran a command'])
  // nothing said, or a part report: the list as it was, the same one
  expect(feedSaid(feed, '  ')).toBe(feed)
  expect(feedCall(feed, { tool: 'Bash', command: 'node x/config.mjs part 1 2' }, {})).toBe(feed)
  // the last CARD_ROWS
  expect(CARD_ROWS).toBe(10)
  for (let i = 0; i < 12; i++) feed = feedCall(feedSaid(feed, 'Line ' + i), { tool: 'Read', file_path: '/f' + i }, {})
  expect(feed.length).toBe(CARD_ROWS)
  expect(feed.at(-1).calls.read).toEqual(['f11'])
  expect([feed[0].said, feed[1].calls.read]).toEqual(['Line 7', ['f7']])
})

test('an agent\'s hover card as it is drawn: a placed Box drawn display none, in one hover group with its row, hung from under the heading upward so it lies over no agent; a solid fill; its rows one line each: what it said plain, a run dim with its lines in green and red, the call under way in its colour; none on the terminal or without a task', () => {
  const LONG_ID = 'x'.repeat(80)
  const LONG_SAID = 'Now ' + 'x'.repeat(60) + ' tests.'
  const m = paneModel({ running: [
    { id: 'a1', text: 'reader: read the logs 3m', model: null, on: 'Haiku 5.5 medium', bar: null, full: { task: 'Read the logs of the last three failed runs', rows: [
      { kind: 'calls', text: 'Ran a command, read readings.mjs', add: 0, del: 0 },
      { kind: 'said', text: 'Now the tests.' },
      { kind: 'calls', text: 'Ran 6 commands, 1 failed', add: 56, del: 67 },
      { kind: 'calls', text: 'Edited a.mjs', add: 0, del: 4 },
      { kind: 'now', text: 'Running node tests and kit tests' },
    ] } },
    // not spawned yet: no id, nothing to press, a card all the same
    { id: null, text: 'implementer: the band row 1m', model: null, on: '', bar: null, full: { task: 'The band row', rows: [] } },
    // no description, and its run ended
    { id: LONG_ID, text: 'tester 1m', model: null, on: '', bar: null, full: { task: '', rows: [{ kind: 'said', text: LONG_SAID }, { kind: 'calls', text: 'Edited readings.mjs', add: 2, del: 0 }] } },
    // no task kept, or rows that are no texts: no card
    { id: 'a4', text: 'verifier 1m', model: null, on: '', bar: null },
    { id: 'a5', text: 'researcher 1m', model: null, on: '', bar: null, full: { task: '', rows: [{ kind: 'said', text: '' }, null, 7] } },
  ] as any })
  const tree = nodes(paneView(TABLE, m, { surface: 'desktop', onAgent: () => {} }))
  const rgba = (hex: string, a: number) => { const v = parseInt(hex.slice(1), 16); return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')' }
  const cards = tree.filter(n => n.type === 'Box' && n.props.display === 'none')
  const hashed = cards[2].props.hover.scope
  expect(cards.map(c => [c.props.position, c.props.bottom, c.props.left, c.props.right, c.props.top, c.props.minWidth, c.props.padding, c.props.backgroundColor, c.props.borderStyle, c.props.borderColor, c.props.hover])).toEqual([
    ['absolute', 0, 0, 0, undefined, 0, 1, CARD_FILL, 'round', rgba(PALETTE[0], CARD_EDGE), { scope: 'pacing-agent-a1', display: 'flex' }],
    ['absolute', 0, 0, 0, undefined, 0, 1, CARD_FILL, 'round', rgba(PALETTE[1], CARD_EDGE), { scope: 'pacing-agent-row-1', display: 'flex' }],
    ['absolute', 0, 0, 0, undefined, 0, 1, CARD_FILL, 'round', rgba(PALETTE[2], CARD_EDGE), { scope: hashed, display: 'flex' }],
  ])
  // the fill lets nothing through, and a scope is one to 64 characters: an id too long for one is hashed
  expect(CARD_FILL).toMatch(/^#[0-9a-f]{6}$/)
  expect(hashed).toMatch(/^pacing-agent-[0-9a-z]+$/)
  expect(hashed.includes(LONG_ID)).toBe(false)
  for (const c of cards) expect(c.props.hover.scope.length >= 1 && c.props.hover.scope.length <= 64).toBe(true)
  expect(new Set(cards.map(c => c.props.hover.scope)).size).toBe(3)
  // what it holds (0.9.84): the task bold, then a caption of one line to a row; a run with lines is a row of
  // its words and the figures beside them
  const textsIn = (n: any): any[] => (n.type === 'Text' ? [n] : [n.props.children].flat().filter(Boolean).flatMap(textsIn))
  const drawn = (c: any) => c.props.children.map((ch: any) => textsIn(ch).map((t: any) => [String(t.props.children).replace(/\u200b/g, ''), t.props.weight, t.props.size, t.props.color, t.props.maxLines]))
  expect(drawn(cards[0])).toEqual([
    [['Read the logs of the last three failed runs', 'bold', undefined, CARD_TEXT, undefined]],
    [['Ran a command, read readings.mjs', undefined, 'caption', CARD_DIM, 1]],
    [['Now the tests.', undefined, 'caption', CARD_TEXT, 1]],
    [['Ran 6 commands, 1 failed', undefined, 'caption', CARD_DIM, 1], ['\u00a0\u00a0+56', undefined, 'caption', CARD_ADD, undefined], ['\u00a0−67', undefined, 'caption', CARD_DEL, undefined]],
    [['Edited a.mjs', undefined, 'caption', CARD_DIM, 1], ['\u00a0\u00a0−4', undefined, 'caption', CARD_DEL, undefined]],
    [['Running node tests and kit tests', undefined, 'caption', PALETTE[0], 1]],
  ])
  expect([CARD_ADD, CARD_DEL, CARD_DIM].every(c => c !== CARD_TEXT)).toBe(true)
  // the words of a run with lines give way first; the figures keep their room
  const withLines = cards[0].props.children[4]
  expect([withLines.type, withLines.props.flexDirection, withLines.props.minWidth, withLines.props.children[0].props.flexShrink, withLines.props.children[0].props.minWidth]).toEqual(['Box', 'row', 0, 1, 0])
  expect(cards[1].props.children.map((t: any) => t.props.children)).toEqual(['The band row'])
  // a run that ended: nothing in the agent's colour; long runs breakable
  expect(drawn(cards[2]).flat().map((t: any) => t[3])).toEqual([CARD_TEXT, CARD_DIM, CARD_ADD])
  expect(cards[2].props.children[0].props.children).toBe(breakable(LONG_SAID))
  expect(breakable(LONG_SAID)).not.toBe(LONG_SAID)
  // where they hang: one Box without height of its own under the heading, before every row, so a card is painted over
  // what is drawn before it (the heading, the section above) and no agent's row lies under one
  const anchor = tree.find(n => n.type === 'Box' && [n.props.children].flat().includes(cards[0]))
  expect([anchor.props.position, anchor.props.minWidth, anchor.props.children.length]).toEqual(['relative', 0, 3])
  const top = tree.find(n => n.type === 'Box' && [n.props.children].flat().includes(anchor))
  expect(top.props.children.map((c: any) => (c === anchor ? 'cards' : c.props.children))).toEqual(['▸ AGENTS AT WORK', 'cards'])
  expect(tree.indexOf(cards[2])).toBeLessThan(tree.findIndex(n => n.type === 'Svg' && n.props.alt === 'An agent at work'))
  // the rows: one group with its card; lit where a press opens it; a row without a card as before
  const rows = tree.filter(n => n.type === 'Box' && [n.props.children].flat().some((c: any) => c && c.type === 'Svg' && c.props.alt === 'An agent at work'))
  expect(rows.map(r => [r.props.key, r.props.hover])).toEqual([
    ['pacing-agent-box-a1', { scope: 'pacing-agent-a1', backgroundColor: rgba(PALETTE[0], AGENT_HOVER) }],
    [undefined, { scope: 'pacing-agent-row-1' }],
    ['pacing-agent-box-' + LONG_ID, { scope: hashed, backgroundColor: rgba(PALETTE[2], AGENT_HOVER) }],
    ['pacing-agent-box-a4', { backgroundColor: rgba(PALETTE[3], AGENT_HOVER) }],
    ['pacing-agent-box-a5', { backgroundColor: rgba(PALETTE[4], AGENT_HOVER) }],
  ])
  // nothing draws past the pane: every Box of the section gives way
  for (const b of nodes(top)) if (b.type === 'Box') expect(b.props.minWidth).toBe(0)
  // the terminal has no pointer over a row: no card, no group
  const term = nodes(paneView(TABLE, m, { surface: 'terminal', onAgent: () => {} }))
  expect(term.filter(n => n.type === 'Box' && (n.props.display || n.props.position || n.props.hover)).length).toBe(0)
  expect(term.some(n => n.type === 'Text' && /Ran a command|Now the tests/.test(String(n.props.children)))).toBe(false)
  // no row with a task: the heading as it was, nothing placed
  const bare = nodes(paneView(TABLE, paneModel({ running: [{ id: 'a4', text: 'verifier 1m', model: null, on: '', bar: null }] as any }), { surface: 'desktop', onAgent: () => {} }))
  expect(bare.filter(n => n.type === 'Box' && (n.props.display || n.props.position)).length).toBe(0)
})

test('the hover card in a session: the description whole, what the agent said (its steps\' answers) and its runs of calls between, the call under way last while it runs; counts, failures and lines; nothing read for it; the session\'s own calls add none; a resumed agent starts a new list; the store keeps none of it', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  on('agent.spawn', (_: unknown, e: any) => ({ model: 'claude-opus-5-5', agentId: e.resume ? e.resume.agentId : 'ag1' }))
  on('agent.list', () => ({ value: [{ id: 'ag1', status: 'running', description: '', type: 'x' }] }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  // a call held open until the test lets it end, to see it under way; one refused
  let hold: (() => void) | null = null
  on('tool.call', async (_: unknown, e: any) => {
    if (e.command === 'npm run slow') await new Promise<void>(res => { hold = res })
    return e.command === 'npm run broken' ? { result: {}, text: 'fail', isError: true } : { result: {}, text: 'ran' }
  })
  let say = ''
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: say, toolUses: [], stopReason: 'end_turn', usage: null } as any })
  let reads = 0
  on('session.messages', () => { reads++; return { value: [] } })
  const kept: Record<string, any> = {}
  on('session.id', () => ({ value: 'local_s1' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', (_: unknown, e: any) => { kept[e.key] = JSON.parse(JSON.stringify(e.value)); return { value: undefined } })
  const DESC = 'Rework the whole settings page so that every toggle is saved at once and the page says so'
  const PROMPT = 'Pacing plugin, repo X:\\pacing. **You are the implementer.** ' + 'Every toggle saves at once. '.repeat(20)
  // the card as drawn: its lines in order, each with its colour
  const card = async () => {
    const ui = await $.ui.mount(PANE)
    const boxes = (await drawnBoxes(ui)).filter(b => b.display === 'none')
    const lines = (await drawnCards(ui))[0] ?? []
    await ui.unmount()
    return { boxes: boxes.length, lines: lines.map(l => [l[0], l[1]]), rows: lines.slice(1).map(l => l[0]) }
  }
  const step = async (answer: string, i: number) => { say = answer; for await (const _ of ($.turn as any).step({ turnId: 'ta', index: i, messageCount: 1, model: 'claude-opus-5-5', agentId: 'ag1' })) { /* drained */ } }
  const call = (e: any) => $.tool.call({ ...e, agentId: 'ag1' } as any)
  await $.session.measure(measure(10))
  await $.agent.spawn({ prompt: PROMPT, description: DESC, subagentType: 'pacing:implementer', model: 'opus', background: true } as any)
  let c = await card()
  expect(c.boxes).toBe(1)
  expect(c.lines).toEqual([[DESC, CARD_TEXT]])
  // the session's own calls and its own steps are none of the agent's; nor those of an agent the module does not know
  await $.tool.call({ tool: 'Read', file_path: '/a/main.mjs' } as any)
  await $.tool.call({ tool: 'Bash', command: 'git status', description: 'The session looks at the tree' } as any)
  say = 'The session says this.'
  for await (const _ of ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, model: 'claude-opus-5-5' })) { /* drained */ }
  await $.tool.call({ tool: 'Read', file_path: '/a/nested.mjs', agentId: 'ag9' } as any)
  expect((await card()).lines).toEqual([[DESC, CARD_TEXT]])
  // the picture: a run, what it said, a run with a failure and its lines, ...
  await step('', 0)
  await call({ tool: 'Bash', command: 'node config.mjs start implementer' })
  await call({ tool: 'Read', file_path: 'X:\\pacing\\pacing\\hooks\\readings.mjs', offset: 2240, limit: 200 })
  await step('Now the tests.\n\nThe kit first.', 1)
  await call({ tool: 'Bash', command: 'npm test' })
  await call({ tool: 'Bash', command: 'npm run broken' })
  await call({ tool: 'Edit', file_path: '/x/hooks/readings.test.ts', old_string: 'a\nb\nc', new_string: 'd\ne' })
  await call({ tool: 'Write', file_path: '/x/hooks/new.mjs', content: '1\n2\n3\n' })
  // a part report is no call
  await call({ tool: 'Bash', command: 'node "/p/skills/pacing/scripts/config.mjs" part 1 2' })
  await step('**Now docs edits.**', 2)
  c = await card()
  expect(c.rows).toEqual(['Ran a command, read readings.mjs', 'Now the tests.', 'Ran 2 commands, edited 2 files, 1 failed', '\u00a0\u00a0+5', '\u00a0−3', 'Now docs edits.'])
  expect(c.lines.slice(1).map(l => l[1])).toEqual([CARD_DIM, CARD_TEXT, CARD_DIM, CARD_ADD, CARD_DEL, CARD_TEXT])
  // a call under way: last, in the agent's colour, until it ends; then it joins its run
  let done: Promise<unknown> = call({ tool: 'Bash', command: 'npm run slow', description: 'Run node tests and kit tests' })
  await clock.settle()
  c = await card()
  expect(c.lines.at(-1)).toEqual(['Running node tests and kit tests', PALETTE[0]])
  hold!()
  await done
  c = await card()
  expect(c.lines.at(-1)).toEqual(['Ran a command', CARD_DIM])
  // nothing was read for the card
  expect(reads).toBe(0)
  // the last CARD_ROWS: the oldest go
  for (let i = 0; i < 6; i++) { await step('Line ' + i, 3 + i); await call({ tool: 'Read', file_path: '/a/f' + i + '.mjs' }) }
  c = await card()
  expect(c.rows.length).toBe(CARD_ROWS)
  expect(c.rows.slice(-2)).toEqual(['Line 5', 'Read f5.mjs'])
  // the store keeps the agent without its rows, and without the brief
  await clock.advance(1000)
  expect(kept['agents:local_s1'].map((a: any) => [a.id, a.description, ['feed', 'under', 'steps', 'brief'].filter(k => k in a)])).toEqual([['ag1', DESC, []]])
  expect(JSON.stringify(kept)).not.toMatch(/Line 5|Now the tests|Every toggle|"feed"|"under"|"brief"/)
  // it ends while a call is under way: its done row keeps the card, the run as it was, none under way
  done = call({ tool: 'Bash', command: 'npm run slow' })
  await clock.settle()
  expect((await card()).rows.at(-1)).toBe('Running npm run slow')
  await clock.advance(30000)
  await $.turn.complete({ ...turn('claude-opus-5-5', 0.01, 'ag1'), answer: 'done' })
  await clock.settle()
  c = await card()
  expect(c.boxes).toBe(1)
  expect(c.lines[0][0]).toBe(DESC)
  expect(c.rows.at(-1)).toBe('Read f5.mjs')
  expect(c.lines.slice(1).some(l => l[1] === PALETTE[0])).toBe(false)
  hold!()
  await done
  // sent another and resumed by the engine: the message's summary, and a list of its own
  await $.tool.call({ tool: 'SendMessage', to: 'ag1', summary: 'The tests', message: 'Now update the tests.' } as any)
  await $.agent.spawn({ prompt: 'Now update the tests.', description: DESC, subagentType: 'pacing:implementer', resume: { agentId: 'ag1' } } as any)
  c = await card()
  expect(c.lines).toEqual([['The tests', CARD_TEXT]])
  await call({ tool: 'Glob', pattern: 'tests/*.test.mjs' })
  expect((await card()).lines).toEqual([['The tests', CARD_TEXT], ['Searched for tests/*.test.mjs', CARD_DIM]])
})

// the user's word: "do agent switch color when one is finished, please keep
// same colors"
test('freeSlot: the lowest slot not in use; a row is coloured by its slot, not its place: its tag, its robot, its hover and its card; without one by its place as before; the transcript pane by its agent\'s', () => {
  expect(freeSlot([])).toBe(0)
  expect(freeSlot([0, 1, 2])).toBe(3)
  expect(freeSlot([1, 2])).toBe(0)
  expect(freeSlot([0, 2, undefined, null])).toBe(1)
  const rgba = (hex: string, a: number) => { const v = parseInt(hex.slice(1), 16); return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')' }
  // the first agent ended: the two still running lead, its done row after them
  const m = paneModel({ running: [
    { id: 'a2', text: 'verifier 2m', model: null, on: 'Haiku 5.5', bar: null, slot: 1, full: { task: 'The suite', steps: [], step: '' } },
    { id: 'a3', text: 'tester 1m', model: null, on: 'Haiku 5.5', bar: null, slot: 2 },
    { id: 'a1', done: true, text: 'reader ✓ done · 3m', model: null, on: 'Haiku 5.5', bar: null, slot: 0 },
    // one past the palette's end goes round; one without a slot by its place
    { id: 'a8', text: 'eighth 1m', model: null, on: 'Haiku 5.5', bar: null, slot: PALETTE.length + 1 },
    { id: 'a9', text: 'old 1m', model: null, on: 'Haiku 5.5', bar: null },
  ] as any })
  expect(m.running.map((x: any) => x.slot)).toEqual([1, 2, 0, PALETTE.length + 1, undefined])
  const tree = nodes(paneView(TABLE, m, { surface: 'desktop', onAgent: () => {} }))
  const slots = [1, 2, 0, PALETTE.length + 1, 4]
  expect(tree.filter(n => n.type === 'Text' && n.props.children === 'Haiku 5.5').map(n => n.props.color)).toEqual(slots.map(k => PALETTE[k % PALETTE.length]))
  // (the done one a check mark in its robot's place, 0.9.91)
  expect(tree.filter(n => n.type === 'Svg' && n.props.alt === 'An agent at work').map(n => n.props.source)).toEqual(slots.filter((_, i) => i !== 2).map(k => robotSvg(PALETTE[k % PALETTE.length], k)))
  expect(tree.filter(n => n.type === 'Svg' && n.props.alt === 'An agent done').map(n => n.props.source)).toEqual([checkSvg()])
  expect(tree.filter(n => n.type === 'Box' && String(n.props.key).startsWith('pacing-agent-box-')).map(n => n.props.hover.backgroundColor)).toEqual(slots.map(k => rgba(PALETTE[k % PALETTE.length], AGENT_HOVER)))
  expect(tree.filter(n => n.type === 'Box' && n.props.display === 'none').map(n => n.props.borderColor)).toEqual([rgba(PALETTE[1], CARD_EDGE)])
  // the palette: seven cool colours, none a level's (0.9.81: no amber, no pink)
  expect(PALETTE).toEqual(['#22d3ee', '#a78bfa', '#0d9488', '#6366f1', '#34d399', '#60a5fa', '#94a3b8'])
  expect(new Set(PALETTE).size).toBe(7)
  expect(PALETTE.filter(c => [LEVEL_COLORS.over, LEVEL_COLORS.throttle, LEVEL_COLORS.stop, '#f472b6'].includes(c))).toEqual([])
  // the transcript pane: its agent's colour, the section's own without a slot
  const status = (v: any) => nodes(agentTranscriptView(TABLE, v, { surface: 'desktop' })).find(n => n.type === 'Text' && n.props.children === 'Running · Haiku 5.5').props.color
  expect(status({ title: 'The suite', status: 'Running · Haiku 5.5', rows: [], slot: 2 })).toBe(PALETTE[2])
  expect(status({ title: 'The suite', status: 'Running · Haiku 5.5', rows: [] })).toBe(ACCENTS.agents)
})

test('an agent keeps its colour and robot as another ends: of three the first ends and the other two stay as they were; a new one takes the next free slot, and the freed one once the done row is gone', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let n = 0
  on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'ag' + (++n) }))
  let live = ['ag1', 'ag2', 'ag3']
  on('agent.list', () => ({ value: live.map(id => ({ id, status: 'running', description: '', type: 'x' })) }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  on('tool.call', () => ({ result: {} }))
  const rgba = (hex: string, a: number) => { const v = parseInt(hex.slice(1), 16); return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')' }
  const lit = (k: number) => rgba(PALETTE[k], AGENT_HOVER)
  // each agent's row in the pane, in order: its id with the colour under it, and its robot as drawn
  const drawn = async () => {
    const ui = await $.ui.mount(PANE)
    const rows = (await drawnBoxes(ui)).filter(b => String(b.key).startsWith('pacing-agent-box-')).map(b => [String(b.key).slice('pacing-agent-box-'.length), b.hover.backgroundColor])
    const robots = (await ui.findAll({ type: 'Svg' })).filter((v: any) => /^An agent (at work|done)$/.test(v.props?.alt)).map((v: any) => v.props.source)
    await ui.unmount()
    return { rows, robots }
  }
  await $.session.measure(measure(10))
  for (const what of ['read the logs', 'run the suite', 'write the notes']) {
    await spawn($, 'pacing:reader', 'opus', true, what)
    await clock.advance(1000)
  }
  const before = await drawn()
  expect(before.rows).toEqual([['ag1', lit(0)], ['ag2', lit(1)], ['ag3', lit(2)]])
  expect(new Set(before.robots).size).toBe(3)
  // the first ends: its done row goes under the two that run, and every row is as it was
  await $.turn.complete(turn('claude-opus-5-5', 0.01, 'ag1'))
  await clock.settle()
  live = ['ag2', 'ag3']
  const after = await drawn()
  expect(after.rows).toEqual([['ag2', lit(1)], ['ag3', lit(2)], ['ag1', lit(0)]])
  // (the done one's robot a check mark, 0.9.91)
  expect(after.robots).toEqual([before.robots[1], before.robots[2], checkSvg()])
  // a new one while that done row shows: the next free slot, not the first agent's
  live = ['ag2', 'ag3', 'ag4']
  await spawn($, 'pacing:reader', 'opus', true, 'check the links')
  expect((await drawn()).rows).toEqual([['ag2', lit(1)], ['ag3', lit(2)], ['ag4', lit(3)], ['ag1', lit(0)]])
  // the done row's minute over: its slot is free, and the next agent has it; the others still theirs
  await clock.advance(TASK_DONE_FOR + 1000)
  live = ['ag2', 'ag3', 'ag4', 'ag5']
  await spawn($, 'pacing:reader', 'opus', true, 'read the diff')
  expect((await drawn()).rows).toEqual([['ag2', lit(1)], ['ag3', lit(2)], ['ag4', lit(3)], ['ag5', lit(0)]])
})

// ---- Compact, in the pane's Context section ----

// the engine beneath: a compaction that answers when the test lets it
const paneCompact = (on: any) => {
  const seen = { compacts: [] as string[], toasts: [] as string[], release: () => {} }
  const held = new Promise<void>(r => { seen.release = r })
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  on('session.compact', async (_: unknown, e: any) => {
    seen.compacts.push(e.instructions)
    await held
    return { messages: [{ role: 'assistant', text: 'the summary', toolUses: [] }], tokensBefore: 300000, tokensAfter: 40000 }
  })
  return seen
}
const compactButton = async (ui: any) => (await ui.findAll({ type: 'Button' })).find((b: any) => (b.key ?? b.props?.key) === 'pacing-pane-compact')

test('the pane offers Compact from 300 000 tokens, not at 299 999; its press compacts with the instructions, and a second press while it runs does nothing', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = paneCompact(on)
  await $.session.measure(measure(10, [], 299999))
  let ui = await $.ui.mount(PANE)
  expect(await compactButton(ui)).toBeFalsy()
  await ui.unmount()
  await $.session.measure(measure(10, [], 300000))
  ui = await $.ui.mount(PANE)
  const button = await compactButton(ui)
  expect(button.label ?? button.props?.label).toBe('Compact')
  // (no row above the prompt at this size: the pane's button alone)
  expect((await bandText($)).text).toBe(undefined)
  await ui.press({ key: 'pacing-pane-compact' })
  await ui.press({ key: 'pacing-pane-compact' })
  await clock.advance(1)
  expect(seen.compacts).toEqual([COMPACT_INSTRUCTIONS])
  await ui.unmount()
  // while it runs the button says so, and a press on it is nothing
  ui = await $.ui.mount(PANE)
  const running = await compactButton(ui)
  expect(running.label ?? running.props?.label).toBe('Compacting…')
  await ui.press({ key: 'pacing-pane-compact' })
  await clock.advance(1)
  expect(seen.compacts.length).toBe(1)
  await ui.unmount()
  seen.release()
  await clock.advance(1)
  await clock.settle()
  expect(seen.toasts).toEqual(['🗜️ compacted from 300k to 40k tokens.'])
  // compacted: the session is small again, and the button is gone
  ui = await $.ui.mount(PANE)
  expect(await compactButton(ui)).toBeFalsy()
  await ui.unmount()
  // grown again: offered again, and a press compacts again
  await $.session.measure(measure(10, [], 310000))
  ui = await $.ui.mount(PANE)
  await ui.press({ key: 'pacing-pane-compact' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.compacts.length).toBe(2)
  expect(PANE_COMPACT_AT).toBe(300000)
})

test('Compact in the pane, as drawn: in the Context section with or without a breakdown; on the terminal a line of text', () => {
  expect(paneModel({ tokens: 300000 }).compact).toBe('offer')
  expect(paneModel({ tokens: 299999 }).compact).toBe(null)
  expect(paneModel({}).compact).toBe(null)
  expect(paneModel({ tokens: 120000, compacting: true }).compact).toBe('running')
  // without a measure yet, the breakdown's own total
  const bd = { totalTokens: 310000, maxTokens: 1000000, percentage: 31, categories: [] }
  expect(paneModel({ bd }).compact).toBe('offer')
  // the measure where there is one (after a compaction it is the smaller)
  expect(paneModel({ bd, tokens: 40000 }).compact).toBe(null)
  const keys = (m: any, surface: string) => nodes(paneView(TABLE, m, { surface })).filter(n => n.type === 'Button').map(n => n.props.key + ': ' + (n.props.label ?? [n.props.children].flat().map((c: any) => (c && c.props ? c.props.children : c)).join('')))
  expect(keys(paneModel({ bd }), 'desktop')).toEqual(['pacing-pane-compact: Compact', 'pacing-pane-refresh: Refresh'])
  expect(keys(paneModel({ tokens: 300000 }), 'desktop')).toEqual(['pacing-pane-compact: Compact', 'pacing-pane-refresh: Refresh'])
  expect(keys(paneModel({ bd, compacting: true }), 'desktop')).toEqual(['pacing-pane-compact: Compacting…', 'pacing-pane-refresh: Refresh'])
  expect(keys(paneModel({ bd, tokens: 40000 }), 'desktop')).toEqual(['pacing-pane-refresh: Refresh'])
  // the terminal: no button, the words
  expect(keys(paneModel({ bd }), 'terminal')).toEqual(['pacing-pane-refresh: Refresh'])
  const words = (m: any) => nodes(paneView(TABLE, m, { surface: 'terminal' })).filter(n => n.type === 'Text').map(n => n.props.children)
  expect(words(paneModel({ bd }))).toContain('/compact cuts it.')
  expect(words(paneModel({ bd, compacting: true }))).toContain('Compacting…')
  expect(words(paneModel({ bd, tokens: 40000 }))).not.toContain('/compact cuts it.')
})

test('the pane\'s Compact where the direct call is refused: /compact as if typed, the row\'s own way', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const toasts: string[] = [], runs: string[] = []
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('session.compact', () => { throw new Error('pacing: $.session.compact: not available in a headless (-p / SDK) session yet') })
  on('command.run', (_: unknown, e: any) => (runs.push('/' + e.command + ' ' + e.args), { text: '' }))
  await $.session.measure(measure(10, [], 350000))
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'pacing-pane-compact' })
  await clock.advance(1)
  await ui.unmount()
  expect(runs).toEqual(['/compact ' + COMPACT_INSTRUCTIONS])
  expect(toasts).toEqual(['🗜️ compacted.'])
})

// a colour of the yellow, orange, red run (the white #f8fafc is not one)
const RUN_HUE = /#f[4-79ab][0-9a-f]{4}/

test('colours by points over the line: from the normal colour at the line blending to yellow at 5 over, then orange and red at 30; a bar\'s cells the same', () => {
  expect(OVER_CALM).toBe(5)
  expect(OVER_RED).toBe(30)
  const X = '#22d3ee'
  expect(overText(null)).toBe(null)
  expect(overText(-10, X)).toBe(null)
  expect(overText(0, X)).toBe(null)
  // without a colour to blend from: none up to 5
  expect(overText(2.5)).toBe(null)
  // with one: a blend from it to yellow at 5, 30% of it kept in every shade (OVER_KEEP)
  expect([X, YELLOW, null]).not.toContain(overText(2.5, X))
  expect(OVER_KEEP).toBe(0.3); expect(kept(YELLOW, null)).toBe(YELLOW); expect(overText(5, X)).toBe(kept(YELLOW, X))
  expect(overText(6)).toBe(overShade(6))
  expect(overText(6, X)).toBe(kept(overShade(6), X))
  expect(overShade(5)).toBe(YELLOW)
  expect(overShade(0)).toBe(YELLOW)
  expect(overShade(17.5)).toBe(ORANGE)
  expect(overShade(30)).toBe('#f43f5e')
  expect(overShade(60)).toBe('#f43f5e')
  // between the stops: blends
  expect([YELLOW, ORANGE, '#f43f5e']).not.toContain(overShade(10))
  expect([YELLOW, ORANGE, '#f43f5e']).not.toContain(overShade(25))
  const lit = (s: string) => [...s.matchAll(/z" fill="(#[0-9a-f]{6})"\/>/g)].map(m => m[1])
  const plain = lit(barSvg([{ pct: 100, color: LEVEL_COLORS.ok }], null))
  // a bar under its line: its own colours, none of the run
  const under = barSvg([{ pct: 60, color: LEVEL_COLORS.ok }], 73.3)
  expect(lit(under)).toEqual(plain.slice(0, lit(under).length))
  for (const c of [YELLOW, ORANGE, '#f43f5e']) expect(under).not.toContain(c)
  // 4 past it: the cells up to the line their own, the one past it on the way to yellow
  const four = barSvg([{ pct: 64, color: LEVEL_COLORS.ok }], 60)
  expect(lit(four).slice(0, 22)).toEqual(plain.slice(0, 22))
  expect(lit(four)[22]).toBe(overText(2.5, plain[22]))
  for (const c of [YELLOW, ORANGE, '#f43f5e']) expect(four).not.toContain(c)
  // far past: the blend, then from yellow at 5 past to red at the far end
  const far = barSvg([{ pct: 100, color: LEVEL_COLORS.ok }], 60)
  expect(lit(far).slice(0, 22)).toEqual(plain.slice(0, 22))
  expect(lit(far)[22]).toBe(overText(2.5, plain[22]))
  expect(lit(far)[23]).toBe(kept(overShade((23 + 0.5) / 36 * 100 - 60), plain[23]))
  expect(far).toContain(kept('#f43f5e', plain[35]))
  // the loud bar (the per-model meter) on its own scale: the band over its
  // line from HUD at the line, yellow at 20 over, red from 80; the line, its tag and arrow always BUDGET_LINE
  expect(barSvg([{ pct: 76, color: LEVEL_COLORS.ok }], 73.3, 480, 34, true)).toContain('fill="' + premText(76 - 73.3, HUD) + '" fill-opacity="0.22"/>')
  expect(barSvg([{ pct: 100, color: LEVEL_COLORS.ok }], 70, 480, 34, true)).toContain('fill="' + premText(30, HUD) + '" fill-opacity="0.22"/>')
  expect(barSvg([{ pct: 100, color: LEVEL_COLORS.ok }], 20, 480, 34, true)).toContain('fill="' + premText(80, HUD) + '" fill-opacity="0.22"/>')
  // every budget line one white, however far over: #eeeeee (0.9.49)
  expect(BUDGET_LINE).toBe('#eeeeee')
  for (const [pct, line] of [[76, 73.3], [100, 70], [100, 20]]) {
    const svg = barSvg([{ pct, color: LEVEL_COLORS.ok }], line, 480, 34, true)
    expect(svg).toContain('rx="2" fill="' + BUDGET_LINE + '"/><text')
    expect((svg.match(new RegExp('fill="' + BUDGET_LINE + '"', 'g')) || []).length).toBe(3)
  }
  for (const [pct, line] of [[50, 73.3], [64, 60], [100, 20]]) expect(barSvg([{ pct, color: LEVEL_COLORS.ok }], line)).toContain('fill="' + BUDGET_LINE + '" filter=')
})

test('the pane\'s texts by points over: the week\'s words in its band\'s colour (0.9.91), 3 over amber, 10 over orange; Fable 40 over yellow', () => {
  const base = { all: 50, line: 60, level: 'ok', premiumLabel: 'Fable 5.2' }
  const texts = (j: any) => nodes(paneView(TABLE, paneModel({ j }), { surface: 'desktop' })).filter(n => n.type === 'Text')
  const find = (j: any, what: string) => texts(j).find(n => String(n.props.children).includes(what))
  const colorOf = (j: any, what: string) => { const n = find(j, what); return n && n.props.color }
  // on the line: the normal colours
  const on = { ...base, all: 60, level: 'ok', weekLevel: 'ok', premium: 60 }
  expect(colorOf(on, 'Within budget')).toBe(SUCCESS_HEX)
  // a little over: the week's words amber; Fable's has no words (its bar shows it)
  const little = { ...base, all: 63, level: 'over', weekLevel: 'over', premium: 64 }
  expect(colorOf(little, 'Close to budget')).toBe(toneShade(3))
  // over by 10: the week's words orange; Fable's on its own scale, half way to yellow
  const ten = { ...base, all: 70, level: 'throttle', weekLevel: 'throttle', premium: 70, premiumHeld: true }
  expect(colorOf(ten, 'Over budget · +10')).toBe(toneShade(10))
  expect(colorOf(ten, 'saved for hard tasks. Other')).toBe(premText(10, DIM_HEX))
  expect(colorOf(ten, '70%')).toBe(overText(10, sweepAt(LEVEL_COLORS.ok, 0.7)))
  // Fable 40 over: yellow, bold, with its mark
  const forty = find({ ...base, premium: 100, premiumHeld: true }, 'saved for hard tasks. Other')
  expect([forty.props.color, forty.props.weight, String(forty.props.children).startsWith('▲')]).toEqual([premText(40, DIM_HEX), 'semibold', true])
})

test('Fable\'s own colours: from its normal colours at the line blending to yellow at 20 over, yellow to 40, orange by 60, red from 80; the weekly meter keeps its scale', () => {
  expect([PREM_CALM, PREM_YELLOW, PREM_RED]).toEqual([20, 40, 80])
  const X = '#22d3ee'
  expect(premText(null)).toBe(null)
  expect(premText(0, X)).toBe(null)
  expect(premText(10)).toBe(null)
  expect([X, YELLOW, null]).not.toContain(premText(10, X))
  expect(premText(20, X)).toBe(kept(YELLOW, X))
  expect(premText(21)).toBe(YELLOW)
  expect(premShade(30)).toBe(YELLOW)
  expect(premShade(40)).toBe(YELLOW)
  expect([YELLOW, ORANGE, '#f43f5e']).not.toContain(premShade(50))
  expect(premShade(60)).toBe(ORANGE)
  expect([YELLOW, ORANGE, '#f43f5e']).not.toContain(premShade(70))
  expect(premShade(80)).toBe('#f43f5e')
  expect(premShade(95)).toBe('#f43f5e')
  const run = [YELLOW, ORANGE, '#f43f5e']
  // the pane, Fable `by` points over a line at 5 while the week is calm
  const at = (by: number) => {
    const j = { all: 4, line: 5, level: 'ok', weekLevel: 'ok', premium: 5 + by, premiumHeld: true, premiumLabel: 'Fable 5.2' }
    const view = nodes(paneView(TABLE, paneModel({ j }), { surface: 'desktop' }))
    const texts = view.filter(n => n.type === 'Text')
    const figure = texts.filter(n => n.props.children === Math.round(5 + by) + '%').pop()
    const note = texts.find(n => String(n.props.children).includes('saved for hard tasks. Other'))
    const svg = view.find(n => n.type === 'Svg' && String(n.props.alt).startsWith('Fable 5.2')).props.source
    return { figure: figure.props.color, note, svg }
  }
  // 10 over: half way to yellow everywhere, none of the run itself, the words not bold
  const ten = at(10)
  expect(ten.svg).toContain('>OVER +10<')
  expect(ten.svg).toContain('fill="' + premText(10, HUD) + '" fill-opacity="0.22"/>')
  for (const c of run) expect(ten.svg).not.toContain(c)
  expect(run).not.toContain(ten.figure)
  expect(ten.note.props.color).toBe(premText(10, DIM_HEX))
  expect(ten.note.props.weight).toBe(undefined)
  expect(String(ten.note.props.children).startsWith('▲')).toBe(false)
  // 30 over: yellow
  const thirty = at(30)
  expect(thirty.figure).toBe(premText(30, sweepAt(LEVEL_COLORS.ok, 0.35)))
  expect(thirty.note.props.color).toBe(premText(30, DIM_HEX))
  expect(thirty.note.props.weight).toBe('semibold')
  expect(thirty.svg).toContain('fill="' + premText(30, HUD) + '" fill-opacity="0.22"/>')
  // 50: between yellow and orange; 60: orange; 70: between orange and red
  expect(at(50).figure).toBe(premText(50, sweepAt(LEVEL_COLORS.ok, 0.55)))
  expect(run).not.toContain(at(50).figure)
  expect(at(60).figure).toBe(premText(60, sweepAt(LEVEL_COLORS.ok, 0.65)))
  expect(at(60).svg).toContain('fill="' + premText(60, HUD) + '" fill-opacity="0.22"/>')
  expect(at(70).figure).toBe(premText(70, sweepAt(LEVEL_COLORS.ok, 0.75)))
  expect(run).not.toContain(at(70).figure)
  // 80 and 95: red
  expect(at(80).figure).toBe(premText(80, sweepAt(LEVEL_COLORS.ok, 0.85)))
  expect(at(80).svg).toContain('fill="' + premText(80, HUD) + '" fill-opacity="0.22"/>')
  expect(at(95).note.props.color).toBe(premText(95, DIM_HEX))
  // the weekly meter keeps its own scale: 10 over is overShade(10), 30% of the base kept
  const week = nodes(paneView(TABLE, paneModel({ j: { all: 70, line: 60, level: 'throttle', weekLevel: 'throttle' } }), { surface: 'desktop' }))
  expect(week.find(n => n.type === 'Text' && n.props.children === '70%').props.color).toBe(overText(10, sweepAt(LEVEL_COLORS.ok, 0.7)))
  // (the bar, 480 wide; the dial's alt starts with Weekly too)
  expect(week.find(n => n.type === 'Svg' && String(n.props.alt).startsWith('Weekly') && String(n.props.source).includes('width="480"')).props.source).toContain(overText((23 + 0.5) / 36 * 100 - 60, sweepAt(LEVEL_COLORS.ok, 23 / 35)))
})

test('the week over its line in the pane: the bar its colours on the line, blending to yellow by 5 over, past that the run; the headline in its band\'s colour (0.9.91)', () => {
  const view = (all: number, level: string) => nodes(paneView(TABLE, paneModel({ j: { all, line: 60, level, weekLevel: level } }), { surface: 'desktop' }))
  const svgs = (v: any[]) => v.filter(n => n.type === 'Svg' && /^Weekly/.test(String(n.props.alt))).map(n => String(n.props.source))
  const texts = (v: any[]) => v.filter(n => n.type === 'Text' && typeof n.props.color === 'string').map(n => n.props.color)
  // on the line: none of the run, the chip's words green
  const at = view(60, 'ahead')
  for (const s of svgs(at)) expect(s).not.toMatch(RUN_HUE)
  expect(texts(at)).toContain(SUCCESS_HEX)
  // 2.5 over: close to budget, the words half way from green to over budget's colour
  const half = view(62.5, 'over')
  expect(texts(half)).toContain(toneShade(2.5))
  // 5 over: still close, amber; the bar with no orange or red
  const five = view(65, 'over')
  expect(svgs(five).length).toBe(1)
  expect(texts(five)).toContain(toneShade(5))
  for (const s of svgs(five)) for (const c of [ORANGE, '#f43f5e']) expect(s).not.toContain(c)
  // 6 over: over budget, amber toward orange; past 10, far over, orange toward red
  expect(texts(view(66, 'throttle'))).toContain(toneShade(6))
  expect(texts(view(71, 'throttle'))).toContain(toneShade(11))
})

test('the 5-hour window: a bar under the per-model meter, with when it resets and from 85% that heavy work waits; never when it fills (the user\'s word, 0.9.65)', () => {
  const now = Date.parse('2026-11-27T10:00:00Z')
  const j = { all: 50, line: 60, level: 'ok', premium: 40, premiumLabel: 'Fable 5.2', five: 42, fiveReset: '2026-11-27T12:30:00Z' }
  const m = paneModel({ j, now })
  expect(m.meters.map(x => x.label)).toEqual(['Weekly', 'Fable 5.2', '5-hour'])
  expect(m.meters[2]).toEqual({ label: '5-hour', pct: 42, line: null, five: true, kind: 'five', note: 'resets in 2h 30m', lineText: '', reset: 'resets in 2h 30m' })
  expect(paneModel({ j: { ...j, fiveFull: '2026-11-27T11:20:00Z' }, now }).meters[2].note).toBe('resets in 2h 30m')
  expect(FIVE_HOLD).toBe(85)
  expect(paneModel({ j: { ...j, five: 88 }, now }).meters[2].note).toBe('resets in 2h 30m · heavy work waits for the reset')
  // once its reset has passed: 0 until the next reading
  expect(paneModel({ j, now: Date.parse('2026-11-27T13:00:00Z') }).meters[2]).toEqual({ label: '5-hour', pct: 0, line: null, five: true, kind: 'five', note: 'started over; the figure comes with the next reading', lineText: 'started over', reset: '' })
  // no figure, no bar
  expect(paneModel({ j: { ...j, five: null }, now }).meters.map(x => x.label)).toEqual(['Weekly', 'Fable 5.2'])
  // drawn: a bar with no line, and its words
  const view = nodes(paneView(TABLE, m, { surface: 'desktop' }))
  expect(view.some(n => n.type === 'Svg' && String(n.props.alt).startsWith('5-hour 42% used'))).toBe(true)
  expect(view.some(n => n.type === 'Text' && n.props.children === 'resets in 2h 30m')).toBe(true)
})

test('a change of level is a short toast: the change and one step, never the whole advice', () => {
  const was = { level: 'over' }
  const j = { level: 'throttle', levelBy: 'premium', premium: 32, all: 15, line: 20, premiumLabel: 'Fable 5.2', premiumHeld: true, recommend: { label: 'Opus 5.5', effort: 'high' },
    do: 'Fable 5.2\'s meter is at throttle: this session belongs on Opus 5.5 high now, and Fable 5.2 is kept for judgment work; a toast tells the user. no manual change now: the session dispatches everything to Opus 5.5 medium subagents and does itself only what they would get wrong.' }
  const text = levelToastText(was, j)
  // the words by the pane's bands (0.9.91), by the points of the meter that
  // set the level (Fable's 12 over); without the figures, by the level
  expect(text.endsWith('close to budget -> far over budget (Fable\'s meter). Fable 5.2 is kept for hard tasks; pick Opus 5.5 high in the model menu.')).toBe(true)
  expect(text.length).toBeLessThan(140)
  const week = (all: number, level: string) => ({ level, all, line: 20, tierNames: { 2: 'Opus 5.5 medium' } })
  expect(levelToastText(week(23, 'over'), week(27, 'throttle'))).toBe('⚠️ close to budget -> over budget. Most work goes to Opus 5.5 medium subagents.')
  expect(levelToastText(week(27, 'throttle'), week(32, 'throttle'))).toBe('⚠️ over budget -> far over budget. Most work goes to Opus 5.5 medium subagents.')
  expect(levelToastText(week(32, 'throttle'), week(96, 'stop'))).toBe('🔴 far over budget -> the week is nearly used. Wrap up.')
  expect(levelStepText({ level: 'throttle', tierNames: { 2: 'Opus 5.5 medium' } })).toBe('Most work goes to Opus 5.5 medium subagents.')
  // raised to throttle by a trend alone, the work routes as before: nothing said of it (0.9.59)
  expect(levelStepText({ level: 'throttle', routeLevel: 'on pace', tierNames: { 2: 'Opus 5.5 medium' } })).toBe('')
  expect(levelStepText({ level: 'stop', do: 'the week is nearly used; from 100 % the work is charged to extra usage, so go on only with the user\'s word' })).toBe('Past 100% it is charged to extra usage.')
  // below throttle no toast is due, so no step either
  expect(levelStepText({ level: 'ahead' })).toBe('')
  expect(levelStepText({ level: 'over', premiumOut: true, premiumLabel: 'Fable 5.2', recommend: { label: 'Opus 5.5', effort: 'high' } })).toBe('Fable 5.2 is out until the reset; pick Opus 5.5 high in the model menu.')
})

// 0.9.91: the level steps at 5 points over, the band at 5.5 (whole points):
// 5.2 over is throttle and still close to budget, and the toast then names
// the band once, never "close to budget -> close to budget"
test('a level toast names the band once when the step stays inside it, and both bands when it changes', () => {
  const week = (all: number, level: string) => ({ level, all, line: 20, tierNames: { 2: 'Opus 5.5 medium' } })
  const inside = levelToastText(week(23, 'over'), week(25.2, 'throttle'))
  expect(inside).toBe('⚠️ close to budget. Most work goes to Opus 5.5 medium subagents.')
  expect(inside.includes('->')).toBe(false)
  // the same by the per-model meter's points, where it set the level
  const fable = (premium: number, level: string) => ({ ...week(15, level), levelBy: 'premium', premium, premiumLabel: 'Fable 5.2' })
  expect(levelToastText(fable(24, 'over'), fable(25.4, 'throttle'))).toBe('⚠️ close to budget (Fable\'s meter). Most work goes to Opus 5.5 medium subagents.')
  // a band change says both, the level the same or not
  expect(levelToastText(week(25.2, 'throttle'), week(26, 'throttle'))).toBe('⚠️ close to budget -> over budget. Most work goes to Opus 5.5 medium subagents.')
  expect(levelToastText(fable(25.4, 'throttle'), fable(31, 'throttle'))).toBe('⚠️ close to budget -> far over budget (Fable\'s meter). Most work goes to Opus 5.5 medium subagents.')
  expect(levelToastText(week(31, 'throttle'), week(96, 'stop'))).toBe('🔴 far over budget -> the week is nearly used. Wrap up.')
})

// ---- Claude Code's auto-compact window ----

// the engine beneath for /autocompact: a start, the breakdown with the
// window Claude Code has (`has`: its source and window), the model's context
// window (`window`, 1M unless given), config.json's text, the model, and
// what ran and was toasted
const autoEngine = (on: any, opts: { store?: Record<string, unknown>; config?: () => string; has?: () => { autocompactSource: string; rawMaxTokens: number } | null; window?: number; model?: () => string; answer?: () => any; run?: (argv: string[]) => any } = {}) => {
  const seen = { runs: [] as string[], toasts: [] as string[], scripts: [] as string[][], usage: 0, store: opts.store ?? {} as Record<string, unknown> }
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('store.get', (_: unknown, e: any) => ({ value: seen.store[e.key] }))
  on('store.set', (_: unknown, e: any) => { seen.store[e.key] = e.value; return { value: undefined } })
  on('store.delete', (_: unknown, e: any) => { delete seen.store[e.key]; return { value: undefined } })
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  on('session.usage', () => {
    seen.usage++
    const has = opts.has ? opts.has() : { autocompactSource: 'auto', rawMaxTokens: 1000000 }
    return { value: { startedAt: 0, context: { window: opts.window ?? 1000000, tokens: 1000, percent: 0, ...(has ? { breakdown: { ...BREAKDOWN, ...has, maxTokens: has.rawMaxTokens } } : {}) }, rateLimits: [] } }
  })
  on('session.model', () => ({ value: opts.model ? opts.model() : 'claude-opus-5-5' }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', (_: unknown, e: any) => ({ value: /config\.json$/.test(String(e.path)) && opts.config ? opts.config() : '{}' }))
  on('process.run', (_: unknown, e: any) => (seen.scripts.push([...e.argv]), { value: (opts.run && opts.run([...e.argv])) || answer('ahead', 10) }))
  on('command.run', (_: unknown, e: any) => (seen.runs.push('/' + e.command + ' ' + e.args), opts.answer ? opts.answer() : { text: '' }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  return seen
}

test('at a start: /autocompact 783000 where Claude Code has another window; nothing where it has it, and no toast either way', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let has = { autocompactSource: 'auto', rawMaxTokens: 1000000 }
  const seen = autoEngine(on, { has: () => has })
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  // once per start: a turn's end on the same model runs nothing
  await $.turn.complete(turn('claude-opus-5-5', 1))
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  // a start where the settings have it already: nothing
  has = { autocompactSource: 'settings', rawMaxTokens: 783000 }
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  // a window from CLAUDE_CODE_AUTO_COMPACT_WINDOW: /autocompact could not change it
  has = { autocompactSource: 'env', rawMaxTokens: 400000 }
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  expect(seen.toasts).toEqual([])
  expect(AUTO_COMPACT_DEFAULT).toBe(750000)
})

test('the figure is where it compacts: the window set is that much higher, by the breakdown own buffer, no more than 1M', () => {
  expect(AUTO_COMPACT_BUFFER).toBe(33000)
  // the breakdown's 'Autocompact buffer' row, else the default
  expect(autoCompactBuffer(BREAKDOWN)).toBe(33000)
  expect(autoCompactBuffer({ categories: [{ name: 'Autocompact buffer', tokens: 32000, kind: 'buffer' }] })).toBe(32000)
  expect(autoCompactBuffer({ categories: [] })).toBe(33000)
  expect(autoCompactBuffer(null)).toBe(33000)
  expect(autoCompactWindow(750000)).toBe(783000)
  expect(autoCompactWindow(400000, 32000)).toBe(432000)
  expect(autoCompactWindow(1000000)).toBe(1000000)
  expect(autoCompactWindow(980000)).toBe(1000000)
  // had: the window set is the figure plus the buffer, or the model's window where that is smaller
  expect(autoCompactHas({ ...BREAKDOWN, autocompactSource: 'settings', rawMaxTokens: 783000 }, 750000)).toBe(true)
  expect(autoCompactHas({ ...BREAKDOWN, autocompactSource: 'settings', rawMaxTokens: 750000 }, 750000)).toBe(false)
  expect(autoCompactHas({ ...BREAKDOWN, autocompactSource: 'settings', rawMaxTokens: 200000 }, 750000, 200000)).toBe(true)
})

test('the setting: a number of its own, auto where the settings set a window, nothing at all when off', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let config = '{"autoCompact":600000}'
  let has = { autocompactSource: 'settings', rawMaxTokens: 750000 }
  const seen = autoEngine(on, { config: () => config, has: () => has })
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 633000'])
  // (config.json is kept for a moment: each start below reads it again after it)
  config = '{"autoCompact":"auto"}'
  await clock.advance(CONFIG_FRESH)
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 633000', '/autocompact auto'])
  // auto where the settings set none: nothing
  has = { autocompactSource: 'model-default', rawMaxTokens: 400000 }
  await start($)
  await clock.settle()
  expect(seen.runs.length).toBe(2)
  // off: nothing runs, where the window differs from every value
  config = '{"autoCompact":"off"}'
  has = { autocompactSource: 'settings', rawMaxTokens: 300000 }
  await clock.advance(CONFIG_FRESH)
  await start($)
  await clock.settle()
  expect(seen.runs.length).toBe(2)
  // a value config.mjs would refuse is the default
  expect(autoCompactOf({ autoCompact: 50 })).toBe(750000)
  expect(autoCompactOf({ autoCompact: 'off' })).toBe('off')
  expect(autoCompactOf(null)).toBe(750000)
})

test('a new model, or the setting changed in a turn: checked again at that turn\'s end; the same model and setting are not', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  let config = '{}'
  let has = { autocompactSource: 'settings', rawMaxTokens: 783000 }
  const seen = autoEngine(on, { config: () => config, has: () => has })
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual([])
  // the other model keeps its own window: Claude Code's default there
  has = { autocompactSource: 'auto', rawMaxTokens: 1000000 }
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  // `/pacing autocompact 500k` in a turn
  config = '{"autoCompact":500000}'
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000', '/autocompact 533000'])
  // a /model that ran: checked for the model it set
  has = { autocompactSource: 'auto', rawMaxTokens: 1000000 }
  await $.command.run({ command: 'model', args: 'claude-sonnet-5-5' } as any)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000', '/autocompact 533000', '/model claude-sonnet-5-5', '/autocompact 533000'])
})

test('a model with a smaller window than the setting: Claude Code measures against the window, and once set the check finds nothing to do', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  // a model with a 200k window; Claude Code keeps 750 000 but shows min(window, value)
  let has = { autocompactSource: 'auto', rawMaxTokens: 200000 }
  const seen = autoEngine(on, { has: () => has, window: 200000, model: () => 'claude-sonnet-5-5', answer: () => (has = { autocompactSource: 'settings', rawMaxTokens: 200000 }, { text: '' }) })
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  await $.turn.complete(turn('claude-sonnet-5-5', 1))
  await clock.settle()
  // the next session's start: set already
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  expect(seen.toasts).toEqual([])
})

test('a refused /autocompact at a start is one toast, at most one per load; the session goes on', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = autoEngine(on, { answer: () => ({ text: 'Unknown command: autocompact', exitCode: 1 }) })
  await start($)
  await clock.settle()
  expect(seen.runs).toEqual(['/autocompact 783000'])
  expect(seen.toasts).toEqual(['❌ Claude Code\'s auto-compact was not set to 750k: Unknown command: autocompact. /autocompact 783000 sets it.'])
  await start($)
  await clock.settle()
  expect(seen.runs.length).toBe(2)
  expect(seen.toasts.length).toBe(1)
  expect(autoCompactFailedText('auto', '')).toBe('❌ Claude Code\'s auto-compact was not set to its default. /autocompact auto sets it.')
})

test('the pane\'s context says where it compacts (0.9.91): "183k, compacts at 300k", its bar against that point; Claude Code\'s own point where the breakdown says it; off or not known, the size alone; no − or +', () => {
  const bd = { totalTokens: 183000, maxTokens: 333000, rawMaxTokens: 333000, percentage: 55, categories: [{ kind: 'buffer', tokens: 33000 }], modelWindow: 1000000 }
  expect(compactPointOf(300000, bd)).toBe(300000)
  expect(paneModel({ bd, autoCompact: 300000 }).context).toEqual({ used: '183k', text: '183k, compacts at 300k', at: '300k', left: '117k', tokens: 183000, max: 300000, pct: 61 })
  // a window the model does not have: its own, a buffer short
  expect(compactPointOf(750000, { ...bd, modelWindow: 200000 })).toBe(167000)
  // auto: Claude Code's window less its buffer
  expect(compactPointOf('auto', { ...bd, rawMaxTokens: 1000000 })).toBe(967000)
  expect(paneModel({ bd: { ...bd, rawMaxTokens: 1000000 }, autoCompact: 'auto' }).context.text).toBe('183k, compacts at 967k')
  // auto without a buffer row, off, none: the size alone, no bar
  expect(compactPointOf('auto', { ...bd, categories: [] })).toBe(null)
  for (const ac of ['off', null]) expect(paneModel({ bd, autoCompact: ac as any }).context).toEqual({ used: '183k', text: '183k', at: '', left: '', tokens: 183000, max: null, pct: null })
  expect((paneModel({}) as any).autoCompact).toBeUndefined()
  // drawn: no − or + and no auto-compact line, on any surface, in either layout
  for (const view of [paneView, modernView]) for (const surface of ['desktop', 'terminal']) for (const ac of [300000, 'auto', 'off']) {
    const tree = nodes(view(TABLE, paneModel({ bd, autoCompact: ac as any }), { surface }))
    expect(tree.some(n => n.type === 'Button' && /autocompact/.test(String(n.props.key)))).toBe(false)
    expect(tree.some(n => n.type === 'Text' && /auto.compact/i.test(String(n.props.children)))).toBe(false)
  }
  const sci = nodes(paneView(TABLE, paneModel({ bd, autoCompact: 300000 }), { surface: 'desktop' }))
  const sciTexts = sci.filter(n => n.type === 'Text').map(n => n.props.children)
  for (const x of ['183k', 'compacts at 300k', '61%']) expect(sciTexts).toContain(x)
  expect(sci.find(n => n.type === 'Svg' && /^Context /.test(String(n.props.alt))).props.alt).toBe('Context 61% of the way to where it compacts')
  const modTexts = nodes(modernView(TABLE, paneModel({ bd, autoCompact: 300000 }), { surface: 'desktop' })).filter(n => n.type === 'Text').map(n => n.props.children)
  for (const x of ['Context', '183k', 'compacts at 300k', '117k left']) expect(modTexts).toContain(x)
  expect(sciTexts.some((s: any) => /to go/.test(String(s)))).toBe(false)
  // off: the size alone, no bar
  const off = nodes(paneView(TABLE, paneModel({ bd, autoCompact: 'off' }), { surface: 'desktop' }))
  expect(off.some(n => n.type === 'Svg' && /^Context /.test(String(n.props.alt)))).toBe(false)
  expect(off.filter(n => n.type === 'Text').map(n => n.props.children)).toContain('183k')
  // Compact: the surface's own button with its label, a line of room above it (0.9.53, 0.9.50)
  const big = { ...bd, totalTokens: 400000 }
  for (const view of [paneView, modernView]) {
    const desk = nodes(view(TABLE, paneModel({ bd: big, tokens: 400000, autoCompact: 750000 }), { surface: 'desktop' }))
    const b = desk.find(n => n.props && n.props.key === 'pacing-pane-compact')
    expect([b.type, b.props.label, b.props.plain, b.props.variant, b.props.children]).toEqual(['Button', 'Compact', undefined, 'secondary', undefined])
    expect(desk.find(n => n.type === 'Box' && [n.props.children].flat().some((c: any) => c && c.props && c.props.key === 'pacing-pane-compact')).props.marginTop).toBe(1)
  }
})

test('Claude Code\'s own auto-compact set by /autocompact auto: the pane says where it compacts, from the breakdown, with nothing to press', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  const seen = autoEngine(on, { config: () => '{"autoCompact":"auto"}', has: () => ({ autocompactSource: 'auto', rawMaxTokens: 1000000 }) })
  await start($)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => String(t.text))
  expect(texts).toContain('compacts at 967k')
  const buttons = (await ui.findAll({ type: 'Button' })).map((b: any) => b.key ?? b.props?.key)
  expect(buttons.filter((k: any) => String(k).startsWith('pacing-pane-autocompact'))).toEqual([])
  await ui.unmount()
  expect(seen.runs).toEqual([])
})

// ---- the agents' rows in the pane: model tags, step bars, output ----

test('an agent\'s row: its model as a tag, ↑ or ↓ against the session\'s; a bar of its steps, or of its time against the estimate, or none', () => {
  // the bar's shape
  expect(stepBarOf({ part: { done: 2, total: 4 }, startedAt: T0 }, T0 + 60000)).toEqual({ done: 2, total: 4 })
  expect(stepBarOf({ part: { done: 0, total: 3 }, startedAt: T0 }, T0 + 60000)).toEqual({ done: 0, total: 3 })
  // no steps: the time run against the usual run (10m: 2m 30s run is a quarter)
  expect(stepBarOf({ startedAt: T0, runs: [600000, 600000, 600000] }, T0 + 150000)).toEqual({ frac: 0.25 })
  // neither: none
  expect(stepBarOf({ startedAt: T0 }, T0 + 1000)).toBe(null)
  expect(stepBarOf({ startedAt: T0, runs: [60000, 60000, 60000] }, T0 + 120000)).toBe(null)
  // drawn: a segment a step, done lit, the one at work a glowing border, the rest a
  // dim track edged in the colour; STEPS_H tall (twice what it was)
  const steps = stepsSvg({ done: 2, total: 4 }, '#a78bfa')
  expect(STEPS_H).toBe(24)
  expect(steps).toContain('height="24" viewBox="0 0 480 24"')
  expect(steps.split('<path').length - 1).toBe(4)
  expect(steps.split('fill="#a78bfa"/>').length - 1).toBe(2)
  expect(steps.split('fill="#a78bfa" fill-opacity="0.08" stroke="#a78bfa" stroke-width="2" filter="url(#glow-steps-').length - 1).toBe(1)
  expect(steps).toContain('<filter id="glow-steps-')
  expect(steps.split('fill="#a78bfa" fill-opacity="0.14" stroke="#a78bfa" stroke-opacity="0.45"').length - 1).toBe(1)
  // the time: one bar 15 high, lit by its share, on its track
  expect(stepsSvg({ frac: 0.25 }, '#a78bfa')).toContain('width="119.75" height="15" rx="4" fill="#a78bfa"')
  // past STEPS_MAX steps: the one bar
  expect(stepsSvg({ done: 15, total: STEPS_MAX * 2 }, '#a78bfa')).toContain('width="149.69" height="15"')
  // the terminal: full blocks, two a step up to 12 steps, one past that
  expect(stepsText({ done: 2, total: 4 })).toBe('████▓▓░░')
  expect(stepsText({ done: 4, total: 4 })).toBe('████████')
  expect(stepsText({ done: 1, total: 14 })).toBe('█▓░░░░░░░░░░░░')
  expect(stepsText({ frac: 0.5 })).toBe('████████████░░░░░░░░░░░░')
  // the tag: by price against the session's model
  expect(modelArrow('claude-haiku-5-5', 'claude-opus-5-5[1m]', PRICES)).toBe('↓')
  expect(modelArrow('haiku', 'claude-opus-5-5', PRICES)).toBe('↓')
  expect(modelArrow('claude-fable-5-2', 'claude-opus-5-5', PRICES)).toBe('↑')
  expect(modelArrow('claude-opus-5-5', 'claude-opus-5-5', PRICES)).toBe('')
  expect(modelArrow('gpt', 'claude-opus-5-5', PRICES)).toBe('')
  expect(modelIdOf('opus', PRICES)).toBe('claude-opus-5-5')
  // the rows paneModel makes
  const m = paneModel({ j: { all: 50, line: 73.3, level: 'ok', prices: PRICES, }, session: { model: 'claude-opus-5-5', effort: 'high' }, running: [
    { id: 'a1', text: 'reader: logs 2m', model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: { frac: 0.5 } },
    { id: 'a2', text: 'implementer: step 2 of 4 4m', model: 'claude-opus-5-5', effort: 'high', on: 'Opus 5.5 high', bar: { done: 2, total: 4 } },
    { id: null, text: 'side session 1m', model: null, effort: null, on: '', bar: null },
    'verifier is running 40s',
  ] as any })
  expect(m.running).toEqual([
    { id: 'a1', text: 'reader: logs 2m', tag: '↓ Haiku 5.5 medium', bar: { frac: 0.5 } },
    { id: 'a2', text: 'implementer: step 2 of 4 4m', tag: 'Opus 5.5 high', bar: { done: 2, total: 4 } },
    { id: null, text: 'side session 1m', tag: '', bar: null },
    'verifier is running 40s',
  ])
  // no reading: the tag without an arrow
  expect(paneModel({ running: [{ id: 'a1', text: 'r', model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: null }] as any }).running).toEqual([{ id: 'a1', text: 'r', tag: 'Haiku 5.5 medium', bar: null }])
  // drawn: the tag and the bar under the words
  const tree = nodes(paneView(TABLE, m, { surface: 'desktop', onAgent: () => {} }))
  const tags = tree.filter(n => n.type === 'Text' && n.props.mono && n.props.size === 'caption').map(n => n.props.children)
  expect(tags).toContain('↓ Haiku 5.5 medium')
  expect(tags).toContain('Opus 5.5 high')
  expect(tree.filter(n => n.type === 'Svg' && /^(Step|About)/.test(n.props.alt)).map(n => n.props.alt)).toEqual(['About 50% of its time', 'Step 2 of 4'])
  // the bar right under the words, above the tag
  const column = tree.find(n => n.type === 'Box' && [n.props.children].flat().some((c: any) => c && c.type === 'Svg' && c.props.alt === 'Step 2 of 4'))
  expect(column.props.children.map((c: any) => c.type === 'Svg' ? 'bar' : agentWords([c]).length ? 'words' : textOf(c).props.children)).toEqual(['words', 'bar', 'Opus 5.5 high'])
  // the terminal: the tag after the words, the steps under them in the agent's colour
  const term = nodes(paneView(TABLE, m, { surface: 'terminal', onAgent: () => {} }))
  expect(agentWords(term).map(n => n.props.label)).toEqual(['🤖 reader: logs 2m (↓ Haiku 5.5 medium)', '🤖 implementer: step 2 of 4 4m (Opus 5.5 high)'])
  const bar = term.find(n => n.type === 'Text' && n.props.children === '   ████▓▓░░')
  expect(bar.props.color).toBeTruthy()
  expect(bar.props.dimColor).toBe(undefined)
})

test('a finished row: the agent, its task, how it ended and how long it ran', () => {
  expect(finishedText({ type: 'pacing:reader', description: 'read the logs' }, 'done', 185000)).toBe('reader: read the logs ✓ done · 3m')
  expect(finishedText({ type: 'implementer', description: '' }, 'failed', 40000)).toBe('implementer ✗ failed · 40s')
})

test('an agent\'s figures have places of their own on the desktop: the progress at its bar\'s right end, the time at the right of the tag\'s line, the words without both', () => {
  // the figure: the parts said, else the estimate by time, else none
  const T = 1000000
  expect(progFigure({ part: { done: 2, total: 4 }, startedAt: T }, T + 60000)).toBe('2/4')
  expect(progFigure({ part: { done: 9, total: 4 }, startedAt: T }, T + 60000)).toBe('4/4')
  expect(progFigure({ startedAt: T, runs: [600000, 600000, 600000] }, T + 150000)).toBe('~25%')
  expect(progFigure({ startedAt: T }, T + 1000)).toBe('')
  expect(PROG_CELLS).toBe(5)
  const m = paneModel({ running: [
    { id: 'a1', text: 'reader: read the logs, searching step 2 of 4, 3m', words: 'reader: read the logs, searching', prog: '2/4', time: '3m', model: null, on: 'Haiku 5.5 medium', bar: { done: 2, total: 4 } },
    { id: 'a2', text: 'verifier: the suite, running ~60%, 40s', words: 'verifier: the suite, running', prog: '~60%', time: '40s', model: null, on: 'Haiku 5.5 medium', bar: { frac: 0.6 } },
    // past its estimate: a figure and no bar; a side session: no model, no figure
    { id: 'a3', text: 'tester: the build, running ~95%, 9m', words: 'tester: the build, running', prog: '~95%', time: '9m', model: null, on: 'Sonnet 5.5 medium', bar: null },
    { id: null, text: 'side session Fix the docs 1m', words: 'side session Fix the docs', prog: '', time: '1m', model: null, on: '', bar: null },
    // a row without the fields: as before
    { id: 'a5', text: 'researcher: the API, on the web 2m', model: null, on: 'Sonnet 5.5 medium', bar: { frac: 0.5 } },
  ] as any })
  expect(m.running.map((x: any) => [x.words, x.prog, x.time])).toEqual([['reader: read the logs, searching', '2/4', '3m'], ['verifier: the suite, running', '~60%', '40s'], ['tester: the build, running', '~95%', '9m'], ['side session Fix the docs', '', '1m'], [undefined, undefined, undefined]])
  const tree = nodes(paneView(TABLE, m, { surface: 'desktop', onAgent: () => {} }))
  // the words say neither figure
  expect(agentWords(tree).map(n => n.props.label)).toEqual(['reader: read the logs, searching', 'verifier: the suite, running', 'tester: the build, running', 'researcher: the API, on the web 2m'])
  expect(tree.filter(n => n.type === 'Text').map(n => n.props.children)).toContain('side session Fix the docs')
  // the bar and its figure in one row: the bar takes the room, the figure is PROG_CELLS wide in the mono face
  const barRows = tree.filter(n => n.type === 'Box' && n.props.flexDirection === 'row' && [n.props.children].flat().some((c: any) => c && c.type === 'Box' && [c.props.children].flat().length === 1 && [c.props.children].flat().some((k: any) => k && k.type === 'Svg' && /^(Step|About)/.test(k.props.alt))))
  const figureOf = (r: any) => textOf(r.props.children[1].props.children[0]).props
  const placed = barRows.map(r => [r.props.children[0].props.flexGrow, r.props.children[0].props.minWidth, r.props.children[1].props.flexShrink, figureOf(r).children, figureOf(r).mono, figureOf(r).tabular, figureOf(r).wrap])
  expect(placed).toEqual([[1, 0, 0, '  2/4', true, true, undefined], [1, 0, 0, ' ~60%', true, true, undefined]])
  // the time at the right of the tag's line; a figure without a bar goes before it; without a tag the time alone, at the right
  const timeRows = tree.filter(n => n.type === 'Box' && n.props.flexDirection === 'row' && [n.props.children].flat().some((c: any) => c && c.type === 'Box' && c.props.flexShrink === 0 && [c.props.children].flat().map(textOf).some((k: any) => k && k.type === 'Text' && k.props.tabular && k.props.dimColor)))
  expect(timeRows.map(r => [r.props.justifyContent, r.props.children.length, textOf(r.props.children[r.props.children.length - 1].props.children[0]).props.children])).toEqual([['space-between', 2, '3m'], ['space-between', 2, '40s'], ['space-between', 2, '~95% · 9m'], ['flex-end', 1, '1m']])
  // the row without the fields: its bar alone under the words, its tag alone
  expect(tree.filter(n => n.type === 'Svg' && /^About 50%/.test(n.props.alt)).length).toBe(1)
  expect(barRows.length).toBe(2)
  // the terminal keeps the whole words
  const term = nodes(paneView(TABLE, m, { surface: 'terminal', onAgent: () => {} }))
  expect(term.filter(n => n.type === 'Button' && n.props.plain).map(n => n.props.label)[0]).toBe('🤖 reader: read the logs, searching step 2 of 4, 3m (Haiku 5.5 medium)')
})
test('Agents at work never draws past the pane: every Box gives way, the words wrap with long runs made breakable, tags cut, the step bar scales', () => {
  const LONG = 'x'.repeat(200)
  expect(BREAK_AT).toBe(24)
  expect(breakable('short words stay as they are')).toBe('short words stay as they are')
  expect(breakable('X:/pacing/pacing/hooks/readings.mjs')).toBe('X:/\u200bpacing/\u200bpacing/\u200bhooks/\u200breadings.\u200bmjs')
  expect(breakable(LONG).split('\u200b').every(p => p.length <= BREAK_AT)).toBe(true)
  expect(breakable(LONG).replace(/\u200b/g, '')).toBe(LONG)
  const m = paneModel({ running: [
    { id: 'a1', text: 'implementer: rework the whole settings page so every toggle is saved at once, step 2 of 7 · 14m', model: null, on: 'Sonnet 5.5 medium', bar: { done: 2, total: 7 }, out: ['Changed X:/pacing/pacing/hooks/readings.mjs and X:/pacing/pacing/hooks/pane.mjs', LONG], outAt: 30 },
    { id: 'a2', text: 'researcher: https://example.com/a/very/long/url/that/goes/on/and/on/index.html · 3m', model: null, on: 'Fable 5.2 xhigh with a very long model tag that will not fit', bar: { frac: 0.3 } },
    { id: 'a3', text: 'reader: ' + LONG, model: null, on: 'Haiku 5.5', bar: { done: 30, total: 40 } },
    { id: null, text: 'side session 1m, ' + LONG, model: null, on: '', bar: null },
    { id: 'a5', done: true, text: 'verifier: the docs ✓ done · 9m', model: null, on: 'Sonnet 5.5 medium', bar: null, out: ['https://example.com/' + LONG, LONG, LONG], outAt: 40 },
    ...Array.from({ length: 6 }, (_, i) => ({ id: 'b' + i, text: 'tester ' + i, model: null, on: 'Haiku 5.5 low', bar: { frac: 0.5 } })),
  ] as any })
  const view = paneView(TABLE, m, { surface: 'desktop', onAgent: () => {} })
  // the agents' section: the panel whose rows hold the heading
  const all = nodes(view)
  const section = all.find(n => n.type === 'Box' && [n.props.children].flat().some((c: any) => c && c.type === 'Box' && [c.props.children].flat().some((h: any) => h && h.type === 'Text' && h.props.children === '▸ AGENTS AT WORK')))
  expect(section).toBeTruthy()
  const inside = nodes(section)
  const boxes = inside.filter(n => n.type === 'Box')
  expect(boxes.length).toBeGreaterThan(20)
  for (const b of boxes) expect(b.props.minWidth).toBe(0)
  for (const n of inside.filter(n => n.type === 'Text')) {
    expect(['wrap', 'truncate-end']).toContain(n.props.wrap ?? (n.props.children === '▸ AGENTS AT WORK' ? 'wrap' : undefined))
    // a text that wraps has no run longer than BREAK_AT without a break
    if (n.props.wrap === 'wrap') expect(String(n.props.children).split(/[\s\u200b]/).every(p => [...p].length <= BREAK_AT + 1)).toBe(true)
  }
  // the tags are cut, not wrapped; no output box, though two rows carry lines
  expect(inside.filter(n => n.type === 'Text' && String(n.props.children).startsWith('Fable 5.2 xhigh')).map(n => n.props.wrap)).toEqual(['truncate-end'])
  expect(inside.filter(n => n.type === 'Box' && n.props.backgroundColor === OUT_FILL)).toEqual([])
  // a drawing with a set width is the robot alone, or the check mark in its place (ROBOT_SIZE, 0.9.91); the frames and step bars take the slot's width
  for (const s of inside.filter(n => n.type === 'Svg')) expect(s.props.width === undefined || (s.props.width === ROBOT_SIZE && /^An agent (at work|done)$/.test(s.props.alt))).toBe(true)
  // the Button keeps the whole words as its label
  expect(inside.find(n => n.type === 'Button' && n.props.key === 'pacing-agent-a3').props.label).toBe('reader: ' + LONG)
  // the terminal: no output lines, no zero-width spaces
  const term = nodes(paneView(TABLE, m, { surface: 'terminal' })).filter(n => n.type === 'Text')
  expect(term.filter(n => String(n.props.children).startsWith('   │ '))).toEqual([])
  expect(term.some(n => String(n.props.children).includes('\u200b'))).toBe(false)
})

test('a kept agent sent its next task by SendMessage: the row shows the summary, not the first task; by id or by its name; an unknown recipient changes nothing', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let n = 0
  on('agent.spawn', (_: unknown, e: any) => ({ model: 'claude-opus-5-5', agentId: e.resume ? e.resume.agentId : 'ag' + (++n) }))
  let live = ['ag1', 'ag2']
  on('agent.list', () => ({ value: live.map(id => ({ id, status: 'running', description: '', type: 'x' })) }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  on('tool.call', () => ({ result: {}, text: 'sent' }))
  const rows = async () => {
    const ui = await $.ui.mount(PANE)
    const texts = [...(await ui.findAll({ type: 'Text' })).map((t: any) => t.text), ...(await ui.findAll({ type: 'Button' })).map((b: any) => b.label ?? b.props?.label)]
    await ui.unmount()
    return texts.filter((s: any) => typeof s === 'string' && /^(implementer|reviewer)/.test(s))
  }
  await $.session.measure(measure(10))
  await $.agent.spawn({ prompt: 'p', description: 'Dim line for auto-compact', subagentType: 'pacing:implementer', model: 'opus', background: true } as any)
  await $.agent.spawn({ prompt: 'p', description: 'Read the diff', subagentType: 'pacing:reviewer', model: 'opus', background: true, name: 'rev' } as any)
  expect((await rows()).some((s: string) => s.startsWith('implementer') && s.includes(': Dim line for auto-compact'))).toBe(true)
  // the first ends; the session sends it its next task, and the engine resumes it
  await clock.advance(60000)
  await $.turn.complete({ ...turn('claude-opus-5-5', 0.01, 'ag1'), answer: 'done' })
  await clock.settle()
  live = ['ag1', 'ag2']
  await $.tool.call({ tool: 'SendMessage', to: 'ag1', summary: 'The auto-compact switch', message: 'Next task ...' } as any)
  await $.agent.spawn({ prompt: 'Next task ...', description: 'Dim line for auto-compact', subagentType: 'pacing:implementer', resume: { agentId: 'ag1' } } as any)
  let texts = await rows()
  expect(texts.some((s: string) => s.startsWith('implementer') && s.includes(': The auto-compact switch'))).toBe(true)
  expect(texts.some((s: string) => s.startsWith('implementer') && s.includes(': Dim line for auto-compact') && !s.includes('done'))).toBe(false)
  // a running one addressed by its name: its row changes at once
  await $.tool.call({ tool: 'SendMessage', to: 'rev', summary: 'Check the switch too', message: '...' } as any)
  texts = await rows()
  expect(texts.some((s: string) => s.startsWith('reviewer') && s.includes(': Check the switch too'))).toBe(true)
  // a recipient the module does not know, a message with no summary, an agent's own SendMessage: nothing changes
  await $.tool.call({ tool: 'SendMessage', to: 'someone', summary: 'Elsewhere', message: '...' } as any)
  await $.tool.call({ tool: 'SendMessage', to: 'ag1', message: 'no summary' } as any)
  await $.tool.call({ tool: 'SendMessage', to: 'main', summary: 'Part one done', message: '...', agentId: 'ag1' } as any)
  texts = await rows()
  expect(texts.some((s: string) => s.startsWith('implementer') && s.includes(': The auto-compact switch'))).toBe(true)
  expect(texts.some((s: string) => s.startsWith('reviewer') && s.includes(': Check the switch too'))).toBe(true)
  expect(texts.some((s: string) => s.includes('Elsewhere') || s.includes('Part one done'))).toBe(false)
})

test('no output box under an agent\'s row (0.9.81): a row that carries lines draws none of them, on the desktop or the terminal; the model keeps none', () => {
  const m = paneModel({ running: [
    { id: 'a1', text: 'reviewer 6m', model: null, on: '', bar: null, out: ['Read pane.mjs → 737 lines'], outAt: 10 },
    { id: 'a2', text: 'implementer 4m', model: null, on: '', bar: { done: 2, total: 4 }, out: ['Edit readings.mjs → saved', '448 tests passed'], outAt: 30 },
    { id: 'a4', done: true, text: 'researcher: the hooks API ✓ done · 3m', model: null, on: '', bar: null, out: ['Done: turn.complete carries the report'], outAt: 20 },
  ] as any })
  expect(m.running.map((x: any) => 'out' in x)).toEqual([false, false, false])
  expect(m.running[2].done).toBe(true)
  for (const surface of ['desktop', 'terminal']) {
    const tree = nodes(paneView(TABLE, m, { surface, onAgent: () => {} }))
    expect(tree.filter(n => n.type === 'Box' && n.props.backgroundColor === OUT_FILL)).toEqual([])
    expect(tree.filter(n => n.type === 'Button' && /-out-\d+$/.test(String(n.props.key)))).toEqual([])
    expect(tree.filter(n => n.type === 'Text').map(n => String(n.props.children)).filter(t => /│|737 lines|tests passed|carries the report/.test(t))).toEqual([])
    // the rows themselves stay
    expect(tree.filter(n => n.type === 'Text').map(n => String(n.props.children)).filter(t => /reviewer 6m|implementer 4m|researcher: the hooks API/.test(t)).length).toBe(3)
  }
})

// An agent's own task list (0.9.66, the user's word): in Background tasks,
// folded until pressed
test('todoOf: TodoWrite the whole list, TaskCreate an entry by its result\'s id, TaskUpdate one by id', () => {
  let l = todoOf(null, { tool: 'TaskCreate', subject: 'Update the tests', activeForm: 'Updating the tests' }, { result: { task: { id: '1', subject: 'Update the tests' } } })
  l = todoOf(l, { tool: 'TaskCreate', subject: 'Write the docs' }, { result: { task: { id: '2', subject: 'Write the docs' } } })
  expect(l).toEqual([{ id: '1', text: 'Update the tests', status: 'pending', doing: 'Updating the tests' }, { id: '2', text: 'Write the docs', status: 'pending' }])
  l = todoOf(l, { tool: 'TaskUpdate', taskId: '1', status: 'in_progress' }, { result: {} })
  // a refused call, an unknown id, another tool: nothing changes
  expect(todoOf(l, { tool: 'TaskUpdate', taskId: '1', status: 'completed' }, { deny: 'no' })).toBe(null)
  expect(todoOf(l, { tool: 'TaskUpdate', taskId: '9', status: 'completed' }, { result: {} })).toBe(null)
  expect(todoOf(l, { tool: 'Read', file_path: 'x' }, { result: {} })).toBe(null)
  l = todoOf(l, { tool: 'TaskUpdate', taskId: '1', status: 'completed' }, { result: {} })
  l = todoOf(l, { tool: 'TaskUpdate', taskId: '2', status: 'completed' }, { result: {} })
  expect(todoOf(l, { tool: 'TaskUpdate', taskId: '2', status: 'deleted' }, { result: {} })).toEqual([{ id: '1', text: 'Update the tests', status: 'completed', doing: 'Updating the tests' }])
  expect(todoOf(null, { tool: 'TodoWrite', todos: [{ content: 'Read', status: 'completed', activeForm: 'Reading' }, { content: 'Fix', status: 'in_progress', activeForm: 'Fixing the band' }] }, { result: {} }).map((t: any) => t.status)).toEqual(['completed', 'in_progress'])
})

test('an agent\'s task list in Background tasks: one row, folded, "▸ <its task> · N tasks, D done"; a press opens it with a mark each; no line of it under the agent\'s row', async ($, on) => {
  engine(on)
  big(on)
  mock.clock(on, { now: T0 })
  on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'ag1' }))
  on('agent.list', () => ({ value: [{ id: 'ag1', status: 'running', description: '', type: 'x' }] }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  let id = 0
  on('tool.call', (_: unknown, e: any) => ({ result: e.tool === 'TaskCreate' ? { task: { id: String(++id), subject: e.subject } } : {}, text: '' }))
  await $.session.measure(measure(10))
  await spawn($, 'pacing:implementer', 'opus', true, 'update node tests')
  for (const [subject, activeForm] of [['Read the diff', 'Reading the diff'], ['Update the line tests', 'Updating the line tests'], ['Run the suite', 'Running the suite']]) await $.tool.call({ tool: 'TaskCreate', subject, activeForm, agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'completed', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'TaskUpdate', taskId: '2', status: 'in_progress', agentId: 'ag1' } as any)
  // the section folded at first (0.9.91): its one row counts the list as running; a press opens it
  const shut = await $.ui.mount(PANE)
  expect((await shut.findAll({ type: 'Text' })).map((t: any) => t.text)).toContain('▸ BACKGROUND TASKS · 1 RUNNING')
  expect(await shut.find({ type: 'Button', key: 'pacing-todo-ag1' })).toBeFalsy()
  await shut.press({ key: 'pacing-pane-tasks' })
  await shut.unmount()
  const view = async () => {
    const ui = await $.ui.mount(PANE)
    const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text)
    const todo = await ui.find({ type: 'Button', key: 'pacing-todo-ag1' })
    return { ui, texts, label: todo ? (todo.label ?? todo.props?.label) : null }
  }
  let v = await view()
  expect(v.label).toBe('▸ update node tests · 3 tasks, 1 done')
  expect(v.texts).toContain('▾ BACKGROUND TASKS · 1 RUNNING')
  expect(v.texts).not.toContain('Update the line tests')
  // no box under its row says its task under way (0.9.81)
  expect(v.texts).not.toContain('Updating the line tests')
  await v.ui.press({ key: 'pacing-todo-ag1' })
  await v.ui.unmount()
  v = await view()
  expect(v.label).toBe('▾ update node tests · 3 tasks, 1 done')
  for (const s of ['✓', 'Read the diff', '▸', 'Update the line tests', '○', 'Run the suite']) expect(v.texts).toContain(s)
  await v.ui.press({ key: 'pacing-todo-ag1' })
  await v.ui.unmount()
  v = await view()
  expect(v.label).toBe('▸ update node tests · 3 tasks, 1 done')
  await v.ui.unmount()
})

test('no box under an agent\'s row, whatever the engine hands the module: reads, its own words, the files it changes, its runs; once ended its row says how it ended, for a minute', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag1' }))
  let live = true
  on('agent.list', () => ({ value: live ? [{ id: 'ag1', status: 'running', description: '', type: 'x' }] : [] }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  const answers: Record<string, string> = {
    'npm test': 'TAP\n# tests 449\n# pass 448\n# fail 0\n# duration_ms 32400\n',
    'cd /x/pacing && node scripts/release.mjs test': 'ok   node tests (455 pass), 63 s\nfail kit tests (214 pass, 2 fail), 40 s\n',
    'pane.mjs': 'a\nb\nc' }
  on('tool.call', (_: unknown, e: any) => ({ result: {}, text: answers[e.command] || answers[String(e.file_path || '').split('/').pop()] || '' }))
  let say = ''
  on('turn.step', async function* (_: unknown, e: any) { return { turnId: e.turnId, index: e.index, answer: say, toolUses: [], stopReason: 'end_turn', usage: null } as any })
  // (the hover card's lines, 0.9.83, are not under a row: `card` has them, the texts are without them)
  let card: string[] = []
  const paneTexts = async () => {
    const ui = await $.ui.mount(PANE)
    card = (await drawnCards(ui)).flat().map(l => l[0])
    // (a row's words are its Button's label)
    const texts = [...(await ui.findAll({ type: 'Text' })).map((t: any) => t.text).filter((s: any) => !card.includes(String(s).replace(/\u200b/g, ''))), ...(await ui.findAll({ type: 'Button' })).map((b: any) => b.label ?? b.props?.label)]
    await ui.unmount()
    return texts
  }
  // what a box would hold: the Texts between the agent's model tag and the next section
  // (the text right after the tag is the row's time, at the right of the tag's line since 0.9.51)
  // (the Texts alone, up to the next section's heading or the pane's end: the agents are above Background tasks since 0.9.66)
  const box = async () => {
    const ui = await $.ui.mount(PANE)
    const t = (await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text))
    await ui.unmount()
    const from = t.indexOf('Haiku 5.5') + 1
    const to = t.findIndex((x: string, i: number) => i >= from && /^▸ /.test(x))
    // (Refresh, small text at the pane's end since 0.9.91, is no box)
    return t.slice(from, to < 0 ? t.length : to).filter((x: string, i: number) => !(i === 0 && /^\d+[smh]$/.test(x)) && x !== 'Refresh')
  }
  const step = async (text: string) => { say = text; for await (const _ of ($.turn as any).step({ turnId: 't', index: 0, messageCount: 1, model: 'claude-haiku-5-5', agentId: 'ag1' })) { /* drained */ } }
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader', 'haiku', true, 'read the logs')
  // reads, searches, a listing, a grep run as a shell "check", the step call: no line
  await $.tool.call({ tool: 'Read', file_path: '/a/pane.mjs', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Grep', pattern: 'stepBarOf', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Glob', pattern: '**/*.mjs', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Bash', command: 'ls hooks', description: 'List the hooks', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Bash', command: 'cd /x && grep -n "test" readings.test.ts', description: 'Check imports in test file', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Bash', command: 'node "/p/scripts/config.mjs" part 1 2', agentId: 'ag1' } as any)
  expect(await box()).toEqual([])
  // its own words: not shown either
  await step('\nI will look at the band row first. Then the tests.')
  expect(await box()).toEqual([])
  // an edit, a test run: the newest first
  await $.tool.call({ tool: 'Edit', file_path: '/a/readings.mjs', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Bash', command: 'npm test', description: 'Run the tests', agentId: 'ag1' } as any)
  await step('All tests pass. The band row is next.')
  // the main thread's own step says nothing in the box
  say = 'the session talks'
  for await (const _ of ($.turn as any).step({ turnId: 'm', index: 0, messageCount: 1, model: 'claude-fable-5-2' })) { /* drained */ }
  expect(await box()).toEqual([])
  // a read, a second file and a failing run of the checks: each kind keeps one line
  await $.tool.call({ tool: 'Read', file_path: '/a/pane.mjs', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Edit', file_path: '/a/pane.mjs', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Bash', command: 'cd /x/pacing && node scripts/release.mjs test', description: 'Run all checks', agentId: 'ag1' } as any)
  expect(await box()).toEqual([])
  // the same file again: no new name, its line first again
  await $.tool.call({ tool: 'Edit', file_path: '/a/readings.mjs', agentId: 'ag1' } as any)
  expect(await box()).toEqual([])
  let texts = await paneTexts()
  expect(texts).not.toContain('the session talks')
  expect(texts.some((s: string) => /config\.mjs|Read |Grep |Bash |→|band row|tests passed|checks failed|Changing /.test(s))).toBe(false)
  // (its words and its runs of calls are the rows of its hover card, 0.9.84)
  expect(card.slice(-4)).toEqual(['I will look at the band row first. Then the tests.', 'Edited readings.mjs, ran a command', 'All tests pass. The band row is next.', 'Read pane.mjs, edited 2 files, ran a command'])
  // it ends: its row stays with how it ended, and no line of its report
  await clock.advance(60000)
  await $.turn.complete({ ...turn('claude-haiku-5-5', 0.01, 'ag1'), answer: '## Logs read\n- 3 failures in the band tests\n- all from one timeout\n- the rest pass' })
  await clock.settle()
  live = false
  texts = await paneTexts()
  // (its words and its time; a check mark in its robot's place says done, 0.9.91)
  expect(texts).toContain('reader: read the logs')
  expect(texts.some((s: string) => /✓ done/.test(s))).toBe(false)
  expect(await box()).toEqual([])
  expect(texts.some((s: string) => /Done: |Changed /.test(s))).toBe(false)
  expect(texts).not.toContain('3 failures in the band tests')
  // its minute over: gone
  await clock.advance(TASK_DONE_FOR)
  await clock.settle()
  texts = await paneTexts()
  expect(texts.some((s: string) => s.startsWith('reader: read the logs'))).toBe(false)
  expect(texts).not.toContain('Done: Logs read')
})

test('nothing under an agent\'s row says what its calls did (0.9.81): a suite it starts, a long wait, the counts it reads, a file it changes; its finished row says how it ended alone', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag1' }))
  on('agent.list', () => ({ value: [{ id: 'ag1', status: 'running', description: '', type: 'x' }] }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  let release = () => {}
  const gate = new Promise<void>(r => { release = r })
  on('tool.call', async (_: unknown, e: any) => {
    if (e.run_in_background) return { result: { backgroundTaskId: 'b1' }, text: 'Command running in background with ID: b1' }
    if (String(e.command || '').startsWith('until')) { await gate; return { result: {}, text: '' } }
    if (String(e.command || '').startsWith('tail')) return { result: {}, text: '# tests 13\n# pass 12\n# fail 1\n' }
    return { result: {}, text: '' }
  })
  const box = async () => {
    const ui = await $.ui.mount(PANE)
    const t = (await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text))
    await ui.unmount()
    const from = t.indexOf('Haiku 5.5') + 1
    const to = t.findIndex((x: string, i: number) => i >= from && /^▸ /.test(x))
    // (Refresh, small text at the pane's end since 0.9.91, is no box)
    return t.slice(from, to < 0 ? t.length : to).filter((x: string, i: number) => !(i === 0 && /^\d+[smh]$/.test(x)) && x !== 'Refresh')
  }
  await $.session.measure(measure(10))
  await spawn($, 'pacing:verifier', 'haiku', true, 'run the suites')
  await $.tool.call({ tool: 'Bash', command: 'npm test', description: 'Start the site suite', run_in_background: true, agentId: 'ag1' } as any)
  expect(await box()).toEqual([])
  const waiting = $.tool.call({ tool: 'Bash', command: 'until [ -f out/run.log.done ]; do sleep 30; done', description: 'Wait for the site suite to finish', agentId: 'ag1' } as any)
  await clock.advance(11000)
  expect(await box()).toEqual([])
  release()
  await waiting
  await $.tool.call({ tool: 'Bash', command: 'tail -5 out/run.log', description: 'Read the end of the log', agentId: 'ag1' } as any)
  await $.tool.call({ tool: 'Edit', file_path: '/x/pane.mjs', old_string: 'a', new_string: 'b', agentId: 'ag1' } as any)
  expect(await box()).toEqual([])
  // it ends with a report: the done row, and no line of the report under it
  await $.turn.complete({ ...turn('claude-haiku-5-5', 1), agentId: 'ag1', answer: 'Done. The site suite has one failing test.' } as any)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const texts = (await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text))
  const marks = (await ui.findAll({ type: 'Svg' })).filter((v: any) => v.props?.alt === 'An agent done').length
  await ui.unmount()
  // (a check mark in its robot's place, 0.9.91)
  expect(marks).toBe(1)
  expect(texts.filter((x: string) => /one failing test|1 test failed|Running the tests|Changing pane|│/.test(x))).toEqual([])
})

// ---- the context bar between turns (0.9.50) ----

test('contextAt: a breakdown moved to a measure\'s size, its categories kept; with none yet, one of the total alone', () => {
  const bd = { ...BREAKDOWN, rawMaxTokens: 433000, maxTokens: 433000, modelWindow: 1000000 }
  const at = contextAt(bd, 400000, 1000000)
  expect([at.totalTokens, at.percentage, at.rawMaxTokens, at.categories]).toEqual([400000, 92, 433000, bd.categories])
  // (against where it compacts, 0.9.91: the setting, no further than the model window less its buffer)
  expect(paneModel({ bd: at, autoCompact: 750000 }).context).toEqual({ used: '400k', text: '400k, compacts at 750k', at: '750k', left: '350k', tokens: 400000, max: 750000, pct: 53 })
  expect(paneModel({ bd: contextAt(null, 23000, 1000000), autoCompact: 1000000 }).context).toEqual({ used: '23k', text: '23k, compacts at 967k', at: '967k', left: '944k', tokens: 23000, max: 967000, pct: 2 })
  // no size: what was there
  expect(contextAt(bd, undefined as any)).toBe(bd)
  expect(contextAt(null, null as any)).toBe(null)
})

test('the pane\'s context bar follows each request, not only a turn\'s end; the engine\'s own compaction shows at the next measure', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let live = 378000
  const bdOf = (n: number) => ({ ...BREAKDOWN, totalTokens: n, rawMaxTokens: 433000, maxTokens: 433000, autocompactSource: 'settings', percentage: Math.round(n / 4330) })
  on('session.usage', (_: unknown, e: any) => ({ value: { startedAt: 0, context: { tokens: live, window: 1000000, percent: Math.round(live / 10000), ...(e && e.breakdown ? { breakdown: bdOf(live) } : {}) }, rateLimits: [] } }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  const shown = async () => {
    const ui = await $.ui.mount(PANE)
    const used = sciContext((await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text)))
    const b = await compactButton(ui)
    await ui.unmount()
    return [used, b ? (b.label ?? b.props?.label) : null]
  }
  await $.session.measure(measure(10, [], 378000))
  await clock.settle()
  expect(await shown()).toEqual(['378k, compacts at 750k', 'Compact'])
  // a request later in the same turn: the bar moves with it
  live = 395000
  await $.session.measure(measure(10, [], 395000))
  expect(await shown()).toEqual(['395k, compacts at 750k', 'Compact'])
  // Claude Code compacts by itself: the next request's measure gives the size after it
  live = 23000
  await $.session.measure(measure(10, [], 23000))
  await clock.settle()
  expect(await shown()).toEqual(['23k, compacts at 750k', null])
})

test('a press on the pane\'s Compact: the size it compacts at with Compacting…, then the size after, never a blank bar', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let live = 380000
  on('session.usage', (_: unknown, e: any) => ({ value: { startedAt: 0, context: { tokens: live, window: 1000000, percent: Math.round(live / 10000), ...(e && e.breakdown ? { breakdown: { ...BREAKDOWN, totalTokens: live, percentage: Math.round(live / 10000) } } : {}) }, rateLimits: [] } }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  let release = () => {}
  const held = new Promise<void>(r => { release = r })
  on('session.compact', async () => {
    await held
    live = 41000
    return { messages: [{ role: 'assistant', text: 'the summary', toolUses: [] }], tokensBefore: 386000, tokensAfter: 41000 }
  })
  const shown = async () => {
    const ui = await $.ui.mount(PANE)
    const used = sciContext((await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text)))
    const b = await compactButton(ui)
    await ui.unmount()
    return [used, b ? (b.label ?? b.props?.label) : null]
  }
  await $.session.measure(measure(10, [], 380000))
  await clock.settle()
  expect(await shown()).toEqual(['380k, compacts at 750k', 'Compact'])
  // grown a little since the last measure: the press shows where it compacts
  live = 386000
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'pacing-pane-compact' })
  await ui.unmount()
  await clock.advance(1)
  expect(await shown()).toEqual(['386k, compacts at 750k', 'Compacting…'])
  release()
  await clock.advance(1)
  await clock.settle()
  expect(await shown()).toEqual(['41k, compacts at 750k', null])
})

// ---- compactions pacing does not hear (0.9.65) ----
// Live, an organization's plugin ahead of pacing passes session.compact on
// past it: "its session.compact hook was skipped". A press then said
// "/compact runs as soon as the session is free" over a compaction already
// under way, and the pane kept 858k after "Compacted session · saved 833.9K
// tokens".
const liveUsage = (on: any, read: () => number) => on('session.usage', (_: unknown, e: any) => {
  const live = read()
  return { value: { startedAt: 0, context: { tokens: live, window: 1000000, percent: Math.round(live / 10000), ...(e && e.breakdown ? { breakdown: { ...BREAKDOWN, totalTokens: live, percentage: Math.round(live / 10000) } } : {}) }, rateLimits: [] } }
})
const paneUsed = async ($: any) => {
  const ui = await $.ui.mount(PANE)
  const used = sciContext((await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text)))
  await ui.unmount()
  return used
}

test('the pane\'s Compact with the session idle, the session.compact hook never heard: no toast that it waits, and the pane shows the size after', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let live = 858000
  liveUsage(on, () => live)
  const toasts: string[] = []
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('session.compact', () => { throw new Error('pacing: $.session.compact: not available in a headless (-p / SDK) session yet') })
  let done = () => {}
  const compacting = new Promise<void>(r => { done = r })
  on('command.run', async () => { await compacting; live = 24000; return { text: '' } })
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 858000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.settle()
  expect(await paneUsed($)).toBe('858k, compacts at 750k')
  const said = toasts.length
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'pacing-pane-compact' })
  await ui.unmount()
  // a minute of compacting, and nothing said of waiting
  await clock.advance(60000)
  expect(toasts.slice(said)).toEqual([])
  done()
  await clock.advance(1)
  await clock.settle()
  expect(toasts.slice(said)).toEqual(['🗜️ compacted.'])
  expect(await paneUsed($)).toBe('24k, compacts at 750k')
})

test('a /compact queued behind a turn: the toast that it waits is called off when the turn ends first', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  liveUsage(on, () => 858000)
  const toasts: string[] = []
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('session.compact', () => { throw new Error('pacing: $.session.compact: not available in a headless (-p / SDK) session yet') })
  let done = () => {}
  const compacting = new Promise<void>(r => { done = r })
  on('command.run', async () => { await compacting; return { text: '' } })
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 858000))
  await clock.settle()
  const said = toasts.length
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'pacing-pane-compact' })
  await ui.unmount()
  await clock.advance(1000)
  // the turn ends within the wait: /compact starts now
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(COMPACT_RUN_WAIT)
  expect(toasts.slice(said)).toEqual([])
  done()
  await clock.advance(1)
  expect(toasts.slice(said)).toEqual(['🗜️ compacted.'])
})

test('review 0.9.53, the bars: loud only a whole point past the line, the tag from the figure itself, the arrows inside the drawing', () => {
  // less than half a point over: the plain bar, as the words under it say, and no "OVER +0"
  expect(barSvg([{ pct: 47.2, color: '#22d3ee' }], 47, 480, 34, true)).toBe(barSvg([{ pct: 47.2, color: '#22d3ee' }], 47, 480, 34))
  expect(barSvg([{ pct: 47.2, color: '#22d3ee' }], 47, 480, 34, true).includes('OVER')).toBe(false)
  expect(barSvg([{ pct: 47.6, color: '#22d3ee' }], 47, 480, 34, true)).toContain('>OVER +1<')
  // the tag from the figure as it is: 104 against 90 is 14 over, though the bar ends at 100
  expect(overBy([{ pct: 104 }], 90)).toBe(14)
  expect(overBy([{ pct: 47.2 }], 47)).toBe(0)
  expect(barSvg([{ pct: 104, color: '#22d3ee' }], 90, 480, 34, true)).toContain('>OVER +14<')
  // the arrow over the line: its tip on the line, its top edge (14 wide) inside the 480
  expect(barSvg([{ pct: 40, color: '#22d3ee' }], 50)).toContain('M240 12L233 1h14z')
  // the week's last day, the line at 100: the edge ended at 484.5
  expect(barSvg([{ pct: 96, color: '#22d3ee' }], 100)).toContain('M477.5 12L465.5 1h14z')
  expect(barSvg([{ pct: 5, color: '#22d3ee' }], 0)).toContain('M2.5 12L0.5 1h14z')
  // the loud bar's, 16 wide
  expect(barSvg([{ pct: 100, color: '#22d3ee' }], 98, 480, 34, true)).toContain('M468 31L460 19h16z')
  expect(barSvg([{ pct: 101, color: '#22d3ee' }], 99.5, 480, 34, true)).toContain('M475.13 31L463.5 19h16z')
})

test('review 0.9.53, small rules: a waiting agent is at work; an answer without a list is no list; the tick is idle only once no side session is watched for', () => {
  expect(AT_WORK).toEqual(['pending', 'running', 'waiting'])
  expect(sessionList({ text: '[]' })).toEqual([])
  expect(sessionList({ text: 'the tool failed' })).toBe(null)
  expect(sessionList({ result: {} })).toBe(null)
  expect(sessionRows({ text: 'the tool failed' })).toEqual([])
  const st = { agents: new Map<string, unknown>(), watchUntil: 1000 }
  expect(idleAt(st, 999)).toBe(false)
  expect(idleAt(st, 1000)).toBe(true)
  st.agents.set('a', {})
  expect(idleAt(st, 2000)).toBe(false)
  expect(idleAt({ agents: new Map() }, 0)).toBe(true)
})

// the tick stopped at the last agent's end lost a side session started just
// before it: never polled for, it was never seen
test('review 0.9.53: a side session started as the last agent ends is still seen: the refresh runs on while it is watched for, polls, and tells of it', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const toasts: string[] = []
  const live = new Set(['ag1'])
  let running = false
  let polls = 0
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag1' }))
  on('agent.list', () => ({ value: [...live].map(id => ({ id, description: '', type: 'x', status: 'running' })) }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('tool.call', (_: unknown, e: any) => {
    if (e.tool === SESSIONS_TOOL) { polls++; return { result: {}, text: JSON.stringify([row('s1', running)]) } }
    return { result: {} }
  })
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'CLAUDE_CODE_HOST_SESSION_ID' ? 'local_main' : e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader')
  await clock.advance(60000)
  expect(polls).toBe(0)
  // the model starts a side session, and the agent ends at once
  await $.tool.call({ tool: 'mcp__ccd_session__start_session', title: 'Task s1', initiation: 'user_asked' } as any)
  live.delete('ag1')
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  await clock.settle()
  expect(toasts.at(-1)).toMatch(/^✅ reader is done with "a task" after 1m, \d+k tokens; nothing else is running\.$/)
  // it shows as running only after a while; the refresh polls on meanwhile
  await clock.advance(20000)
  const early = polls
  expect(early).toBeGreaterThan(0)
  running = true
  await clock.advance(20000)
  expect(polls).toBeGreaterThan(early)
  expect(toasts.at(-1)).toBe('▶️ side session Task s1 is running.')
  expect(status.at(-1)).toBe('⏳ 1 Subagent running · Budget: 10% · usage: Weekly 10% Fable 40%')
})

test('review 0.9.53: a background agent that waits, on its own background work or an agent it started, stays in the line', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let state = 'running'
  agentEngine(on, { list: () => [{ id: 'ag1', status: state }] })
  await $.session.measure(measure(10))
  await spawn($, 'pacing:reader', 'haiku', true)
  expect(String(status.at(-1)).startsWith('⏳ 1 Subagent')).toBe(true)
  // it waits; the main thread's turn ends and the settle ticks pass
  state = 'waiting'
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(65000)
  expect(String(status.at(-1)).startsWith('⏳ 1 Subagent')).toBe(true)
  // ended, by the engine's list: gone
  state = 'completed'
  await clock.advance(65000)
  expect(String(status.at(-1)).startsWith('⏳')).toBe(false)
})

test('review 0.9.53: a poll of the side sessions that fails is no news: the side session stays, and no toast says it ended', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  const toasts: string[] = []
  on('agent.list', () => ({ value: [] }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  const working = { result: {}, text: JSON.stringify([{ sessionId: 'local_side', title: 'Fix the docs build', startedBy: 'local_host', isRunning: true }]) }
  let poll: any = working
  on('tool.call', (_: unknown, e: any) => (e.tool === SESSIONS_TOOL ? poll : { result: {} }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'CLAUDE_CODE_HOST_SESSION_ID' ? 'local_host' : e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  await $.session.measure(measure(10))
  await $.tool.call({ tool: 'mcp__ccd_session__start_session' } as any)
  await clock.advance(20000)
  const said = () => toasts.filter(t => t.includes('Fix the docs build')).length
  expect(said()).toBe(1)
  const shown = String(status.at(-1))
  expect(shown.startsWith('⏳')).toBe(true)
  // the tool fails, or answers without a list
  for (const bad of [{ result: {}, text: 'the tool failed', isError: true }, { result: {}, text: 'no list here' }]) {
    poll = bad
    await clock.advance(60000)
    expect(said()).toBe(1)
    expect(String(status.at(-1)).startsWith('⏳')).toBe(true)
  }
  // an empty list is news: it ended its turn
  poll = { result: {}, text: '[]' }
  await clock.advance(60000)
  expect(said()).toBe(2)
  expect(String(status.at(-1)).startsWith('⏳')).toBe(false)
})

test('review 0.9.53: with the app\'s usage tool a reading that fails counts once, though it ran budget.mjs twice', async ($, on) => {
  engine(on)
  let fail = false
  const seen = usageEngine(on, { answers: () => (fail ? { ...answer('ahead', 36), exitCode: 1, stdout: '', stderr: 'SyntaxError: bad state.json\n' } : answer('ahead', 36, { premium: 41, needFull: null, full: true })) })
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await $.session.measure(measure(36))
  fail = true
  const before = seen.runs.length
  await $.session.measure(measure(37))
  await $.session.measure(measure(38))
  // two readings, each of two runs (every meter, then the plain one): nothing said yet
  expect(seen.runs.length - before).toBe(4)
  expect(seen.toasts.filter(t => t.includes('could not take a reading'))).toEqual([])
  await $.session.measure(measure(39))
  expect(seen.toasts.filter(t => t.includes('could not take a reading'))).toEqual([failedText(3, 'SyntaxError: bad state.json')])
})

test('review 0.9.53: an agent given its next task within a minute of finishing has one row, and its later run\'s done row stays its own minute', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'ag1' }))
  on('agent.list', () => ({ value: [{ id: 'ag1', status: 'running', description: '', type: 'x' }] }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [{ id: PANE_ID, title: PANE_TITLE, isShown: true, isFocused: false, isPlaced: true }] }))
  on('ui.view', () => ({ value: {} }))
  await $.session.measure(measure(10))
  // how many rows of the agent the terminal's pane draws (a Button each, one key)
  const rows = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' } as any)
    const keys = (await ui.findAll({ type: 'Button' })).map((b: any) => b.key ?? b.props?.key).filter((k: string) => String(k).startsWith('pacing-agent-'))
    await ui.unmount()
    return keys
  }
  await spawn($, 'pacing:reader', 'haiku', true, 'read the logs')
  await clock.advance(10000)
  // its first run ends: the done row
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  expect(await rows()).toEqual(['pacing-agent-ag1'])
  // its next task, 10 s on: one row, the running one, not two with one key
  await clock.advance(10000)
  await spawn($, 'pacing:reader', 'haiku', true, 'read the rest')
  expect(await rows()).toEqual(['pacing-agent-ag1'])
  // that run ends 20 s on; a minute after the FIRST end its done row is still there
  await clock.advance(20000)
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  await clock.advance(31000)
  expect(await rows()).toEqual(['pacing-agent-ag1'])
  // and gone a minute after its own end
  await clock.advance(31000)
  expect(await rows()).toEqual([])
})

test('review 0.9.53: a compaction pacing hears ends the pause timers', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  on('process.run', () => ({ value: switchReading() }))
  switchEngine(on, { effort: 'medium' })
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 450000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  expect(String((await bandText($)).text)).toContain('450k tokens')
  // /compact is typed
  await $.command.run({ command: 'compact', args: '' })
  expect((await bandText($)).text).toBe(undefined)
  // and an hour on nothing says the session is 450k tokens
  await clock.advance(50 * 60000)
  expect((await bandText($)).text).toBe(undefined)
  await clock.advance(11 * 60000)
  expect((await bandText($)).text).toBe(undefined)
})

// ---- five suspicions a review left (0.9.54) ----

test('a workflow\'s agents, which no list of the engine names, stay in the line through the main turn\'s end, the settles and a compaction; their end is told; one that never ends goes when stale', async ($, on) => {
  const status = engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  // $.agent.list: "a workflow's are not" in it
  const seen = agentEngine(on, { list: () => [] })
  on('command.run', () => ({ text: '' }))
  const wf =(agentIndex: number, description: string) => $.agent.spawn({ prompt: 'p', description, subagentType: 'general-purpose', model: 'haiku', background: false, workflow: { runId: 'wf_abc123', agentIndex } } as any)
  await $.session.measure(measure(10))
  await wf(1, 'review a file')
  await wf(2, 'review another')
  expect(String(status.at(-1)).startsWith('⏳ 2 ')).toBe(true)
  // the Workflow call answered at once: the main turn ends, and the settles pass
  await $.turn.complete(turn('claude-fable-5-2', 1))
  await clock.advance(65000)
  expect(String(status.at(-1)).startsWith('⏳ 2 ')).toBe(true)
  // one ends: told, and one left
  await $.turn.complete(turn('claude-haiku-5-5', 1, 'ag1'))
  expect(seen.toasts.at(-1)).toMatch(/is done with "review a file"/)
  expect(String(status.at(-1)).startsWith('⏳ 1 ')).toBe(true)
  // a compaction counts the agents again from the engine's list: not these
  await $.command.run({ command: 'compact', args: '' })
  await clock.advance(65000)
  expect(String(status.at(-1)).startsWith('⏳ 1 ')).toBe(true)
  // no row to press for a transcript the engine cannot show
  expect(paneModel({ running: [{ id: null, text: 'x' }] }).running[0].id).toBe(null)
  // its end never heard (a run stopped): let go once stale
  await clock.advance(2 * 60 * 60000 + 65000)
  expect(String(status.at(-1)).startsWith('⏳')).toBe(false)
})

// Pacing hears a compaction at /compact (0.9.66): an organization's plugin
// ahead of it passes session.compact and session.append on past it, and the
// engine said so at every compaction.
test('a typed /compact: the pane shows the size it compacts at with Compacting…, then the size after, read once the command has run; no session.compact or session.append hook', async ($, on) => {
  engine(on)
  big(on)
  const clock = mock.clock(on, { now: T0 })
  let live = 380000
  liveUsage(on, () => live)
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  let done = () => {}
  const compacting = new Promise<void>(r => { done = r })
  on('command.run', async () => { await compacting; live = 23000; return { text: '' } })
  const shown = async () => {
    const ui = await $.ui.mount(PANE)
    const used = sciContext((await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text)))
    const b = await compactButton(ui)
    await ui.unmount()
    return [used, b ? (b.label ?? b.props?.label) : null]
  }
  await $.session.measure(measure(10, [], 380000))
  await clock.settle()
  expect(await shown()).toEqual(['380k, compacts at 750k', 'Compact'])
  live = 400000
  const run = $.command.run({ command: 'compact', args: '' })
  await clock.advance(1)
  expect(await shown()).toEqual(['400k, compacts at 750k', 'Compacting…'])
  done()
  await run
  // the size after it at once, no Compact offer, and no measure needed
  expect(await shown()).toEqual(['23k, compacts at 750k', null])
})

test('a terminal draws the week\'s budget line on its bar as ┃, as the per-model bar\'s', () => {
  const j = { all: 30, line: 50, level: 'ok', weekLevel: 'ok', premium: 20, premiumLabel: 'Fable 5.2' }
  const bars = (surface: string) => nodes(paneView(TABLE, paneModel({ j }), { surface })).filter(n => n.type === 'Text' && /[█░]/.test(String(n.props.children))).map(n => String(n.props.children))
  expect(bars('terminal')[0]).toBe(barText([{ pct: 30, color: '#fff' }], 24, 50))
  expect(bars('terminal')[0]).toContain('┃')
  // the minimized form's bar too
  const mini = nodes(paneView(TABLE, paneModel({ j }), { surface: 'terminal', placement: 'widget' })).filter(n => n.type === 'Text' && /[█░]/.test(String(n.props.children))).map(n => String(n.props.children))
  expect(mini[0]).toContain('┃')
})

test('a precompute compacts nothing: a queued /compact still waits, and the toast that says so still comes', async ($, on) => {
  engine(on)
  const clock = mock.clock(on, { now: T0 })
  big(on)
  const toasts: string[] = [], runs: string[] = []
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('fs.read', () => ({ value: '{}' }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (toasts.push(e.text), { value: undefined }))
  on('session.compact', (_: unknown, e: any) => {
    if (e.trigger === 'precompute') return { messages: [{ role: 'assistant', text: 'kept for later', toolUses: [] }] }
    throw new Error('pacing: $.session.compact: not available in a headless (-p / SDK) session yet')
  })
  let done = () => {}
  const compacting = new Promise<void>(r => { done = r })
  on('command.run', async (_: unknown, e: any) => { runs.push('/' + e.command + ' ' + e.args); await compacting; return { text: '' } })
  on('prompt.fill', () => ({ isFilled: true }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  await $.prompt.submit({ text: 'work on', asUser: true })
  await $.session.measure(measure(10, [], 420000))
  await $.turn.complete(turn('claude-fable-5-2', 1))
  const said = toasts.length
  const ui = await $.ui.mount(BAND)
  await $.prompt.submit({ text: 'and on', asUser: true })
  await ui.press({ key: 'pacing-compact' })
  await clock.advance(1)
  await ui.unmount()
  expect(runs).toEqual(['/compact ' + COMPACT_INSTRUCTIONS])
  // the session is busy, and the engine computes a compaction ahead of time meanwhile
  await $.session.compact({ trigger: 'precompute', messages: [{ role: 'user', text: 'work', toolUses: [] }] } as any)
  await clock.advance(COMPACT_RUN_WAIT)
  expect(toasts.slice(said)).toEqual([COMPACT_WAIT_TEXT])
  done()
  await clock.advance(1)
  expect(toasts.slice(said)).toEqual([COMPACT_WAIT_TEXT, '🗜️ compacted.'])
})

// ---- two possible bugs, checked (0.9.58) ----

test('Models this session: a model off the ladder in force is named by itself, not after the model that took its place', () => {
  const prices = { 'claude-fable-5-2': [15, 75, 1.5, 18.75], 'claude-opus-5-5': [5, 25, 0.5, 6.25], 'claude-sonnet-5-5': [3, 15, 0.3, 3.75] }
  // Fable held: the fallback Opus 5.5 high on top; Fable keeps its configured place, tier 1
  const j = { tierOf: { 'claude-opus-5-5': 1, 'claude-sonnet-5-5': 3, 'claude-fable-5-2': 1 }, agentTierOf: { 'claude-opus-5-5': 2, 'claude-sonnet-5-5': 3, 'claude-fable-5-2': 1 },
    tierNames: { 1: 'Opus 5.5 high', 2: 'Opus 5.5 medium', 3: 'Sonnet 5.5 medium' } }
  const own = { 'claude-fable-5-2': { in: 100000, out: 10000, read: 1000000, write: 100000 } }
  const agents = { 'claude-opus-5-5': { in: 100000, out: 10000, read: 0, write: 0 } }
  const named = (mix: any[]) => mix.map(x => tierName(j, x.tier) + ' ' + x.share + '%')
  expect(named(tierMix(own, j.tierOf, prices, agents, j.agentTierOf, j.tierNames))).toEqual(['Opus 5.5 medium 12%', 'Fable 5.2 88%'])
  // the session's own turns on Opus 5.5 at tier 1: Opus 5.5 high, as before
  expect(named(tierMix({ 'claude-opus-5-5': own['claude-fable-5-2'] }, j.tierOf, prices, {}, j.agentTierOf, j.tierNames))).toEqual(['Opus 5.5 high 100%'])
  // Fable on the ladder (not held): its own place, its own name
  const k = { tierOf: { 'claude-fable-5-2': 1, 'claude-opus-5-5': 2 }, tierNames: { 1: 'Fable 5.2 high', 2: 'Opus 5.5 medium' } }
  expect(tierMix(own, k.tierOf, prices, {}, k.tierOf, k.tierNames).map(x => tierName(k, x.tier))).toEqual(['Fable 5.2 high'])
  // without names (an older budget.mjs): by tier, as before
  expect(tierMix(own, j.tierOf, prices, {}, j.agentTierOf).map(x => x.tier)).toEqual([1])
})

// ---- a new install (0.9.91): the flag, the ladder fitted to the plan, the welcome ----
const FLAG_AT = '2026-12-12T08:00:00.000Z'
const WELCOME_LINES = [
  'This week: 36 % used, the budget line is at 47 % today.',
  'Pacing hands work to subagents on cheaper models by itself, so the week lasts to its reset.',
  'Settings: /pacing setup. The guide: /pacing-guide.',
]
// a plan without a per-model window: the weekly meter and the 5-hour one alone
const NO_PER_MODEL = { plan: { windows: [USAGE.plan.windows[0], USAGE.plan.windows[1]], extraUsage: { enabled: false } } }
// The engine beneath a new install: first-run.json and config.json as they
// stand (null: no such file), the app's usage tool, and the runs, those of
// `config.mjs first` apart (`firsts`, answered by `first`) from budget.mjs's
const newInstallEngine = (on: any, opts: { flag: () => string | null; config?: () => string | null; usage?: () => unknown; first?: (words: string[]) => string; layout?: (v: string) => boolean }) => {
  const seen = { runs: [] as string[][], firsts: [] as string[][], order: [] as string[], flagReads: 0, toasts: [] as string[], layouts: [] as string[] }
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'USERPROFILE' ? '/home/test' : undefined }))
  on('session.id', () => ({ value: 'local_s1' }))
  on('fs.read', (_: unknown, e: any) => {
    const p = String(e.path)
    if (/[\\/]\.claude[\\/]pacing[\\/]first-run\.json$/.test(p)) { seen.flagReads++; const v = opts.flag(); if (v === null) throw new Error('ENOENT'); return { value: v } }
    if (/[\\/]\.claude[\\/]pacing[\\/]config\.json$/.test(p) && opts.config) { const v = opts.config(); if (v === null) throw new Error('ENOENT'); return { value: v } }
    return { value: '{}' }
  })
  on('tool.call', (_: unknown, e: any) => (e.tool === USAGE_TOOL ? usageAnswer(opts.usage ? opts.usage() : USAGE) : { result: {} }))
  on('process.run', (_: unknown, e: any) => {
    const argv = [...e.argv]
    if (/config\.mjs$/.test(argv[1]) && argv[2] === 'first') {
      seen.firsts.push(argv.slice(2))
      seen.order.push(argv.slice(2).join(' '))
      return { value: { exitCode: 0, stdout: (opts.first ? opts.first(argv.slice(3)) : '') + '\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    if (/config\.mjs$/.test(argv[1]) && argv[2] === 'layout') {
      seen.layouts.push(argv[3])
      const ok = opts.layout ? opts.layout(argv[3]) : true
      return { value: { exitCode: ok ? 0 : 1, stdout: ok ? 'layout: ' + argv[3] + '\n' : 'could not write config.json\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    seen.runs.push(argv)
    seen.order.push('reading')
    return { value: answer('ahead', 36, { line: 46.7, needFull: null, full: true }) }
  })
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: any) => (seen.toasts.push(e.text), { value: undefined }))
  return seen
}

test('a new install: the flag as it must read; the welcome\'s three lines, the first one a number; this session\'s alone, with a reading, until Got it', () => {
  expect([FIRST_LOOKS, FIRST_LOOK_AGAIN]).toEqual([3, 2000])
  // no file, an empty one or another shape is no new install
  for (const text of ['{}', 'not json', '[]', 'null', JSON.stringify({ fitted: 'none' }), JSON.stringify({ at: 5 })]) expect(firstOf(text)).toBe(null)
  expect(firstOf(JSON.stringify({ at: FLAG_AT, fitted: 'none' }))).toEqual({ at: FLAG_AT, fitted: 'none' })
  expect(welcomeLines(36.4, 46.7)).toEqual(WELCOME_LINES)
  expect(welcomeLines(36.4, 46.7, true)).toEqual([...WELCOME_LINES, 'This plan has no per-model weekly meter, so pacing runs without one (premium none).'])
  expect(welcomeLines(0, 14.3)[0]).toBe('This week: 0 % used, the budget line is at 14 % today.')
  expect(WELCOME_FITTED).toBe(welcomeLines(1, 2, true)[3])
  const j = { all: 36.4, line: 46.7 }
  expect(welcomeOf({ mine: true, gone: false, run: { at: FLAG_AT } }, j)).toEqual(WELCOME_LINES)
  expect(welcomeOf({ mine: true, gone: false, run: { at: FLAG_AT, fitted: 'none' } }, j)).toEqual([...WELCOME_LINES, WELCOME_FITTED])
  expect(welcomeOf({ mine: true, gone: false, run: { at: FLAG_AT, fitted: 'kept' } }, j)).toEqual(WELCOME_LINES)
  // another session's, dismissed, no reading yet, no new install
  expect([welcomeOf({ mine: false, gone: false, run: { at: FLAG_AT } }, j), welcomeOf({ mine: true, gone: true, run: { at: FLAG_AT } }, j),
    welcomeOf({ mine: true, gone: false, run: { at: FLAG_AT } }, null), welcomeOf(null, j)]).toEqual([null, null, null, null])
  // asked for only while it is nobody's: a new install, not this session's yet, not on its way
  const free = (more: Record<string, unknown> = {}) => welcomeFree({ run: { at: FLAG_AT }, mine: false, gone: false, claiming: false, ...more })
  expect([free(), free({ run: null }), free({ run: { at: FLAG_AT, welcome: { session: 'x' } } }), free({ mine: true }), free({ gone: true }), free({ claiming: true }), welcomeFree(null)])
    .toEqual([true, false, false, false, false, false, false])
  // an asking that fails is made twice in a session, no more
  expect([free({ claimTries: 1 }), free({ claimTries: 2 })]).toEqual([true, false])
})

test('the welcome in the pane: first in it, above the meters, its lines as text, the two layouts and Got it, buttons that hold their labels alone; none in the minimized form or without one', () => {
  const reading = { level: 'ahead', all: 36.4, line: 46.7, left: { points: 10.3, tokens: null }, premium: 40, premiumLabel: 'Fable 5.2' }
  // no key at all unless there is one: a model as it was
  expect('welcome' in paneModel({ j: reading })).toBe(false)
  expect('welcome' in paneModel({ j: reading, welcome: [] as any })).toBe(false)
  const m = paneModel({ j: reading, welcome: welcomeLines(36.4, 46.7) })
  expect(m.welcome).toEqual(WELCOME_LINES)
  for (const surface of ['desktop', 'terminal']) {
    let pressed = 0
    const picks: string[] = []
    const tree = nodes(paneView(TABLE, m, { surface, placement: 'dock', onWelcome: () => { pressed++ }, onLayout: (v: string) => picks.push(v) }))
    const texts = tree.filter(n => n.type === 'Text').map(n => String(n.props.children).replace(/\u200b/g, ''))
    expect(texts.slice(0, 6)).toEqual(['▸ WELCOME', ...WELCOME_LINES, 'Layout', '10%'])
    // the two layouts under its lines (0.9.91, the user's word: "graphics should be a choice when first installing"): a press picks one
    const layouts = tree.filter(n => n.type === 'Button' && /^pacing-pane-layout-/.test(String(n.props.key)))
    expect(layouts.map(b => [b.props.key, b.props.label, b.props.children, b.props.variant])).toEqual([['pacing-pane-layout-scifi', 'Sci Fi', undefined, 'secondary'], ['pacing-pane-layout-modern', 'Modern', undefined, 'secondary']])
    layouts[1].props.onPress()
    expect(picks).toEqual(['modern'])
    // the one pressed is marked
    expect(nodes(paneView(TABLE, m, { surface, placement: 'dock', picked: 'modern' })).filter(n => n.type === 'Button' && /^pacing-pane-layout-/.test(String(n.props.key))).map(b => b.props.label)).toEqual(['Sci Fi', '✓ Modern'])
    // every line wraps; the first one, the figures, in the medium weight
    const lines = tree.filter(n => n.type === 'Text' && WELCOME_LINES.includes(String(n.props.children).replace(/\u200b/g, '')))
    expect(lines.map(n => [n.props.wrap, n.props.weight])).toEqual([['wrap', 'medium'], ['wrap', undefined], ['wrap', undefined]])
    const button = tree.find(n => n.type === 'Button' && n.props.key === 'pacing-pane-welcome')
    expect([button.props.label, button.props.children, button.props.variant]).toEqual(['Got it', undefined, 'secondary'])
    button.props.onPress()
    expect(pressed).toBe(1)
    // a section like the others on a surface that draws: its edges in its own accent
    if (surface === 'desktop') expect(tree.filter(n => n.type === 'Svg' && / edge of a section$/.test(String(n.props.alt)) && String(n.props.source).includes(ACCENTS.welcome)).length).toBe(2)
  }
  // the minimized form has nothing to press: none
  const glance = nodes(paneView(TABLE, m, { surface: 'desktop', placement: 'widget' }))
  expect(glance.some(n => n.type === 'Button')).toBe(false)
  expect(glance.some(n => n.type === 'Text' && /WELCOME|This week:/.test(String(n.props.children)))).toBe(false)
  // without a welcome: no block, no button
  const plain = nodes(paneView(TABLE, paneModel({ j: reading }), { surface: 'desktop', placement: 'dock' }))
  expect(plain.some(n => n.type === 'Button' && n.props.key === 'pacing-pane-welcome')).toBe(false)
  expect(plain.some(n => n.type === 'Text' && /WELCOME/.test(String(n.props.children)))).toBe(false)
})

// ---- the pane's two layouts (0.9.91, the user's words: "graphics should be
// a choice when first installing and a setting you can change", "call them
// Sci Fi and Modern layout modes") ----

// a model with every section, as both layouts draw it
const LAYOUT_NOW = new Date(2026, 11, 8, 10, 0).getTime()
const layoutModel = (extra: any = {}) => paneModel({
  j: { all: 55, line: 73.3, level: 'ok', weekLevel: 'ok', tokenUsd: 0.000008, paceUsd: 14.05, left: { points: 18.3, tokens: 13000000 }, premium: 60, premiumLabel: 'Fable 5.2', five: 42,
    fiveReset: new Date(2026, 11, 8, 12, 10).toISOString(), reset: new Date(2026, 11, 10, 12, 0).toISOString() },
  now: LAYOUT_NOW, bd: { totalTokens: 183000, maxTokens: 1000000, rawMaxTokens: 1000000, percentage: 18, categories: [], modelWindow: 1000000 }, autoCompact: 300000,
  running: [
    { id: 'a1', text: 'reader: read the logs 3m', words: 'reader: read the logs', prog: '2/4', time: '3m', model: null, on: 'Haiku 5.5 medium', bar: { done: 2, total: 4 }, slot: 0 },
    { id: 'a2', done: true, state: 'done', text: 'verifier ✓ done · 1m', words: 'verifier: the suite', prog: '', time: '1m', model: null, on: 'Sonnet 5.5 medium', bar: null, slot: 1 },
  ],
  tasks: [{ id: 'bg1', kind: 'shell', what: 'Run the dev server', state: 'running', time: '3m' }],
  ...extra,
} as any)
// a drawing holds the four elements alone, and a Button its label or one Text
const wellFormed = (tree: any[]) => {
  expect([...new Set(tree.map(n => n.type))].sort()).toEqual(['Box', 'Button', 'Svg', 'Text'].filter(t => tree.some(n => n.type === t)).sort())
  for (const b of tree.filter(n => n.type === 'Button')) {
    expect(typeof b.props.label).toBe('string')
    expect(b.props.children === undefined || (b.props.children.type === 'Text' && typeof b.props.children.props.children === 'string')).toBe(true)
  }
}

test('the layout: Sci Fi unless config.json says Modern; a pick in the welcome draws at once, until config.json says it', () => {
  expect(LAYOUT_NAMES).toEqual({ scifi: 'Sci Fi', modern: 'Modern' })
  expect(layoutOf(null, {})).toBe('scifi')
  expect(layoutOf({}, {})).toBe('scifi')
  expect(layoutOf({ layout: 'modern' }, {})).toBe('modern')
  expect(layoutOf({ layout: 'other' }, {})).toBe('scifi')
  expect(layoutOf({ layout: 'scifi' }, { layoutNow: 'modern' })).toBe('modern')
  expect(layoutOf({ layout: 'modern' }, { layoutNow: 'scifi' })).toBe('scifi')
})

test('Modern: the same model, flat; the figure with its level\'s chip, the meters solid with their line, today and the reset under them, the context against where it compacts, the small robot or its check mark (0.9.91)', () => {
  const m = layoutModel()
  const tree = nodes(modernView(TABLE, m, { surface: 'desktop', onAgent: () => {}, onTasks: () => {}, onRefresh: () => {} }))
  wellFormed(tree)
  expect(tree.filter(n => n.type === 'Text').map(n => n.props.children)).toEqual([
    '7h 20m', 'Within budget', 'Est. left today',
    'Weekly', '55 %', 'line 73 % today', 'resets Thu 12:00',
    'Fable 5.2', '60 %', 'line 73 % today · takes hard tasks', 'resets Thu 12:00',
    '5-hour', '42 %', 'resets in 2h 10m',
    'Context', '183k', 'compacts at 300k', '117k left',
    'Agents', 'reader: read the logs', '2/4 · 3m', 'Haiku 5.5 medium', 'verifier: the suite', '1m', 'Sonnet 5.5 medium',
    '▸ Background tasks · 1 running', 'Refresh',
  ])
  // no HUD: no frames, no section edges, no glow; hairlines between the sections
  const svgs = tree.filter(n => n.type === 'Svg')
  expect(svgs.some(n => /edge of a section|frame/i.test(String(n.props.alt)))).toBe(false)
  expect(svgs.some(n => String(n.props.source).includes('filter='))).toBe(false)
  expect(svgs.filter(n => n.props.alt === 'A divider').length).toBe(4)
  // the bars: solid, rounded, BAR_H high; the week's an accent of its own, Fable's its own, the 5-hour neutral
  expect(BAR_H).toBe(8)
  const barOf = (alt: RegExp) => String(svgs.find(n => alt.test(String(n.props.alt))).props.source)
  expect(barOf(/^Weekly/)).toContain(MODERN.week)
  expect(barOf(/^Fable 5.2/)).toContain(MODERN.premium)
  expect(barOf(/^5-hour/)).toContain(MODERN.five)
  expect(barOf(/^Weekly/)).toContain('height="' + BAR_H + '"')
  expect(solidBarSvg(55, MODERN.week, 73.3)).toBe(barOf(/^Weekly/))
  expect(svgs.find(n => /^Context/.test(String(n.props.alt))).props.alt).toBe('Context 61% of the way to where it compacts')
  // the agents: the robot at ROBOT_SIZE, the done one a check mark; a thin bar of its steps
  expect(svgs.filter(n => /^An agent/.test(String(n.props.alt))).map(n => [n.props.alt, n.props.width])).toEqual([['An agent at work', ROBOT_SIZE], ['An agent done', ROBOT_SIZE]])
  expect(svgs.find(n => n.props.alt === 'Step 2 of 4').props.source).toBe(thinBarSvg(0.5, PALETTE[0]))
  // the agents' rows open their transcripts, as in Sci Fi
  expect(tree.filter(n => n.type === 'Button' && /^pacing-agent-a1/.test(String(n.props.key))).length).toBe(3)
  // the tasks open by a press on their row
  expect(nodes(modernView(TABLE, layoutModel({ tasksOpen: true }), { surface: 'desktop', onTasks: () => {} })).filter(n => n.type === 'Text').map(n => n.props.children).slice(-5)).toEqual(['▾ Background tasks · 1 running', 'Refresh', 'shell', 'Run the dev server', '3m'])
  // the terminal: bars of blocks, no drawings; the minimized form: the budget and the week, nothing to press
  const term = nodes(modernView(TABLE, m, { surface: 'terminal', onAgent: () => {} }))
  wellFormed(term)
  expect(term.filter(n => n.type === 'Svg').length).toBe(0)
  expect(term.filter(n => n.type === 'Text').map(n => n.props.children)).toContain('✓ verifier: the suite · 1m (Sonnet 5.5 medium)')
  const glance = nodes(modernView(TABLE, m, { surface: 'desktop', placement: 'widget' }))
  expect(glance.filter(n => n.type === 'Text').map(n => n.props.children)).toEqual(['7h 20m Est. left today', 'Weekly 55%'])
  expect(glance.some(n => n.type === 'Button')).toBe(false)
  // the welcome first, its layouts and Got it, as in Sci Fi
  const welcome = nodes(modernView(TABLE, layoutModel({ welcome: welcomeLines(36.4, 46.7) }), { surface: 'desktop', picked: 'modern' }))
  expect(welcome.filter(n => n.type === 'Text').map(n => String(n.props.children).replace(/\u200b/g, '')).slice(0, 5)).toEqual(['Welcome', ...WELCOME_LINES, 'Layout'])
  expect(welcome.filter(n => n.type === 'Button').slice(0, 3).map(b => b.props.label)).toEqual(['Sci Fi', '✓ Modern', 'Got it'])
})

test('Modern never draws past a narrow pane (360 px): every Box gives way, words wrap with long runs made breakable, tags cut, nothing drawn at a set width but the robot and the check mark', () => {
  const LONG = 'x'.repeat(200)
  const m = layoutModel({
    running: [
      { id: 'a1', text: 'implementer: ' + LONG, words: 'implementer: ' + LONG, prog: '2/7', time: '14m', model: null, on: 'Fable 5.2 xhigh with a very long model tag that will not fit', bar: { done: 2, total: 7 }, slot: 0 },
      { id: 'a5', done: true, state: 'done', text: 'verifier ✓ done · 9m', words: 'verifier: https://example.com/' + LONG, prog: '', time: '9m', model: null, on: 'Sonnet 5.5 medium', bar: null, slot: 1 },
      ...Array.from({ length: 6 }, (_, i) => ({ id: 'b' + i, text: 'tester ' + i, words: 'tester ' + i, prog: '~50%', time: '1m', model: null, on: 'Haiku 5.5 low', bar: { frac: 0.5 } })),
    ],
    tasks: [{ id: 'bg1', kind: 'shell', what: 'X:/pacing/pacing/hooks/' + LONG, state: 'running', time: '3m' }],
    tasksOpen: true,
    welcome: ['This week: ' + LONG],
  })
  for (const tree of [nodes(modernView(TABLE, m, { surface: 'desktop', onAgent: () => {}, onTasks: () => {} }))]) {
    wellFormed(tree)
    for (const b of tree.filter(n => n.type === 'Box' && n.props.flexShrink !== 0)) expect(b.props.minWidth).toBe(0)
    for (const n of tree.filter(n => n.type === 'Text')) {
      const said = String(n.props.children)
      if (n.props.wrap === 'wrap') expect(said.split(/[\s\u200b]/).every(p => [...p].length <= BREAK_AT + 1)).toBe(true)
      else if (n.props.wrap !== 'truncate-end') expect([...said].length).toBeLessThan(40)
    }
    expect(tree.find(n => n.type === 'Text' && String(n.props.children).startsWith('Fable 5.2 xhigh')).props.wrap).toBe('truncate-end')
    for (const v of tree.filter(n => n.type === 'Svg')) expect(v.props.width === undefined || (v.props.width === ROBOT_SIZE && /^An agent (at work|done)$/.test(v.props.alt))).toBe(true)
    // the bars scale to the slot: a viewBox, no set width on the element
    expect(hairSvg()).toContain('viewBox=')
  }
})

test('whether the plan has a per-model window at all, any model\'s (usageOf perModel)', () => {
  expect(usageOf(usageAnswer())!.perModel).toBe(true)
  expect(usageOf(usageAnswer(NO_PER_MODEL))!.perModel).toBe(false)
  // another model's window than the config names: no figure, but a per-model meter all the same
  const opus = { plan: { windows: [...NO_PER_MODEL.plan.windows, { label: 'Weekly · Opus', percentUsed: 7, resetsAt: RESET }] } }
  expect([usageOf(usageAnswer(opus))!.premium, usageOf(usageAnswer(opus))!.perModel]).toEqual([null, true])
  expect(usageOf(usageAnswer(opus), null as any)!.perModel).toBe(true)
})

test('a new install\'s ladder: a plan without a per-model window gets `first fit none` before its first full reading, once; one with a window `first fit keep`', async ($, on) => {
  engine(on)
  let flag: any = { at: FLAG_AT }
  let usage: unknown = NO_PER_MODEL
  const seen = newInstallEngine(on, { flag: () => JSON.stringify(flag), usage: () => usage,
    first: words => { flag = { ...flag, fitted: words[1] === 'none' ? 'none' : 'kept' }; return words[1] === 'none' ? 'fitted: premium none (the plan has no per-model weekly meter)' : 'fitted: kept (the per-model meter stays Fable 5.2)' } })
  await $.session.measure(measure(36))
  expect(seen.firsts).toEqual([['first', 'fit', 'none']])
  expect(seen.runs[0][1]).toMatch(/budget\.mjs$/)
  // fitted first, then the reading that goes by it
  expect(seen.order).toEqual(['first fit none', 'reading'])
  expect(seen.runs[0].slice(2)).toContain('--premium')
  expect(seen.runs[0][seen.runs[0].indexOf('--premium') + 1]).toBe('-')
  // later readings: the flag says fitted, nothing more is run or read for it
  const reads = seen.flagReads
  await $.session.measure(measure(38))
  await $.session.measure(measure(40))
  expect(seen.order).toEqual(['first fit none', 'reading', 'reading', 'reading'])
  expect(seen.flagReads).toBe(reads)
})

test('a new install on a plan with a per-model window keeps the default, Fable above the ladder: `first fit keep`, once', async ($, on) => {
  engine(on)
  let flag: any = { at: FLAG_AT }
  const seen = newInstallEngine(on, { flag: () => JSON.stringify(flag), first: words => { flag = { ...flag, fitted: 'kept' }; return 'fitted: kept (the per-model meter stays Fable 5.2)' } })
  await $.session.measure(measure(36))
  await $.session.measure(measure(38))
  expect(seen.firsts).toEqual([['first', 'fit', 'keep']])
  expect(seen.runs[0][seen.runs[0].indexOf('--premium') + 1]).toBe('41')
})

test('a fit that changes nothing (the flag stays unfitted) is tried twice in a session, no more', async ($, on) => {
  engine(on)
  const seen = newInstallEngine(on, { flag: () => JSON.stringify({ at: FLAG_AT }), first: () => 'could not write first-run.json' })
  for (const pct of [36, 38, 40, 42]) await $.session.measure(measure(pct))
  expect(seen.firsts).toEqual([['first', 'fit', 'keep'], ['first', 'fit', 'keep']])
  expect(seen.runs.length).toBe(4)
})

test('an install from before: no flag beside its config.json is read once and never again, and nothing of a new install runs or shows', async ($, on) => {
  engine(on)
  // (a plan without a per-model window, and a config that says Fable: left as it is)
  const seen = newInstallEngine(on, { flag: () => null, config: () => JSON.stringify({ premium: 'fable' }), usage: () => NO_PER_MODEL })
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  const clock = mock.clock(on, { now: T0 })
  for (const pct of [36, 38, 40]) await $.session.measure(measure(pct))
  await $.turn.complete(turn('claude-opus-5-5', 1))
  for (let i = 0; i < 2; i++) {
    const ui = await $.ui.mount(PANE)
    expect((await ui.findAll({ type: 'Text' })).some((t: any) => /WELCOME|This week:/.test(String(t.text)))).toBe(false)
    expect((await ui.findAll({ type: 'Button' })).some((b: any) => b.props.key === 'pacing-pane-welcome')).toBe(false)
    await ui.unmount()
    await clock.advance(1)
  }
  expect(seen.firsts).toEqual([])
  expect(seen.runs.length).toBe(3)
  expect(seen.flagReads).toBe(1)
})

test('neither config.json nor the flag yet (the start hook still makes them): looked for again at a reading and at a turn\'s end, then fitted', async ($, on) => {
  engine(on)
  let flag: any = null
  let config: string | null = null
  const seen = newInstallEngine(on, { flag: () => (flag ? JSON.stringify(flag) : null), config: () => config, usage: () => NO_PER_MODEL,
    first: () => { flag = { ...flag, fitted: 'none' }; return 'fitted: premium none (the plan has no per-model weekly meter)' } })
  const clock = mock.clock(on, { now: T0 })
  await $.session.measure(measure(36))
  expect([seen.flagReads, seen.firsts.length]).toEqual([1, 0])
  // a turn's end looks again while neither is there
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect(seen.flagReads).toBe(2)
  // the start hook has made both: the next reading fits the ladder
  flag = { at: FLAG_AT }
  config = '{}'
  await clock.advance(CONFIG_FRESH)
  await $.session.measure(measure(38))
  expect(seen.firsts).toEqual([['first', 'fit', 'none']])
})

test('the welcome in a session: asked for at the pane\'s first full draw with a reading, once; drawn first in the pane until Got it, which notes it in the flag', async ($, on) => {
  engine(on)
  let flag: any = { at: FLAG_AT, fitted: 'none' }
  const seen = newInstallEngine(on, { flag: () => JSON.stringify(flag), config: () => JSON.stringify({ premium: null }), usage: () => NO_PER_MODEL, first: words => {
    if (words[0] === 'welcome') { if (!flag.welcome) flag = { ...flag, welcome: { session: words[1], by: words[2], at: FLAG_AT } }; return flag.welcome.session === words[1] ? 'welcome: yours' : 'welcome: taken' }
    if (words[0] === 'done') { flag = { ...flag, welcome: { ...flag.welcome, done: FLAG_AT } }; return 'welcome: done' }
    return ''
  } })
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  const clock = mock.clock(on, { now: T0 })
  const drawn = async (pane: any = PANE) => { const ui = await $.ui.mount(pane); const t = (await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text).replace(/\u200b/g, '')); await ui.unmount(); return t }
  // no reading yet: nothing to say, nothing asked for
  expect((await drawn()).includes('▸ WELCOME')).toBe(false)
  await clock.advance(1)
  expect(seen.firsts).toEqual([])
  await $.session.measure(measure(36))
  // the minimized form asks for nothing
  await drawn({ ...PANE, props: { ...PANE.props, placement: 'widget' } })
  await clock.advance(1)
  expect(seen.firsts).toEqual([])
  // the first full draw with a reading: asked for, for this session, once
  expect((await drawn()).includes('▸ WELCOME')).toBe(false)
  await clock.advance(1)
  expect(seen.firsts).toEqual([['first', 'welcome', 'local_s1', 'pane']])
  expect(flag.welcome.session).toBe('local_s1')
  // drawn from then on, first in the pane: the three lines, and the ladder's fit
  const texts = await drawn()
  expect(texts.slice(0, 5)).toEqual(['▸ WELCOME', ...WELCOME_LINES, WELCOME_FITTED])
  expect(texts).toContain('▸ THIS WEEK')
  await $.turn.complete(turn('claude-opus-5-5', 1))
  expect((await drawn()).slice(0, 4)).toEqual(['▸ WELCOME', ...WELCOME_LINES])
  expect(seen.firsts.length).toBe(1)
  // Got it: gone at once, and noted in the flag
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'pacing-pane-welcome' })
  await clock.advance(1)
  await ui.unmount()
  expect(seen.firsts.at(-1)).toEqual(['first', 'done'])
  expect(typeof flag.welcome.done).toBe('string')
  expect((await drawn()).includes('▸ WELCOME')).toBe(false)
  await clock.advance(1)
  expect(seen.firsts.length).toBe(2)
})

test('a layout picked in the welcome: the pane redraws in it at once, config.json gets it by config.mjs layout, the layout drawn marked from the start; Got it keeps it; a write that fails says so in a toast, the pick drawn on in this session (0.9.91)', async ($, on) => {
  engine(on)
  const flag: any = { at: FLAG_AT, fitted: 'kept', welcome: { session: 'local_s1', by: 'pane', at: FLAG_AT } }
  let cfg: any = {}
  let writes = true
  const seen = newInstallEngine(on, { flag: () => JSON.stringify(flag), config: () => JSON.stringify(cfg), first: words => (words[0] === 'done' ? 'welcome: done' : ''),
    layout: v => (writes ? ((cfg = { ...cfg, layout: v }), true) : false) })
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  const clock = mock.clock(on, { now: T0 })
  const drawn = async () => {
    const ui = await $.ui.mount(PANE)
    const texts = (await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text).replace(/\u200b/g, ''))
    const picks = (await ui.findAll({ type: 'Button' })).filter((b: any) => /^pacing-pane-layout-/.test(String(b.key ?? b.props?.key))).map((b: any) => b.label ?? b.props?.label)
    await ui.unmount()
    // Sci Fi's headings are capitals with a mark; Modern's are words
    return { layout: texts.includes('▸ THIS WEEK') ? 'scifi' : texts.includes('Weekly') ? 'modern' : '?', welcome: texts.includes('▸ WELCOME') || texts.includes('Welcome'), picks }
  }
  await $.session.measure(measure(36))
  expect(await drawn()).toEqual({ layout: 'scifi', welcome: true, picks: ['✓ Sci Fi', 'Modern'] })
  // a write that fails: a toast says how to set it; the pick is drawn on
  writes = false
  const ui0 = await $.ui.mount(PANE)
  await ui0.press({ key: 'pacing-pane-layout-modern' })
  await ui0.unmount()
  await clock.advance(1)
  expect(seen.toasts).toEqual([ICON.failed + ' the pane\'s layout was not saved: /pacing layout modern sets it.'])
  expect(cfg.layout).toBe(undefined)
  expect(await drawn()).toEqual({ layout: 'modern', welcome: true, picks: ['Sci Fi', '✓ Modern'] })
  writes = true
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'pacing-pane-layout-modern' })
  await ui.unmount()
  await clock.advance(1)
  expect(seen.layouts).toEqual(['modern', 'modern'])
  expect(cfg.layout).toBe('modern')
  expect(await drawn()).toEqual({ layout: 'modern', welcome: true, picks: ['Sci Fi', '✓ Modern'] })
  // Got it: the welcome goes, the layout stays
  const ui2 = await $.ui.mount(PANE)
  await ui2.press({ key: 'pacing-pane-welcome' })
  await ui2.unmount()
  await clock.advance(1)
  expect(await drawn()).toEqual({ layout: 'modern', welcome: false, picks: [] })
  expect(seen.toasts.length).toBe(1)
})

test('a reload of the session the welcome belongs to shows it on, without asking again', async ($, on) => {
  engine(on)
  let flag: any = { at: FLAG_AT, fitted: 'kept', welcome: { session: 'local_s1', by: 'pane', at: FLAG_AT } }
  const seen = newInstallEngine(on, { flag: () => JSON.stringify(flag) })
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  const clock = mock.clock(on, { now: T0 })
  const drawn = async () => { const ui = await $.ui.mount(PANE); const t = (await ui.findAll({ type: 'Text' })).map((x: any) => String(x.text).replace(/\u200b/g, '')); await ui.unmount(); await clock.advance(1); return t }
  // this module's memory is new (a reload): the flag names this session
  await $.session.measure(measure(36))
  expect((await drawn()).slice(0, 4)).toEqual(['▸ WELCOME', ...WELCOME_LINES])
  expect(seen.firsts).toEqual([])
})

test('an asking for the welcome that fails is made twice, not at every draw', async ($, on) => {
  engine(on)
  const seen = newInstallEngine(on, { flag: () => JSON.stringify({ at: FLAG_AT, fitted: 'kept' }), first: () => 'could not write first-run.json' })
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.measure(measure(36))
  for (let i = 0; i < 5; i++) {
    const ui = await $.ui.mount(PANE)
    expect((await ui.findAll({ type: 'Text' })).some((x: any) => /WELCOME/.test(String(x.text)))).toBe(false)
    await ui.unmount()
    await clock.advance(1)
  }
  expect(seen.firsts).toEqual([['first', 'welcome', 'local_s1', 'pane'], ['first', 'welcome', 'local_s1', 'pane']])
})

test('a welcome that is another session\'s is not drawn here, and not asked for', async ($, on) => {
  engine(on)
  let flag: any = { at: FLAG_AT, fitted: 'kept', welcome: { session: 'local_other', by: 'pane', at: FLAG_AT } }
  const seen = newInstallEngine(on, { flag: () => JSON.stringify(flag) })
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 182700, window: 1000000, percent: 18, breakdown: BREAKDOWN }, rateLimits: [] } }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.measure(measure(36))
  for (let i = 0; i < 2; i++) {
    const ui = await $.ui.mount(PANE)
    expect((await ui.findAll({ type: 'Text' })).some((x: any) => /WELCOME|This week:/.test(String(x.text)))).toBe(false)
    await ui.unmount()
    await clock.advance(1)
  }
  expect(seen.firsts).toEqual([])
})

test('/pacing nudge off (workNudge, 0.9.91): no line for the session\'s own work while it is off; a config that does not say it gets the line', async ($, on) => {
  engine(on)
  on('process.run', () => ({ value: answer('ahead', 10, { routing: ROUTING() }) }))
  const clock = mock.clock(on, { now: T0 })
  // a new install's config.json
  let config = JSON.stringify({ compactAsk: false, agentNotices: false, workNudge: false })
  const seen = editEngine(on, { config: () => config })
  await $.session.measure(measure(10, [], BIG))
  await $.prompt.submit({ text: 'change the scripts', asUser: true })
  for (const name of ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'e.mjs', 'f.mjs', 'g.mjs']) expect((await editCall($, inWork(name))).context).toBe(undefined)
  expect(seen.ran.length).toBe(7)
  expect(seen.store['nudge:local_s1']).toBe(undefined)
  // `/pacing nudge on`, or a config from before that says nothing: the turn's next edit gets it, with every edit in its count
  config = '{}'
  await clock.advance(CONFIG_FRESH)
  expect((await editCall($, inWork('h.mjs'))).context).toEqual([nudgeText(8)])
})
