// The routing held for role agents (0.9.79): what a role agent's Agent call
// may run on, decided by readings.mjs enforcedOf from the rows budget.mjs
// --source hook sends (line.mjs roleRouting), and the setting that turns it
// off. The hook that rewrites the call, or in auto mode refuses it with what
// to send (0.9.90), is tested under the engine's kit
// (pacing/hooks/readings.test.ts).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox, plugin, RESET, FABLE_TOP } from './helpers.mjs';
import { inForce, pace, roleRouting } from '../pacing/skills/pacing/scripts/line.mjs';
import { enforcedOf, enforcedNote, enforcedToast, enforcedAsk, REWRITE_MODES, pacingRole, AGENT_MODEL, ROUTING_FRESH, MSG_MAX, chars } from '../pacing/hooks/readings.mjs';

const t = (model, effort) => ({ model, label: { fable: 'Fable 5.2', opus: 'Opus 5.5', sonnet: 'Sonnet 5.5', haiku: 'Haiku 5.5' }[model], effort });
const LABELS = { fable: 'Fable 5.2', opus: 'Opus 5.5', sonnet: 'Sonnet 5.5', haiku: 'Haiku 5.5' };
// the default ladder's rows; `free`: Fable's meter has room for specified
// changes "by default". The session on Opus 5.5 high unless said.
const rows = (free, session = { model: 'claude-opus-5-5', effort: 'high' }) => ({
  specified: free ? t('fable', 'high') : t('opus', 'high'), routine: t('opus', 'medium'), lowest: t('sonnet', 'medium'),
  reader: t('haiku', 'medium'), verifier: t('haiku', 'medium'), labels: LABELS, session });
const FREE = rows(true), NONE = rows(false);
const to = (x, model, effort) => { assert.ok(x, 'left alone'); assert.deepEqual([x.model, x.effort], [model, effort]); return x; };

describe('enforcedOf: the implementer', () => {
  test('free Fable room: Fable 5.2 high is left alone, Opus 5.5 high is moved to it (the user\'s case)', () => {
    assert.equal(enforcedOf('implementer', 'fable', 'high', FREE), null);
    const x = to(enforcedOf('implementer', 'opus', 'high', FREE), 'fable', 'high');
    assert.equal(x.why, 'the routing\'s model for a specified change');
    assert.equal(enforcedNote('implementer', x, { model: 'opus', effort: 'high' }, FREE),
      'Pacing (automatic note, not from the user): the implementer runs on Fable 5.2 high, the routing\'s model for a specified change (the call asked Opus 5.5 high).');
    assert.equal(enforcedToast('implementer', x, { model: 'opus', effort: 'high' }, FREE), '🔁 implementer moved to Fable 5.2 high, as the routing says (asked: Opus 5.5 high)');
  });
  test('no room: the medium row\'s tier, and Fable is moved down to it', () => {
    assert.equal(enforcedOf('implementer', 'opus', 'high', NONE), null);
    to(enforcedOf('implementer', 'fable', 'high', NONE), 'opus', 'high');
    to(enforcedOf('implementer', 'sonnet', 'medium', NONE), 'opus', 'high');
    // xhigh named by the call itself, on the specified change's model: the
    // session's choice for a very hard task, left alone (0.9.81); on another
    // model it is moved like any other call
    assert.equal(enforcedOf('implementer', 'opus', 'xhigh', NONE), null);
    assert.equal(enforcedOf('implementer', 'fable', 'xhigh', FREE), null);
    to(enforcedOf('implementer', 'fable', 'xhigh', NONE), 'opus', 'high');
    to(enforcedOf('implementer', 'opus', 'xhigh', FREE), 'fable', 'high');
  });
  test('routine work at high effort (the week with room): its row passes an implementer that names high', () => {
    // routine at high effort is Opus 5.5 high, the specified row's own model
    // and effort where Fable has no room: the call passes either way
    const up = { ...NONE, routine: t('opus', 'high') };
    assert.equal(enforcedOf('implementer', 'opus', 'high', up), null);
    // with Fable's room budget.mjs no longer raises routine work (0.9.87):
    // a routing that did would let Opus 5.5 high through. The rows the hook
    // gets then move it to Fable (the reading itself: the rows test below)
    to(enforcedOf('implementer', 'opus', 'high', FREE), 'fable', 'high');
  });
  test('routine work\'s row only with its effort passed explicitly', () => {
    for (const r of [FREE, NONE]) assert.equal(enforcedOf('implementer', 'opus', 'medium', r), null);
    // the session's model left out is the routine row's model here
    assert.equal(enforcedOf('implementer', undefined, 'medium', FREE), null);
    // the effort left out: not routine work's, even from a session at medium
    const atMedium = rows(true, { model: 'claude-opus-5-5', effort: 'medium' });
    to(enforcedOf('implementer', 'opus', undefined, atMedium), 'fable', 'high');
    to(enforcedOf('implementer', undefined, undefined, atMedium), 'fable', 'high');
    // another effort on the routine model is no row
    to(enforcedOf('implementer', 'opus', 'low', FREE), 'fable', 'high');
  });
  test('model or effort left out: the session\'s, compared like any other', () => {
    // a session on Opus 5.5 high with no room: both left out is the row itself
    assert.equal(enforcedOf('implementer', undefined, undefined, NONE), null);
    assert.equal(enforcedOf('implementer', 'opus', undefined, NONE), null);
    assert.equal(enforcedOf('implementer', undefined, 'high', NONE), null);
    // the model given with no effort, the session at xhigh: moved, both named
    const x = to(enforcedOf('implementer', 'opus', undefined, rows(false, { model: 'claude-opus-5-5', effort: 'xhigh' })), 'opus', 'high');
    assert.match(enforcedNote('implementer', x, { model: 'opus' }, NONE), /\(the call asked Opus 5\.5 with no effort\)\.$/);
    // a session on Fable, off the ladder: its implementer is tier 1's
    to(enforcedOf('implementer', undefined, undefined, rows(false, { model: 'claude-fable-5-2', effort: 'high' })), 'opus', 'high');
    // nothing known of the session: both are named
    const y = to(enforcedOf('implementer', undefined, undefined, rows(true, {})), 'fable', 'high');
    assert.match(enforcedNote('implementer', y, {}, FREE), /\(the call named no model or effort\)\.$/);
    assert.match(enforcedToast('implementer', y, { effort: 'high' }, FREE), /\(asked: effort high with no model\)$/);
  });
});

