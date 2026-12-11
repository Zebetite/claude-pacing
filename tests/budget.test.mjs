// budget.mjs: the budget line, the levels, the routing, the bars and the
// tier sheet, the premium meter, the context line and the trend.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox, RESET, FABLE_TOP, levelOf, lineOf, block, sheetRows, routeOf } from './helpers.mjs';

const sb = sandbox();
after(() => sb.cleanup());
// a dry reading in the fixed week; extra flags after
const dry = (now, all, ...more) => sb.budget(['--all', String(all), '--reset', RESET, '--now', now, '--dry', ...more]);
// the same on the ladder before 0.9.66, Fable 5.2 high on tier 1, for the
// tests of Fable on top; fableTop() puts that ladder back after a change
const fb = sandbox();
after(() => fb.cleanup());
const fableTop = () => fb.writeConfig(FABLE_TOP);
fableTop();
const fdry = (now, all, ...more) => fb.budget(['--all', String(all), '--reset', RESET, '--now', now, '--dry', ...more]);

describe('the budget line', () => {
  test('the first half day of a week that resets at noon is 6.7 %', () => {
    const r = dry('2026-11-12T13:00:00Z', 0);
    assert.equal(r.code, 0, r.out);
    assert.equal(lineOf(r.out), 6.7);
    assert.match(r.out, /^day 1 of 8 \(calendar days\)/m);
  });
  test('the line steps up at local midnight, not at the hour of the reset', () => {
    assert.equal(lineOf(dry('2026-11-13T23:59:00Z', 0).out), 20);
    assert.equal(lineOf(dry('2026-11-14T00:01:00Z', 0).out), 33.3);
    assert.match(dry('2026-11-13T23:59:00Z', 0).out, /counted to midnight/);
  });
  test('the last 24 h weigh 1.5 by default', () => {
    // midnight before the last day: 6.5 days of 7.5 units, of which 0.5 weigh 1.5
    assert.equal(lineOf(dry('2026-11-18T13:00:00Z', 0).out), 90);
    const r = dry('2026-11-19T01:00:00Z', 0);
    assert.equal(lineOf(r.out), 100);
    assert.match(r.out, /counted to the reset/);
    assert.match(r.out, /^day 8 of 8/m);
  });
  test('the last-day weight follows the config', () => {
    sb.config(['weight', '1']);
    try {
      assert.equal(lineOf(dry('2026-11-18T13:00:00Z', 0).out), 92.9);
    } finally { sb.config(['reset']); }
  });
});

describe('levels against a line of 20 %', () => {
  const at = all => levelOf(dry('2026-11-13T12:00:00Z', all).out);
  const cases = [[14.9, 'ahead'], [15, 'on pace'], [20, 'on pace'], [20.5, 'over'], [25, 'over'], [25.1, 'throttle'], [94.9, 'throttle'], [95, 'stop']];
  for (const [all, level] of cases) test(all + ' % is ' + level, () => assert.equal(at(all), level));
});

describe('routing on the default ladder', () => {
  const now = '2026-11-13T12:00:00Z';
  // Opus 5.5 high on tier 1 since 0.9.66
  const top = 'tier 1 Opus 5.5 high (the session)', opus = 'tier 2 Opus 5.5 medium (subagent)', sonnet = 'tier 3 Sonnet 5.5 medium (subagent)';
  // a specified change on tier 1 is an implementer's at every level below
  // throttle, and routine work goes to tier 2 from "ahead" on (0.9.77)
  const impl = 'tier 1 Opus 5.5 high (subagent: pacing:implementer)';
  const table = {
    10: ['ahead', [top, impl, opus, top]],
    18: ['on pace', [top, impl, opus, top]],
    // within 5 points over the work routes as on pace (0.9.59)
    22: ['over', [top, impl, opus, top]],
    30: ['throttle', [opus + ', the session itself only for what Opus 5.5 medium would get wrong', opus, opus, opus]],
    // 20 points over the line or more: the session itself belongs a tier down too
    45: ['throttle', [opus + ', the session itself only for what Opus 5.5 medium would get wrong', opus, opus, opus]],
    96: ['stop', [sonnet, sonnet, sonnet, sonnet]],
  };
  for (const [all, [level, want]] of Object.entries(table)) {
    test(level + ' at ' + all, () => {
      const out = dry(now, all).out;
      assert.equal(levelOf(out), level);
      ['judgment', 'medium', 'routine', 'trivial'].forEach((cls, i) => assert.equal(routeOf(out, cls), want[i], cls));
      assert.match(out, /^ {2}bulky {4}-> tier 3 Sonnet 5.5 medium \(subagent\) at any level/m);
      assert.match(out, new RegExp('^next session: ' + (level === 'stop' || all - 20 >= 20 ? 'Opus 5.5 medium' : 'Opus 5.5 high') + '$', 'm'));
    });
  }
});

describe('the bars and the tier sheet', () => {
  const full = ['--premium', '40', '--five', '55', '--five-reset', '2026-11-13T15:00:00Z', '--context', '12', '--context-tokens', '120000',
    '--extra-spent', '3', '--extra-limit', '50', '--extra-currency', 'EUR', '--session', 'claude-fable-5-2'];
  test('every line of the block stays within 68 columns, at every level', () => {
    for (const all of [10, 18, 22, 30, 96]) {
      const lines = block(dry('2026-11-13T12:00:00Z', all, ...full).out);
      assert.ok(lines.length > 6);
      for (const l of lines) assert.ok(l.length <= 68, all + ' %: ' + l.length + ' columns: ' + l);
    }
  });
  test('also with six tiers and the premium meter out', () => {
    sb.config(['add', 'haiku', 'low']); sb.config(['add', 'haiku', 'medium']); sb.config(['add', 'sonnet', 'low']);
    try {
      for (const all of [10, 30]) {
        const lines = block(dry('2026-11-13T12:00:00Z', all, ...full.map(v => (v === '40' ? '100' : v))).out);
        for (const l of lines) assert.ok(l.length <= 68, l.length + ' columns: ' + l);
      }
    } finally { sb.config(['reset']); }
  });
  test('the bars: 20 cells, the line marked on the weekly bar', () => {
    const lines = block(dry('2026-11-13T12:00:00Z', 10, ...full).out);
    const all = lines.find(l => l.startsWith('Weekly '));
    assert.match(all, /^Weekly {5}[█░│]{20} {2}10 % \/ 20 % pace · resets in 6d 0h$/);
    // 10 % fills 2 cells; the line at 20 % marks the 4th
    assert.equal(all.slice(11, 31), '██░│' + '░'.repeat(16));
    assert.ok(lines.some(l => /^5-hour {5}[█░]{20} {2}55 %  resets 15:00$/.test(l)));
    // the per-model bar carries the same line: 40 % against 20 % marks the 4th cell
    assert.ok(lines.some(l => /^Fable 5.2 {2}[█░│]{20} {2}40 % \/ 20 % pace$/.test(l)), lines.join('\n'));
    assert.equal(lines.find(l => l.startsWith('Fable')).slice(11, 31), '███│████' + '░'.repeat(12));
    assert.ok(lines.some(l => /^Context {4}[█░]{20} {2}12 %  120k tokens$/.test(l)));
  });
  test('the sheet says what each tier takes at each level', () => {
    const sheet = all => sheetRows(dry('2026-11-13T12:00:00Z', all).out).join('\n');
    assert.match(sheet(10), /^1 +Opus 5.5 high +the session: judgment, trivial work; pacing:implementer: medium work$/m);
    assert.match(sheet(10), /^2 +Opus 5.5 medium +subagents: routine work$/m);
    assert.match(sheet(10), /^3 +Sonnet 5.5 medium +subagents: bulky output/m);
    assert.match(sheet(18), /^2 +Opus 5.5 medium +subagents: routine work$/m);
    assert.match(sheet(22), /^2 +Opus 5.5 medium +subagents: routine work$/m);
    assert.match(sheet(22), /^1 +Opus 5.5 high +the session: judgment, trivial work; pacing:implementer: medium work$/m);
    assert.match(sheet(25.5), /^2 +Opus 5.5 medium +subagents: judgment, medium, routine, trivial work$/m);
    assert.match(sheet(30), /^1 +Opus 5.5 high +the session: only what Opus 5.5 medium would get wrong$/m);
    assert.match(sheet(30), /^2 +Opus 5.5 medium +subagents: judgment, medium, routine, trivial work$/m);
    assert.match(sheet(96), /^1 +Opus 5.5 high +the session: wrap up/m);
    assert.match(sheet(96), /^2 +Opus 5.5 medium +nothing: wrap up$/m);
    // Fable 5.2 above the ladder: its meter not read, the hardest task alone;
    // the week over its line, or its meter: not now; at stop no row
    assert.match(sheet(10), /^\+ +Fable 5.2 high +a subagent: the hardest contained task, one at a time$/m);
    assert.match(sheet(18), /^\+ +Fable 5.2 high +a subagent: the hardest contained task, one at a time$/m);
    assert.match(sheet(22), /^\+ +Fable 5.2 high +not now: the week is over its budget line$/m);
    assert.match(sheet(30), /^\+ +Fable 5.2 high +not now: the week is far over its budget line$/m);
    assert.match(sheetRows(dry('2026-11-13T12:00:00Z', 10, '--premium', '40').out).join('\n'), /^\+ +Fable 5.2 high +not now: its meter is far over its budget line$/m);
    assert.doesNotMatch(sheet(96), /^\+/m);
  });
});

describe('the premium meter', () => {
  const now = '2026-11-13T12:00:00Z';
  test('below 100 % it is paced on the same line; under it, all models decide', () => {
    const out = fdry(now, 10, '--premium', '12').out;
    assert.equal(levelOf(out), 'ahead');
    assert.match(out, /Fable 5.2 12 % -> ahead$/m);
    assert.match(out, /^Fable 5.2 used 12 %, delta -8 -> ahead$/m);
    assert.doesNotMatch(out, /out until the reset/);
  });
  test('at 100 % Fable leaves the ladder and the fallback takes tier 1', () => {
    const out = fdry(now, 10, '--premium', '100').out;
    assert.match(out, /-> ahead, Fable 5.2 out$/m);
    assert.equal(routeOf(out, 'judgment'), 'tier 1 Opus 5.5 high (the session)');
    assert.equal(routeOf(out, 'medium'), 'tier 1 Opus 5.5 high (subagent: pacing:implementer)');
    assert.match(sheetRows(out).join('\n'), /^- +Fable 5.2 high +out until the reset: its meter is at 100 %$/m);
    assert.match(out, /^do: Fable 5\.2 is out until the reset: this session belongs on Opus 5\.5 high now; a toast tells the user \(without the hooks module: model menu Opus 5\.5, effort high\)\. /m);
    assert.match(out, /^next session: Opus 5.5 high$/m);
  });
  test('the old --fable flag still reads the meter', () => {
    assert.match(fdry(now, 10, '--fable', '100').out, /Fable 5.2 out$/m);
  });
  test('fallback none: the remaining tiers move up', () => {
    fb.config(['fallback', 'none']);
    try {
      const out = fdry(now, 10, '--premium', '100').out;
      assert.equal(routeOf(out, 'judgment'), 'tier 1 Opus 5.5 medium (the session)');
      assert.match(out, /^ {2}bulky {4}-> tier 2 Sonnet 5.5 medium/m);
    } finally { fableTop(); }
  });
  test('premium none: the flag is ignored and no meter row is drawn', () => {
    fb.config(['premium', 'none']);
    try {
      const out = fdry(now, 10, '--premium', '100').out;
      assert.equal(routeOf(out, 'judgment'), 'tier 1 Fable 5.2 high (the session)');
      assert.doesNotMatch(out, /out until|^Fable 5.2 used/m);
      assert.equal(block(out).filter(l => l.startsWith('Fable')).length, 0);
    } finally { fb.config(['premium', 'fable']); }
  });
  test('every tier on the premium model, no fallback, meter full: wrap up, no crash', () => {
    fb.config(['set', '2', 'fable', 'medium']); fb.config(['remove', '3']); fb.config(['fallback', 'none']);
    try {
      const r = fdry(now, 10, '--premium', '100');
      assert.equal(r.code, 0, r.out + r.err);
      assert.match(r.out, /^do: no model left on the ladder/m);
    } finally { fableTop(); }
  });
});

