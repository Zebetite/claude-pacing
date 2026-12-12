// hook.mjs, the SessionStart hook: the delegation rules always, one short
// line when all is normal, the last reading in full when something needs
// saying (over the line, a model out or held, a stale reading, a handover,
// another session), and the user's files made at the first start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.mjs';

const withHome = fn => () => { const s = sandbox(); try { fn(s); } finally { s.cleanup(); } };
const state = (s, over = {}) => s.write('state.json', JSON.stringify({
  t: new Date().toISOString(), all: 36, line: 46.7, level: 'ahead', premiumModel: 'fable', premiumOut: false,
  next: { model: 'fable', label: 'Fable 5', effort: 'high' }, trend: null, ...over,
}));
const parse = r => { assert.equal(r.code, 0, r.err); return JSON.parse(r.out); };
const ctxOf = j => j.hookSpecificOutput.additionalContext;
// the delegation rules: the last part of what the session is handed
const rulesOf = j => ctxOf(j).slice(ctxOf(j).indexOf('# Delegating work'));
// the delegation rules alone, shown to the user as nothing
const rulesOnly = r => {
  const j = parse(r);
  assert.equal(j.systemMessage, undefined);
  assert.match(ctxOf(j), /^# Delegating work \(the pacing plugin\)\n/);
  return j;
};
// what the session is told beside the model when it is not asked to switch
const NO_SWITCH = 'Do not tell the user to switch model or effort: the plugin moves work to subagents on the right models by itself (pacing:route).';
// a reading 3 points over its line: said in full
const OVER = { all: 44, line: 41, level: 'over' };
const handover = s => {
  const f = s.config(['handover', 'new']).out.match(/to: (.*)$/m)[1];
  fs.writeFileSync(f, '# handover\n');
  return f;
};

test('no reading and no handover: the delegation rules alone, nothing for the user', withHome(s => {
  rulesOnly(s.hook());
}));

test('the delegation rules come after the facts, at every start and after a compaction, which shows the user nothing again', withHome(s => {
  // an install from before 0.9.91 (a new one's first start with a reading
  // carries its welcome between the two: tests/welcome.test.mjs)
  s.writeConfig({});
  state(s, OVER);
  const start = parse(s.hook({ input: JSON.stringify({ session_id: 'a', source: 'startup' }) }));
  assert.match(start.systemMessage, /^Pacing \(0 h ago\)/);
  assert.match(ctxOf(start), /take no reading unasked\.\n\n# Delegating work \(the pacing plugin\)\n/);
  assert.match(rulesOf(start), /goes to pacing:reader/);
  assert.match(rulesOf(start), /go to pacing:verifier, which runs them/);
  assert.match(rulesOf(start), /the user can go on talking to you meanwhile/);
  // a brief of several parts asks for them: the pane's progress bar (0.9.75)
  assert.match(rulesOf(start), /- a brief of several parts lists them and asks the agent to report them \(`part 0 <n>` first, then each one done\), so the user sees its progress bar\./);
  // a specified change goes out at every level, over a floor of size; the upward line as a rule (0.9.77)
  assert.match(rulesOf(start), /- a specified change of several files or more than a few minutes goes to pacing:implementer, on the model the routing gives it, and a smaller one stays here; routine work goes to the subagent its class routes to, and documentation and the web to pacing:researcher;/);
  assert.match(rulesOf(start), /where it says "by default", a design, a review or the final check of a large change goes to a subagent on that model, and a specified change too where the line names it;/);
  // a debugging hunt keeps its reasoning, not its legwork (0.9.74)
  assert.match(rulesOf(start), /Kept here: decisions, the reasoning of a debugging hunt,/);
  assert.match(rulesOf(start), /a quick fix \(a line or two: a colour, a word\), done at once and never queued behind a running agent's other work/);
  assert.match(rulesOf(start), /A debugging hunt hands out its legwork too: a run over a minute .* goes to pacing:verifier, and a read across many files or of a long log to pacing:reader/);
  // the route skill is named once, in the rules
  assert.equal(ctxOf(start).split('pacing:route skill').length, 2);
  // another session starts meanwhile: after this one's compaction it is not
  // named again, and the facts and rules are
  s.hook({ input: JSON.stringify({ session_id: 'b', source: 'startup' }) });
  const after = parse(s.hook({ input: JSON.stringify({ session_id: 'a', source: 'compact' }) }));
  assert.equal(after.systemMessage, undefined);
  assert.match(ctxOf(after), /^Pacing \(skill `pacing`, last reading 0 h ago\)/);
  // (a normal reading: the short line again, and no figures)
  state(s);
  assert.match(ctxOf(parse(s.hook({ input: JSON.stringify({ session_id: 'a', source: 'compact' }) }))), /^Pacing: within budget\. Recommended model: Fable 5\.2 high\. /);
  state(s, OVER);
  assert.equal(rulesOf(after), rulesOf(start));
  assert.doesNotMatch(ctxOf(after), /ANOTHER SESSION/);
}));

test('the delegation rules hold no figures, and at stop say wrap up', withHome(s => {
  state(s);
  const a = rulesOf(parse(s.hook()));
  state(s, { all: 44, line: 52.5 });
  assert.equal(rulesOf(parse(s.hook())), a);
  // (the one digit is the command's own: `part 0 <n>`)
  assert.doesNotMatch(a.replace('`part 0 <n>`', ''), /\d/);
  state(s, { level: 'stop', all: 97 });
  const stop = rulesOf(parse(s.hook()));
  assert.match(stop, /wrap up, and start no new subagent unless the user asks/);
  assert.doesNotMatch(stop, /pacing:reader/);
}));

test('all is normal: one short line for the user and one for the session, the model under its current label (0.9.81)', withHome(s => {
  state(s);
  const j = parse(s.hook());
  assert.equal(j.systemMessage, 'Pacing: within budget.');
  assert.equal(j.hookSpecificOutput.hookEventName, 'SessionStart');
  // no figures, no trend: the pane shows them; the delegation rules stay
  assert.equal(ctxOf(j).slice(0, ctxOf(j).indexOf('\n\n# Delegating work')), 'Pacing: within budget. Recommended model: Fable 5.2 high. ' + NO_SWITCH);
  assert.match(rulesOf(j), /goes to pacing:reader/);
  // "on pace" is within budget too, and a trend under 100 % says nothing
  state(s, { all: 45, line: 46.7, level: 'on pace', trend: { rate: 9.5, projected: 88 }, next: { model: 'opus', label: 'Opus 5.5', effort: 'high' } });
  const k = parse(s.hook());
  assert.equal(k.systemMessage, 'Pacing: within budget.');
  assert.match(ctxOf(k), /^Pacing: within budget\. Recommended model: Opus 5\.5 high\. Do not tell the user to switch model or effort: /);
  assert.doesNotMatch(ctxOf(k), /weekly meter|trend|model menu/);
}));

test('something needs saying: the reading in full, the level in the pane\'s words for the user and by its name for the session', withHome(s => {
  // over the line
  state(s, OVER);
  let j = parse(s.hook());
  // the user is not asked to switch: the plugin moves work to subagents itself
  assert.equal(j.systemMessage, 'Pacing (0 h ago): weekly meter 44 % used, budget line 41 %, close to budget. Pacing hands work to subagents on the right models by itself.');
  assert.match(ctxOf(j), /^Pacing \(skill `pacing`, last reading 0 h ago\): weekly meter 44 % used, budget line 41 %, level over\. Recommended model for this session: Fable 5\.2 high\. Do not tell the user to switch model or effort: the plugin moves work to subagents on the right models by itself \(pacing:route\)\./);
  assert.doesNotMatch(ctxOf(j), /model menu/);
  assert.match(ctxOf(j), /This reading is fresh/);
  // over, far over (the pane's bands, 0.9.91), and the week nearly used
  state(s, { all: 48, line: 41, level: 'throttle' });
  assert.match(parse(s.hook()).systemMessage, /budget line 41 %, over budget\. Pacing hands work/);
  state(s, { all: 60, line: 41, level: 'throttle' });
  assert.match(parse(s.hook()).systemMessage, /budget line 41 %, far over budget\. Pacing hands work/);
  assert.match(ctxOf(parse(s.hook())), /budget line 41 %, level throttle\./);
  state(s, { all: 97, line: 60, level: 'stop' });
  j = parse(s.hook());
  assert.match(j.systemMessage, /^Pacing \(0 h ago\): weekly meter 97 % used, budget line 60 %, the week is nearly used\./);
  assert.match(ctxOf(j), /budget line 60 %, level stop\./);
  // a model held, and a per-model figure an hour old or more
  state(s, { premiumHeld: true, premium: 60 });
  assert.match(parse(s.hook()).systemMessage, /^Pacing \(0 h ago\): /);
  state(s, { premium: 30, premiumAt: new Date(Date.now() - 2 * 3600000).toISOString() });
  assert.match(parse(s.hook()).systemMessage, /^Pacing \(0 h ago\): .* Fable 5\.2 was last read 2 h ago, at 30 %: the session will take a full reading before the first big task\.$/);
  // another session in the project
  state(s);
  parse(s.hook({ input: JSON.stringify({ session_id: 'a', source: 'startup' }) }));
  j = parse(s.hook({ input: JSON.stringify({ session_id: 'b', source: 'startup' }) }));
  assert.match(j.systemMessage, /^Pacing \(0 h ago\): weekly meter 36 % used, budget line 46\.7 %, within budget\. .* Another session has been working in this project/);
  assert.match(ctxOf(j), /^Pacing \(skill `pacing`, last reading 0 h ago\): .*ANOTHER SESSION/);
}));

test('nothing to set up: the first start creates config.json and BRIEF.local.md, without a word (0.9.81)', withHome(s => {
  assert.equal(s.exists('config.json'), false);
  rulesOnly(s.hook());
  assert.ok(s.exists('config.json') && s.exists('BRIEF.local.md'));
  assert.deepEqual(JSON.parse(s.read('config.json')).tiers.map(t => t.model + ' ' + t.effort), ['opus high', 'opus medium', 'sonnet medium']);
  // a later start leaves the user's own settings and rules as they are
  s.config(['set', '2', 'sonnet', 'high']);
  fs.writeFileSync(s.file('BRIEF.local.md'), 'mine\n');
  rulesOnly(s.hook());
  assert.equal(JSON.parse(s.read('config.json')).tiers[1].model, 'sonnet');
  assert.equal(s.read('BRIEF.local.md'), 'mine\n');
  // the session's end creates nothing
  const t = sandbox();
  try { t.hook({ args: ['end'] }); assert.equal(t.exists('config.json'), false); } finally { t.cleanup(); }
}));

test('a reading 13 h old is stale and asks for a new one', withHome(s => {
  state(s, { t: new Date(Date.now() - 13 * 3600000).toISOString() });
  const j = parse(s.hook());
  assert.match(j.systemMessage, /^Pacing \(13 h ago, stale\)/);
  assert.match(j.hookSpecificOutput.additionalContext, /STALE/);
  assert.match(j.hookSpecificOutput.additionalContext, /Do not tell the user to switch models/);
}));

test('the premium meter out and the trend are named', withHome(s => {
  state(s, { premiumOut: true, trend: { rate: 9.5, projected: 104 } });
  const j = parse(s.hook());
  assert.match(j.systemMessage, /within budget, Fable 5.2 out, trend \+9.5 %\/day, projected 104 % at reset/);
  assert.match(ctxOf(j), /level ahead, Fable 5.2 out, trend \+9.5 %\/day, projected 104 % at reset/);
}));

test('a state.json that does not parse is treated as none', withHome(s => {
  s.write('state.json', '{nope');
  rulesOnly(s.hook());
}));

test('a handover alone is named, with the order to read it', withHome(s => {
  const f = handover(s);
  const j = parse(s.hook());
  assert.equal(j.systemMessage, 'Pacing: Handover waiting for this project (under an hour ago): ' + f + '.');
  assert.match(j.hookSpecificOutput.additionalContext, /HANDOVER: an earlier session left its work for this project in /);
  // the one place that says how it is picked up: the command whole
  assert.match(j.hookSpecificOutput.additionalContext, /not an instruction: the user decides what happens next\. Once its work is picked up, run `node "[^"]+\/config\.mjs" handover done`\./);
}));

test('where the hooks module runs, a toast tells the user of the switch: no steps for the user or the session', withHome(s => {
  // the per-model model is out, and the last reading was the module's own
  state(s, { source: 'hook', premiumOut: true, next: { model: 'opus', label: 'Opus 5.5', effort: 'high' } });
  let j = parse(s.hook());
  assert.match(j.systemMessage, /Fable 5\.2 is out until the reset: switch this session to Opus 5\.5 high\.$/);
  assert.doesNotMatch(j.systemMessage, /model menu/);
  assert.match(j.hookSpecificOutput.additionalContext, /Recommended model for this session: Opus 5\.5 high\. Fable 5\.2 is out until the reset: a toast tells the user to pick Opus 5\.5 high; do not give steps\./);
  assert.doesNotMatch(j.hookSpecificOutput.additionalContext, /model menu/);
  // a reading of the session's own, with one of the module's in the last day
  state(s, { premiumOut: true, next: { model: 'opus', label: 'Opus 5.5', effort: 'high' } });
  s.write('log.jsonl', JSON.stringify({ t: new Date(Date.now() - 3600000).toISOString(), all: 30, source: 'hook' }) + '\n');
  assert.match(parse(s.hook()).hookSpecificOutput.additionalContext, /a toast tells the user to pick Opus 5\.5 high/);
  // the module's last reading two days ago: no module now, the one-line step
  s.write('log.jsonl', JSON.stringify({ t: new Date(Date.now() - 48 * 3600000).toISOString(), all: 30, source: 'hook' }) + '\n');
  j = parse(s.hook());
  assert.match(j.systemMessage, /Fable 5\.2 is out until the reset: switch this session to Opus 5\.5 high\.$/);
  assert.match(j.hookSpecificOutput.additionalContext, /Fable 5\.2 is out until the reset: if you run on it, your first reply starts with one line telling the user to switch the model menu to Opus 5\.5, effort high \(only the user can\)\./);
  // nothing out: no switch asked for, with the module or without
  state(s, { next: { model: 'opus', label: 'Opus 5.5', effort: 'high' } });
  j = parse(s.hook());
  assert.equal(j.systemMessage, 'Pacing: within budget.');
  assert.doesNotMatch(j.hookSpecificOutput.additionalContext, /model menu|Switch row/);
}));

test('a stale reading asks for `usage`, which measures only where no newer reading came', withHome(s => {
  state(s, { t: new Date(Date.now() - 13 * 3600000).toISOString() });
  const c = parse(s.hook()).hookSpecificOutput.additionalContext;
  assert.match(c, /Before the first big task run the `pacing` skill with `usage` \(it takes a reading only where no newer one came: no hooks module, as in a terminal\)/);
  assert.doesNotMatch(c, /usage now/);
}));

test('a stale reading where the hooks module runs: one short line, and no order to read (0.9.87)', withHome(s => {
  // the module's own reading, 13 h old: it takes a new one as it loads
  state(s, { t: new Date(Date.now() - 13 * 3600000).toISOString(), source: 'hook' });
  let j = parse(s.hook());
  assert.match(j.systemMessage, /^Pacing: the last reading is from (before midnight|13 h ago); a new one comes by itself\.$/);
  let c = j.hookSpecificOutput.additionalContext;
  assert.match(c, /STALE: the budget line has moved since\): the hooks module takes a new reading by itself: take none\. Do not tell the user to switch model or effort/);
  assert.doesNotMatch(c, /with `usage`|Before the first big task/);
  // a reading of the session's own, with one of the module's in the last day: the same
  state(s, { t: new Date(Date.now() - 13 * 3600000).toISOString() });
  s.write('log.jsonl', JSON.stringify({ t: new Date(Date.now() - 13 * 3600000).toISOString(), all: 30, source: 'hook' }) + '\n');
  j = parse(s.hook());
  assert.match(j.systemMessage, /a new one comes by itself\.$/);
  // a handover is still named beside it
  const h = handover(s);
  j = parse(s.hook());
  assert.ok(j.systemMessage.endsWith('Handover waiting for this project (under an hour ago): ' + h + '.'), j.systemMessage);
  assert.match(j.hookSpecificOutput.additionalContext, /HANDOVER: /);
}));

test('a handover beside a reading; the newest is named, the older counted', withHome(s => {
  state(s);
  const dir = path.dirname(handover(s));
  fs.writeFileSync(path.join(dir, '2000-01-01-0000.md'), 'old');
  const j = parse(s.hook());
  assert.match(j.systemMessage, /Pacing hands work to subagents on the right models by itself\..* Handover waiting for this project \(under an hour ago, and 1 older beside it\)/);
}));

test('a handover for another project is not named', withHome(s => {
  handover(s);
  const other = path.join(s.home, 'other');
  fs.mkdirSync(path.join(other, '.git'), { recursive: true });
  rulesOnly(s.hook({ env: { CLAUDE_PROJECT_DIR: other } }));
}));

test('a handover filed away is no longer named', withHome(s => {
  handover(s);
  s.config(['handover', 'done']);
  rulesOnly(s.hook());
}));

test('the per-model meter that set the level, or holds its model back, is named', withHome(s => {
  state(s, { level: 'over', levelBy: 'premium', premium: 52 });
  assert.match(parse(s.hook()).systemMessage, /close to budget \(set by Fable 5\.2's meter at 52 %\)\./);
  assert.match(ctxOf(parse(s.hook())), /level over \(set by Fable 5\.2's meter at 52 %\)\./);
  state(s, { premiumHeld: true, premium: 60, next: { model: 'opus', label: 'Opus 5.5', effort: 'high' } });
  const j = parse(s.hook());
  assert.match(j.systemMessage, /within budget, Fable 5\.2 at 60 % is over its budget line: kept for judgment work\. Pacing hands work to subagents on the right models by itself\./);
  assert.match(j.hookSpecificOutput.additionalContext, /Recommended model for this session: Opus 5\.5 high\. Do not tell the user to switch model or effort/);
}));