describe('enforcedOf: the reader, the verifier, the researcher', () => {
  test('the reader: its own line or the lowest tier, never above it', () => {
    assert.equal(enforcedOf('reader', 'haiku', 'medium', FREE), null);
    assert.equal(enforcedOf('reader', 'sonnet', 'medium', FREE), null);
    for (const [model, effort] of [['opus', 'high'], ['opus', 'medium'], ['fable', 'high']]) {
      const x = to(enforcedOf('reader', model, effort, FREE), 'sonnet', 'medium');
      assert.equal(x.why, 'the lowest tier, for unfamiliar code and never above it');
    }
    // on one of its models at another effort: that row
    to(enforcedOf('reader', 'sonnet', 'high', FREE), 'sonnet', 'medium');
    assert.equal(to(enforcedOf('reader', 'haiku', 'high', FREE), 'haiku', 'medium').why, 'the reader\'s own line');
    // no model: the agent file's (Haiku), at the session's effort
    assert.equal(enforcedOf('reader', undefined, 'medium', FREE), null);
    to(enforcedOf('reader', undefined, undefined, FREE), 'haiku', 'medium');
    assert.equal(enforcedOf('reader', undefined, undefined, rows(true, { model: 'claude-opus-5-5', effort: 'medium' })), null);
  });
  test('the reader set to follow the ladder: the lowest tier alone', () => {
    const r = { ...FREE, reader: t('sonnet', 'medium') };
    assert.equal(enforcedOf('reader', 'sonnet', 'medium', r), null);
    to(enforcedOf('reader', 'haiku', 'medium', r), 'sonnet', 'medium');
    to(enforcedOf('reader', 'opus', 'high', r), 'sonnet', 'medium');
  });
  test('the verifier: its own line for a plain run, the lowest tier for a check to judge', () => {
    assert.equal(enforcedOf('verifier', 'haiku', 'medium', NONE), null);
    assert.equal(enforcedOf('verifier', 'sonnet', 'medium', NONE), null);
    assert.equal(to(enforcedOf('verifier', 'opus', 'high', NONE), 'sonnet', 'medium').why, 'the lowest tier, for a check to judge');
    assert.equal(to(enforcedOf('verifier', 'haiku', 'low', NONE), 'haiku', 'medium').why, 'the verifier\'s own line, for a plain run');
  });
  test('the researcher: the routine tier, or the lowest for many pages', () => {
    assert.equal(enforcedOf('researcher', 'opus', 'medium', NONE), null);
    assert.equal(enforcedOf('researcher', 'sonnet', 'medium', NONE), null);
    // left out: the session's Opus 5.5 high is the routine model at another effort
    assert.equal(to(enforcedOf('researcher', undefined, undefined, NONE), 'opus', 'medium').why, 'the routine tier');
    to(enforcedOf('researcher', 'fable', 'high', FREE), 'opus', 'medium');
    to(enforcedOf('researcher', 'haiku', 'medium', FREE), 'opus', 'medium');
    assert.equal(to(enforcedOf('researcher', 'sonnet', 'high', FREE), 'sonnet', 'medium').why, 'the lowest tier, for many pages');
  });
});

