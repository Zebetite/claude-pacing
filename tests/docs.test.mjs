// The words match the scripts: every command a user can give is in SKILL.md's
// arguments and GUIDE.md's command table, and every file SKILL.md sends the
// session to exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { plugin, scripts } from './helpers.mjs';

const skillDir = path.join(plugin, 'skills', 'pacing');
const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
// the routing rules, loaded only when work is delegated
const routeDir = path.join(plugin, 'skills', 'route');
const route = fs.readFileSync(path.join(routeDir, 'SKILL.md'), 'utf8');
const words = t => t.split(/\s+/).filter(Boolean).length;
const descriptionOf = t => t.match(/^description: (.*)$/m)[1];
const guide = fs.readFileSync(path.join(skillDir, 'GUIDE.md'), 'utf8');
const config = fs.readFileSync(path.join(scripts, 'config.mjs'), 'utf8');

// the commands config.mjs answers to, from its "commands:" message
const commands = config.match(/fail\('commands: (.*)'\);/)[1].split(' | ').map(c => c.split(' ')[0]);
// those the session or the agents run for themselves, not the user
const INTERNAL = ['show', 'json', 'init', 'where', 'note', 'agent', 'apply', 'start', 'part', 'first'];
const userCommands = commands.filter(c => !INTERNAL.includes(c));

test('config.mjs\'s command list is read', () => {
  assert.ok(userCommands.includes('set') && userCommands.includes('handover'), userCommands.join(' '));
});
// a typed subcommand invokes the skill anyway: the description says which
// plain words should pick it, not the list of commands
for (const c of userCommands) {
  test('`' + c + '` is in SKILL.md\'s arguments and in GUIDE.md', () => {
    const args = skill.slice(skill.indexOf('## 0. Arguments'), skill.indexOf('## 1. Measure'));
    assert.ok(args.includes('`' + c), 'arguments');
    assert.ok(guide.includes('`/pacing ' + c), 'GUIDE.md');
  });
}

for (const [name, text, dir] of [['pacing', skill, skillDir], ['route', route, routeDir]]) {
  test('every file the ' + name + ' skill names exists', () => {
    const named = [...text.matchAll(/\$\{CLAUDE_SKILL_DIR\}\/([\w./-]+)/g)].map(m => path.join(dir, m[1]));
    // a bare file name is one of the pacing skill's files
    const bare = [...text.matchAll(/\b([A-Z]+\.md)\b/g)].map(m => m[1])
      .filter(f => !['SKILL.md', 'CLAUDE.md'].includes(f) && !f.endsWith('.local.md')).map(f => path.join(skillDir, f));
    assert.ok(named.length > 0);
    for (const f of [...named, ...bare]) assert.ok(fs.existsSync(f), f);
  });
}