describe('the context line', () => {
  const now = '2026-11-13T12:00:00Z';
  const ctx = (...f) => dry(now, 10, ...f).out.split(/\r?\n/).find(l => l.startsWith('context ')) || '';
  test('by tokens: nothing under 400 000', () => assert.equal(ctx('--context-tokens', '399999'), 'context 400k tokens'));
  // all work stays in this session: compact and go on, never leave for a new one
  test('by tokens: from 400 000 compact at a natural break and go on here, whatever the next task is', () => {
    const l = ctx('--context-tokens', '400000');
    assert.match(l, /-> suggest compacting the conversation at the next natural break \(\/compact\), then go on here, whatever the next task is/);
    assert.match(l, /an unrelated task is a reason to compact first, not to leave$/);
    assert.doesNotMatch(l, /new session/);
  });
  test('by tokens: from 650 000 compact first, the next task whole to one agent, its outcome given here', () => {
    const l = ctx('--context-tokens', '650000');
    assert.match(l, /-> this session is the expensive part now: compact first if not yet done \(\/compact\)\. A next task with a clear outcome goes WHOLE to one fresh agent, without asking/);
    assert.match(l, /read only its report and give the user the outcome here\./);
  });
  test('by tokens: from 650 000 a new session is never offered, only named as the last resort', () => {
    const l = ctx('--context-tokens', '650000');
    assert.match(l, /Never offer a new session: name one only when the session cannot be compacted or the user asks, with a handover \(\/pacing handover\)$/);
  });
  test('the whole-task agent: never below tier 2, judgment on the fallback', () => {
    const whole = all => (fdry(now, all, '--context-tokens', '700000').out.match(/without asking \((.*?)\)/) || [])[1];
    // ahead: every class routes to tier 1, but a whole task goes no lower than tier 2 and judgment to the fallback
    assert.equal(whole(10), 'judgment on Opus 5.5 high, medium on Opus 5.5 medium, routine on Opus 5.5 medium');
    assert.equal(whole(30), 'judgment on Opus 5.5 high, medium on Opus 5.5 medium, routine on Opus 5.5 medium');
    // with no fallback, judgment goes to tier 1
    fb.config(['fallback', 'none']);
    try { assert.match(whole(10), /^judgment on Fable 5\.2 high,/); } finally { fableTop(); }
    // at stop nothing is handed out, only wrapped up
    assert.equal(whole(96), undefined);
  });
  test('tokens win over the percentage', () => {
    assert.equal(ctx('--context', '60', '--context-tokens', '100000'), 'context 100k tokens (60 % of the window)');
  });
  test('by percentage alone: 40 % and 65 %', () => {
    assert.equal(ctx('--context', '39'), 'context 39 % of the window');
    assert.match(ctx('--context', '40'), /then go on here/);
    assert.match(ctx('--context', '65'), /expensive part now/);
  });
  test('the context bar names the advice', () => {
    const bars = c => block(dry(now, 10, '--context', '40', '--context-tokens', c).out).find(l => l.startsWith('Context'));
    assert.match(bars('420000'), / {2}compact \(\/compact\) at a break$/);
    assert.match(bars('700000'), / {2}next task whole to an agent$/);
    for (const c of ['420000', '700000']) assert.ok(bars(c).length <= 68, bars(c));
  });
  test('a token count that is not a number is refused', () => {
    const r = dry(now, 10, '--context-tokens', 'lots');
    assert.equal(r.code, 1);
    assert.match(r.out, /bad input/);
  });
});

describe('the trend', () => {
  // the line at Sunday 12:00 is 46.7 %; 40 % used is "ahead" on the line alone
  const now = '2026-11-15T12:00:00Z';
  const seed = (hoursBefore, all) => sb.write('log.jsonl', JSON.stringify({
    t: new Date(Date.parse(now) - hoursBefore * 3600000).toISOString(), all, line: 30, level: 'ahead', reset: RESET,
  }) + '\n');
  test('a projection past 115 % is a figure of its own: the level stays the week\'s own (0.9.87)', () => {
    seed(24, 20);
    const out = dry(now, 40).out;
    assert.equal(levelOf(out), 'ahead');
    assert.doesNotMatch(out, /raised by the trend|far over/);
    assert.match(out, /^trend: \+20 %\/day over the last 24 h, projected 120 % at reset, reaches 100 % 2026-11-18 12:00$/m);
  });
  test('a projection between 100 and 115 % moves no level either', () => {
    seed(24, 24);
    assert.equal(levelOf(dry(now, 40).out), 'ahead');
  });
  test('a sample under 20 h is shown but does not move the level', () => {
    seed(10, 30);
    const out = dry(now, 40).out;
    assert.equal(levelOf(out), 'ahead');
    assert.match(out, /sample under 20 h, not applied to the level/);
  });
  test('at "ahead", 10 points or more that the trend leaves at the reset are named as unused', () => {
    const json = () => JSON.parse(sb.budget(['--all', '40', '--reset', RESET, '--now', now, '--source', 'hook', '--dry']).out.trim());
    // 5 points a day, 4 days to go: 60 % at the reset
    seed(24, 35);
    assert.match(dry(now, 40).out, /^unused: at this pace about 40 % of the week goes unused at the reset, and it does not carry over: there is room for harder work and more effort$/m);
    assert.equal(json().unused, 40);
    // 14 points a day: 96 %, under 10 points left over
    seed(24, 26);
    assert.doesNotMatch(dry(now, 40).out, /^unused:/m);
    assert.equal(json().unused, null);
    // a sample under 20 h says nothing
    seed(10, 39);
    assert.doesNotMatch(dry(now, 40).out, /^unused:/m);
    // not past the line: 50 % used is over it
    seed(24, 49);
    assert.doesNotMatch(dry(now, 50).out, /^unused:/m);
  });
  test('the hooks module\'s answer carries the 5-hour window: its figure and reset, and none without one', () => {
    const fiveReset = new Date(Date.parse(now) + 2 * 3600000).toISOString();
    const j = JSON.parse(sb.budget(['--all', '40', '--reset', RESET, '--five', '42', '--five-reset', fiveReset, '--now', now, '--source', 'hook', '--dry']).out.trim());
    assert.deepEqual([j.five, j.fiveReset, j.fiveFull], [42, fiveReset, null]);
    const none = JSON.parse(sb.budget(['--all', '40', '--reset', RESET, '--now', now, '--source', 'hook', '--dry']).out.trim());
    assert.deepEqual([none.five, none.fiveReset, none.fiveFull], [null, null, null]);
  });
  test('a reading of another week is not a trend', () => {
    sb.write('log.jsonl', JSON.stringify({ t: '2026-11-14T12:00:00Z', all: 5, reset: '2026-11-26T12:00:00Z' }) + '\n');
    assert.doesNotMatch(dry(now, 40).out, /^trend:/m);
  });
  test('a line that does not parse is skipped', () => {
    seed(24, 20);
    sb.write('log.jsonl', '{cut off\n' + sb.read('log.jsonl'));
    assert.match(dry(now, 40).out, /^trend: \+20 %\/day over the last 24 h/m);
  });
});

describe('a reading that is not dry', () => {
  test('logs it, writes state.json and the next-session defaults', () => {
    const s = sandbox();
    try {
      // a desktop app preset to be updated
      const preset = { byAccount: { a: { builtIns: { local: { settings: { modelId: 'claude-sonnet-5-5', effort: 'low' } } } } } };
      s.write('../../AppData/Local/Claude-Data/acct/ccd-session-presets.json', JSON.stringify(preset));
      const r = s.budget(['--all', '45', '--reset', RESET, '--now', '2026-11-13T12:00:00Z']);
      assert.equal(r.code, 0, r.out);
      const log = s.read('log.jsonl').trim().split('\n').map(l => JSON.parse(l));
      assert.equal(log.length, 1);
      assert.equal(log[0].level, 'throttle');
      const state = JSON.parse(s.read('state.json'));
      assert.equal(state.next.label, 'Opus 5.5');
      assert.equal(state.delta, 25);
      const settings = JSON.parse(s.read('../settings.json'));
      assert.deepEqual([settings.model, settings.effortLevel], ['opus', 'medium']);
      const p = JSON.parse(s.read('../../AppData/Local/Claude-Data/acct/ccd-session-presets.json'));
      assert.deepEqual(p.byAccount.a.builtIns.local.settings, { modelId: 'claude-opus-5-5', effort: 'medium' });
      // `log` lists it
      assert.match(s.budget(['log']).out, /all {4}45 % {2}line {4}20 % {2}throttle/);
    } finally { s.cleanup(); }
  });
  test('next off leaves settings.json alone', () => {
    const s = sandbox();
    try {
      s.config(['next', 'off']);
      s.budget(['--all', '30', '--reset', RESET, '--now', '2026-11-13T12:00:00Z']);
      assert.ok(s.exists('state.json'));
      assert.ok(!s.exists('../settings.json'));
    } finally { s.cleanup(); }
  });
  test('--dry writes nothing', () => {
    const s = sandbox();
    try {
      assert.equal(s.budget(['--all', '30', '--reset', RESET, '--now', '2026-11-13T12:00:00Z', '--dry']).code, 0);
      assert.ok(!s.exists('log.jsonl') && !s.exists('state.json') && !s.exists('../settings.json'));
    } finally { s.cleanup(); }
  });
  test('a state.json that cannot be written does not stop the reading: it is logged, the settings follow and the hooks module gets its line', () => {
    const s = sandbox();
    try {
      // a folder in the file's place: every write of it fails
      fs.mkdirSync(s.file('state.json'), { recursive: true });
      const r = s.budget(['--all', '45', '--reset', RESET, '--now', '2026-11-13T12:00:00Z']);
      assert.equal(r.code, 0, r.out + r.err);
      assert.equal(r.err, '');
      assert.match(r.out, /^settings\.json: the terminal CLI now defaults to Opus 5\.5 medium/m);
      assert.deepEqual([JSON.parse(s.read('../settings.json')).model, s.read('log.jsonl').trim().split('\n').length], ['opus', 1]);
      const h = s.budget(['--all', '47', '--reset', RESET, '--now', '2026-11-13T12:10:00Z', '--source', 'hook']);
      assert.equal(h.code, 0, h.out + h.err);
      const j = JSON.parse(h.out.trim());
      assert.deepEqual([j.all, j.level, j.logged], [47, 'throttle', true]);
      assert.equal(s.read('log.jsonl').trim().split('\n').length, 2);
      assert.equal(JSON.parse(s.read('line.json')).all, 47);
    } finally { s.cleanup(); }
  });
  test('a reset that has passed, or lies more than 7 days ahead, is refused: one line, and nothing is logged or set', () => {
    const s = sandbox();
    try {
      const now = '2026-11-13T12:00:00.000Z';
      const settings = JSON.stringify({ theme: 'dark', model: 'fable', effortLevel: 'high' });
      const preset = JSON.stringify({ byAccount: { a: { builtIns: { local: { settings: { modelId: 'claude-fable-5-2', effort: 'high' } } } } } });
      const kept = () => ['log.jsonl', 'state.json', 'rate.json', 'line.json', 'scan.json', '../settings.json', '../../AppData/Local/Claude-Data/acct/ccd-session-presets.json']
        .map(f => (s.exists(f) ? s.read(f) : null));
      const cases = [
        // a week that ended an hour ago, and one that ends now
        ['2026-11-13T11:00:00.000Z', 'no reading was taken: --reset 2026-11-13T11:00:00.000Z has passed (now ' + now + ')'],
        [now, 'no reading was taken: --reset ' + now + ' has passed (now ' + now + ')'],
        // 8 days ahead: the line would be 0 %, and 6 % used "throttle"
        ['2026-11-21T12:00:00.000Z', 'no reading was taken: --reset 2026-11-21T12:00:00.000Z is over 7 days ahead (now ' + now + ')'],
        ['2026-11-20T13:00:01.000Z', 'no reading was taken: --reset 2026-11-20T13:00:01.000Z is over 7 days ahead (now ' + now + ')'],
      ];
      // with nothing there, and with a reading before it: the files stay as they are
      for (const before of [false, true]) {
        if (before) {
          s.write('../settings.json', settings);
          s.write('../../AppData/Local/Claude-Data/acct/ccd-session-presets.json', preset);
          assert.equal(s.budget(['--all', '10', '--reset', RESET, '--now', '2026-11-13T11:50:00.000Z', '--source', 'hook']).code, 0);
        }
        const was = kept();
        for (const [reset, line] of cases) for (const more of [[], ['--source', 'hook'], ['--dry'], ['--brief']]) {
          const r = s.budget(['--all', '6', '--premium', '3', '--reset', reset, '--now', now, '--session', 'claude-fable-5-2', ...more], { env: { CLAUDE_CODE_SESSION_ID: 'sess-1' } });
          assert.equal(r.code, 1, reset + ' ' + more.join(' '));
          assert.equal(r.out.trim(), line);
          assert.equal(r.err, '');
          assert.deepEqual(kept(), was, reset + ' ' + more.join(' '));
          assert.ok(!s.exists('sessions'), 'no mark of the session either');
        }
      }
      // the reset time jitters: 7 days and an hour ahead is still this week's
      const edge = s.budget(['--all', '6', '--reset', '2026-11-20T13:00:00.000Z', '--now', now, '--dry']);
      assert.equal(edge.code, 0, edge.out);
      assert.equal(levelOf(edge.out), 'on pace');
    } finally { s.cleanup(); }
  });
});

