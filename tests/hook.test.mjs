// hook.mjs, the SessionStart hook: the delegation rules always, the last
// reading fresh or stale, and a handover waiting for the project.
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
const handover = s => {
  const f = s.config(['handover', 'new']).out.match(/to: (.*)$/m)[1];
  fs.writeFileSync(f, '# handover\n');
  return f;
};

test('no reading and no handover: the delegation rules alone, nothing for the user', withHome(s => {
  rulesOnly(s.hook());
}));

test('the delegation rules come after the facts, at every start and after a compaction, which shows the user nothing again', withHome(s => {
  state(s);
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
  assert.match(rulesOf(start), /A debugging hunt hands out its legwork too: a run over a minute .* goes to pacing:verifier, and a read across many files or of a long log to pacing:reader/);
  // the route skill is named once, in the rules
  assert.equal(ctxOf(start).split('pacing:route skill').length, 2);
  // another session starts meanwhile: after this one's compaction it is not
  // named again, and the facts and rules are
  s.hook({ input: JSON.stringify({ session_id: 'b', source: 'startup' }) });
  const after = parse(s.hook({ input: JSON.stringify({ session_id: 'a', source: 'compact' }) }));
  assert.equal(after.systemMessage, undefined);
  assert.match(ctxOf(after), /^Pacing \(skill `pacing`, last reading 0 h ago\)/);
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

test('a fresh reading names the model, under its current label', withHome(s => {
  state(s);
  const j = parse(s.hook());
  // the user is not asked to switch: the plugin moves work to subagents itself
  assert.equal(j.systemMessage, 'Pacing (0 h ago): weekly meter 36 % used, budget line 46.7 %, level ahead. Pacing hands work to subagents on the right models by itself.');
  assert.equal(j.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(j.hookSpecificOutput.additionalContext, /Recommended model for this session: Fable 5\.2 high\. Do not tell the user to switch model or effort: the plugin moves work to subagents on the right models by itself \(pacing:route\)\./);
  assert.doesNotMatch(j.hookSpecificOutput.additionalContext, /model menu/);
  assert.match(j.hookSpecificOutput.additionalContext, /This reading is fresh/);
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
  assert.match(j.systemMessage, /level ahead, Fable 5.2 out, trend \+9.5 %\/day, projected 104 % at reset/);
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
  assert.match(j.systemMessage, /Pacing hands work to subagents on the right models by itself\.$/);
  assert.doesNotMatch(j.hookSpecificOutput.additionalContext, /model menu|Switch row/);
}));

test('a stale reading asks for `usage`, which measures only where no newer reading came', withHome(s => {
  state(s, { t: new Date(Date.now() - 13 * 3600000).toISOString() });
  const c = parse(s.hook()).hookSpecificOutput.additionalContext;
  assert.match(c, /Before the first big task run the `pacing` skill with `usage` \(it takes a reading only where no newer one came: no hooks module, as in a terminal\)/);
  assert.doesNotMatch(c, /usage now/);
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
  assert.match(parse(s.hook()).systemMessage, /level over \(set by Fable 5\.2's meter at 52 %\)\./);
  state(s, { premiumHeld: true, premium: 60, next: { model: 'opus', label: 'Opus 5.5', effort: 'high' } });
  const j = parse(s.hook());
  assert.match(j.systemMessage, /level ahead, Fable 5\.2 at 60 % is over its budget line: kept for judgment work\. Pacing hands work to subagents on the right models by itself\./);
  assert.match(j.hookSpecificOutput.additionalContext, /Recommended model for this session: Opus 5\.5 high\. Do not tell the user to switch model or effort/);
}));