test('budget.mjs\'s flags in SKILL.md\'s Measure command are all known to the script', () => {
  const budget = fs.readFileSync(path.join(scripts, 'budget.mjs'), 'utf8');
  const known = JSON.parse(budget.match(/const KNOWN = (\[.*?\]);/)[1].replace(/'/g, '"'));
  const line = skill.match(/^node "\$\{CLAUDE_SKILL_DIR\}\/scripts\/budget.mjs" --all .*$/m)[0];
  for (const f of line.match(/--[a-z-]+/g)) assert.ok(known.includes(f.slice(2)), f);
});

// a plain `usage` loads only the pacing skill; delegating work loads the
// route skill too, once per session; the descriptions go out on every turn
// of every session. The limits are the sizes of 0.9.12 and a small margin
// (the route description since its cut to 175 characters), so that later
// edits cannot grow them back unnoticed.
const bodyOf = t => t.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
const LIMITS = { pacingWords: 960, routeWords: 1100, pacingChars: 300, routeChars: 200 };
test('each skill body stays lean: pacing ' + LIMITS.pacingWords + ' words, route ' + LIMITS.routeWords + ' at most', () => {
  assert.ok(words(bodyOf(skill)) <= LIMITS.pacingWords, 'pacing: ' + words(bodyOf(skill)) + ' words');
  assert.ok(words(bodyOf(route)) <= LIMITS.routeWords, 'route: ' + words(bodyOf(route)) + ' words');
});
test('each skill description stays short, and says what plain words pick the pacing skill', () => {
  assert.ok(descriptionOf(skill).length <= LIMITS.pacingChars, 'pacing: ' + descriptionOf(skill).length + ' characters');
  assert.ok(descriptionOf(route).length <= LIMITS.routeChars, 'route: ' + descriptionOf(route).length + ' characters');
  for (const w of ['usage', 'allowance', 'which model', 'throttling']) assert.ok(descriptionOf(skill).includes(w), w);
});

test('the two skills answer to different words: reports and settings, and delegation', () => {
  assert.match(route, /^name: route$/m);
  assert.doesNotMatch(descriptionOf(route), /usage|setup|help/);
  assert.match(descriptionOf(route), /delegation/);
  assert.match(descriptionOf(skill), /`pacing:route`/);
  // the listing's cap per description
  for (const d of [descriptionOf(skill), descriptionOf(route)]) assert.ok(d.length <= 1536, d.length + ' characters');
  // each rule lives in one skill only
  for (const r of ['**Retain them**', '**Context line**', '## Classes of work']) {
    assert.ok(route.includes(r), r);
    assert.ok(!skill.includes(r), r);
  }
  const flatSkill = skill.replace(/\s+/g, ' '), flatRoute = route.replace(/\s+/g, ' ');
  for (const r of ['Every tool call re-reads the whole', 'Name models with their effort']) {
    assert.ok(flatSkill.includes(r), r);
    assert.ok(!flatRoute.includes(r), r);
  }
  // how a waiting handover is picked up: the start line's alone (hook.mjs)
  for (const t of [skill, route]) assert.doesNotMatch(t, /not an instruction|Picking one up/);
  const hook = fs.readFileSync(path.join(scripts, 'hook.mjs'), 'utf8');
  assert.match(hook, /not an instruction: the user decides what happens next/);
});

test('the start line sends the session to the route skill before delegating, once, in the delegation rules', () => {
  const hook = fs.readFileSync(path.join(scripts, 'hook.mjs'), 'utf8');
  assert.doesNotMatch(hook, /pacing:route` skill once/);
  const rules = fs.readFileSync(path.join(scripts, 'delegation.mjs'), 'utf8');
  assert.equal((rules.match(/Before the first delegation in this session, load the pacing:route skill/g) || []).length, 1);
});

test('SETUP.md writes every setting with config.mjs\'s own words', () => {
  const setup = fs.readFileSync(path.join(skillDir, 'SETUP.md'), 'utf8');
  for (const c of ['set', 'add', 'remove', 'weight', 'next', 'premium', 'fallback', 'reader', 'verifier']) {
    assert.ok(commands.includes(c), c + ' is a config.mjs command');
    assert.ok(setup.includes('`' + c + ' '), c);
  }
});

test('HANDOVER.md asks for the headings config.mjs prints', () => {
  const handover = fs.readFileSync(path.join(skillDir, 'HANDOVER.md'), 'utf8');
  assert.ok(handover.includes('config.mjs" handover new'));
  const headings = JSON.parse(config.match(/const HANDOVER_HEADINGS = (\[.*?\]);/)[1].replace(/'/g, '"'));
  assert.equal(headings.length, 6);
  // each heading's first word is asked for in the file's own words
  for (const h of headings) assert.ok(handover.toLowerCase().includes(h.split(/[ :,]/)[0].toLowerCase()), h);
});

test('the plugin README names every file in the skill folder', () => {
  const readme = fs.readFileSync(path.join(plugin, 'README.md'), 'utf8');
  for (const f of fs.readdirSync(skillDir).filter(f => f.endsWith('.md'))) assert.ok(readme.includes(f), f);
  for (const f of fs.readdirSync(scripts)) assert.ok(readme.includes(f.replace(/\.mjs$/, '')), f);
});

test('the route skill: who takes tier 1\'s work, when an agent is kept, where the reader reads and what goes up (0.9.77)', () => {
  const r = route.replace(/\s+/g, ' ');
  // tier 1 is not "the session" for a specified change
  assert.doesNotMatch(r, /Tier 1 work stays here/);
  assert.match(r, /Tier 1 keeps judgment and quick work here; a specified change of several files or more than a few minutes goes to `pacing:implementer` at every level\./);
  // kept only where the next task builds on the last; the verifier and the researcher fresh by default
  assert.match(r, /\*\*Retain them\*\* only where the next task builds on the last: send it to the kept agent's id with SendMessage\. Else a fresh one: the verifier and the researcher by default, another tier \(an agent keeps its model\), an unrelated task, or when pacing says so \(five tasks, 150 000 tokens, "fresh is cheaper": the history is re-sent every task\)\./);
  // the reader never above the lowest tier
  assert.match(r, /`pacing:reader` \| bulky reading \| logs, searches: the `reader` line; unfamiliar code: the lowest tier, never above \|/);
  // judgment work by default, specified changes only while the week has room, a session on Fable too
  assert.match(r, /then judgment work "by default", specified changes too while the week has room; a session on Fable sends it to a Fable subagent as well\)/);
  // the guide says the same
  const guide = fs.readFileSync(path.join(skillDir, 'GUIDE.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(guide, /A specified change of several files or more than a few minutes goes to an implementer subagent on tier 1 \(Opus 5\.5 high\) until the week is more than 5 points over its budget line/);
  assert.match(guide, /the verifier and the researcher start fresh by default/);
  assert.match(guide, /Unfamiliar code asks more: that it reads on the lowest tier \(Sonnet 5\.5 medium\), and never above it\./);
  // high by default, xhigh for a very hard task alone; routine work at high effort while the week has room (0.9.81)
  assert.match(r, /More effort means high: xhigh only for a very hard task, never as the routine step up\./);
  assert.match(guide, /otherwise the tier 1 model at high effort\. xhigh is for a very hard task only, never the routine step up\./);
  assert.match(guide, /while the week's trend would leave 20 points or more unused at the reset, routine work runs at high effort on its own tier's model/);
  assert.doesNotMatch(guide, /at most xhigh|one effort step higher|about four times/);
  assert.match(guide, /A Fable implementer costs the week about 2 to 2\.7 times what an Opus 5\.5 high one does/);
  assert.match(guide, /\| within budget \| at or under the budget line \| tier 1 \| tier 1, an implementer subagent \| tier 2 \| tier 1 \|/);
});

// One set of budget words, the pane's (0.9.81): the guide's tables, the
// report's example and the scripts' own table say the level the same way,
// by the pane's bands (0.9.91, the user's "Yes, bands there too").
test('the level in the pane\'s words: within budget, close to budget, over budget, far over budget, the week is nearly used', async () => {
  const { BAND_WORDS, wordsOf } = await import('../pacing/skills/pacing/scripts/line.mjs');
  const said = Object.values(BAND_WORDS);
  assert.deepEqual(said, ['within budget', 'close to budget', 'over budget', 'far over budget', 'the week is nearly used']);
  // the report's words are the bands', at the same points
  assert.deepEqual([[-3, 'on pace'], [3, 'over'], [7, 'throttle'], [12, 'throttle'], [30, 'stop']].map(([over, level]) => wordsOf(level, over)), said);
  assert.doesNotMatch(guide + skill, /^\| far over the budget line|throttle: far over the budget line/m);
  // the guide: each as a row of both tables, and no row by the older names
  for (const w of said) assert.equal(guide.split('\n').filter(l => l.startsWith('| ' + w + ' | ')).length, 2, w);
  assert.doesNotMatch(guide, /^\| (ahead|ahead, on pace|on pace|over|throttle|stop) \| /m);
  assert.doesNotMatch(guide, /under budget|on budget, /);
  // the older names are said once, where the words are listed
  assert.match(guide.replace(/\s+/g, ' '), /keep the older names: ahead and on pace \(within budget\), over \(close to budget\), throttle \(over budget, and far over budget from more than 10 points over\), stop \(the week is nearly used\)\./);
  // SKILL.md: the report's line says it so
  const example = skill.slice(skill.indexOf('## 2. Report')).split('```')[1];
  assert.match(example, /^Weekly 44 % used, budget line 41 %: close to budget, 3 points over; work is routed as before\.$/m);
  assert.match(skill.replace(/\s+/g, ' '), /the level in the pane's words \(the sheet's heading has them: close to budget up to 5 points over, over budget up to 10, far over budget past it\)/);
});

// The pane's bands (0.9.91, the user's "Yes, same bands"): the pane and the
// toast (hooks common.mjs) and the start line (line.mjs) say one set of
// words at the same points; hooks import nothing from the scripts, so the
// two copies are held equal here.
test('the pane, the toast and the start line say the same bands at the same points', async () => {
  const line = await import('../pacing/skills/pacing/scripts/line.mjs');
  const common = await import(pathToFileURL(path.join(plugin, 'hooks', 'common.mjs')).href);
  assert.deepEqual(line.BAND_WORDS, common.BAND_WORDS);
  assert.deepEqual(line.BAND_WORDS, { ok: 'within budget', close: 'close to budget', over: 'over budget', far: 'far over budget', stop: 'the week is nearly used' });
  const levels = ['ahead', 'on pace', 'over', 'throttle', 'stop'];
  const overs = [null, -6, -0.2, 0, 0.3, 3, 5, 5.4, 5.6, 7, 10, 10.4, 10.6, 12, 30];
  for (const l of levels) for (const o of overs) assert.equal(line.bandOf(l, o), common.bandOf(l, o), l + ' ' + o);
  assert.deepEqual([3, 7, 12].map(o => line.bandOf('over', o)), ['close', 'over', 'far']);
  const readings = [{ level: 'over', all: 44, line: 41 }, { level: 'throttle', all: 48, line: 41 }, { level: 'throttle', all: 30, line: 41, levelBy: 'premium', premium: 53 }, { level: 'stop', all: 96, line: 80 }, { level: 'throttle' }];
  for (const j of readings) assert.equal(line.bandWords(j), common.bandWords(j));
  assert.deepEqual(readings.map(line.bandWords), ['close to budget', 'over budget', 'far over budget', 'the week is nearly used', 'over budget']);
});

test('the route skill tells a plain run from a check, and batches small tasks', () => {
  assert.match(route, /`pacing:verifier` \| .* \| a plain run: its own, the `verifier` line/);
  assert.match(route, /A plain run asks only whether it passed and quotes what failed; a check\s+judges a result against points the task names/);
  assert.match(route, /Several small tasks for one role go to the kept agent in\s+one message, never one start each/);
  assert.match(route, /\*\*A quick fix\*\* \(a line or two\) is done here, never queued behind an\s+agent's other work; one writing that file finishes first/);
});

test('the plugin description fits the library: 500 characters at most, the same in the marketplace', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), 'utf8'));
  const market = JSON.parse(fs.readFileSync(path.join(plugin, '..', '.claude-plugin', 'marketplace.json'), 'utf8'));
  assert.ok(manifest.description.length <= 500, manifest.description.length + ' characters');
  assert.equal(market.plugins.find(p => p.name === 'pacing').description, manifest.description);
});

// The session tools refuse the calling session, and the plugin moves work to
// subagents itself: the session suggests no switch and no less effort. Only
// a per-model model out, or held far over its line, is said: where the hooks
// module runs it tells the user itself, and steps only where no module runs.
test('a switch of this session is told by the hooks module; steps only without it', () => {
  const r = route.replace(/\s+/g, ' '), p = skill.replace(/\s+/g, ' ');
  assert.match(r, /\*\*Over\*\*: the routing stays as on pace until the week is more than 5 points over; say nothing about it\. Never suggest less effort for being over the line\./);
  const over = r.slice(r.indexOf('**Over**'), r.indexOf('**Other sessions**'));
  assert.doesNotMatch(over, /set_session|new sessions default/);
  assert.match(r, /`set_session_effort`; the app asks; other sessions only\)/);
  assert.match(p, /\*\*This session's model or effort\*\*: the plugin handles them by handing work to subagents on the right models; never suggest a switch or less effort\. Only when the per-model meter's model is out, or held 20 points or more over its line, name the fact in a few words, as above: where the hooks module runs \(a pacing status line shows\), it tells the user itself, so give no steps and ask nothing; without it \(as in a terminal\), the line starts "switch the session to <model> <effort>", in the model menu's words\./);
  assert.doesNotMatch(p, /first reply starts with one short line telling the user to switch/);
  // the report's examples name facts, never steps
  const examples = skill.slice(skill.indexOf('## 2. Report')).split('```')[1];
  assert.doesNotMatch(examples, /model menu|\/effort|switch the session/);
});

test('SETUP.md draws the layout previews in plain ASCII (0.9.94: box-drawing and block characters broke in the app\'s preview)', () => {
  const setup = fs.readFileSync(path.join(skillDir, 'SETUP.md'), 'utf8');
  const blocks = [...setup.matchAll(/```\n([\s\S]*?)```/g)].map(m => m[1]).filter(b => /Weekly/.test(b));
  assert.equal(blocks.length, 2);
  for (const b of blocks) assert.match(b, /^[\x20-\x7e\n]*$/, b);
});