describe('arguments', () => {
  test('a mistyped flag is refused, not taken for a missing meter', () => {
    const r = dry('2026-11-13T12:00:00Z', 10, '--premum', '100');
    assert.equal(r.code, 1);
    assert.match(r.out, /unknown option --premum/);
  });
  test('without --all and --reset it prints the usage', () => {
    const r = sb.budget(['--all', '10']);
    assert.equal(r.code, 1);
    assert.match(r.out, /^usage: node budget.mjs/);
  });
  test('a word that is no command is named, before the usage', () => {
    for (const args of [['foo'], ['status', '--all', '10', '--reset', RESET, '--now', '2026-11-13T12:00:00Z', '--dry']]) {
      const r = sb.budget(args);
      assert.equal(r.code, 1);
      assert.match(r.out, new RegExp('^unknown command "' + args[0] + '"\\r?\\nusage: node budget\\.mjs'));
    }
  });
  test('log and week take a whole number above 0, or none', () => {
    const s = sandbox();
    try {
      for (let i = 1; i <= 6; i++) s.budget(['--all', String(i), '--reset', RESET, '--now', '2026-11-13T1' + i + ':00:00Z']);
      const rows = out => out.trim().split(/\r?\n/);
      assert.equal(rows(s.budget(['log']).out).length, 6);
      assert.equal(rows(s.budget(['log', '2']).out).length, 2);
      assert.match(rows(s.budget(['log', '1']).out)[0], /all {5}6 %/);
      for (const n of ['-5', '0', '1.5', 'five', '']) {
        const l = s.budget(['log', n]);
        assert.equal(l.code, 1, n);
        assert.equal(l.out.trim(), 'log [n]: n is a whole number above 0 (the last n readings), not "' + n + '"');
        const w = s.budget(['week', n]);
        assert.equal(w.code, 1, n);
        assert.equal(w.out.trim(), 'week [n]: n is a whole number above 0 (the last n weeks), not "' + n + '"');
      }
      assert.equal(s.budget(['week', '3']).code, 0);
    } finally { s.cleanup(); }
  });
  test('--now without a date is bad input, not the clock\'s time; a date that is none is refused as before', () => {
    for (const now of [['--now'], ['--now', ''], ['--now', 'garbage'], ['--now', '--dry']]) {
      const r = sb.budget(['--all', '10', '--reset', RESET, ...now]);
      assert.equal(r.code, 1, now.join(' '));
      assert.equal(r.out.trim(), 'bad input: percents must be numbers from 0, dates ISO 8601');
      assert.equal(r.err, '');
    }
    for (const bad of [['--reset', 'garbage'], ['--reset', RESET, '--five', '10', '--five-reset', 'garbage']]) {
      const r = sb.budget(['--all', '10', '--now', '2026-11-13T12:00:00Z', '--dry', ...bad]);
      assert.equal(r.code, 1, bad.join(' '));
      assert.equal(r.out.trim(), 'bad input: percents must be numbers from 0, dates ISO 8601');
    }
  });
  test('a meter the plan lacks is -', () => {
    const r = dry('2026-11-13T12:00:00Z', 10, '--premium', '-', '--five', '-');
    assert.equal(r.code, 0);
    assert.doesNotMatch(r.out, /5-hour/);
  });
  test('the session model by id: upward line on a lower tier', () => {
    const out = fdry('2026-11-13T12:00:00Z', 10, '--session', 'claude-opus-5-5').out;
    // high effort on the top model; xhigh for a very hard task alone (0.9.81)
    assert.match(out, /^upward: room in the week: .* may go to a Fable 5\.2 high subagent; xhigh only for a very hard task with a clear deliverable \(a Fable 5\.2 xhigh subagent\), never as the routine step up$/m);
    assert.match(fdry('2026-11-13T12:00:00Z', 10, '--session', 'claude-haiku-5-5').out, /^note: the session's model "claude-haiku-5-5" is not on the ladder$/m);
  });
});

describe('upward: subagents above the session where the budget has room', () => {
  const now = '2026-11-13T12:00:00Z';
  const upward = out => (out.match(/^upward: (.*)$/m) || [])[1] || null;
  const WORK = 'work that a stronger model or more effort does better (design, a hard bug with a clear case, a review, the final check of a large change) may go to ';
  // xhigh is named for a very hard task alone (the user's word, 0.9.81:
  // "dont use xhigh unless very hard task"), never as the step up
  const HARD = model => 'xhigh only for a very hard task with a clear deliverable (' + model + ' xhigh subagent), never as the routine step up';
  test('room in the week and in the per-model meter, tier 1 at high: nothing goes up by default, xhigh for a very hard task alone', () => {
    assert.equal(upward(fdry(now, 10, '--premium', '10').out), 'room in the week and in Fable 5.2\'s meter: ' + HARD('a Fable 5.2'));
    assert.equal(upward(fdry(now, 18, '--premium', '18').out), 'room in the week and in Fable 5.2\'s meter: ' + HARD('a Fable 5.2'));
    // no per-model meter: the week alone
    assert.equal(upward(fdry(now, 18, '--premium', '-').out), 'room in the week: ' + HARD('a Fable 5.2'));
    // the session known to run on tier 1: the same
    assert.equal(upward(fdry(now, 18, '--premium', '-', '--session', 'claude-fable-5-2').out), 'room in the week: ' + HARD('a Fable 5.2'));
  });
  test('allowance that would go unused: still high, never two steps up, and never under the effort it starts from', () => {
    // Sunday, 5 points a day: 40 % goes unused at the reset
    const sunday = '2026-11-15T12:00:00Z';
    fb.write('log.jsonl', JSON.stringify({ t: new Date(Date.parse(sunday) - 24 * 3600000).toISOString(), all: 35, line: 30, level: 'ahead', reset: RESET }) + '\n');
    try {
      assert.match(fdry(sunday, 40).out, /^unused: /m);
      assert.equal(upward(fdry(sunday, 40).out), 'room in the week: ' + HARD('a Fable 5.2'));
      // tier 1 at medium: high is the step up, with or without unused allowance
      fb.config(['set', '1', 'fable', 'medium']);
      assert.equal(upward(fdry(sunday, 40).out), 'room in the week: ' + WORK + 'a Fable 5.2 high subagent; ' + HARD('a Fable 5.2'));
      assert.equal(upward(fdry(sunday, 40, '--session', 'claude-fable-5-2').out), 'room in the week: ' + WORK + 'a Fable 5.2 high subagent; ' + HARD('a Fable 5.2'));
      // tier 1 on xhigh or max already: nothing above it, and xhigh is not named
      fb.config(['set', '1', 'fable', 'xhigh']);
      assert.equal(upward(fdry(sunday, 40).out), null);
      assert.equal(upward(fdry(sunday, 40, '--session', 'claude-fable-5-2').out), null);
      fb.config(['set', '1', 'fable', 'max']);
      assert.equal(upward(fdry(sunday, 40).out), null);
      assert.equal(upward(fdry(sunday, 40, '--session', 'claude-fable-5-2').out), null);
    } finally { fableTop(); fs.rmSync(fb.file('log.jsonl'), { force: true }); }
  });
  test('tier 1 below high without unused allowance: high, the same', () => {
    fb.config(['set', '1', 'fable', 'low']);
    try { assert.equal(upward(fdry(now, 18, '--premium', '-').out), 'room in the week: ' + WORK + 'a Fable 5.2 high subagent; ' + HARD('a Fable 5.2')); } finally { fableTop(); }
  });
  test('the per-model meter over its line: no upward line; held: only the held one', () => {
    assert.equal(upward(fdry(now, 10, '--premium', '22').out), null);
    assert.equal(upward(fdry(now, 10, '--premium', '22', '--session', 'claude-opus-5-5').out), null);
    assert.equal(upward(fdry(now, 10, '--premium', '30').out), 'Fable 5.2 is kept for judgment work: one contained hard task with a clear deliverable may go to a Fable 5.2 high subagent; an open debugging hunt may not');
  });
  test('the week over its line: nothing goes up', () => {
    assert.equal(upward(fdry(now, 22, '--premium', '10').out), null);
    assert.equal(upward(fdry(now, 22, '--session', 'claude-opus-5-5').out), null);
    assert.equal(upward(fdry(now, 30, '--session', 'claude-opus-5-5').out), null);
  });
  test('a session below the top: the top model at high, never under the higher of its effort and tier 1\'s', () => {
    // Opus 5.5 medium under Fable 5.2 high: the top model at high is above it
    assert.equal(upward(fdry(now, 18, '--premium', '-', '--session', 'claude-opus-5-5').out), 'room in the week: ' + WORK + 'a Fable 5.2 high subagent; ' + HARD('a Fable 5.2'));
    // Sonnet 5.5 xhigh under Opus 5.5 medium: from xhigh, the session's own effort
    fb.config(['apply', 'set', '1', 'opus', 'medium', '+', 'set', '2', 'sonnet', 'xhigh', '+', 'premium', 'none']);
    try { assert.equal(upward(fdry(now, 18, '--session', 'claude-sonnet-5-5').out), 'room in the week: ' + WORK + 'an Opus 5.5 xhigh subagent'); } finally { fableTop(); fb.config(['premium', 'fable']); }
  });
  test('no room but the week on pace (a per-model meter off tier 1 over its line): the session below tier 1 may send one task up', () => {
    fb.config(['premium', 'opus']);
    try {
      assert.equal(upward(fdry(now, 10, '--premium', '22', '--session', 'claude-sonnet-5-5').out), 'this session runs on Sonnet 5.5 medium; one contained hard task with a clear deliverable may go to a Fable 5.2 high subagent');
      assert.equal(upward(fdry(now, 22, '--premium', '22', '--session', 'claude-sonnet-5-5').out), null);
    } finally { fb.config(['premium', 'fable']); }
  });
});

describe('the reader agent', () => {
  const now = '2026-11-13T12:00:00Z';
  const readerLine = out => routeOf(out, 'reader');
  test('reads on Haiku 5.5 medium by default, at every level but stop', () => {
    for (const all of [10, 18, 22, 30]) {
      const out = dry(now, all).out;
      // logs and searches on its own model, unfamiliar code on the lowest tier and never above it (0.9.77)
      assert.equal(readerLine(out), 'Haiku 5.5 medium (pacing:reader) at any level: logs, searches; unfamiliar code: tier 3 Sonnet 5.5 medium, never above it');
      assert.match(sheetRows(out).join('\n'), /^r +Haiku 5.5 medium +the reader agent: bulky reading \(logs, searches\); unfamiliar code on Sonnet 5.5 medium$/m);
      assert.match(out, /^ {2}bulky {4}-> tier 3 Sonnet 5.5 medium \(subagent\) at any level: unfamiliar code, checks to judge against the task;/m);
      assert.match(dry(now, all, '--brief').out, /; reader -> Haiku 5\.5 medium \(logs, searches; unfamiliar code -> Sonnet 5\.5 medium\); verifier -> /);
    }
    assert.equal(readerLine(dry(now, 96).out), undefined);
  });
  test('reader ladder follows the lowest tier', () => {
    sb.config(['reader', 'ladder']); sb.config(['verifier', 'ladder']);
    try {
      const out = dry(now, 10).out;
      assert.equal(readerLine(out), 'tier 3 Sonnet 5.5 medium (pacing:reader), the lowest tier');
      assert.doesNotMatch(sheetRows(out).join('\n'), /^r /m);
      assert.match(out, /at any level: logs, test runs, many files;/);
    } finally { sb.config(['reset']); }
  });
  test('another model for the reader', () => {
    sb.config(['reader', 'sonnet', 'low']);
    try { assert.match(readerLine(dry(now, 10).out), /^Sonnet 5.5 low \(pacing:reader\)/); } finally { sb.config(['reset']); }
  });
  test('a reader on the premium model follows the lowest tier while that meter is out', () => {
    sb.config(['reader', 'fable', 'low']);
    try {
      assert.match(readerLine(dry(now, 10).out), /^Fable 5.2 low/);
      assert.equal(readerLine(dry(now, 10, '--premium', '100').out), 'tier 3 Sonnet 5.5 medium (pacing:reader), the lowest tier');
    } finally { sb.config(['reset']); }
  });
});

describe('no advice to lower the effort', () => {
  const now = '2026-11-13T12:00:00Z';
  const effort = out => (out.split(/\r?\n/).find(l => l.startsWith('effort: ')) || null);
  test('at no level, on no tier (the user\'s word: not for being a little over)', () => {
    for (const all of [10, 18, 22, 30, 96]) assert.equal(effort(dry(now, all).out), null, String(all));
    assert.equal(effort(dry(now, 22, '--session', 'claude-fable-5-2').out), null);
  });
});

describe('the week in sum', () => {
  const LAST = '2026-11-12T12:00:00.000Z';
  const e = (t, all, line, level, reset = LAST) => JSON.stringify({ t, all, line, level, reset });
  const lastWeek = [e('2026-11-10T12:00:00Z', 50, 60, 'ahead'), e('2026-11-11T12:00:00Z', 75, 73.3, 'over'), e('2026-11-12T00:00:00Z', 90, 86.7, 'on pace')];
  // in the words the user reads: "ahead" and "on pace" are one share (0.9.81)
  const want = 'last week: ended at 90 %, time by level within budget 75 %, close to budget 25 %; budget line crossed on 2 of 3 readings (peak 3.3 points over, 2026-11-12 00:00)';
  const lastLine = out => out.split(/\r?\n/).find(l => l.startsWith('last week:')) || null;
  test('the first reading of a new week sums up the week before', () => {
    sb.write('log.jsonl', lastWeek.join('\n') + '\n');
    assert.equal(lastLine(dry('2026-11-12T13:00:00Z', 1).out), want);
  });
  test('only once: not when this week already has a reading', () => {
    sb.write('log.jsonl', [...lastWeek, e('2026-11-12T13:00:00Z', 1, 6.7, 'ahead', RESET)].join('\n') + '\n');
    assert.equal(lastLine(dry('2026-11-12T15:00:00Z', 2).out), null);
  });
  test('a week that never crossed the line says how close it came', () => {
    sb.write('log.jsonl', [e('2026-11-11T12:00:00Z', 60, 73.3, 'ahead'), e('2026-11-12T06:00:00Z', 80, 86.7, 'on pace')].join('\n') + '\n');
    assert.match(lastLine(dry('2026-11-12T13:00:00Z', 1).out), /; budget line never crossed \(closest 6.7 points under\)$/);
  });
  test('no line on the very first reading', () => {
    sb.write('log.jsonl', '');
    assert.equal(lastLine(dry('2026-11-12T13:00:00Z', 1).out), null);
  });
  test('week lists the weeks, newest first', () => {
    sb.write('log.jsonl', [...lastWeek, e('2026-11-12T13:00:00Z', 1, 6.7, 'ahead', RESET)].join('\n') + '\n');
    const out = sb.budget(['week']).out;
    const weeks = out.split(/\r?\n/).filter(l => l.startsWith('week to '));
    assert.equal(weeks.length, 2);
    assert.match(weeks[0], /^week to 2026-11-19 12:00/);
    assert.match(out, /^week to 2026-11-12 12:00: 3 readings, last 90 % at 2026-11-12 00:00\n {2}time by level: within budget 75 %, close to budget 25 %\n {2}budget line crossed on 2 of 3 readings/m);
    assert.equal(sb.budget(['week', '1']).out.split(/\r?\n/).filter(l => l.startsWith('week to ')).length, 1);
  });
  test('week with no readings', () => {
    sb.write('log.jsonl', '');
    assert.equal(sb.budget(['week']).out.trim(), 'no readings yet');
  });
});

describe('the per-model meter, paced on the same line', () => {
  // the line is 20 % at Friday noon
  const now = '2026-11-13T12:00:00Z';
  const effort = out => (out.split(/\r?\n/).find(l => l.startsWith('effort: ')) || null);
  const premLine = out => out.split(/\r?\n/).find(l => l.startsWith('Fable 5.2 used ')) || null;
  test('worse than all models while Fable is tier 1: its level decides, and the report says so', () => {
    const out = fdry(now, 10, '--premium', '22').out;
    assert.equal(levelOf(out), 'over');
    assert.match(out, /-> over \(set by Fable 5.2's meter\)$/m);
    assert.equal(premLine(out), 'Fable 5.2 used 22 %, delta +2 -> over: sets the level');
    assert.match(out.replace(/\s+/g, ' '), /Fable 5\.2's meter at 22 % is 2 points over the same budget line: close to budget, worse than the weekly meter alone \(within budget, 10 points under\), and Fable 5\.2 runs tier 1, so that meter decides: medium and routine work go to tier 2 Opus 5\.5 medium subagents; judgment and trivial work stay on tier 1 Fable 5\.2 high\. Bulky output/);
    // the sheet and the paragraph say the level in the pane's words, never by its name
    assert.match(out, /^tier +model +takes now · close to budget$/m);
    assert.doesNotMatch(block(out).join(' '), /"over"|"ahead"|undefined| level /);
    assert.equal(routeOf(out, 'medium'), 'tier 2 Opus 5.5 medium (subagent)');
    assert.equal(routeOf(out, 'judgment'), 'tier 1 Fable 5.2 high (the session)');
    // no step less effort at its "over" either
    assert.equal(effort(out), null);
    assert.equal(levelOf(fdry(now, 10, '--premium', '17').out), 'on pace');
  });
  test('better than all models: all models decide', () => {
    const out = fdry(now, 22, '--premium', '10').out;
    assert.equal(levelOf(out), 'over');
    assert.doesNotMatch(out, /\(set by /);
    assert.equal(premLine(out), 'Fable 5.2 used 10 %, delta -10 -> ahead');
  });
  test('at its throttle the session moves to the fallback and keeps Fable for judgment work', () => {
    const out = fdry(now, 10, '--premium', '30', '--session', 'claude-fable-5-2').out;
    assert.equal(levelOf(out), 'ahead');
    assert.match(out, /-> ahead, Fable 5.2 held$/m);
    assert.equal(premLine(out), 'Fable 5.2 used 30 %, delta +10 -> throttle: the session moves off it');
    assert.equal(routeOf(out, 'judgment'), 'tier 1 Opus 5.5 high (the session)');
    assert.match(sheetRows(out).join('\n'), /^- +Fable 5.2 high +kept for judgment: one contained hard task at a time, as a subagent$/m);
    assert.match(out, /^do: Fable 5\.2's meter is at throttle: this session belongs on Opus 5\.5 high now, and Fable 5\.2 is kept for judgment work; a toast tells the user \(without the hooks module: model menu Opus 5\.5, effort high\)\. /m);
    assert.match(out, /^upward: Fable 5\.2 is kept for judgment work: one contained hard task with a clear deliverable may go to a Fable 5\.2 high subagent/m);
    assert.match(out, /^next session: Opus 5.5 high$/m);
    assert.equal(effort(out), null);
    // the all-models level still routes on the new ladder
    const over = fdry(now, 22, '--premium', '30').out;
    assert.equal(levelOf(over), 'over');
    // (within 5 points over medium work stays on tier 1, 0.9.59)
    assert.equal(routeOf(over, 'medium'), 'tier 1 Opus 5.5 high (subagent: pacing:implementer)');
    assert.equal(routeOf(over, 'routine'), 'tier 2 Opus 5.5 medium (subagent)');
    assert.equal(effort(over), null);
  });
  test('a reader on that model follows the lowest tier while it is held', () => {
    fb.config(['reader', 'fable', 'low']);
    try { assert.equal(routeOf(fdry(now, 10, '--premium', '30').out, 'reader'), 'tier 3 Sonnet 5.5 medium (pacing:reader), the lowest tier'); } finally { fableTop(); }
  });
  test('with no other model to take tier 1, its throttle routes like any other', () => {
    fb.config(['set', '2', 'fable', 'medium']); fb.config(['remove', '3']); fb.config(['fallback', 'none']);
    try {
      const out = fdry(now, 10, '--premium', '30').out;
      assert.equal(levelOf(out), 'throttle');
      assert.match(out, /set by Fable 5.2's meter/);
      assert.doesNotMatch(out, /held/);
    } finally { fableTop(); }
  });
  test('shown only when tier 1 is another model', () => {
    // Fable lower on the ladder (off it entirely, it is above the ladder: the default)
    fb.config(['apply', 'set', '1', 'opus', 'high', '+', 'set', '2', 'fable', 'medium']);
    try {
      const out = fdry(now, 10, '--premium', '30').out;
      assert.equal(levelOf(out), 'ahead');
      assert.equal(premLine(out), 'Fable 5.2 used 30 %, delta +10 -> throttle: not tier 1, shown only');
      assert.equal(routeOf(out, 'judgment'), 'tier 1 Opus 5.5 high (the session)');
    } finally { fableTop(); }
  });
  test('its own trend, from the readings that read it in full', () => {
    // Sunday noon, line 46.7 %: 40 % is under it, but 10 % a day earlier projects 160 %
    const sun = '2026-11-15T12:00:00Z';
    const entry = (hoursBefore, all, premium, extra = {}) => JSON.stringify({ t: new Date(Date.parse(sun) - hoursBefore * 3600000).toISOString(),
      all, premium, premiumModel: 'fable', line: 33.3, level: 'ahead', reset: RESET, ...extra });
    fb.write('log.jsonl', entry(24, 30, 10) + '\n');
    const out = fdry(sun, 35, '--premium', '40').out;
    assert.match(out, /^Fable 5\.2 trend: \+30 %\/day over 24 h, projected 160 % at reset, reaches 100 % 2026-11-17 12:00$/m);
    assert.match(premLine(out), /-> throttle \(raised by its trend\): the session moves off it$/);
    assert.match(out, /Fable 5.2 held$/m);
    // a carried figure is not a reading of the meter: no trend from it
    fb.write('log.jsonl', entry(24, 30, 10, { premiumAt: '2026-11-13T12:00:00.000Z', source: 'hook' }) + '\n');
    assert.doesNotMatch(fdry(sun, 35, '--premium', '40').out, /^Fable 5\.2 trend/m);
    fb.write('log.jsonl', '');
  });
  test('a hold stays: for the rest of the day, and after the line steps until the meter is 5 points under it', () => {
    const s = sandbox();
    s.writeConfig(FABLE_TOP);
    try {
      const at = (t, prem) => s.budget(['--all', '10', '--reset', RESET, '--premium', String(prem), '--now', t, '--session', 'claude-opus-5-5']).out;
      // Friday, line 20 %: 30 % is its throttle, held
      assert.match(at(now, 30), /Fable 5.2 held$/m);
      // a lower figure the same day (only "over" by itself): still held, and said so
      const kept = at('2026-11-13T12:30:00Z', 24);
      assert.match(kept, /Fable 5.2 held$/m);
      assert.match(kept, /^do: Fable 5\.2 stays held for now: this session belongs on Opus 5\.5 high now/m);
      assert.match(kept.replace(/\s+/g, ' '), /it was far over the budget line earlier, and a hold stays for the rest of the day/);
      // even under its line, the same day
      assert.match(at('2026-11-13T13:00:00Z', 18), /Fable 5.2 held$/m);
      // Saturday, line 33.3 %: the day of the hold is over, but 3 points under is not yet enough
      assert.match(at('2026-11-14T12:00:00Z', 30), /Fable 5.2 held$/m);
      // 6 points under: let back
      const back = at('2026-11-14T12:30:00Z', 27);
      assert.doesNotMatch(back, /held/);
      assert.match(back, /^next session: Fable 5.2 high$/m);
      // and with no hold before it, "over" alone holds nothing
      assert.doesNotMatch(at('2026-11-14T13:00:00Z', 36), /held/);
    } finally { s.cleanup(); }
  });
  test('the log marks the meter that set the level, and a held model', () => {
    const s = sandbox();
    s.writeConfig(FABLE_TOP);
    try {
      s.budget(['--all', '10', '--reset', RESET, '--premium', '22', '--now', now]);
      s.budget(['--all', '10', '--reset', RESET, '--premium', '30', '--now', '2026-11-13T12:05:00Z']);
      const log = s.read('log.jsonl').trim().split('\n').map(l => JSON.parse(l));
      assert.deepEqual([log[0].levelBy, log[0].premiumLevel, log[0].premiumHeld], ['premium', 'over', undefined]);
      assert.deepEqual([log[1].levelBy, log[1].premiumLevel, log[1].premiumHeld], [undefined, 'throttle', true]);
      const rows = s.budget(['log']).out.trim().split(/\r?\n/);
      assert.match(rows[0], /over \(Fable 5\.2\)$/);
      assert.match(rows[1], /ahead, Fable 5\.2 held$/);
      // the next session starts on the fallback
      assert.equal(JSON.parse(s.read('state.json')).next.label, 'Opus 5.5');
      // the hooks module hears the week's own level beside the one the
      // per-model meter set (the pane's top area shows the week alone)
      const j = JSON.parse(s.budget(['--all', '10', '--reset', RESET, '--premium', '22', '--now', '2026-11-13T12:10:00Z', '--source', 'hook', '--dry']).out.trim());
      assert.deepEqual([j.weekLevel, j.premiumHeld], ['ahead', true]);
    } finally { s.cleanup(); }
  });
});

describe('Fable above the ladder, by the room in its meter (the default since 0.9.66)', () => {
  // Monday noon: the line is 60 %, the week at 51 % is ahead, and 9 points
  // under its line: one short of the room in which a specified change goes
  // to Fable too (WEEK_FREE, 10 since 0.9.81)
  const now = '2026-11-16T12:00:00Z';
  const at = (prem, ...more) => dry(now, 51, '--premium', String(prem), '--session', 'claude-opus-5-5', ...more).out;
  const upward = out => (out.match(/^upward: (.*)$/m) || [])[1] || null;
  const fableRow = out => sheetRows(out).find(r => /^[+-] +Fable 5\.2 high/.test(r)) || null;
  const premLine = out => out.split(/\r?\n/).find(l => l.startsWith('Fable 5.2 used ')) || null;
  const doLine = out => (out.match(/^do: (.*)$/m) || [])[1] || null;
  // xhigh for a very hard task alone, never the step up (0.9.81)
  const HARD = 'xhigh only for a very hard task with a clear deliverable (an Opus 5.5 xhigh subagent), never as the routine step up';
  // do: is built from the routing rows: who takes a specified change, routine work, the reading and the runs (0.9.77)
  const HAND = to => '; a specified change of several files or more than a few minutes goes to pacing:implementer on ' + to
    + ', routine work to an Opus 5.5 medium subagent, bulky reading to the reader, test and build runs to the verifier, and the work the upward line names to the model it names';
  const IMPL = 'tier 1 Opus 5.5 high (subagent: pacing:implementer)';
  const JUDGED = '(a design, a review, a hard bug with a clear case, the final check of a large change)';
  const WORK = 'work that a stronger model or more effort does better (design, a hard bug with a clear case, a review, the final check of a large change) may go to ';
  test('20 %, 40 points under its line: judgment work by default; a specified change stays on tier 1 while the week has less room', () => {
    const out = at(20);
    assert.equal(levelOf(out), 'ahead');
    // the sheet, the routing lines and do: say what the upward line says (0.9.77)
    assert.match(sheetRows(out).join('\n'), /^1 +Opus 5\.5 high +the session: judgment, trivial work; pacing:implementer: medium work; judgment with a clear deliverable: Fable 5\.2 high subagent$/m);
    assert.match(fableRow(out), /^\+ +Fable 5\.2 high +subagents: judgment work with a clear deliverable, by default$/);
    assert.equal(routeOf(out, 'judgment'), 'tier 1 Opus 5.5 high (the session); with a clear deliverable: Fable 5.2 high subagent');
    assert.equal(routeOf(out, 'medium'), IMPL);
    assert.equal(routeOf(out, 'routine'), 'tier 2 Opus 5.5 medium (subagent)');
    assert.equal(routeOf(out, 'trivial'), 'tier 1 Opus 5.5 high (the session)');
    assert.match(at(20, '--brief'), /^route: judgment, trivial -> Opus 5\.5 high \(the session\); medium -> Opus 5\.5 high \(pacing:implementer\); routine -> Opus 5\.5 medium; judgment with a clear deliverable -> Fable 5\.2 high subagent; bulky -> Sonnet 5\.5 medium; reader -> /m);
    assert.equal(premLine(out), 'Fable 5.2 used 20 %, delta -40 -> ahead: above the ladder, for subagents');
    assert.equal(upward(out), 'room in Fable 5.2\'s meter (40 points under its line, and it does not carry over): by default, judgment work with a clear deliverable ' + JUDGED
      + ' goes to a Fable 5.2 high subagent; a specified change stays with pacing:implementer on Opus 5.5 high; an open debugging hunt stays here');
    assert.match(out.replace(/\s+/g, ' '), /Judgment work with a clear deliverable goes to a Fable 5\.2 high subagent by default\./);
    // new sessions start on Fable only while it takes specified changes too (0.9.84, "it contradicts itself"):
    // here a specified change stays on Opus 5.5 high, and so do new sessions
    assert.match(out, /^next session: Opus 5\.5 high$/m);
    assert.match(dry(now, 40, '--premium', '20', '--session', 'claude-opus-5-5').out, /^next session: Fable 5\.2 high \(room in Fable 5\.2's meter\)$/m);
    // a session on it is no session off the ladder to note
    assert.doesNotMatch(dry(now, 50, '--premium', '20', '--session', 'claude-fable-5-2').out, /not on the ladder/);
    assert.equal(doLine(out), 'the session keeps quick work and what has no clear deliverable' + HAND('Opus 5.5 high'));
  });
  test('the week itself 10 points under its line (0.9.81; it was 20), or leaving allowance unused: medium work goes to Fable too', () => {
    // 40 % against the line at 60 %
    const roomy = (prem, ...more) => dry(now, 40, '--premium', String(prem), '--session', 'claude-opus-5-5', ...more).out;
    const out = roomy(20);
    assert.match(sheetRows(out).join('\n'), /^1 +Opus 5\.5 high +the session: judgment, trivial work; pacing:implementer: medium work; judgment and medium with a clear deliverable: Fable 5\.2 high subagent$/m);
    assert.match(fableRow(out), /^\+ +Fable 5\.2 high +subagents: judgment and medium work with a clear deliverable, by default$/);
    assert.equal(routeOf(out, 'judgment'), 'tier 1 Opus 5.5 high (the session); with a clear deliverable: Fable 5.2 high subagent');
    assert.equal(routeOf(out, 'medium'), IMPL + '; with a clear deliverable: Fable 5.2 high subagent');
    // the route line names the implementer the routing holds a specified change to, as do: does (0.9.87)
    assert.match(roomy(20, '--brief'), /^route: judgment, trivial -> Opus 5\.5 high \(the session\); medium -> Fable 5\.2 high \(pacing:implementer\); routine -> Opus 5\.5 medium; judgment with a clear deliverable -> Fable 5\.2 high subagent; bulky -> /m);
    assert.match(roomy(20, '--brief'), /^do: .*goes to pacing:implementer on Fable 5\.2 high, /m);
    assert.equal(upward(out), 'room in Fable 5.2\'s meter (40 points under its line, and it does not carry over): by default, judgment work and medium work with a clear deliverable (a specified change to pacing:implementer, a design, a review, a hard bug with a clear case, the final check of a large change) go to a Fable 5.2 high subagent; an open debugging hunt stays here');
    assert.equal(doLine(out), 'the session keeps quick work and what has no clear deliverable' + HAND('Fable 5.2 high'));
    // 10 points under is enough; 9 points under: tier 1's implementer again
    assert.equal(routeOf(dry(now, 50, '--premium', '20', '--session', 'claude-opus-5-5').out, 'medium'), IMPL + '; with a clear deliverable: Fable 5.2 high subagent');
    assert.equal(routeOf(dry(now, 51, '--premium', '20', '--session', 'claude-opus-5-5').out, 'medium'), IMPL);
    // 8 points under, but the trend leaves allowance unused: Fable again
    const s = sandbox();
    try {
      s.write('log.jsonl', JSON.stringify({ t: '2026-11-15T12:00:00.000Z', all: 48, premium: 19, premiumModel: 'fable', line: 46.7, level: 'ahead', reset: RESET }) + '\n');
      const slow = s.budget(['--all', '52', '--reset', RESET, '--now', now, '--premium', '20', '--session', 'claude-opus-5-5', '--dry']).out;
      assert.match(slow, /^unused: /m);
      assert.equal(routeOf(slow, 'medium'), IMPL + '; with a clear deliverable: Fable 5.2 high subagent');
      // Effort follows the room (0.9.81), but not while a specified change goes
      // to Fable by default (0.9.87): routine work at high effort would be
      // Opus 5.5 high, the row an implementer was let through on
      assert.match(slow, /^unused: at this pace about 36 % of the week goes unused/m);
      assert.equal(routeOf(slow, 'routine'), 'tier 2 Opus 5.5 medium (subagent)');
      assert.match(s.budget(['--all', '52', '--reset', RESET, '--now', now, '--premium', '20', '--session', 'claude-opus-5-5', '--dry', '--brief']).out, /; medium -> Fable 5\.2 high \(pacing:implementer\); routine -> Opus 5\.5 medium; judgment with a clear deliverable -> /);
    } finally { s.cleanup(); }
  });
  test('effort follows the room: routine work at high effort while 20 points or more go unused and Fable takes no specified change (0.9.81, 0.9.87)', () => {
    const s = sandbox();
    try {
      // Fable's meter 5 points under its line and set to pass 100 %: no room in it
      s.write('log.jsonl', JSON.stringify({ t: '2026-11-15T12:00:00.000Z', all: 48, premium: 19, premiumModel: 'fable', line: 46.7, level: 'ahead', reset: RESET }) + '\n');
      const slow = s.budget(['--all', '52', '--reset', RESET, '--now', now, '--premium', '55', '--session', 'claude-opus-5-5', '--dry']).out;
      // the trend leaves 36 %, 20 or more, so routine work runs at high effort
      // on its tier's model. The sheet, the paragraph, the row, the route line
      // and do: say the same.
      assert.match(slow, /^unused: at this pace about 36 % of the week goes unused/m);
      assert.equal(routeOf(slow, 'medium'), IMPL);
      assert.equal(routeOf(slow, 'routine'), 'tier 2 Opus 5.5 high (subagent), at high effort while the trend leaves 36 % of the week unused');
      assert.match(sheetRows(slow).join('\n'), /^2 +Opus 5\.5 medium +subagents: routine work, at high effort while the week has room$/m);
      assert.match(slow.replace(/\s+/g, ' '), /within budget, so routine work goes to tier 2 subagents at high effort \(Opus 5\.5 high: the trend leaves 36 % of the week unused\); judgment, medium and trivial work stay on tier 1 Opus 5\.5 high/);
      assert.match(slow, /^do: .*, routine work to an Opus 5\.5 high subagent, bulky reading to the reader/m);
      assert.match(s.budget(['--all', '52', '--reset', RESET, '--now', now, '--premium', '55', '--session', 'claude-opus-5-5', '--dry', '--brief']).out, /; medium -> Opus 5\.5 high \(pacing:implementer\); routine -> Opus 5\.5 high; bulky -> /);
      // judgment work and the specified change stay at high: nothing is sent to xhigh
      assert.doesNotMatch(routeOf(slow, 'judgment') + routeOf(slow, 'medium') + routeOf(slow, 'routine'), /xhigh/);
      // under 20 points unused: the tier's own effort (12 a day: 88 % at the reset)
      s.write('log.jsonl', JSON.stringify({ t: '2026-11-15T12:00:00.000Z', all: 40, premium: 19, premiumModel: 'fable', line: 46.7, level: 'ahead', reset: RESET }) + '\n');
      const busy = s.budget(['--all', '52', '--reset', RESET, '--now', now, '--premium', '55', '--session', 'claude-opus-5-5', '--dry']).out;
      assert.match(busy, /^unused: at this pace about 12 % /m);
      assert.equal(routeOf(busy, 'routine'), 'tier 2 Opus 5.5 medium (subagent)');
    } finally { s.cleanup(); }
  });
  test('its room goes by the week\'s own figure: a trend that would pass 100 % takes none of it (0.9.77), and raises no level (0.9.87)', () => {
    const s = sandbox();
    try {
      // 2 points under its line, 20 points in the last day: "throttle" by the trend until 0.9.87
      s.write('log.jsonl', JSON.stringify({ t: '2026-11-15T12:00:00.000Z', all: 38, premium: 19, premiumModel: 'fable', line: 46.7, level: 'ahead', reset: RESET }) + '\n');
      const out = s.budget(['--all', '58', '--reset', RESET, '--now', now, '--premium', '20', '--session', 'claude-opus-5-5', '--dry']).out;
      assert.equal(levelOf(out), 'on pace');
      assert.doesNotMatch(out, /raised by the trend|far over/);
      assert.match(out, /^trend: \+20 %\/day over the last 24 h, projected 1\d\d % at reset/m);
      assert.match(fableRow(out), /^\+ +Fable 5\.2 high +subagents: judgment work with a clear deliverable, by default$/);
      assert.match(upward(out), /^room in Fable 5\.2's meter \(40 points under its line, and it does not carry over\): by default, judgment work/);
      assert.doesNotMatch(out, /the week is over its budget line/);
      // new sessions move onto it only while the level itself is "ahead"
      assert.match(out, /^next session: Opus 5\.5 high$/m);
    } finally { s.cleanup(); }
  });
  test('free has a band: logged at 20 points under, it stays down to 15 (0.9.77)', () => {
    const s = sandbox();
    try {
      const read = (min, prem) => s.budget(['--all', '51', '--reset', RESET, '--now', '2026-11-16T12:' + min + ':00Z', '--premium', String(prem), '--session', 'claude-opus-5-5']).out;
      const last = () => JSON.parse(s.read('log.jsonl').trim().split('\n').at(-1));
      // 17 points under, never free before: judgment work, "may"
      assert.match(fableRow(read('00', 43)), /subagents: judgment work with a clear deliverable$/);
      assert.equal(last().premiumFree, undefined);
      // 20 under: free, and logged
      assert.match(fableRow(read('01', 40)), /subagents: judgment work with a clear deliverable, by default$/);
      assert.equal(last().premiumFree, true);
      // back to 17 under: still free; 14 under: not, and the log says so
      assert.match(fableRow(read('02', 43)), /, by default$/);
      assert.equal(last().premiumFree, true);
      assert.match(fableRow(read('03', 46)), /subagents: judgment work with a clear deliverable$/);
      assert.equal(last().premiumFree, undefined);
      assert.match(fableRow(read('04', 43)), /subagents: judgment work with a clear deliverable$/);
    } finally { s.cleanup(); }
  });
  test('the log carries premiumMedium, the band of medium work (0.9.87): on at 10 under, kept at 8, gone at 6', () => {
    const s = sandbox();
    try {
      const read = (min, all) => s.budget(['--all', String(all), '--reset', RESET, '--now', '2026-11-16T12:' + min + ':00Z', '--premium', '20', '--session', 'claude-opus-5-5']).out;
      const last = () => JSON.parse(s.read('log.jsonl').trim().split('\n').at(-1));
      read('00', 51);
      assert.equal(last().premiumMedium, undefined);
      assert.equal(routeOf(read('01', 50), 'medium'), 'tier 1 Opus 5.5 high (subagent: pacing:implementer); with a clear deliverable: Fable 5.2 high subagent');
      assert.equal(last().premiumMedium, true);
      // 8 under: kept by the band (WEEK_FREE_KEEP 7), and said so in the routing row
      assert.equal(routeOf(read('02', 52), 'medium'), 'tier 1 Opus 5.5 high (subagent: pacing:implementer); with a clear deliverable: Fable 5.2 high subagent');
      assert.equal(last().premiumMedium, true);
      // 6 under: gone, and logged so
      assert.equal(routeOf(read('03', 54), 'medium'), 'tier 1 Opus 5.5 high (subagent: pacing:implementer)');
      assert.equal(last().premiumMedium, undefined);
    } finally { s.cleanup(); }
  });
  test('52 %, ahead: judgment work', () => {
    const out = at(52);
    assert.match(fableRow(out), /^\+ +Fable 5\.2 high +subagents: judgment work with a clear deliverable$/);
    assert.equal(upward(out), 'room in Fable 5.2\'s meter: judgment work with a clear deliverable (design, a hard bug with a clear case, a review, the final check of a large change) may go to a Fable 5.2 high subagent; an open debugging hunt stays here');
    // the specified change is tier 1's implementer's by the routing rows, at every room
    assert.equal(routeOf(out, 'medium'), IMPL);
    assert.equal(doLine(out), 'the session keeps judgment and quick work' + HAND('Opus 5.5 high'));
    // less room: new sessions stay on tier 1 unless they were on Fable already (a logged reading's premiumNext)
    assert.match(out, /^next session: Opus 5\.5 high$/m);
  });
  test('58 %, on pace: the hardest task alone; with tier 1 at high nothing else goes up', () => {
    const out = at(58);
    assert.equal(levelOf(out), 'ahead');
    assert.match(fableRow(out), /^\+ +Fable 5\.2 high +a subagent: the hardest contained task, one at a time$/);
    assert.equal(premLine(out), 'Fable 5.2 used 58 %, delta -2 -> on pace: above the ladder, for subagents');
    assert.equal(upward(out), 'Fable 5.2\'s meter is on pace: the hardest contained task with a clear deliverable, one at a time, may go to a Fable 5.2 high subagent; an open debugging hunt stays here');
    // not read: the same, said so
    assert.equal(upward(dry(now, 50, '--session', 'claude-opus-5-5').out), 'Fable 5.2\'s meter is not read yet: the hardest contained task with a clear deliverable, one at a time, may go to a Fable 5.2 high subagent; an open debugging hunt stays here');
    // tier 1 below high: the rest more effort does better goes to it at high
    const s = sandbox();
    try {
      s.config(['set', '1', 'opus', 'medium']);
      assert.match(s.budget(['--all', '51', '--reset', RESET, '--now', now, '--premium', '58', '--session', 'claude-opus-5-5', '--dry']).out,
        /^upward: .* may go to a Fable 5\.2 medium subagent; other work more effort does better to an Opus 5\.5 high subagent; an open debugging hunt stays here$/m);
    } finally { s.cleanup(); }
  });
  test('64 %, over its line: not now; it sets no level, holds nothing, and only a very hard task goes up on Opus, at xhigh', () => {
    const out = at(64);
    assert.equal(levelOf(out), 'ahead');
    assert.doesNotMatch(out, /set by|held/);
    assert.match(fableRow(out), /^\+ +Fable 5\.2 high +not now: its meter is over its budget line$/);
    assert.equal(premLine(out), 'Fable 5.2 used 64 %, delta +4 -> over: above the ladder, for subagents');
    // a session on Fable hears that new sessions go back to tier 1
    const onFable = dry(now, 50, '--premium', '64', '--session', 'claude-fable-5-2').out;
    assert.match(onFable, /^next session: Opus 5\.5 high \(no more room in Fable 5\.2's meter\)$/m);
    assert.doesNotMatch(onFable, /not on the ladder/);
    assert.equal(upward(out), 'room in the week: ' + HARD);
    assert.equal(routeOf(out, 'medium'), IMPL);
    // a session on a lower tier: tier 1 at high is above it
    assert.equal(upward(dry(now, 51, '--premium', '64', '--session', 'claude-sonnet-5-5').out), 'room in the week: ' + WORK + 'an Opus 5.5 high subagent; ' + HARD);
    assert.equal(doLine(out), 'the session keeps judgment and quick work' + HAND('Opus 5.5 high'));
    // at its throttle too: the session stays where it is
    const thr = at(70);
    assert.match(fableRow(thr), /^\+ +Fable 5\.2 high +not now: its meter is far over its budget line$/);
    assert.equal(routeOf(thr, 'judgment'), 'tier 1 Opus 5.5 high (the session)');
    assert.doesNotMatch(thr, /held|belongs on/);
  });
  test('100 %: out until the reset, no Fable upward, Opus xhigh for a very hard task while the week has room', () => {
    const out = at(100);
    assert.match(out, /-> ahead, Fable 5\.2 out$/m);
    assert.match(fableRow(out), /^- +Fable 5\.2 high +out until the reset: its meter is at 100 %$/);
    assert.equal(sheetRows(out).filter(r => /^\+/.test(r)).length, 0);
    assert.equal(routeOf(out, 'judgment'), 'tier 1 Opus 5.5 high (the session)');
    assert.equal(upward(out), 'room in the week: ' + HARD);
    // an Opus session hears nothing of Fable being out; a Fable session is sent to tier 1
    assert.equal(doLine(out), 'the session keeps judgment and quick work' + HAND('Opus 5.5 high'));
    assert.doesNotMatch(out, /Fable 5\.2 is out until the reset/);
    assert.match(doLine(dry(now, 50, '--premium', '100', '--session', 'claude-fable-5-2').out), /^Fable 5\.2 is out until the reset: this session belongs on Opus 5\.5 high now/);
    // the week over its line: no upward line at all
    assert.equal(upward(dry(now, 65, '--premium', '100', '--session', 'claude-opus-5-5').out), null);
  });
  test('the week over its line: not now, whatever room its meter has', () => {
    const out = dry(now, 65, '--premium', '20', '--session', 'claude-opus-5-5').out;
    assert.equal(levelOf(out), 'over');
    assert.match(fableRow(out), /^\+ +Fable 5\.2 high +not now: the week is over its budget line$/);
    assert.equal(upward(out), null);
    assert.equal(sheetRows(dry(now, 96, '--premium', '20').out).filter(r => /^\+/.test(r)).length, 0);
  });
});

describe('a session on Fable above the ladder, the 5-hour window, tier 1 at the top effort (0.9.77)', () => {
  // Monday noon: the line is 60 %, the week at 50 % is ahead
  const now = '2026-11-16T12:00:00Z';
  const on = (prem, ...more) => dry(now, 50, '--premium', String(prem), '--session', 'claude-fable-5-2', ...more).out;
  const upward = out => (out.match(/^upward: (.*)$/m) || [])[1] || null;
  const doLine = out => (out.match(/^do: (.*)$/m) || [])[1] || null;
  // do: names the routing rows' own models (0.9.77: it said routine work went to Opus 5.5 high where the row said tier 2)
  const HERE = 'this session runs on Fable 5.2 and keeps judgment and quick work; a specified change of several files or more than a few minutes goes to pacing:implementer on Opus 5.5 high, routine work to an Opus 5.5 medium subagent, bulky reading to the reader, test and build runs to the verifier';
  const UP = ', and the work the upward line names to the model it names';
  test('it keeps judgment and quick work and tier 1 takes the specified change; at free room its judgment work with a clear deliverable goes to a Fable subagent too', () => {
    const out = on(20);
    assert.equal(routeOf(out, 'judgment'), 'Fable 5.2 (the session); with a clear deliverable: Fable 5.2 high subagent');
    assert.equal(routeOf(out, 'medium'), 'tier 1 Opus 5.5 high (subagent: pacing:implementer)');
    assert.equal(routeOf(out, 'routine'), 'tier 2 Opus 5.5 medium (subagent)');
    assert.equal(routeOf(out, 'trivial'), 'Fable 5.2 (the session)');
    assert.equal(upward(out), 'room in Fable 5.2\'s meter (40 points under its line, and it does not carry over): by default, judgment work with a clear deliverable (a design, a review, a hard bug with a clear case, the final check of a large change) goes to a Fable 5.2 high subagent beside this session; an open debugging hunt stays here');
    assert.equal(doLine(out), HERE + UP);
    assert.match(sheetRows(out).join('\n'), /^1 +Opus 5\.5 high +subagents: medium work$/m);
    assert.match(sheetRows(out).join('\n'), /^2 +Opus 5\.5 medium +subagents: routine work$/m);
    assert.match(sheetRows(out).join('\n'), /^\+ +Fable 5\.2 high +the session: judgment and quick work; subagents: judgment work with a clear deliverable, by default$/m);
    assert.match(out, /^next session: Fable 5\.2 high \(room in Fable 5\.2's meter\)$/m);
    assert.match(on(20, '--brief'), /^route: judgment, trivial -> Fable 5\.2 \(the session\); medium -> Opus 5\.5 high \(pacing:implementer\); routine -> Opus 5\.5 medium; judgment with a clear deliverable -> Fable 5\.2 high subagent; bulky -> /m);
    // the week with all the room there is: the specified change still goes to tier 1's implementer from this session
    assert.equal(routeOf(dry(now, 30, '--premium', '20', '--session', 'claude-fable-5-2').out, 'medium'), 'tier 1 Opus 5.5 high (subagent: pacing:implementer)');
    // less room: nothing goes to its own model, and no upward line
    assert.equal(upward(on(52)), null);
    assert.equal(routeOf(on(52), 'judgment'), 'Fable 5.2 (the session)');
    assert.equal(doLine(on(52)), HERE);
    assert.match(sheetRows(on(52)).join('\n'), /^\+ +Fable 5\.2 high +the session: judgment and quick work$/m);
  });
  test('its room gone: the session belongs on tier 1, said as for a held model', () => {
    // over its line by the figure
    assert.equal(doLine(on(64)), 'Fable 5.2\'s meter is over its budget line: this session belongs on Opus 5.5 high now; a toast tells the user (without the hooks module: model menu Opus 5.5, effort high). ' + HERE);
    assert.match(on(64), /^next session: Opus 5\.5 high \(no more room in Fable 5\.2's meter\)$/m);
    // the week over its line
    const over = dry(now, 63, '--premium', '20', '--session', 'claude-fable-5-2').out;
    assert.match(doLine(over), /^the week is over its budget line: this session belongs on Opus 5\.5 high now; a toast tells the user/);
    assert.match(over, /^next session: Opus 5\.5 high$/m);
    // an Opus session hears none of it
    assert.doesNotMatch(dry(now, 50, '--premium', '64', '--session', 'claude-opus-5-5').out, /belongs on/);
    // the hooks module hears that the model is off the ladder (switchOffer: its toast from 20 points over)
    const s = sandbox();
    try {
      const j = JSON.parse(s.budget(['--all', '50', '--reset', RESET, '--now', now, '--premium', '85', '--session', 'claude-fable-5-2', '--source', 'hook', '--dry']).out);
      assert.deepEqual([j.premiumOff, j.premiumHeld, j.recommend.label, j.premium - j.line], [true, false, 'Opus 5.5', 25]);
    } finally { s.cleanup(); }
  });
  test('the 5-hour window at 85 % or more: "may", not "by default", and new sessions stay on tier 1', () => {
    const five = ['--five', '85', '--five-reset', '2026-11-16T15:00:00Z'];
    const out = dry(now, 51, '--premium', '20', '--session', 'claude-opus-5-5', ...five).out;
    assert.equal(upward(out), 'room in Fable 5.2\'s meter (40 points under its line, and it does not carry over): judgment work with a clear deliverable may go to a Fable 5.2 high subagent; an open debugging hunt stays here');
    // (medium work is named too while the week itself has room)
    assert.match(upward(dry(now, 40, '--premium', '20', '--session', 'claude-opus-5-5', ...five).out), /: judgment work and medium work with a clear deliverable may go to a Fable 5\.2 high subagent;/);
    assert.equal(routeOf(out, 'judgment'), 'tier 1 Opus 5.5 high (the session)');
    // a session on Fable: no subagent on it by default either
    assert.equal(upward(dry(now, 50, '--premium', '20', '--session', 'claude-fable-5-2', ...five).out), null);
    assert.match(out, /^next session: Opus 5\.5 high$/m);
    assert.doesNotMatch(out, /by default/);
    // nor the Opus implementer by default
    assert.doesNotMatch(dry(now, 50, '--premium', '64', '--session', 'claude-opus-5-5', ...five).out, /by default/);
    // at 84 % all of it
    assert.match(dry(now, 50, '--premium', '20', '--session', 'claude-opus-5-5', '--five', '84', '--five-reset', '2026-11-16T15:00:00Z').out, /^next session: Fable 5\.2 high/m);
  });
  test('the week on pace: no move onto Fable', () => {
    const out = dry(now, 58, '--premium', '20', '--session', 'claude-opus-5-5').out;
    assert.equal(levelOf(out), 'on pace');
    assert.match(out, /^next session: Opus 5\.5 high$/m);
  });
  test('tier 1 at the top effort: nothing above the session, and the implementer on it is in the rows and in do:', () => {
    const s = sandbox();
    try {
      s.config(['set', '1', 'opus', 'max']);
      const out = s.budget(['--all', '50', '--reset', RESET, '--now', now, '--premium', '64', '--session', 'claude-opus-5-5', '--dry']).out;
      assert.equal(upward(out), null);
      assert.equal(routeOf(out, 'medium'), 'tier 1 Opus 5.5 max (subagent: pacing:implementer)');
      // no upward line: do: names none
      assert.equal(doLine(out), 'the session keeps judgment and quick work; a specified change of several files or more than a few minutes goes to pacing:implementer on Opus 5.5 max, routine work to an Opus 5.5 medium subagent, bulky reading to the reader, test and build runs to the verifier');
    } finally { s.cleanup(); }
  });
});

describe('new sessions on Fable while its meter has room (0.9.77)', () => {
  // Monday noon: the line is 60 %, the week at 50 % is ahead
  const at = (s, min, prem) => s.budget(['--all', '50', '--reset', RESET, '--now', '2026-11-16T12:' + String(min).padStart(2, '0') + ':00Z', '--premium', String(prem), '--source', 'hook']);
  const cli = s => { const j = JSON.parse(s.read('../settings.json')); return j.model + ' ' + j.effortLevel; };
  const last = s => s.read('log.jsonl').trim().split('\n').map(l => JSON.parse(l)).at(-1);
  test('an automatic reading moves the default on and off Fable, and only then: by figures, one move a day', () => {
    const s = sandbox();
    try {
      // free room: on Fable, said in the JSON the hooks module reads, logged and in the state
      let r = at(s, 0, 20);
      assert.equal(r.code, 0, r.out + r.err);
      assert.deepEqual(JSON.parse(r.out).recommend, { model: 'claude-fable-5-2', label: 'Fable 5.2', effort: 'high' });
      assert.equal(cli(s), 'fable high');
      assert.deepEqual([last(s).premiumNext, last(s).premiumNextLine], [true, 60]);
      assert.equal(JSON.parse(s.read('state.json')).next.label, 'Fable 5.2');
      // the ladder's own tier beside it, for saved.mjs
      assert.equal(JSON.parse(s.read('state.json')).nextOnLadder.label, 'Opus 5.5');
      // logged again without a move: the user's own choice stays
      s.write('../settings.json', JSON.stringify({ model: 'sonnet', effortLevel: 'low' }));
      at(s, 5, 25);
      assert.equal(last(s).premium, 25);
      assert.equal(cli(s), 'sonnet low');
      // free room by its band (down to 15 points under): kept on Fable, nothing rewritten
      r = at(s, 10, 44);
      assert.equal(JSON.parse(r.out).recommend.label, 'Fable 5.2');
      assert.equal(last(s).premiumNext, true);
      assert.equal(cli(s), 'sonnet low');
      r = at(s, 15, 45);
      assert.equal(JSON.parse(r.out).recommend.label, 'Fable 5.2');
      assert.deepEqual([last(s).premiumNext, last(s).premiumNextLine], [true, 60]);
      assert.equal(cli(s), 'sonnet low');
      // while new sessions start on it, its figure counts as old after an hour, as on tier 1
      const carried = JSON.parse(s.budget(['--all', '50', '--reset', RESET, '--now', '2026-11-16T13:20:00Z', '--source', 'hook', '--dry']).out);
      assert.equal(carried.needFull, 'the Fable 5.2 figure is 65 min old');
      // the room no longer free (judgment, 8 points under): back to tier 1 at
      // once, on the day of the move too (0.9.84), written once
      r = at(s, 25, 52);
      assert.equal(JSON.parse(r.out).recommend.label, 'Opus 5.5');
      assert.deepEqual([last(s).premiumNext, last(s).premiumNextLine], [undefined, 60]);
      assert.equal(cli(s), 'opus high');
      // and no way back that day, whatever the room
      r = at(s, 30, 20);
      assert.equal(JSON.parse(r.out).recommend.label, 'Opus 5.5');
      assert.equal(cli(s), 'opus high');
    } finally { s.cleanup(); }
  });
  test('a level its trend raised on the meter takes its room, and the default leaves at once (0.9.84)', () => {
    const s = sandbox();
    const day = (d, hh, all, prem) => s.budget(['--all', String(all), '--reset', RESET, '--now', '2026-11-' + d + 'T' + hh + ':00:00Z', '--premium', String(prem), '--source', 'hook']);
    try {
      // Sunday: on (the line 46.7 %)
      assert.equal(JSON.parse(day(15, '12', 20, 5).out).recommend.label, 'Fable 5.2');
      // Monday noon, the line 60 %: 35 points in a day, its trend projects past 115 % ("throttle"), 20 points under by the figure;
      // the routing sends Fable nothing at "throttle", so new sessions leave it too (they stayed until 0.9.83)
      let j = JSON.parse(day(16, '12', 40, 40).out);
      assert.deepEqual([j.premiumLevel, j.recommend.label], ['throttle', 'Opus 5.5']);
      assert.equal(cli(s), 'opus high');
      assert.equal(last(s).premiumNextLine, 60);
      // and no way back that day
      j = JSON.parse(day(16, '18', 45, 20).out);
      assert.equal(j.recommend.label, 'Opus 5.5');
    } finally { s.cleanup(); }
  });
  test('next off: an automatic reading writes nothing either', () => {
    const s = sandbox();
    try {
      s.config(['next', 'off']);
      assert.equal(at(s, 0, 20).code, 0);
      assert.ok(!s.exists('../settings.json'));
    } finally { s.cleanup(); }
  });
});

describe('the fixed overhead', () => {
  const now = '2026-11-15T13:40:00Z';
  // the categories a real session reported
  const REAL = 'Messages=303307,System tools=25759,MCP tools=13768,System prompt=11164,Skills=5760,Custom agents=410';
  const fixedLine = out => out.split(/\r?\n/).find(l => l.startsWith('fixed overhead ')) || null;
  test('everything but the messages, in tokens and as a share of the session', () => {
    const out = dry(now, 43, '--context', '36', '--context-tokens', '360672', '--categories', REAL).out;
    assert.equal(fixedLine(out), 'fixed overhead 57k tokens on every turn (15.8 % of the session): System tools 26k, MCP tools 14k, System prompt 11k, Skills 6k');
    const b = block(out);
    assert.ok(b.includes('Fixed      ███░░░░░░░░░░░░░░░░░  16 %  57k every turn'), b.join('\n'));
  });
  test('large MCP tools: what switching off unneeded connectors saves, no connector named', () => {
    const out = dry(now, 43, '--context-tokens', '160000', '--categories', 'Messages=90000,System tools=25000,MCP tools=40000,System prompt=5000').out;
    assert.match(fixedLine(out), / -> MCP tools are 40k of it: switching off connectors the user does not need saves up to that many tokens on every turn$/);
    assert.match(block(out).find(l => l.startsWith('Fixed')), /70k every turn, MCP 40k$/);
    // a quarter of the fixed part, but under 10 000 tokens: not worth a word
    assert.doesNotMatch(fixedLine(dry(now, 43, '--categories', 'Messages=9000,System tools=6000,MCP tools=4000').out), /connectors/);
  });
  test('without the context tokens, the share is of the categories\' sum', () => {
    assert.match(fixedLine(dry(now, 43, '--categories', 'Messages=60000,System tools=40000').out), /\(40 % of the session\)/);
  });
  test('missing: no row and no line; malformed: refused', () => {
    const out = dry(now, 43, '--context-tokens', '160000').out;
    assert.equal(fixedLine(out), null);
    assert.ok(!block(out).some(l => l.startsWith('Fixed')));
    const r = dry(now, 43, '--categories', 'Messages=lots');
    assert.equal(r.code, 1);
    assert.match(r.out, /--categories is/);
  });
  test('the bar block stays within 68 columns with every row', () => {
    for (const t of ['160000', '520000']) {
      const out = dry(now, 43, '--premium', '79', '--five', '14', '--five-reset', '2026-11-15T16:40:00Z', '--context', '52', '--context-tokens', t,
        '--categories', 'Messages=90000,System tools=25000,MCP tools=400000,System prompt=5000').out;
      for (const l of block(out)) assert.ok(l.length <= 68, l.length + ': ' + l);
    }
  });
});

describe('the verifier agent', () => {
  const now = '2026-11-13T12:00:00Z';
  const line = out => routeOf(out, 'verifier');
  test('plain runs on Haiku 5.5 medium by default; checks to judge on the lowest tier', () => {
    for (const all of [10, 22, 30]) {
      const out = dry(now, all).out;
      assert.equal(line(out), 'Haiku 5.5 medium (pacing:verifier) for a plain run: run it, quote what failed; a check with points to judge: tier 3 Sonnet 5.5 medium');
      assert.match(sheetRows(out).join('\n'), /^v +Haiku 5\.5 medium +the verifier: plain runs of tests, builds, checks$/m);
    }
    assert.equal(line(dry(now, 96).out), undefined);
  });
  test('verifier ladder: every run on the lowest tier; another model', () => {
    sb.config(['verifier', 'ladder']);
    try {
      const out = dry(now, 10).out;
      assert.equal(line(out), 'tier 3 Sonnet 5.5 medium (pacing:verifier), the lowest tier');
      assert.doesNotMatch(sheetRows(out).join('\n'), /^v /m);
      assert.match(out, /at any level: unfamiliar code, test runs, builds, checks;/);
    } finally { sb.config(['reset']); }
    sb.config(['verifier', 'sonnet', 'low']);
    try { assert.match(line(dry(now, 10).out), /^Sonnet 5\.5 low \(pacing:verifier\)/); } finally { sb.config(['reset']); }
  });
  test('a verifier on the premium model follows the lowest tier while that meter is out', () => {
    sb.config(['verifier', 'fable', 'low']);
    try { assert.equal(line(dry(now, 10, '--premium', '100').out), 'tier 3 Sonnet 5.5 medium (pacing:verifier), the lowest tier'); } finally { sb.config(['reset']); }
  });
  test('its own model counts as a tier of its own in the status line', () => {
    const s = sandbox();
    try {
      s.config(['verifier', 'sonnet', 'low']);
      s.config(['set', '3', 'opus', 'low']);
      const j = JSON.parse(s.budget(['--all', '10', '--reset', RESET, '--now', now, '--source', 'hook', '--dry']).out.trim());
      assert.equal(j.tierOf['claude-sonnet-5-5'], 5);
    } finally { s.cleanup(); }
  });
});

describe('rate.json: dollars per point of the weekly meter', () => {
  const NEXT = '2026-11-26T12:00:00.000Z';
  // an automatic reading's JSON; the line is 20 % at both times. `usd`: what
  // the module hands over as spent since its last reading (--spent-usd)
  const reading = (s, all, usd, { reset = RESET, now = '2026-11-13T12:00:00Z', dry = false, more = [] } = {}) => {
    const r = s.budget(['--all', String(all), '--reset', reset, '--now', now, '--source', 'hook', ...(usd != null ? ['--spent-usd', String(usd)] : []), ...more, ...(dry ? ['--dry'] : [])]);
    assert.equal(r.code, 0, r.out);
    return JSON.parse(r.out.trim());
  };
  const rate = s => JSON.parse(s.read('rate.json'));
  // a full-price token with no --session: tier 1's input, Opus 5.5 at $4 per million
  const FULL = 4 / 1e6;
  test('the first reading is the baseline and drops its --spent-usd; no rate yet', () => {
    const s = sandbox();
    try {
      const j = reading(s, 10, 0.5);
      assert.deepEqual(rate(s), { v: 2, reset: RESET, from: 10, to: 10, usd: 0, carried: null });
      assert.equal(j.usdPerPoint, null);
      assert.equal(j.tokensPerPoint, undefined);
      assert.deepEqual(j.left, { points: 10, tokens: null });
    } finally { s.cleanup(); }
  });
  test('before a rate is learned, an estimate from this week\'s transcripts; learning replaces it', () => {
    const s = sandbox();
    try {
      // the week runs from 2026-11-12 12:00 to RESET; the reading is at 11-13 12:00
      const line = (id, model, t, usage) => JSON.stringify({ type: 'assistant', timestamp: t, requestId: 'r' + id, message: { id, model, usage } });
      const dir = path.join(s.home, '.claude', 'projects', 'X--proj');
      fs.mkdirSync(path.join(dir, 'sess', 'subagents'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'sess.jsonl'), [
        line('a', 'claude-opus-5-5', '2026-11-13T10:00:00Z', { input_tokens: 1e6 }), // $4
        line('a', 'claude-opus-5-5', '2026-11-13T10:00:00Z', { input_tokens: 1e6 }), // the same response again: once
        line('b', 'claude-fable-5-1', '2026-11-13T11:00:00Z', { output_tokens: 1e5 }), // an older Fable at Fable's price: $4
        line('c', 'claude-opus-5-5', '2026-11-11T10:00:00Z', { input_tokens: 1e6 }), // the week before
        line('d', 'claude-opus-5-5', '2026-11-13T13:00:00Z', { input_tokens: 1e6 }), // after the reading
        JSON.stringify({ type: 'user', timestamp: '2026-11-13T10:00:00Z', message: { content: 'usage' } }),
        '{not json',
      ].join('\n') + '\n');
      fs.writeFileSync(path.join(dir, 'sess', 'subagents', 'agent-1.jsonl'),
        line('e', 'claude-sonnet-5-5', '2026-11-13T10:30:00Z', { input_tokens: 5e5, cache_read_input_tokens: 1e7 }) + '\n'); // $1 + $1
      // under 2 points: no estimate
      const none = reading(s, 1, null, { dry: true });
      assert.equal(none.rateFrom, null);
      const j = reading(s, 10);
      // $10 over 10 points; 10 points left at Opus 5.5's $4 per million input
      assert.equal(j.usdPerPoint, 1);
      assert.equal(j.rateFrom, 'estimate');
      assert.deepEqual(j.left, { points: 10, tokens: 2500000 });
      assert.deepEqual(rate(s).estimate, { usd: 10, points: 10, at: Date.parse('2026-11-13T12:00:00Z') });
      // priced afresh at most once an hour: a new response is not seen yet
      fs.appendFileSync(path.join(dir, 'sess.jsonl'), line('f', 'claude-opus-5-5', '2026-11-13T11:30:00Z', { input_tokens: 2.5e6 }) + '\n'); // $10
      assert.equal(reading(s, 11, 0.4, { now: '2026-11-13T12:30:00Z' }).usdPerPoint, 1);
      // an hour on: f's $10 and d's $4 (13:00, now before the reading) are in
      assert.equal(reading(s, 11, 0, { now: '2026-11-13T13:30:00Z' }).usdPerPoint, Math.round(24 / 11 * 1e4) / 1e4);
      // a rise of 2 points learns the week's own rate: $0.4 + $0.6 over 2 points
      // a rise of 2 points is too few to replace the estimate
      const k = reading(s, 12, 0.6, { now: '2026-11-13T13:40:00Z' });
      assert.equal(k.rateFrom, 'estimate');
      // 5 points learn the week's own rate: $0.4 + $0.6 + $1.5 over 5 points
      const w = reading(s, 15, 1.5, { now: '2026-11-13T13:50:00Z' });
      assert.equal(w.rateFrom, 'week');
      assert.equal(w.usdPerPoint, 0.5);
    } finally { s.cleanup(); }
  });
  test('--spent-usd adds up; a rise of 2 points gives a first rate, 5 points the week\'s', () => {
    const s = sandbox();
    try {
      reading(s, 10, 0.5);
      assert.equal(reading(s, 11, 1).usdPerPoint, null, 'a rise of 1 point is too little');
      assert.equal(rate(s).usd, 1);
      const j = reading(s, 12, 1);
      assert.equal(j.usdPerPoint, 1);
      // 8 points at $1 a point, in Opus 5.5's input tokens at $4 per million
      assert.deepEqual(j.left, { points: 8, tokens: 2000000 });
      // without --spent-usd the dollars stay; the meter's highest is kept
      reading(s, 15);
      assert.deepEqual(rate(s), { v: 2, reset: RESET, from: 10, to: 15, usd: 2, carried: null });
      const k = reading(s, 30, 8);
      assert.equal(k.usdPerPoint, 0.5);
      assert.deepEqual(k.left, { points: -10, tokens: Math.round(-10 * 0.5 / FULL) });
    } finally { s.cleanup(); }
  });
  test('the tokens left are full-price tokens of tier 1, whatever model the session runs; line.json holds the shared part', () => {
    const s = sandbox();
    try {
      reading(s, 10); reading(s, 15, 1.25);
      // $0.25 a point, 5 points left: $1.25, at tier 1's (Opus 5.5's) $4 per million input
      const opus = reading(s, 15, null, { more: ['--session', 'claude-opus-5-5'] });
      assert.equal(opus.usdPerPoint, 0.25);
      assert.deepEqual(opus.left, { points: 5, tokens: 312500 });
      assert.equal(reading(s, 15, null, { more: ['--session', 'claude-haiku-5-5'] }).left.tokens, 312500);
      assert.equal(reading(s, 15, null, { more: ['--session', 'claude-mystery-1'] }).left.tokens, 312500);
      // the account-wide part, for every session's status line
      const line = JSON.parse(s.read('line.json'));
      assert.deepEqual(line, { t: '2026-11-13T12:00:00.000Z', all: 15, line: 20, ofBudget: 75, usdPerPoint: 0.25, rateFrom: 'week', left: { points: 5, tokens: 312500 }, tokenUsd: FULL, premium: null, premiumAt: null, premiumOut: false });
      assert.equal(opus.t, line.t);
      // an older reading never replaces a newer one; a dry one writes none
      reading(s, 14, null, { now: '2026-11-13T11:00:00Z' });
      assert.equal(JSON.parse(s.read('line.json')).all, 15);
      reading(s, 17, null, { now: '2026-11-13T13:00:00Z', dry: true });
      assert.equal(JSON.parse(s.read('line.json')).all, 15);
      // rounded to 4 decimals
      reading(s, 16, 0.123456);
      assert.equal(reading(s, 16).usdPerPoint, Math.round(1.373456 / 6 * 1e4) / 1e4);
    } finally { s.cleanup(); }
  });
  test('what every local session spent since the meter last moved comes off the tokens left, never more than a point', () => {
    const s = sandbox();
    try {
      const line = (id, t, input) => JSON.stringify({ type: 'assistant', timestamp: t, message: { id, model: 'claude-opus-5-5', usage: { input_tokens: input } } });
      const file = path.join(s.home, '.claude', 'projects', 'X--proj', 'sess.jsonl');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, line('a', '2026-11-13T11:00:00Z', 1e6) + '\n'); // before the meter reached 15: not counted
      // $0.25 a point; the meter reached 15 at 12:00
      reading(s, 10, null, { now: '2026-11-13T11:30:00Z' }); reading(s, 15, 1.25);
      fs.appendFileSync(file, line('b', '2026-11-13T12:20:00Z', 25000) + '\n'); // $0.10
      const j = reading(s, 15, null, { now: '2026-11-13T12:30:00Z' });
      // ($1.25 left - $0.10) at Opus 5.5's $4 per million
      assert.deepEqual(j.left, { points: 5, tokens: 287500, sinceUsd: 0.1 });
      assert.deepEqual(JSON.parse(s.read('line.json')).left, j.left);
      // a dry reading takes nothing off
      assert.deepEqual(reading(s, 15, null, { now: '2026-11-13T12:31:00Z', dry: true }).left, { points: 5, tokens: 312500 });
      // never more than one point: another device, or a rate that lags
      fs.appendFileSync(file, line('c', '2026-11-13T12:40:00Z', 1e6) + '\n'); // $4
      assert.deepEqual(reading(s, 15, null, { now: '2026-11-13T12:45:00Z' }).left, { points: 5, tokens: 250000, sinceUsd: 0.25 });
      // the meter moved: from here on, nothing yet
      const k = reading(s, 16, null, { now: '2026-11-13T12:50:00Z' });
      assert.equal(k.left.sinceUsd, undefined);
      assert.equal(k.left.tokens, Math.round(4 * (1.25 / 6) / FULL));
    } finally { s.cleanup(); }
  });
  test('the pace: the last hour of spending over the time since its first response, kept in rate.json and into a new week', () => {
    const s = sandbox();
    try {
      const line = (id, t, input) => JSON.stringify({ type: 'assistant', timestamp: t, message: { id, model: 'claude-opus-5-5', usage: { input_tokens: input } } });
      const file = path.join(s.home, '.claude', 'projects', 'X--proj', 'sess.jsonl');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // nothing spent yet: no pace, and the reading carries none
      assert.equal(reading(s, 10, null, { now: '2026-11-13T10:00:00Z' }).paceUsd, undefined);
      fs.writeFileSync(file, [line('a', '2026-11-13T11:10:00Z', 1e6), line('b', '2026-11-13T11:40:00Z', 5e5)].join('\n') + '\n'); // $4 + $2
      // $6 over the 50 minutes since 11:10
      const j = reading(s, 10);
      assert.equal(j.paceUsd, 7.2);
      assert.deepEqual(rate(s).pace, { usd: 7.2, at: Date.parse('2026-11-13T12:00:00Z') });
      assert.equal(JSON.parse(s.read('line.json')).paceUsd, 7.2);
      // an hour with nothing in it: the pace held
      assert.equal(reading(s, 10, null, { now: '2026-11-13T13:30:00Z' }).paceUsd, 7.2);
      // work just resumed (under 15 minutes of it): held too
      fs.appendFileSync(file, line('c', '2026-11-13T13:40:00Z', 4.5e5) + '\n'); // $1.80
      assert.equal(reading(s, 10, null, { now: '2026-11-13T13:50:00Z' }).paceUsd, 7.2);
      // half an hour of it at $3.60 an hour: half and half with the one held
      assert.equal(reading(s, 10, null, { now: '2026-11-13T14:10:00Z' }).paceUsd, 5.4);
      // a dry reading shows the one kept and writes none
      fs.appendFileSync(file, line('d', '2026-11-13T14:15:00Z', 5e6) + '\n');
      assert.equal(reading(s, 10, null, { now: '2026-11-13T14:30:00Z', dry: true }).paceUsd, 5.4);
      assert.equal(rate(s).pace.usd, 5.4);
      // a new week keeps it
      assert.equal(reading(s, 1, null, { reset: NEXT, now: '2026-11-20T09:00:00Z' }).paceUsd, 5.4);
      assert.equal(rate(s).pace.usd, 5.4);
    } finally { s.cleanup(); }
  });
  test('an older module\'s --spent is taken and ignored', () => {
    const s = sandbox();
    try {
      reading(s, 10);
      const r = s.budget(['--all', '13', '--reset', RESET, '--now', '2026-11-13T12:00:00Z', '--source', 'hook', '--spent', '900000']);
      assert.equal(r.code, 0, r.out);
      assert.equal(JSON.parse(r.out.trim()).usdPerPoint, null);
      assert.deepEqual(rate(s), { v: 2, reset: RESET, from: 10, to: 13, usd: 0, carried: null });
    } finally { s.cleanup(); }
  });
  test('a file without v: 2 (raw tokens per point, 0.9.15 and before) is dropped', () => {
    const s = sandbox();
    try {
      s.write('rate.json', JSON.stringify({ reset: RESET, from: 10, to: 20, tokens: 5000000, carried: 80000 }));
      const j = reading(s, 21, 1);
      assert.equal(j.usdPerPoint, null);
      assert.deepEqual(rate(s), { v: 2, reset: RESET, from: 21, to: 21, usd: 0, carried: null });
      // a week before's, with a carried rate, carries nothing either
      s.write('rate.json', JSON.stringify({ reset: '2026-11-12T12:00:00.000Z', from: 10, to: 30, tokens: 5000000, carried: 80000 }));
      assert.equal(reading(s, 21, 1).usdPerPoint, null);
      assert.equal(rate(s).carried, null);
    } finally { s.cleanup(); }
  });
  test('a new week carries the week before\'s rate from a rise of 5 points', () => {
    const s = sandbox();
    try {
      reading(s, 10); reading(s, 16, 6);
      const j = reading(s, 3, 0.7, { reset: NEXT, now: '2026-11-20T12:00:00Z' });
      assert.deepEqual(rate(s), { v: 2, reset: NEXT, from: 3, to: 3, usd: 0, carried: 1 });
      assert.equal(j.usdPerPoint, 1);
      assert.deepEqual(j.left, { points: 17, tokens: Math.round(17 / FULL) });
      // the carried rate goes before this week's from 2 points, not before 5
      assert.equal(reading(s, 5, 4, { reset: NEXT, now: '2026-11-20T12:00:00Z' }).usdPerPoint, 1);
      assert.equal(reading(s, 8, 6, { reset: NEXT, now: '2026-11-20T12:00:00Z' }).usdPerPoint, 2);
    } finally { s.cleanup(); }
  });
  test('a week that rose under 5 points carries nothing, and keeps the rate before', () => {
    const s = sandbox();
    try {
      reading(s, 10); reading(s, 13, 3);
      reading(s, 3, null, { reset: NEXT, now: '2026-11-20T12:00:00Z' });
      assert.equal(rate(s).carried, null);
      s.write('rate.json', JSON.stringify({ v: 2, reset: RESET, from: 10, to: 13, usd: 3, carried: 0.8 }));
      reading(s, 3, null, { reset: NEXT, now: '2026-11-20T12:00:00Z' });
      assert.equal(rate(s).carried, 0.8);
    } finally { s.cleanup(); }
  });
  test('a dry run writes nothing', () => {
    const s = sandbox();
    try {
      reading(s, 10, 0.5, { dry: true });
      assert.ok(!s.exists('rate.json'));
      reading(s, 10);
      const before = s.read('rate.json');
      reading(s, 14, 4, { dry: true });
      assert.equal(s.read('rate.json'), before);
    } finally { s.cleanup(); }
  });
  test('a damaged file is an empty one', () => {
    const s = sandbox();
    try {
      s.write('rate.json', '{"reset": "2026-11');
      const j = reading(s, 10, 0.5);
      assert.equal(j.usdPerPoint, null);
      assert.deepEqual(rate(s), { v: 2, reset: RESET, from: 10, to: 10, usd: 0, carried: null });
      s.write('rate.json', JSON.stringify([1, 2]));
      assert.equal(reading(s, 12, 0.5).left.points, 8);
      assert.equal(rate(s).from, 12);
    } finally { s.cleanup(); }
  });
});
