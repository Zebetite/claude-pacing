// config.mjs: the ladder commands, init and the move from the standalone
// skill, the role agents' notes (with --replace) and the handovers.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox, plugin } from './helpers.mjs';

// each test gets its own home: the commands write config.json
const withHome = fn => () => { const s = sandbox(); try { fn(s); } finally { s.cleanup(); } };
const cfgOf = s => JSON.parse(s.read('config.json'));

describe('the ladder', () => {
  test('show creates the config from the defaults', withHome(s => {
    const r = s.config([]);
    assert.equal(r.code, 0);
    assert.match(r.out, /^config.json created from the defaults$/m);
    // Opus 5.5 high on top since 0.9.66, Fable 5.2 above the ladder
    assert.match(r.out, /^tier 1 {2}Opus 5.5 high {8}\[opus\] {2}the session: judgment work$/m);
    assert.match(r.out, /^tier 3 {2}Sonnet 5.5 medium {4}\[sonnet\] {2}subagents: bulky output$/m);
    assert.match(r.out, /^per-model meter: Fable 5.2; above the ladder: subagents at tier 1's effort, more work the more room its meter has$/m);
    assert.deepEqual(cfgOf(s).tiers.map(t => t.model + ' ' + t.effort), ['opus high', 'opus medium', 'sonnet medium']);
  }));
  test('show: the per-model meter\'s model on the ladder has a fallback, off it none', withHome(s => {
    s.config(['set', '1', 'fable', 'high']);
    const on = s.config([]).out;
    assert.match(on, /^tier 1 {2}Fable 5.2 high {7}\[fable\] {2}the session: judgment work$/m);
    assert.match(on, /^per-model meter: Fable 5.2; when it is full: Opus 5.5 high takes tier 1$/m);
    // lower on the ladder it is still on it
    s.config(['apply', 'set', '1', 'opus', 'high', '+', 'set', '2', 'fable', 'medium']);
    assert.match(s.config([]).out, /^per-model meter: Fable 5.2; when it is full: /m);
    s.config(['set', '2', 'opus', 'medium']);
    assert.match(s.config([]).out, /^per-model meter: Fable 5.2; above the ladder: subagents at tier 1's effort, more work the more room its meter has$/m);
    // no per-model meter: nothing above the ladder
    s.config(['premium', 'none']);
    assert.doesNotMatch(s.config([]).out, /above the ladder/);
  }));
  test('json prints the config', withHome(s => {
    const c = JSON.parse(s.config(['json']).out);
    assert.equal(c.lastDayWeight, 1.5);
    assert.equal(c.premium, 'fable');
  }));
  test('set, add and remove change the tiers', withHome(s => {
    s.config(['set', '2', 'opus', 'xhigh']);
    assert.deepEqual(cfgOf(s).tiers[1], { model: 'opus', label: 'Opus 5.5', effort: 'xhigh' });
    s.config(['add', 'haiku', 'low']);
    assert.equal(cfgOf(s).tiers.length, 4);
    assert.match(s.config([]).out, /^tier 4 {2}Haiku 5.5 low .*subagents: bulky output \(lower\)$/m);
    s.config(['remove', '1']);
    assert.equal(cfgOf(s).tiers[0].model, 'opus');
  }));
  test('bad input is refused with a reason', withHome(s => {
    const cases = [
      [['set', '5', 'opus', 'high'], /tier must be 1 to 3/],
      [['set', '1', 'gpt', 'high'], /model must be one of fable, opus, sonnet, haiku/],
      [['set', '1', 'opus', 'huge'], /effort must be one of low, medium, high, xhigh, max/],
      [['weight', '4'], /weight must be a number from 1 to 3/],
      [['next', 'maybe'], /next on \| next off/],
      [['frobnicate'], /^commands: /],
    ];
    for (const [args, msg] of cases) {
      const r = s.config(args);
      assert.equal(r.code, 1, args.join(' '));
      assert.match(r.out, msg);
    }
  }));
  test('at most six tiers, at least two', withHome(s => {
    for (const e of ['low', 'medium', 'high']) s.config(['add', 'haiku', e]);
    assert.match(s.config(['add', 'haiku', 'max']).out, /six tiers is the most/);
    for (let i = 0; i < 4; i++) s.config(['remove', '1']);
    assert.equal(cfgOf(s).tiers.length, 2);
    assert.match(s.config(['remove', '1']).out, /two tiers must remain/);
  }));
  test('weight, next, premium and fallback', withHome(s => {
    s.config(['weight', '2']);
    s.config(['next', 'off']);
    s.config(['premium', 'opus']);
    s.config(['fallback', 'sonnet', 'high']);
    let c = cfgOf(s);
    assert.deepEqual([c.lastDayWeight, c.setNextModel, c.premium, c.fallback], [2, false, 'opus', { model: 'sonnet', effort: 'high' }]);
    s.config(['premium', 'none']);
    s.config(['fallback', 'none']);
    c = cfgOf(s);
    assert.deepEqual([c.premium, c.fallback], [null, null]);
    assert.match(s.config([]).out, /^per-model meter: none; when it is full: none \(the remaining tiers move up\)$/m);
  }));
  test('no offer to compact (0.9.95): compact on and off answer one line and change nothing; an old compactAsk is ignored', withHome(s => {
    const GONE = 'pacing no longer offers to compact (0.9.95): compact on and compact off change nothing; type /compact when you want to compact.';
    // a config.json from before, with the setting it had
    s.writeConfig({ compactAsk: false });
    const before = s.read('config.json');
    for (const v of ['on', 'off']) {
      const r = s.config(['compact', v]);
      assert.deepEqual([r.code, r.out, r.err], [0, GONE + '\n', ''], v);
      assert.equal(s.read('config.json'), before, v);
    }
    // in an apply run: its line, and the other settings applied
    const ap = s.config(['apply', 'notify', 'on', '+', 'compact', 'on']);
    assert.equal(ap.code, 0);
    assert.ok(ap.out.startsWith(GONE + '\n'), ap.out);
    assert.deepEqual([cfgOf(s).agentNotices, cfgOf(s).compactAsk], [true, false]);
    // show says nothing of it, and a value that is no switch brings no note
    s.writeConfig({ ...cfgOf(s), compactAsk: 'sometimes' });
    const show = s.config([]).out;
    assert.doesNotMatch(show, /compact a large session|offers to compact/);
    assert.doesNotMatch(show, /config\.json/);
    // reset leaves it out
    s.config(['reset']);
    assert.equal('compactAsk' in cfgOf(s), false);
  }));
  test('the auto-compact window: 750k by default; tokens as 600000, 600k or 0.6M, auto or off; kept by reset; refused out of bounds', withHome(s => {
    s.config(['init']);
    assert.equal(cfgOf(s).autoCompact, 750000);
    assert.match(s.config([]).out, /^auto-compact window: 750k tokens \(pacing sets \/autocompact to it\)$/m);
    for (const v of ['600000', '600k', '0.6M', '600K']) {
      s.config(['autocompact', '1M']);
      const r = s.config(['autocompact', v]);
      assert.equal(r.code, 0, v);
      assert.equal(cfgOf(s).autoCompact, 600000, v);
    }
    assert.match(s.config([]).out, /^auto-compact window: 600k tokens/m);
    s.config(['autocompact', 'auto']);
    assert.equal(cfgOf(s).autoCompact, 'auto');
    assert.match(s.config([]).out, /^auto-compact window: auto \(Claude Code's own\)$/m);
    s.config(['autocompact', 'off']);
    assert.equal(cfgOf(s).autoCompact, 'off');
    assert.match(s.config([]).out, /^auto-compact window: off \(pacing leaves \/autocompact alone\)$/m);
    s.config(['reset']);
    assert.equal(cfgOf(s).autoCompact, 'off');
    // in an apply run, with another setting
    const ap = s.config(['apply', 'autocompact', '500k', '+', 'nudge', 'off']);
    assert.equal(ap.code, 0);
    assert.deepEqual([cfgOf(s).autoCompact, cfgOf(s).workNudge], [500000, false]);
    // the bounds, and words it does not take: one line, exit 1, nothing written
    for (const [v, re] of [['50k', /^the auto-compact window must be from 100k to 1M tokens, not 50k$/], ['2M', /^the auto-compact window must be from 100k to 1M tokens, not 2M$/],
      ['soon', /^autocompact <tokens> \| auto \| off: a window from 100k to 1M, such as 750000, 750k or 0\.75M; not soon$/]]) {
      const r = s.config(['autocompact', v]);
      assert.equal(r.code, 1, v);
      assert.match(r.out.trim(), re);
      assert.equal(r.err, '');
    }
    assert.equal(s.config(['autocompact']).code, 1);
    assert.equal(cfgOf(s).autoCompact, 500000);
    // a hand edit it would not write: dropped with a note, the default stands
    s.writeConfig({ ...cfgOf(s), autoCompact: 5 });
    assert.match(s.config([]).out, /the auto-compact window is not a token count from 100k to 1M, auto or off: the default is used/);
    assert.match(s.config([]).out, /^auto-compact window: 750k tokens/m);
  }));
  test('the notices about running subagents: on by default, off and on again, kept by reset', withHome(s => {
    // (a config.json from before 0.9.91, as above)
    s.writeConfig({});
    assert.match(s.config([]).out, /^toasts about running subagents: on$/m);
    s.config(['notify', 'off']);
    assert.equal(cfgOf(s).agentNotices, false);
    s.config(['reset']);
    assert.equal(cfgOf(s).agentNotices, false);
    s.config(['apply', 'notify', 'on']);
    assert.equal(cfgOf(s).agentNotices, true);
    const r = s.config(['notify', 'maybe']);
    assert.equal(r.code, 1);
    assert.match(r.out, /notify on \| notify off/);
  }));
  test('the pane\'s layout (0.9.91): Sci Fi in a config from before and in a new install, modern and back, kept by reset', withHome(s => {
    assert.match(s.config([]).out, /^pane layout: Sci Fi$/m);
    assert.equal(cfgOf(s).layout, 'scifi');
    s.writeConfig({});
    assert.match(s.config([]).out, /^pane layout: Sci Fi$/m);
    s.config(['layout', 'modern']);
    assert.equal(cfgOf(s).layout, 'modern');
    assert.match(s.config([]).out, /^pane layout: Modern$/m);
    s.config(['reset']);
    assert.equal(cfgOf(s).layout, 'modern');
    s.config(['apply', 'layout', 'scifi']);
    assert.equal(cfgOf(s).layout, 'scifi');
    const r = s.config(['layout', 'fancy']);
    assert.equal(r.code, 1);
    assert.equal(r.out.trim(), 'layout scifi | layout modern');
    s.writeConfig({ ...cfgOf(s), layout: 'retro' });
    assert.match(s.config([]).out, /the pane's layout is not scifi or modern: the default is used/);
    assert.match(s.config([]).out, /^pane layout: Sci Fi$/m);
  }));
  test('reset keeps the install date, the meter and the switch', withHome(s => {
    s.writeConfig({ tiers: [{ model: 'haiku', effort: 'low' }, { model: 'haiku', effort: 'max' }], lastDayWeight: 3, setNextModel: false, premium: null, installed: '2025-01-01' });
    s.config(['reset']);
    const c = cfgOf(s);
    assert.equal(c.tiers.length, 3);
    assert.deepEqual([c.lastDayWeight, c.setNextModel, c.premium, c.installed], [1.5, false, null, '2025-01-01']);
  }));
  test('an older primary/fallback config becomes a ladder', withHome(s => {
    s.writeConfig({ primary: { model: 'opus', label: 'Opus 4', effort: 'high' }, fallback: { model: 'sonnet', label: 'Sonnet 4', effort: 'low' }, lastDayWeight: 1.5, installed: 'x' });
    assert.match(s.config([]).out, /^tier 1 {2}Opus 5.5 high/m);
    // shown as a ladder; written as one by the first command that changes a setting
    assert.equal(cfgOf(s).tiers, undefined);
    s.config(['weight', '2']);
    const c = cfgOf(s);
    assert.deepEqual(c.tiers.map(t => t.label + ' ' + t.effort), ['Opus 5.5 high', 'Sonnet 5.5 low']);
    assert.equal(c.primary, undefined);
  }));
  test('where names the data folder; version is no command: show and the doctor\'s first line have it (0.9.81)', withHome(s => {
    const v = JSON.parse(fs.readFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), 'utf8')).version;
    assert.equal(s.config(['where']).out.trim(), s.data);
    const r = s.config(['version']);
    assert.equal(r.code, 1);
    assert.match(r.out, /^commands: /);
    assert.doesNotMatch(r.out, /version/);
    assert.ok(s.config([]).out.includes('plugin ' + v + ')'));
    assert.ok(s.run('doctor.mjs').lines[0].includes('running ' + v), s.run('doctor.mjs').lines[0]);
  }));
});

describe('init', () => {
  test('creates the folder, the config and BRIEF.local.md; then says exists', withHome(s => {
    const r = s.config(['init']);
    // the start hook runs it and drops its answer (hook.test.mjs): no help with it
    assert.match(r.out, /^created: pacing is set up in .*\.$/m);
    assert.doesNotMatch(r.out, /short help/);
    assert.match(r.out, /^BRIEF.local.md created in .*: your own rules for subagents go there\.$/m);
    assert.ok(s.exists('config.json') && s.exists('BRIEF.local.md'));
    const again = s.config(['init']);
    assert.equal(again.out.trim(), 'exists');
  }));
  test('takes over the standalone skill\'s files, leaving the originals', withHome(s => {
    const legacy = path.join(s.home, '.claude', 'skills', 'pacing');
    fs.mkdirSync(legacy, { recursive: true });
    fs.writeFileSync(path.join(legacy, 'config.json'), JSON.stringify({ tiers: [{ model: 'opus', effort: 'max' }, { model: 'sonnet', effort: 'low' }], lastDayWeight: 2, installed: '2025-06-01' }));
    fs.writeFileSync(path.join(legacy, 'log.jsonl'), '{"t":"2026-01-01T00:00:00Z","all":1}\n');
    const r = s.config(['init']);
    assert.match(r.out, /^migrated config.json, log.jsonl from .*: the earlier standalone skill's files were taken over \(the originals are still there\)\.$/m);
    assert.equal(cfgOf(s).lastDayWeight, 2);
    assert.ok(s.exists('log.jsonl'));
    assert.ok(fs.existsSync(path.join(legacy, 'config.json')));
  }));
  test('takes over only what the data folder lacks: readings the plugin logged before its first run stay', withHome(s => {
    const legacy = path.join(s.home, '.claude', 'skills', 'pacing');
    fs.mkdirSync(legacy, { recursive: true });
    fs.writeFileSync(path.join(legacy, 'config.json'), JSON.stringify({ tiers: [{ model: 'opus', effort: 'max' }, { model: 'sonnet', effort: 'low' }], lastDayWeight: 2, installed: '2025-06-01' }));
    fs.writeFileSync(path.join(legacy, 'log.jsonl'), '{"t":"2026-01-01T00:00:00Z","all":1}\n');
    fs.writeFileSync(path.join(legacy, 'state.json'), '{"t":"2026-01-01T00:00:00Z","all":1}\n');
    fs.writeFileSync(path.join(legacy, 'BRIEF.local.md'), 'the old rules\n');
    // the plugin took readings with no config.json yet
    const log = '{"t":"2026-11-13T12:00:00Z","all":10}\n{"t":"2026-11-13T13:00:00Z","all":11}\n', state = '{"t":"2026-11-13T13:00:00Z","all":11}\n';
    s.write('log.jsonl', log);
    s.write('state.json', state);
    const r = s.config(['init']);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /^migrated config\.json, BRIEF\.local\.md from .*: the earlier standalone skill's files were taken over \(the originals are still there\)\.$/m);
    assert.deepEqual([s.read('log.jsonl'), s.read('state.json'), s.read('BRIEF.local.md')], [log, state, 'the old rules\n']);
    assert.equal(cfgOf(s).lastDayWeight, 2);
    assert.doesNotMatch(r.out, /BRIEF\.local\.md created/);
  }));
  test('with every file there already but the config, nothing is taken over and nothing is said of it', withHome(s => {
    const legacy = path.join(s.home, '.claude', 'skills', 'pacing');
    fs.mkdirSync(legacy, { recursive: true });
    fs.writeFileSync(path.join(legacy, 'log.jsonl'), 'old\n');
    s.write('log.jsonl', 'new\n');
    const r = s.config(['init']);
    assert.doesNotMatch(r.out, /migrated/);
    assert.match(r.out, /^created: pacing is set up in /m);
    assert.equal(s.read('log.jsonl'), 'new\n');
  }));
});

describe('a config.json that needs a repair', () => {
  // as an older installed copy reads a file a newer one wrote: a tier on a
  // model it does not know
  const NEWER = { tiers: [{ model: 'mythos', label: 'Mythos 1', effort: 'high' }, { model: 'opus', label: 'Opus 5.5', effort: 'medium' }, { model: 'sonnet', label: 'Sonnet 5.5', effort: 'low' }],
    lastDayWeight: 1.5, installed: '2026-01-01' };
  test('commands that read or record leave the file as it is, and say what they found', withHome(s => {
    const text = JSON.stringify(NEWER, null, 2) + '\n';
    s.write('config.json', text);
    const note = /^config\.json: 1 tier without a known model and effort: dropped$/m;
    for (const cmd of [['show'], [], ['json'], ['init'], ['agent', 'reader', 'a1', 'haiku', 'medium', '40000'], ['note', 'reader', 'a fact'], ['notes'], ['agents'], ['handover'],
      ['apply', 'agent', 'reader', 'a2', 'haiku', 'medium', '1k', '+', 'note', 'reader', 'another fact']]) {
      const r = s.config(cmd);
      assert.equal(r.code, 0, cmd.join(' ') + ': ' + r.out + r.err);
      assert.equal(s.read('config.json'), text, cmd.join(' '));
    }
    // shown from the tiers that stand, with the note each time
    const shown = s.config(['show']).out;
    assert.match(shown, /^tier 1 {2}Opus 5\.5 medium/m);
    assert.match(shown, note);
    assert.match(s.config(['show']).out, note);
    // with only one known tier left, the defaults are shown and the file still keeps the user's
    const one = JSON.stringify({ ...NEWER, tiers: NEWER.tiers.slice(0, 2) }, null, 2) + '\n';
    s.write('config.json', one);
    assert.match(s.config(['agent', 'reader', 'a3', 'haiku', 'medium', '1k']).out, /fewer than two tiers: the default ladder is used/);
    assert.equal(s.read('config.json'), one);
  }));
  test('a command that changes a setting writes the repair with its change; then nothing is left to say', withHome(s => {
    s.writeConfig({ ...NEWER, lastDayWeight: 0 });
    const r = s.config(['next', 'off']);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^config\.json: 1 tier without a known model and effort: dropped; the last-day weight is not a number from 1 to 3: the default is used$/m);
    const c = cfgOf(s);
    assert.deepEqual([c.tiers.map(t => t.model), c.lastDayWeight, c.setNextModel], [['opus', 'sonnet'], 1.5, false]);
    assert.doesNotMatch(s.config(['show']).out, /^config\.json:/m);
  }));
});

describe('apply and the flags of its commands', () => {
  const slug = p => p.split(/[^A-Za-z0-9._ -]+/).filter(Boolean).join('-');
  const facts = (s, role, project = s.project) => fs.readFileSync(s.file('notes', slug(project), role + '.md'), 'utf8').split(/\r?\n/).filter(l => l.startsWith('- ')).map(l => l.replace(/^- | \(\d{4}-\d{2}-\d{2}\)$/g, ''));
  const runs = (s, project) => { const f = s.file('agents', slug(project) + '.jsonl'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l).id) : []; };
  const other = s => { const o = path.join(s.home, 'other'); fs.mkdirSync(path.join(o, '.git'), { recursive: true }); return o; };
  test('a note\'s --replace puts the fact in the stale line\'s place, and stays with its own note', withHome(s => {
    s.config(['note', 'reader', 'Build with make all.']);
    s.config(['note', 'reader', 'Lint with eslint.']);
    const r = s.config(['apply', 'note', 'reader', '--replace', 'make all', 'Build with npm run build.', '+', 'note', 'reader', 'Tests live in tests/.', '+', 'agent', 'reader', 'a1', 'haiku', 'medium', '14000']);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /^replaced in .*reader\.md \(2 lines\)\nnoted in .*reader\.md \(3 lines\)\nrecorded: reader a1, task 1, 14k tokens$/m);
    assert.deepEqual(facts(s, 'reader'), ['Build with npm run build.', 'Lint with eslint.', 'Tests live in tests/.']);
    // a refusal of the replace stops the run, as any refused command does
    const bad = s.config(['apply', 'note', 'reader', '--replace', 'gradle', 'z', '+', 'note', 'reader', 'never added']);
    assert.equal(bad.code, 1);
    assert.match(bad.out, /no line holds "gradle"/);
    assert.equal(facts(s, 'reader').length, 3);
  }));
  test('--project reaches the command it is given with, and every command of the run that names none', withHome(s => {
    const o = other(s);
    const r = s.config(['apply', 'agent', 'reader', 'a1', 'haiku', 'medium', '14000', '--project', o]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.deepEqual([runs(s, o), runs(s, s.project)], [['a1'], []]);
    // one --project for the run, on its last command
    const all = s.config(['apply', 'agent', 'verifier', 'b2', 'haiku', 'medium', '9000', '+', 'note', 'verifier', 'a fact there', '+', 'weight', '2', '+', 'agent', 'reader', 'a3', 'haiku', 'medium', '1k', '--project', o]);
    assert.equal(all.code, 0, all.out + all.err);
    assert.deepEqual([runs(s, o), runs(s, s.project)], [['a1', 'b2', 'a3'], []]);
    assert.deepEqual(facts(s, 'verifier', o), ['a fact there']);
    assert.equal(cfgOf(s).lastDayWeight, 2);
    assert.equal(all.out.match(/^tier 1 /gm).length, 1);
    // before `apply`, and a command that names its own
    const mixed = s.config(['--project', o, 'apply', 'agent', 'reader', 'a4', 'haiku', 'medium', '1k', '+', 'agent', 'reader', 'h1', 'haiku', 'medium', '1k', '--project', s.project], { cwd: s.home });
    assert.equal(mixed.code, 0, mixed.out + mixed.err);
    assert.deepEqual([runs(s, o), runs(s, s.project)], [['a1', 'b2', 'a3', 'a4'], ['h1']]);
    // only the flags: no command
    const none = s.config(['apply', '--project', o]);
    assert.equal(none.code, 1);
    assert.match(none.out, /^apply takes .*; not --project /);
  }));
});

describe('notes', () => {
  test('notes lists the four roles for the project', withHome(s => {
    const out = s.config(['notes']).out;
    assert.match(out, new RegExp('^notes for ' + s.project.replace(/[\\.]/g, '\\$&') + ': ', 'm'));
    for (const r of ['reader', 'implementer', 'verifier', 'researcher']) assert.match(out, new RegExp('^  ' + r + ' +none yet', 'm'));
  }));
  test('note adds a dated line, once', withHome(s => {
    const r = s.config(['note', 'reader', 'Tests live in tests/.']);
    assert.match(r.out, /^noted in .*reader.md \(1 lines\)$/m);
    assert.match(s.config(['note', 'reader', 'Tests', 'live in', 'tests/.']).out, /^already noted$/m);
    const f = r.out.match(/^noted in (.*) \(/m)[1];
    const text = fs.readFileSync(f, 'utf8');
    assert.match(text, /^# reader notes for /);
    assert.match(text, /^- Tests live in tests\/\. \(\d{4}-\d{2}-\d{2}\)$/m);
    assert.match(s.config(['notes']).out, /^ {2}reader +1 lines/m);
  }));
  test('the project is found from a subfolder, or named with --project', withHome(s => {
    const sub = path.join(s.project, 'src', 'deep');
    fs.mkdirSync(sub, { recursive: true });
    const a = s.config(['note', 'verifier', 'fact one'], { cwd: sub }).out;
    const b = s.config(['note', 'verifier', 'fact two', '--project', sub], { cwd: s.home }).out;
    assert.equal(a.match(/in (.*) \(/)[1], b.match(/in (.*) \(/)[1]);
    assert.match(b, /\(2 lines\)/);
  }));
  test('a role that is not one of the four, an empty fact, a long fact', withHome(s => {
    assert.match(s.config(['note', 'writer', 'x']).out, /role must be one of reader, implementer, verifier, researcher/);
    assert.match(s.config(['note', 'reader']).out, /^usage: note <role>/m);
    const r = s.config(['note', 'reader', 'x'.repeat(301)]);
    assert.equal(r.code, 1);
    assert.match(r.out, /at most 300 characters \(this one has 301\)/);
  }));
  test('--replace puts the fact in the place of the one stale line', withHome(s => {
    s.config(['note', 'implementer', 'Build with make all.']);
    s.config(['note', 'implementer', 'Lint with eslint.']);
    const r = s.config(['note', 'implementer', '--replace', 'MAKE ALL', 'Build with npm run build.']);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^replaced in .*implementer.md \(2 lines\)$/m);
    const text = fs.readFileSync(r.out.match(/^replaced in (.*) \(/m)[1], 'utf8');
    assert.doesNotMatch(text, /make all/);
    // the new fact keeps the old line's place, before the lint line
    assert.ok(text.indexOf('npm run build') < text.indexOf('eslint'));
    assert.ok(text.endsWith('\n'));
  }));
  test('--replace refuses when no line or several lines match', withHome(s => {
    assert.match(s.config(['note', 'reader', '--replace', 'x', 'y']).out, /no notes yet in .*: nothing to replace/);
    s.config(['note', 'reader', 'Build A with make.']);
    s.config(['note', 'reader', 'Build B with make.']);
    assert.match(s.config(['note', 'reader', '--replace', 'with make', 'z']).out, /2 lines hold "with make": give more/);
    assert.match(s.config(['note', 'reader', '--replace', 'gradle', 'z']).out, /no line holds "gradle"/);
    assert.match(s.config(['note', 'reader', '--replace', '', 'z']).out, /^usage: note <role> --replace/m);
  }));
  test('the headings of a notes file are never taken for a line to replace', withHome(s => {
    s.config(['note', 'reader', 'one fact']);
    // "reader notes for" is in the file's title line, not in a fact
    assert.match(s.config(['note', 'reader', '--replace', 'reader notes for', 'z']).out, /no line holds/);
  }));
});

describe('handover', () => {
  test('new names a dated file in the project\'s folder and the headings', withHome(s => {
    const r = s.config(['handover', 'new']);
    const f = r.out.match(/^write the handover to: (.*)$/m)[1];
    assert.equal(path.dirname(f), path.join(s.data, 'handover', s.project.split(/[^A-Za-z0-9._ -]+/).filter(Boolean).join('-')));
    assert.match(path.basename(f), /^\d{4}-\d{2}-\d{2}-\d{4}\.md$/);
    assert.match(r.out, /^headings: Goal \| State: done, verified, not verified \| Decisions and why \| Open items, in order \| Files and commands \| Ruled out and traps$/m);
    // the file is not written by the script; a second one in the same minute gets -2
    fs.writeFileSync(f, '# h\n');
    assert.match(s.config(['handover', 'new']).out, /-2\.md$/m);
  }));
  test('the list, then done files it away into done/', withHome(s => {
    assert.match(s.config(['handover']).out, /^no handover is waiting for /);
    const f = s.config(['handover', 'new']).out.match(/to: (.*)$/m)[1];
    fs.writeFileSync(f, '# h\n');
    assert.match(s.config(['handover']).out, /^waiting for .*:\n {2}.*\.md {2}\(under an hour ago\)$/m);
    const done = s.config(['handover', 'done']);
    assert.match(done.out, /^picked up: .*\.md \(kept in .*done\)$/m);
    assert.ok(!fs.existsSync(f));
    assert.ok(fs.existsSync(path.join(path.dirname(f), 'done', path.basename(f))));
    assert.match(s.config(['handover', 'done']).out, /^no handover is waiting for /);
  }));
  test('done with a name files away only that one', withHome(s => {
    const dir = path.dirname(s.config(['handover', 'new']).out.match(/to: (.*)$/m)[1]);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '2026-01-01-0900.md'), 'a');
    fs.writeFileSync(path.join(dir, '2026-01-02-0900.md'), 'b');
    assert.match(s.config(['handover', 'done', '2026-01-01-0900.md']).out, /^picked up: 2026-01-01-0900.md/m);
    assert.match(s.config(['handover', 'done', 'nope.md']).out, /^no waiting handover named nope.md$/m);
    assert.match(s.config(['handover', 'done', path.join(dir, '2026-01-02-0900.md')]).out, /^picked up: 2026-01-02-0900.md/m);
  }));
  test('an unknown sub-command is refused', withHome(s => {
    const r = s.config(['handover', 'old']);
    assert.equal(r.code, 1);
    assert.match(r.out, /^usage: handover/);
  }));
});

describe('kept agents', () => {
  // what a task spent: the hooks module records every task with it, and a
  // record with it is a run of its own however soon after the last
  const SPENT = ['--spent', '10,20,3000,400'];
  const logOf = s => s.file('agents', s.project.split(/[^A-Za-z0-9._ -]+/).filter(Boolean).join('-') + '.jsonl');
  const rowsOf = s => fs.readFileSync(logOf(s), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  test('agent records a task; the first record of an id is fresh, later ones resumed', withHome(s => {
    assert.match(s.config(['agent', 'reader', 'a1', 'haiku', 'medium', '40000', ...SPENT]).out, /^recorded: reader a1, task 1, 40k tokens$/m);
    assert.match(s.config(['agent', 'reader', 'a1', 'haiku', 'medium', '52.5k', ...SPENT]).out, /^recorded: reader a1, task 2, 53k tokens$/m);
    assert.match(s.config(['agent', 'reader', 'a2', 'haiku', 'medium', '1k']).out, /^recorded: reader a2, task 1, 1k tokens$/m);
    const runs = rowsOf(s);
    assert.deepEqual(runs.map(r => [r.role, r.id, r.model, r.effort, r.tokens, r.resumed]),
      [['reader', 'a1', 'haiku', 'medium', 40000, false], ['reader', 'a1', 'haiku', 'medium', 52500, true], ['reader', 'a2', 'haiku', 'medium', 1000, false]]);
    assert.ok(!('spent' in runs[2]), 'a record without --spent carries none');
  }));
  test('one run, one record: a copy by hand is not written, and a copy in the file is not counted (0.9.81)', withHome(s => {
    const SAID = id => 'already recorded: ' + id + ' (a record of it is under 10 min old); nothing written';
    // the hooks module's record, then the same task again by hand
    s.config(['agent', 'implementer', 'i1', 'opus', 'high', '100k', ...SPENT]);
    const copy = s.config(['agent', 'implementer', 'i1', 'opus', 'high', '100k']);
    assert.equal(copy.code, 0);
    assert.equal(copy.out.trim(), SAID('implementer i1'));
    assert.equal(rowsOf(s).length, 1);
    // in an apply run too: the answer goes out, and nothing is written
    assert.equal(s.config(['apply', 'agent', 'implementer', 'i1', 'opus', 'high', '100k']).out.trim(), SAID('implementer i1'));
    assert.equal(rowsOf(s).length, 1);
    // by hand first, the module's row after it: written, and it is the first task, a fresh one
    s.config(['agent', 'reader', 'r1', 'haiku', 'medium', '40k']);
    assert.match(s.config(['agent', 'reader', 'r1', 'haiku', 'medium', '40k', ...SPENT]).out, /^recorded: reader r1, task 1, 40k tokens$/m);
    assert.equal(rowsOf(s).at(-1).resumed, false);
    // a kept agent's next task, seconds later, is a run of its own
    assert.match(s.config(['agent', 'reader', 'r1', 'haiku', 'medium', '45k', ...SPENT]).out, /^recorded: reader r1, task 2, 45k tokens$/m);
    assert.equal(rowsOf(s).at(-1).resumed, true);
    // A file from before: the module's row, its copy 20 s later, and a task
    // recorded by hand an hour on (no row of the module near it: a run).
    const at = ms => new Date(Date.now() - ms).toISOString(), H = 3600000;
    const old = [
      { t: at(3 * H), role: 'verifier', id: 'v1', model: 'haiku', effort: 'medium', tokens: 20000, resumed: false, spent: { in: 1, out: 2, read: 3, write: 4 } },
      { t: at(3 * H - 20000), role: 'verifier', id: 'v1', model: 'haiku', effort: 'medium', tokens: 20000, resumed: true },
      { t: at(2 * H), role: 'verifier', id: 'v1', model: 'haiku', effort: 'medium', tokens: 30000, resumed: true },
    ];
    fs.appendFileSync(logOf(s), old.map(r => JSON.stringify(r)).join('\n') + '\n');
    const list = s.config(['agents']).out;
    assert.match(list, /^ {2}verifier {4}v1 {2}Haiku 5\.5 medium, 2 tasks, 30k tokens last, 2 h ago/m);
    assert.match(list, /^ {2}verifier +Haiku 5\.5 medium +2 +1 +1 +50k +20k +30k$/m);
    // the next record counts the runs, not the rows: the third task, and by
    // hand it is written, its last record being two hours old
    assert.match(s.config(['agent', 'verifier', 'v1', 'haiku', 'medium', '31k']).out, /^recorded: verifier v1, task 3, 31k tokens/m);
    assert.equal(rowsOf(s).length, 8);
  }));
  test('a copy here of a row the hooks module wrote to another project\'s file is not counted (0.9.82)', withHome(s => {
    const at = ms => new Date(Date.now() - ms).toISOString(), H = 3600000, spent = { in: 1, out: 2, read: 3, write: 4 };
    const row = more => JSON.stringify({ role: 'implementer', id: 'x1', model: 'opus', effort: 'high', tokens: 100000, resumed: false, ...more }) + '\n';
    // the module\'s row of x1 in another project\'s file; here its copy by hand 20 s later, and a later task of the same agent
    s.write('agents/another-project.jsonl', row({ t: at(3 * H), spent }));
    fs.mkdirSync(path.dirname(logOf(s)), { recursive: true });
    fs.writeFileSync(logOf(s), row({ t: at(3 * H - 20000), resumed: true }) + row({ t: at(2 * H), tokens: 120000, resumed: true, spent }));
    const list = s.config(['agents']).out;
    assert.match(list, /^ {2}implementer x1 {2}Opus 5\.5 high, 1 task, 120k tokens last, 2 h ago/m);
    assert.match(list, /^ {2}implementer +Opus 5\.5 high +1 +0 +1 +120k +- +120k$/m);
    // the next record counts the runs here: the second task
    assert.match(s.config(['agent', 'implementer', 'x1', 'opus', 'high', '125k', ...SPENT]).out, /^recorded: implementer x1, task 2, 125k tokens$/m);
    // a record by hand right after the module\'s row in the other file is the same task again: not written here
    fs.appendFileSync(s.file('agents', 'another-project.jsonl'), row({ t: at(5000), role: 'reader', id: 'y1', model: 'haiku', effort: 'medium', tokens: 40000, spent }));
    const copy = s.config(['agent', 'reader', 'y1', 'haiku', 'medium', '40k']);
    assert.deepEqual([copy.code, copy.out.trim()], [0, 'already recorded: reader y1 (a record of it is under 10 min old); nothing written']);
    assert.equal(rowsOf(s).length, 3);
    assert.match(s.config(['agents']).out, /^ {2}reader {6}none$/m);
    // a row by hand there counts as a row here does; with --spent it is a run of its own, the first here
    fs.appendFileSync(s.file('agents', 'another-project.jsonl'), row({ t: at(5000), role: 'verifier', id: 'z1', model: 'haiku', effort: 'medium', tokens: 20000 }));
    assert.match(s.config(['agent', 'verifier', 'z1', 'haiku', 'medium', '20k']).out, /^already recorded: verifier z1 /);
    assert.match(s.config(['agent', 'reader', 'y1', 'haiku', 'medium', '41k', ...SPENT]).out, /^recorded: reader y1, task 1, 41k tokens$/m);
    // an agent whose rows elsewhere are older than that is recorded by hand as before
    fs.appendFileSync(s.file('agents', 'another-project.jsonl'), row({ t: at(H), role: 'researcher', id: 'q1', model: 'opus', effort: 'high', tokens: 20000, spent }));
    assert.match(s.config(['agent', 'researcher', 'q1', 'opus', 'high', '21k']).out, /^recorded: researcher q1, task 1, 21k tokens/m);
    assert.equal(rowsOf(s).length, 5);
  }));
  test('agent --spent keeps what the task spent; a bad split is left out', withHome(s => {
    assert.match(s.config(['agent', 'reader', 'a1', 'haiku', 'medium', '40000', '--spent', '1200,800,350000,9000']).out, /^recorded: reader a1, task 1, 40k tokens$/m);
    assert.match(s.config(['agent', 'reader', 'a1', 'haiku', 'medium', '--spent', '0,0,0,0', '41000']).out, /^recorded: reader a1, task 2, 41k tokens$/m);
    // a bad split is none: for an agent of its own the record is kept without it
    ['1,2,3', '1,2,3,-4', '1,2,x,4', '1.5,2,3,4'].forEach((bad, i) => assert.match(s.config(['agent', 'reader', 'b' + i, 'haiku', 'medium', '42000', '--spent', bad]).out, /^recorded: reader b\d, task 1, 42k tokens$/m));
    // and beside a record of the same agent it is the copy by hand: not written
    assert.match(s.config(['agent', 'reader', 'a1', 'haiku', 'medium', '42000', '--spent', '1,2,3']).out, /^already recorded: reader a1 /);
    const runs = rowsOf(s);
    assert.deepEqual(runs.map(r => r.spent), [{ in: 1200, out: 800, read: 350000, write: 9000 }, { in: 0, out: 0, read: 0, write: 0 }, undefined, undefined, undefined, undefined]);
    assert.ok(runs.every(r => r.tokens >= 40000));
  }));
  test('the fifth task or 150k tokens says the next task goes to a fresh agent', withHome(s => {
    for (let i = 1; i <= 4; i++) assert.doesNotMatch(s.config(['agent', 'reader', 'r1', 'sonnet', 'medium', '10k', ...SPENT]).out, /fresh/);
    assert.match(s.config(['agent', 'reader', 'r1', 'sonnet', 'medium', '10k', ...SPENT]).out, /task 5, .*the next reader task goes to a fresh agent \(5 tasks or 150k tokens reached\)$/m);
    assert.match(s.config(['agent', 'implementer', 'i1', 'opus', 'high', '150000']).out, /task 1, 150k tokens; the next implementer task goes to a fresh agent \(5 tasks or 150k tokens reached\)$/m);
  }));
  test('the verifier and the researcher start fresh by default, unless the task builds on the last (0.9.77)', withHome(s => {
    const WHY = role => new RegExp('; the next ' + role + ' task goes to a fresh agent \\(a ' + role + ' starts fresh by default; keep this one only for a task that builds on its last\\)$', 'm');
    assert.match(s.config(['agent', 'verifier', 'v1', 'haiku', 'medium', '24k']).out, WHY('verifier'));
    assert.match(s.config(['agent', 'researcher', 'w1', 'sonnet', 'medium', '30k']).out, WHY('researcher'));
    // the reader and the implementer are kept
    assert.doesNotMatch(s.config(['agent', 'reader', 'r1', 'haiku', 'medium', '24k']).out, /fresh/);
    assert.doesNotMatch(s.config(['agent', 'implementer', 'i1', 'opus', 'medium', '90k']).out, /fresh/);
    // one sentence the hooks module can hand on whole: no bracket inside the brackets
    const said = s.config(['agent', 'verifier', 'v2', 'haiku', 'medium', '24k']).out.match(/the next \w+ task goes to a fresh agent(?: \([^)\n]*\))?/)[0];
    assert.ok(said.endsWith('builds on its last)'), said);
    assert.match(s.config(['agents']).out, /^ {2}verifier +v2 {2}Haiku 5\.5 medium, 1 task, 24k tokens last, .* ago; next task: a fresh one, unless it builds on the last$/m);
  }));
  test('"fresh is cheaper" for a role whose recorded averages show it: one fresh run, three resumed, a tenth dearer (0.9.77)', withHome(s => {
    const rec = (id, tokens, model = 'opus') => s.config(['agent', 'implementer', id, model, 'high', tokens, ...SPENT]).out;
    // a fresh run at 100k, then resumed ones at 120k: said from the third resumed one
    assert.doesNotMatch(rec('i1', '100k'), /fresh/);
    assert.doesNotMatch(rec('i1', '120k'), /fresh/);
    assert.doesNotMatch(rec('i1', '120k'), /fresh/);
    assert.match(rec('i1', '120k'), /task 4, 120k tokens; the next implementer task goes to a fresh agent \(fresh is cheaper for this role, 100k tokens a run against 120k resumed; keep this one only for a task that builds on its last\)$/m);
    // another model of the role has its own averages
    assert.doesNotMatch(rec('i2', '100k', 'sonnet'), /fresh/);
    const list = s.config(['agents']).out;
    assert.match(list, /^ {2}implementer +i2 {2}Sonnet 5\.5 high, 1 task, 100k tokens last, .* ago$/m);
    assert.match(list, /^ {2}fresh is cheaper: implementer on Opus 5\.5 high, 100k tokens a run against 120k resumed; keep one only for a task that builds on its last$/m);
    assert.doesNotMatch(list, /fresh is cheaper: implementer on Sonnet/);
    // resumed runs under a tenth dearer: nothing said
    const t = sandbox();
    try {
      for (const tok of ['100k', '105k', '105k', '105k']) assert.doesNotMatch(t.config(['agent', 'reader', 'r1', 'haiku', 'medium', tok, ...SPENT]).out, /fresh/);
      assert.doesNotMatch(t.config(['agents']).out, /fresh is cheaper/);
    } finally { t.cleanup(); }
  }));
  test('agents lists the latest of each role and the totals by role and model', withHome(s => {
    assert.match(s.config(['agents']).out, /^no role agent recorded for /);
    s.config(['agent', 'reader', 'a1', 'haiku', 'medium', '40k', ...SPENT]);
    s.config(['agent', 'reader', 'a1', 'haiku', 'medium', '60k', ...SPENT]);
    s.config(['agent', 'reader', 'a2', 'haiku', 'medium', '30k']);
    s.config(['agent', 'implementer', 'i1', 'opus', 'medium', '90k']);
    const out = s.config(['agents']).out;
    assert.match(out, /^kept agents for .* \(the latest of each role, last 24 h\):$/m);
    assert.match(out, /^ {2}reader {6}a2 {2}Haiku 5.5 medium, 1 task, 30k tokens last, 0 min ago$/m);
    assert.match(out, /^ {2}implementer i1 {2}Opus 5.5 medium, 1 task, 90k tokens last/m);
    assert.match(out, /^ {2}verifier {4}none$/m);
    assert.match(out, /^ {2}role +model +runs +fresh +resumed +tokens +avg fresh +avg resumed$/m);
    assert.match(out, /^ {2}reader +Haiku 5.5 medium +3 +2 +1 +130k +35k +60k$/m);
    assert.match(out, /^ {2}implementer +Opus 5.5 medium +1 +1 +0 +90k +90k +-$/m);
  }));
  test('bad input is refused', withHome(s => {
    assert.match(s.config(['agent', 'boss', 'x', 'opus', 'high', '1']).out, /role must be one of/);
    assert.match(s.config(['agent', 'reader', 'x', 'opus', 'high']).out, /^usage: agent /);
    assert.match(s.config(['agent', 'reader', 'x', 'gpt', 'high', '1']).out, /model must be one of/);
    assert.match(s.config(['agent', 'reader', 'x', 'opus', 'high', 'lots']).out, /tokens must be a number/);
  }));
  test('each project has its own record', withHome(s => {
    s.config(['agent', 'reader', 'a1', 'haiku', 'medium', '1k']);
    const other = path.join(s.home, 'other');
    fs.mkdirSync(path.join(other, '.git'), { recursive: true });
    assert.match(s.config(['agents', '--project', other]).out, /^no role agent recorded for /);
  }));
});

describe('the reader setting', () => {
  test('Haiku 5.5 medium by default; a model and effort, or ladder', withHome(s => {
    assert.match(s.config([]).out, /^reader agent: Haiku 5.5 medium \(bulky reading\)$/m);
    s.config(['reader', 'sonnet', 'low']);
    assert.deepEqual(cfgOf(s).reader, { model: 'sonnet', effort: 'low' });
    assert.match(s.config(['reader', 'ladder']).out, /^reader agent: the lowest tier/m);
    assert.equal(cfgOf(s).reader, 'ladder');
    assert.match(s.config(['reader', 'gpt', 'low']).out, /model must be one of/);
    s.config(['reset']);
    assert.deepEqual(cfgOf(s).reader, { model: 'haiku', effort: 'medium' });
  }));
});

test('verifier: a model of its own for plain runs, or the ladder', () => {
  const s = sandbox();
  try {
    assert.match(s.config(['show']).out, /^verifier agent: Haiku 5\.5 medium \(plain test runs; checks to judge: the lowest tier\)$/m);
    assert.match(s.config(['verifier', 'sonnet', 'low']).out, /^verifier agent: Sonnet 5\.5 low/m);
    assert.deepEqual(JSON.parse(s.read('config.json')).verifier, { model: 'sonnet', effort: 'low' });
    assert.match(s.config(['verifier', 'ladder']).out, /^verifier agent: the lowest tier/m);
    assert.equal(s.config(['verifier', 'gpt', 'low']).code, 1);
    assert.match(s.config(['reset']).out, /^verifier agent: Haiku 5\.5 medium/m);
  } finally { s.cleanup(); }
});

describe('the offer to switch', () => {
  test('on by default, off and on again, kept by reset, a bad value refused', () => {
    const s = sandbox();
    try {
      s.config(['init']);
      assert.match(s.config([]).out, /^offers to switch this session to the recommended model or effort: on$/m);
      s.config(['switch', 'off']);
      assert.equal(JSON.parse(s.read('config.json')).switchAsk, false);
      s.config(['reset']);
      assert.equal(JSON.parse(s.read('config.json')).switchAsk, false);
      s.config(['apply', 'switch', 'on']);
      assert.equal(JSON.parse(s.read('config.json')).switchAsk, true);
      const r = s.config(['switch', 'maybe']);
      assert.equal(r.code, 1);
      assert.match(r.out, /switch on \| switch off/);
    } finally { s.cleanup(); }
  });
});

describe('the panel of the running agents, removed', () => {
  test('an old config.json with agentsPanel loads without a word; panel is no command, and the guide no longer names it', withHome(s => {
    s.config(['init']);
    assert.equal(cfgOf(s).agentsPanel, undefined);
    for (const old of ['off', 'auto', true]) {
      s.writeConfig({ ...cfgOf(s), agentsPanel: old });
      const out = s.config([]).out;
      assert.doesNotMatch(out, /panel|config\.json: /i, String(old));
    }
    const r = s.config(['panel', 'off']);
    assert.equal(r.code, 1);
    assert.doesNotMatch(r.out, /panel auto/);
    const guide = fs.readFileSync(path.join(plugin, 'skills', 'pacing', 'GUIDE.md'), 'utf8');
    assert.ok(!guide.includes('/pacing-agents'));
    assert.ok(!guide.includes('/pacing panel'));
  }));
});

describe('the new-version row: always on, the reload setting removed (0.9.81)', () => {
  test('reload is no command or setting; an older config.json with autoReload loads without a word', () => {
    const s = sandbox();
    try {
      s.config(['init']);
      assert.equal(JSON.parse(s.read('config.json')).autoReload, undefined);
      assert.doesNotMatch(s.config([]).out, /New-version row|reload/i);
      for (const args of [['reload', 'off'], ['apply', 'reload', 'on']]) {
        const r = s.config(args);
        assert.equal(r.code, 1, args.join(' '));
        assert.doesNotMatch(r.out, /reload on/);
      }
      // what an older version wrote, or a hand edit: ignored, never a note
      for (const old of [false, true, 'sometimes']) {
        s.writeConfig({ ...JSON.parse(s.read('config.json')), autoReload: old });
        assert.doesNotMatch(s.config([]).out, /reload|config\.json: /i, String(old));
        assert.doesNotMatch(s.run('doctor.mjs').out, /unknown setting|reload o/, String(old));
      }
    } finally { s.cleanup(); }
  });
  test('the guide says what it does, in the module\'s own words', () => {
    const guide = fs.readFileSync(path.join(plugin, 'skills', 'pacing', 'GUIDE.md'), 'utf8').replace(/\s+/g, ' ');
    // a toast leads with the icon of its kind where "Pacing: " stood
    assert.ok(guide.includes('`📦 Pacing 0.9.16 is installed: type /reload-plugins to load it, or open a new session.`'));
    assert.ok(!guide.includes('/pacing reload'));
    // no Reload button any more, nothing the plugin runs or fills
    assert.ok(!guide.includes('**Reload**'));
    assert.ok(!guide.includes('🔄'));
  });
});

// --project without a folder fell back to the folder the command ran in: a
// note or an agent record then went to the wrong project without a word
describe('--project without a folder', () => {
  const LINE = '--project needs a folder: --project "<project folder>"';
  test('refused in one line, exit code 1, and nothing is written', withHome(s => {
    for (const args of [['note', 'reader', 'a fact', '--project'], ['notes', '--project'], ['agents', '--project', ''], ['note', 'reader', '--project', '--replace', 'x', 'y'],
      ['agent', 'reader', 'a1', 'haiku', 'medium', '9000', '--project'], ['start', 'reader', '--project'], ['handover', 'new', '--project']]) {
      const r = s.config(args);
      assert.equal(r.code, 1, args.join(' '));
      assert.equal(r.out.trim(), LINE, args.join(' '));
      assert.equal(r.err, '');
    }
    assert.ok(!s.exists('notes') && !s.exists('agents') && !s.exists('handover'));
  }));
  test('in an apply run: the run stops at that command', withHome(s => {
    const r = s.config(['apply', 'weight', '2', '+', 'note', 'reader', 'a fact', '--project', '+', 'weight', '3']);
    assert.equal(r.code, 1);
    assert.deepEqual(r.out.trim().split(/\r?\n/), ['note reader a fact --project: ' + LINE, 'stopped there: the commands before it were applied, the ones after it were not']);
    assert.equal(cfgOf(s).lastDayWeight, 2);
    assert.ok(!s.exists('notes'));
  }));
});