describe('enforcedOf: left alone', () => {
  test('no routing (no reading, or "stop"), another agent type, rows an older reading lacks', () => {
    for (const role of ['implementer', 'reader', 'verifier', 'researcher']) {
      assert.equal(enforcedOf(role, 'opus', 'max', null), null);
      assert.equal(enforcedOf(role, 'opus', 'max', undefined), null);
      assert.equal(enforcedOf(role, 'opus', 'max', { session: { model: 'claude-opus-5-5', effort: 'high' } }), null);
    }
    assert.equal(enforcedOf('general', 'opus', 'max', FREE), null);
    assert.equal(enforcedOf(null, 'opus', 'max', FREE), null);
  });
  test('only pacing\'s own agent types are role agents', () => {
    assert.deepEqual(['pacing:implementer', 'pacing:reader', 'pacing:verifier', 'pacing:researcher'].map(pacingRole), ['implementer', 'reader', 'verifier', 'researcher']);
    assert.deepEqual(['implementer', 'general-purpose', 'Explore', 'other:reader', 'pacing:other', undefined].map(pacingRole), [null, null, null, null, null, null]);
  });
  test('the toast fits a toast, and a routing is fresh for an hour', () => {
    const x = enforcedOf('researcher', undefined, undefined, FREE);
    assert.ok(chars(enforcedToast('researcher', x, {}, FREE)) <= MSG_MAX);
    assert.equal(ROUTING_FRESH, 60 * 60 * 1000);
  });
  test('AGENT_MODEL is what the agents\' files say', () => {
    for (const role of Object.keys(AGENT_MODEL)) {
      const text = fs.readFileSync(path.join(plugin, 'agents', role + '.md'), 'utf8');
      assert.equal((text.match(/^model: (\S+)$/m) || [])[1], AGENT_MODEL[role], role);
    }
    assert.equal(Object.keys(AGENT_MODEL).length, 4);
  });
});

// In auto mode the engine refuses a call a hook rewrote after the classifier
// reviewed it, so there the call is refused with what to send (0.9.90); the
// hook's side is tested under the engine's kit.
describe('asked for, not rewritten, in auto mode', () => {
  test('the refusal names the model and effort as the call takes them, why, and what was asked', () => {
    const x = enforcedOf('implementer', 'opus', 'high', FREE);
    assert.equal(enforcedAsk('implementer', x, { model: 'opus', effort: 'high' }, FREE),
      'Pacing (automatic, not from the user): send this pacing:implementer call again with model "fable" and effort "high", the routing\'s model for a specified change (the call asked Opus 5.5 high); nothing else changes.');
    assert.equal(enforcedAsk('reader', enforcedOf('reader', undefined, undefined, FREE), {}, FREE),
      'Pacing (automatic, not from the user): send this pacing:reader call again with model "haiku" and effort "medium", the reader\'s own line (the call named no model or effort); nothing else changes.');
  });
  test('the call sent as the refusal says passes as it is: every role, model and effort, with and without Fable room, whatever the session runs on', () => {
    const MODELS = [undefined, 'fable', 'opus', 'sonnet', 'haiku', 'claude-opus-5-5'], EFFORTS = [undefined, 'low', 'medium', 'high', 'xhigh', 'max'];
    let asked = 0;
    for (const free of [true, false]) for (const session of [{ model: 'claude-opus-5-5', effort: 'high' }, { model: 'claude-fable-5-2', effort: 'xhigh' }, {}]) {
      const routing = rows(free, session);
      for (const role of ['implementer', 'reader', 'verifier', 'researcher']) for (const m of MODELS) for (const ef of EFFORTS) {
        const x = enforcedOf(role, m, ef, routing);
        if (!x) continue;
        asked++;
        assert.equal(enforcedOf(role, x.model, x.effort, routing), null, [role, m, ef, free].join(' '));
        // what the refusal names is what the Agent tool takes
        assert.ok(['fable', 'opus', 'sonnet', 'haiku'].includes(x.model) && ['low', 'medium', 'high', 'xhigh', 'max'].includes(x.effort));
      }
    }
    assert.ok(asked > 100);
  });
  test('rewritten in the modes with no such review; auto is not among them', () => {
    assert.deepEqual(REWRITE_MODES, ['default', 'acceptEdits', 'bypassPermissions', 'dontAsk', 'plan']);
    assert.ok(!REWRITE_MODES.includes('auto'));
  });
});

