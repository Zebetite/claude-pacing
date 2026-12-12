// A new install (0.9.91): the flag config.mjs writes as it creates
// config.json where there was none (first-run.json), the quiet settings
// written into that file, the ladder fitted to the plan once (`first fit`),
// and the welcome, which one session gets once: the pane's (`first
// welcome`) or the start line's (hook.mjs). An install with a config.json
// from before gets none of it. The pane's side is tested with the hooks
// module (pacing/hooks/readings.test.ts).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { sandbox, plugin, scripts } from './helpers.mjs';

const withHome = fn => () => { const s = sandbox(); try { fn(s); } finally { s.cleanup(); } };
const cfgOf = s => JSON.parse(s.read('config.json'));
const flagOf = s => JSON.parse(s.read('first-run.json'));
// a reading taken now, as budget.mjs leaves it for the start line
const state = (s, over = {}) => s.write('state.json', JSON.stringify({
  t: new Date().toISOString(), all: 36.4, line: 46.7, level: 'ahead', premiumModel: 'fable', premiumOut: false,
  next: { model: 'opus', label: 'Opus 5.5', effort: 'high' }, trend: null, ...over,
}));
const start = (s, id, source = 'startup') => {
  const r = s.hook({ input: JSON.stringify({ session_id: id, source }) });
  assert.equal(r.code, 0, r.err);
  return r.out.trim() ? JSON.parse(r.out).hookSpecificOutput.additionalContext : '';
};
const LINES = [
  'This week: 36 % used, the budget line is at 47 % today.',
  'Pacing hands work to subagents on cheaper models by itself, so the week lasts to its reset.',
  'Settings: /pacing setup. The guide: /pacing-guide.',
];
// the start line's sentence on the pane's two layouts (0.9.91)
const LAYOUTS = 'The side pane has two layouts, Sci Fi and Modern: /pacing:pacing layout modern switches.';
// a config.json as an install from before 0.9.91 holds it
const OLD = { tiers: [{ model: 'opus', label: 'Opus 5.5', effort: 'high' }, { model: 'sonnet', label: 'Sonnet 5.5', effort: 'medium' }], lastDayWeight: 1.5, premium: 'fable', installed: '2026-11-01' };

