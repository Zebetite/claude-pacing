// budget.mjs last: the report from the last reading, with no new measurement,
// when that reading is fresh enough; else one "measure:" line saying why.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox, RESET, FABLE_TOP, levelOf, block } from './helpers.mjs';

const NOW = '2026-11-13T12:00:00.000Z';
const at = min => new Date(Date.parse(NOW) + min * 60000).toISOString();
const reading = (s, all, now = NOW, more = []) => assert.equal(s.budget(['--all', String(all), '--reset', RESET, '--now', now, ...more]).code, 0);
const last = (s, now) => s.budget(['last', '--now', now]);
// a sandbox on the ladder before 0.9.66, Fable 5.2 high on tier 1
const fableTop = () => { const s = sandbox(); s.writeConfig(FABLE_TOP); return s; };
const lines = s => s.read('log.jsonl').trim().split('\n').length;

describe('budget.mjs last', () => {
  test('no reading yet: measure', () => {
    const s = sandbox();
    try {
      const r = last(s, NOW);
      assert.equal(r.code, 0);
      assert.equal(r.out.trim(), 'measure: no reading yet');
    } finally { s.cleanup(); }
  });
  test('a reading 10 min old: the report, saying what it rests on, and nothing written', () => {
    const s = sandbox();
    try {
      reading(s, 10, NOW, ['--premium', '2', '--five', '20', '--five-reset', '2026-11-13T15:00:00.000Z']);
      const settings = s.read('../settings.json');
      const r = last(s, at(10));
      assert.equal(r.code, 0, r.out);
      const b = block(r.out);
      assert.equal(b[0], 'last reading 11-13 12:00, 10 min ago, not read now');
      assert.equal(b[1], 'not in it: context, extra usage · /pacing usage now takes a new one');
      assert.ok(b.some(l => l.startsWith('5-hour ')), '5-hour bar carried');
      assert.ok(b.some(l => /^Fable 5\.2 .* · read 11-13 12:00$/.test(l)), 'the per-model figure says when it was read');
      for (const l of b) assert.ok(l.length <= 68, l);
      assert.equal(levelOf(r.out), 'ahead');
      assert.doesNotMatch(r.out, /^context /m);
      assert.equal(lines(s), 1, 'not logged');
      assert.equal(s.read('../settings.json'), settings, 'settings untouched');
    } finally { s.cleanup(); }
  });
  test('the line is drawn for now: across midnight it steps up', () => {
    const s = sandbox();
    try {
      reading(s, 18, '2026-11-13T23:50:00.000Z', ['--premium', '2']);
      // 18 % is on pace against 20 %, ahead of 33.3 % after midnight
      assert.equal(levelOf(last(s, '2026-11-14T00:10:00.000Z').out), 'ahead');
    } finally { s.cleanup(); }
  });
  test('older than 30 min, after the reset, or at stop: measure', () => {
    const s = sandbox();
    try {
      reading(s, 10, NOW, ['--premium', '2']);
      assert.equal(last(s, at(31)).out.trim(), 'measure: the last reading is 31 min old');
      assert.equal(last(s, at(-5)).out.trim(), 'measure: the last reading is dated after now');
      reading(s, 96, at(40), ['--premium', '2']);
      assert.equal(last(s, at(45)).out.trim(), 'measure: the week is nearly used, and extra usage is only in a full reading');
      reading(s, 90, '2026-11-19T11:50:00.000Z', ['--premium', '2']);
      assert.equal(last(s, '2026-11-19T12:05:00.000Z').out.trim(), 'measure: the week has reset since the last reading');
      // a state an earlier version wrote from a reset no week can have
      const st = JSON.parse(s.read('state.json'));
      s.write('state.json', JSON.stringify({ ...st, t: at(0), all: 6, level: 'throttle', reset: '2026-11-21T12:00:00.000Z' }));
      const r = last(s, at(5));
      assert.equal(r.code, 0);
      assert.equal(r.out.trim(), 'measure: the last reading\'s reset is more than 7 days ahead');
    } finally { s.cleanup(); }
  });
  test('an automatic reading serves, its per-model figure carried while fresh enough', () => {
    const s = fableTop();
    try {
      // 2 % against a 20 % line: 18 points under, so an hour-old figure serves
      reading(s, 10, NOW, ['--premium', '2']);
      s.budget(['--all', '12', '--reset', RESET, '--now', at(40), '--source', 'hook']);
      const r = last(s, at(50));
      assert.match(block(r.out)[0], /^last reading 11-13 12:40, 10 min ago \(automatic\), not read now$/);
      assert.match(r.out, /^Fable 5\.2 used 2 % \(read 2026-11-13 12:00, carried over\)/m);
      // a full reading's own figure is not said as carried over (0.9.87)
      reading(s, 12, at(52), ['--premium', '3']);
      assert.match(last(s, at(55)).out, /^Fable 5\.2 used 3 % \(read 2026-11-13 12:52\), delta /m);
      reading(s, 10, NOW, ['--premium', '2']);
      s.budget(['--all', '12', '--reset', RESET, '--now', at(40), '--source', 'hook']);
      // the automatic reading is 21 min old, but the figure it carries is past an hour
      assert.equal(last(s, at(61)).out.trim(), 'measure: Fable 5.2\'s meter was read 61 min ago');
    } finally { s.cleanup(); }
  });
  test('a per-model figure near its line must be under 30 min old', () => {
    const s = fableTop();
    try {
      reading(s, 10, NOW, ['--premium', '10']);
      s.budget(['--all', '12', '--reset', RESET, '--now', at(40), '--source', 'hook']);
      assert.equal(last(s, at(45)).out.trim(), 'measure: Fable 5.2\'s meter was read 45 min ago');
    } finally { s.cleanup(); }
    const t = fableTop();
    try {
      reading(t, 10, NOW, ['--premium', '10']);
      assert.match(last(t, at(25)).out, /not read now/, 'the skill\'s own reading, 25 min old');
    } finally { t.cleanup(); }
  });
  test('no per-model figure in the week: measure, unless the plan has none, or another model is tier 1; above the ladder, once 3 h old', () => {
    const s = fableTop();
    try {
      s.budget(['--all', '10', '--reset', RESET, '--now', NOW, '--source', 'hook']);
      assert.equal(last(s, at(5)).out.trim(), 'measure: Fable 5.2\'s meter is not in the last reading');
      s.config(['apply', 'set', '1', 'opus', 'high', '+', 'set', '2', 'fable', 'medium']);
      assert.match(last(s, at(5)).out, /not read now/);
      s.config(['premium', 'none']);
      assert.match(last(s, at(5)).out, /not read now/);
    } finally { s.cleanup(); }
    // the default ladder: Fable 5.2 above it, whose room decides how much
    // work goes to it: none in the week asks, as on tier 1; a figure read
    // within 3 h serves, an older one asks again
    const t = sandbox();
    try {
      t.budget(['--all', '10', '--reset', RESET, '--now', NOW, '--source', 'hook']);
      assert.equal(last(t, at(5)).out.trim(), "measure: Fable 5.2's meter is not in the last reading");
    } finally { t.cleanup(); }
    const u = sandbox();
    try {
      u.budget(['--all', '10', '--premium', '20', '--reset', RESET, '--now', NOW, '--source', 'hook']);
      assert.match(last(u, at(5)).out, /not read now/);
      // (by then the whole reading is old too, and says so first)
      assert.match(last(u, at(185)).out, /^measure: /);
    } finally { u.cleanup(); }
  });
});

// a --now that is no date read as "measure: no reading yet": the session then
// took a reading it did not need
describe('budget.mjs last, a --now that is no date', () => {
  test('refused in one line, exit code 1, whether or not a reading is there', () => {
    const s = sandbox();
    try {
      for (const fresh of [false, true]) {
        if (fresh) reading(s, 10, NOW, ['--premium', '2']);
        for (const [args, line] of [
          [['last', '--now', 'garbage'], '--now must be a date, such as 2026-11-22T10:00:00Z, not "garbage"'],
          [['last', '--brief', '--now', '2026-13-45'], '--now must be a date, such as 2026-11-22T10:00:00Z, not "2026-13-45"'],
          [['last', '--now', ''], '--now must be a date, such as 2026-11-22T10:00:00Z, not ""'],
          [['last', '--now'], '--now must be a date, such as 2026-11-22T10:00:00Z'],
        ]) {
          const r = s.budget(args);
          assert.equal(r.code, 1, args.join(' '));
          assert.equal(r.out.trim(), line);
          assert.equal(r.err, '');
        }
      }
      assert.equal(lines(s), 1, 'nothing logged');
      // a date still serves
      assert.match(last(s, at(5)).out, /not read now/);
    } finally { s.cleanup(); }
  });
});