describe('the rows budget.mjs sends (line.mjs roleRouting)', () => {
  const NOW = '2026-11-16T12:00:00.000Z';
  const auto = (s, all, more = []) => JSON.parse(s.budget(['--all', String(all), '--reset', RESET, '--now', NOW, '--source', 'hook', '--dry', ...more]).out.trim());
  const brief = r => Object.fromEntries(['specified', 'routine', 'lowest', 'reader', 'verifier'].map(k => [k, r[k].label + ' ' + r[k].effort]));
  test('the default ladder: tier 1\'s implementer, and Fable 5.2 high while its meter and the week have room', () => {
    const s = sandbox();
    try {
      // the line is at 60 %: 51 % is 9 points under, Fable's meter 40 under
      const j = auto(s, 51, ['--premium', '20', '--session', 'claude-opus-5-5']);
      assert.deepEqual(brief(j.routing), { specified: 'Opus 5.5 high', routine: 'Opus 5.5 medium', lowest: 'Sonnet 5.5 medium', reader: 'Haiku 5.5 medium', verifier: 'Haiku 5.5 medium' });
      assert.equal(j.routing.at, NOW);
      assert.deepEqual(j.routing.labels, LABELS);
      assert.deepEqual(j.routing.specified, { model: 'opus', label: 'Opus 5.5', effort: 'high' });
      // the week 10 points under too (0.9.81; it was 20): a specified change goes to Fable, as do: says
      assert.equal(brief(auto(s, 50, ['--premium', '20', '--session', 'claude-opus-5-5']).routing).specified, 'Fable 5.2 high');
      const k = auto(s, 40, ['--premium', '20', '--session', 'claude-opus-5-5']);
      assert.equal(brief(k.routing).specified, 'Fable 5.2 high');
      assert.match(k.do, /goes to pacing:implementer on Fable 5\.2 high, routine work to an Opus 5\.5 medium subagent/);
      // a session on Fable itself: its implementer is tier 1's
      assert.equal(brief(auto(s, 40, ['--premium', '20', '--session', 'claude-fable-5-2']).routing).specified, 'Opus 5.5 high');
      // the trend leaves 20 points or more unused: routine work at high effort
      // on its tier's model, in the row and in do: alike (0.9.81), where
      // Fable takes no specified change (its meter 5 under its line, and set
      // to pass 100 %: no room)
      s.write('log.jsonl', JSON.stringify({ t: '2026-11-15T12:00:00.000Z', all: 48, premium: 19, premiumModel: 'fable', line: 46.7, level: 'ahead', reset: RESET }) + '\n');
      const u = auto(s, 52, ['--premium', '55', '--session', 'claude-opus-5-5']);
      assert.ok(u.unused >= 20, String(u.unused));
      assert.deepEqual(u.routing.routine, { model: 'opus', label: 'Opus 5.5', effort: 'high' });
      assert.equal(brief(u.routing).specified, 'Opus 5.5 high');
      assert.match(u.do, /routine work to an Opus 5\.5 high subagent/);
      assert.equal(brief(u.routing).lowest, 'Sonnet 5.5 medium');
      // Fable with room for specified changes: routine work stays at its
      // tier's effort (0.9.87), so the routine row is no way onto Opus 5.5
      // high for an implementer that belongs on Fable
      const f = auto(s, 52, ['--premium', '20', '--session', 'claude-opus-5-5']);
      assert.ok(f.unused >= 20, String(f.unused));
      assert.deepEqual(brief(f.routing), { specified: 'Fable 5.2 high', routine: 'Opus 5.5 medium', lowest: 'Sonnet 5.5 medium', reader: 'Haiku 5.5 medium', verifier: 'Haiku 5.5 medium' });
      assert.match(f.do, /goes to pacing:implementer on Fable 5\.2 high, routine work to an Opus 5\.5 medium subagent/);
      to(enforcedOf('implementer', 'opus', 'high', { ...f.routing, session: { model: 'claude-opus-5-5', effort: 'high' } }), 'fable', 'high');
      assert.equal(enforcedOf('implementer', 'opus', 'medium', { ...f.routing, session: { model: 'claude-opus-5-5', effort: 'high' } }), null);
    } finally { s.cleanup(); }
  });
  test('throttle: everything on tier 2; stop: no routing; the reader on the ladder: the lowest tier', () => {
    const s = sandbox();
    try {
      const j = auto(s, 70, ['--premium', '20']);
      assert.equal(j.level, 'throttle');
      assert.equal(brief(j.routing).specified, 'Opus 5.5 medium');
      const stop = auto(s, 96, ['--premium', '20']);
      assert.equal(stop.level, 'stop');
      assert.equal(stop.routing, null);
      s.config(['reader', 'ladder']);
      assert.equal(brief(auto(s, 50).routing).reader, 'Sonnet 5.5 medium');
    } finally { s.cleanup(); }
  });
  test('roleRouting itself: the rows from pace(), none with no ladder', () => {
    const P = pace({ settings: inForce(FABLE_TOP), entries: [], used: 50, prem: 20, premAt: Date.parse(NOW), reset: new Date(RESET), now: new Date(NOW) });
    const r = roleRouting({ ...P, upMedium: false });
    assert.deepEqual([r.specified, r.routine, r.lowest].map(x => x.model + ' ' + x.effort), ['fable high', 'opus medium', 'sonnet medium']);
    assert.equal(roleRouting({ ...P, ladder: [], upMedium: false }), null);
    // routine work on what pace() says it runs on, not its tier as configured
    assert.equal(roleRouting({ ...P, upMedium: false, routineTier: { model: 'opus', effort: 'high' } }).routine.effort, 'high');
    // "by default" with no model above the ladder to send it to: the medium row
    assert.equal(roleRouting({ ...P, premUp: null, upMedium: true }).specified.model, 'fable');
  });
});