describe('a new install: the flag and the quiet settings', () => {
  test('the first start creates config.json with the notices off, and the flag, once', withHome(s => {
    assert.equal(start(s, 'a').includes('WELCOME'), false);
    const c = cfgOf(s);
    assert.deepEqual([c.agentNotices, c.compactAsk, c.workNudge], [false, false, false]);
    // the rest as the defaults have it: the switch toasts, the hold, the ladder, Fable above it
    assert.deepEqual([c.switchAsk, c.enforceRouting, c.setNextModel, c.premium, c.autoCompact], [true, true, true, 'fable', 750000]);
    assert.deepEqual(c.tiers.map(t => t.model + ' ' + t.effort), ['opus high', 'opus medium', 'sonnet medium']);
    const flag = flagOf(s);
    assert.deepEqual(Object.keys(flag), ['at']);
    assert.ok(!Number.isNaN(Date.parse(flag.at)));
    // a later start, and a command, leave both as they are
    const [cfgText, flagText] = [s.read('config.json'), s.read('first-run.json')];
    start(s, 'b');
    s.config(['init']);
    assert.deepEqual([s.read('config.json'), s.read('first-run.json')], [cfgText, flagText]);
    const show = s.config([]).out;
    assert.match(show, /^offers to compact a large session: off$/m);
    assert.match(show, /^toasts about running subagents: off$/m);
    assert.match(show, /^nudge when the session does an agent's work itself: off$/m);
    assert.match(show, /^offers to switch this session to the recommended model or effort: on$/m);
    assert.match(s.config(['first']).out, /^new install since \S+: ladder not fitted yet, welcome not shown yet$/m);
  }));
  test('show, json and a setting on a folder without a config make a new install too', () => {
    for (const cmd of [[], ['json'], ['weight', '2']]) {
      const s = sandbox();
      try {
        assert.equal(s.config(cmd).code, 0, cmd.join(' '));
        assert.deepEqual([cfgOf(s).agentNotices, cfgOf(s).compactAsk, cfgOf(s).workNudge, s.exists('first-run.json')], [false, false, false, true], cmd.join(' '));
      } finally { s.cleanup(); }
    }
  });
  test('the notices come back with their commands, and reset keeps what is off', withHome(s => {
    s.config(['init']);
    const r = s.config(['apply', 'notify', 'on', '+', 'compact', 'on', '+', 'nudge', 'on']);
    assert.equal(r.code, 0);
    assert.deepEqual([cfgOf(s).agentNotices, cfgOf(s).compactAsk, cfgOf(s).workNudge], [true, true, true]);
    assert.match(r.out, /^nudge when the session does an agent's work itself: on$/m);
    s.config(['nudge', 'off']);
    s.config(['reset']);
    assert.deepEqual([cfgOf(s).agentNotices, cfgOf(s).compactAsk, cfgOf(s).workNudge], [true, true, false]);
    const bad = s.config(['nudge', 'maybe']);
    assert.deepEqual([bad.code, bad.out.trim(), bad.err], [1, 'nudge on | nudge off', '']);
    // a value that is no switch is dropped with a note, and the default (on) stands
    s.writeConfig({ ...cfgOf(s), workNudge: 'sometimes' });
    const show = s.config([]).out;
    assert.match(show, /the nudge to hand work over is not on or off: the default is used/);
    assert.match(show, /^nudge when the session does an agent's work itself: on$/m);
  }));
});

describe('an install from before: nothing changes', () => {
  test('its config.json is left byte for byte, no flag is written, and no start says a welcome', withHome(s => {
    s.writeConfig(OLD);
    const before = s.read('config.json');
    state(s);
    const ctx = start(s, 'a');
    assert.equal(ctx.includes('WELCOME'), false);
    assert.equal(ctx.includes('This week:'), false);
    s.config(['init']);
    s.config([]);
    assert.equal(s.read('config.json'), before);
    assert.equal(s.exists('first-run.json'), false);
    // a key it lacks reads as before: on
    const show = s.config([]).out;
    assert.match(show, /^offers to compact a large session: on$/m);
    assert.match(show, /^toasts about running subagents: on$/m);
    assert.match(show, /^nudge when the session does an agent's work itself: on$/m);
    // and nothing a new install is given once reaches it
    assert.equal(s.config(['first']).out.trim().startsWith('not a new install'), true);
    assert.equal(s.config(['first', 'fit', 'none']).out.trim(), 'not a new install: nothing fitted');
    assert.equal(s.config(['first', 'welcome', 'a']).out.trim(), 'not a new install: no welcome');
    assert.equal(s.config(['first', 'done']).out.trim(), 'welcome: done');
    assert.equal(s.read('config.json'), before);
    assert.equal(s.exists('first-run.json'), false);
  }));
  test('the standalone skill\'s config taken over, and one that does not parse, are no new install', withHome(s => {
    const legacy = path.join(s.home, '.claude', 'skills', 'pacing');
    fs.mkdirSync(legacy, { recursive: true });
    fs.writeFileSync(path.join(legacy, 'config.json'), JSON.stringify(OLD));
    s.config(['init']);
    assert.equal(s.exists('first-run.json'), false);
    assert.equal(cfgOf(s).agentNotices, undefined);
    // damaged: the defaults as they were (on), a copy kept, no flag
    s.write('config.json', '{ not json');
    s.config(['weight', '2']);
    assert.deepEqual([cfgOf(s).agentNotices, cfgOf(s).compactAsk, cfgOf(s).workNudge], [true, true, true]);
    assert.equal(s.exists('first-run.json'), false);
  }));
});

describe('the ladder fitted to the plan, once', () => {
  test('a plan without a per-model window gets premium none, and it is noted', withHome(s => {
    s.config(['init']);
    assert.equal(s.config(['first', 'fit', 'none']).out.trim(), 'fitted: premium none (the plan has no per-model weekly meter)');
    assert.equal(cfgOf(s).premium, null);
    assert.equal(flagOf(s).fitted, 'none');
    // once: the user's own choice afterwards stands
    s.config(['premium', 'fable']);
    assert.equal(s.config(['first', 'fit', 'none']).out.trim(), 'already fitted');
    assert.equal(cfgOf(s).premium, 'fable');
    assert.match(s.config(['first']).out, /ladder fitted, premium none/);
  }));
  test('a plan with one keeps the default, Fable above the ladder', withHome(s => {
    s.config(['init']);
    assert.match(s.config(['first', 'fit', 'keep']).out, /^fitted: kept \(the per-model meter stays Fable 5\.2\)$/m);
    assert.equal(cfgOf(s).premium, 'fable');
    assert.equal(flagOf(s).fitted, 'kept');
    assert.equal(s.config(['first', 'fit', 'none']).out.trim(), 'already fitted');
    assert.equal(cfgOf(s).premium, 'fable');
  }));
  test('a model the user already named for the meter stays; a word it does not take is refused', withHome(s => {
    s.config(['init']);
    s.config(['premium', 'opus']);
    assert.match(s.config(['first', 'fit', 'none']).out, /^fitted: kept/m);
    assert.equal(cfgOf(s).premium, 'opus');
    const bad = s.config(['first', 'fit', 'maybe']);
    assert.deepEqual([bad.code, bad.out.trim(), bad.err], [1, 'first fit none | first fit keep', '']);
    assert.equal(s.config(['first', 'nonsense']).code, 1);
  }));
});

describe('the welcome: one session\'s, once', () => {
  test('the start line says the three lines once, at the first start with a fresh reading', withHome(s => {
    // the first start has no reading: nothing to say yet, and nothing is used up
    assert.equal(start(s, 'a').includes('WELCOME'), false);
    assert.equal(flagOf(s).welcome, undefined);
    state(s);
    const ctx = start(s, 'b');
    assert.ok(ctx.includes('Pacing, WELCOME (a new install; say this to the user once, as one short paragraph at the start of your first reply, keeping its figures and its two commands): ' + LINES.join(' ') + ' ' + LAYOUTS + '\n\n# Delegating work'), ctx);
    const w = flagOf(s).welcome;
    assert.deepEqual([w.session, w.by, typeof w.done], ['b', 'start', 'string']);
    // once: not at the next start, of this session or another
    assert.equal(start(s, 'b', 'clear').includes('WELCOME'), false);
    assert.equal(start(s, 'c').includes('WELCOME'), false);
    assert.match(s.config(['first']).out, /welcome said by the start line, done$/m);
  }));
  test('not on a stale reading, not after a compaction, and not without a session id', withHome(s => {
    s.config(['init']);
    state(s, { t: new Date(Date.now() - 30 * 3600000).toISOString() });
    assert.equal(start(s, 'a').includes('WELCOME'), false);
    state(s);
    assert.equal(start(s, 'a', 'compact').includes('WELCOME'), false);
    const r = s.hook();
    assert.equal(r.code, 0);
    assert.equal(r.out.includes('WELCOME'), false);
    assert.equal(flagOf(s).welcome, undefined);
    // and then it is said
    assert.equal(start(s, 'a').includes('WELCOME'), true);
  }));
  test('a pane that showed it first: the start line says nothing', withHome(s => {
    s.config(['init']);
    assert.equal(s.config(['first', 'welcome', 'a', 'pane']).out.trim(), 'welcome: yours');
    // the same session asks again (a reload): still its own; another's is taken
    assert.equal(s.config(['first', 'welcome', 'a']).out.trim(), 'welcome: yours');
    assert.equal(s.config(['first', 'welcome', 'b']).out.trim(), 'welcome: taken');
    assert.deepEqual([flagOf(s).welcome.session, flagOf(s).welcome.by, flagOf(s).welcome.done], ['a', 'pane', undefined]);
    state(s);
    assert.equal(start(s, 'b').includes('WELCOME'), false);
    assert.equal(s.config(['first', 'done']).out.trim(), 'welcome: done');
    assert.equal(typeof flagOf(s).welcome.done, 'string');
    assert.equal(start(s, 'c').includes('WELCOME'), false);
  }));
  test('a ladder fitted to a plan without a per-model meter is said in it', withHome(s => {
    s.config(['init']);
    s.config(['first', 'fit', 'none']);
    state(s);
    assert.ok(start(s, 'a').includes(LINES[2] + ' This plan has no per-model weekly meter, so pacing runs without one (premium none). ' + LAYOUTS + '\n\n'));
  }));
});

test('the pane\'s welcome and the start line\'s are the same words', async () => {
  const line = await import(pathToFileURL(path.join(scripts, 'line.mjs')).href);
  const hooks = await import(pathToFileURL(path.join(plugin, 'hooks', 'readings.mjs')).href);
  assert.deepEqual(line.welcomeLines(36.4, 46.7), LINES);
  for (const args of [[36.4, 46.7], [0, 14.3, true], [99.6, 100, false]]) assert.deepEqual(hooks.welcomeLines(...args), line.welcomeLines(...args));
  assert.equal(hooks.WELCOME_FITTED, line.WELCOME_FITTED);
  assert.equal(line.welcomeLines(1, 2, true).length, 4);
});