describe('the setting: enforce on | off', () => {
  test('on by default, off and on again, kept by reset, a bad value refused or dropped; help and the doctor name it', () => {
    const s = sandbox();
    try {
      s.config(['init']);
      assert.match(s.config([]).out, /^role agents held to the routing's model and effort: on$/m);
      s.config(['enforce', 'off']);
      assert.equal(JSON.parse(s.read('config.json')).enforceRouting, false);
      assert.match(s.config([]).out, /^role agents held to the routing's model and effort: off$/m);
      assert.match(s.run('doctor.mjs').out, /switch on, enforce off, nudge \w+, 3 tiers/);
      s.config(['reset']);
      assert.equal(JSON.parse(s.read('config.json')).enforceRouting, false);
      s.config(['apply', 'enforce', 'on']);
      assert.equal(JSON.parse(s.read('config.json')).enforceRouting, true);
      const r = s.config(['enforce', 'maybe']);
      assert.equal(r.code, 1);
      assert.match(r.out, /enforce on \| enforce off/);
      // in the guide's table and the script's own list; the short help names five commands, not this one
      assert.doesNotMatch(s.config(['help']).out, /enforce/);
      assert.match(s.config(['help', 'full']).out, /^\| `\/pacing enforce on`, `\/pacing enforce off` \| /m);
      assert.match(s.config(['nonsense']).out, /\| switch on\|off \| enforce on\|off \| nudge on\|off \| models on\|off \|/);
      s.writeConfig({ ...JSON.parse(s.read('config.json')), enforceRouting: 'sometimes' });
      assert.match(s.config([]).out, /the routing held for role agents is not on or off: the default is used/);
    } finally { s.cleanup(); }
  });
});
