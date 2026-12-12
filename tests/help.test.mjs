// config.mjs help: one screen cut from GUIDE.md, so the two cannot drift;
// help full: the whole guide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox, plugin, scripts } from './helpers.mjs';

const guide = fs.readFileSync(path.join(plugin, 'skills', 'pacing', 'GUIDE.md'), 'utf8');
const config = fs.readFileSync(path.join(scripts, 'config.mjs'), 'utf8');
const help = args => { const s = sandbox(); try { const r = s.config(['help', ...args]); assert.equal(r.code, 0, r.out); return r.out; } finally { s.cleanup(); } };
const words = t => t.split(/\s+/).filter(Boolean).length;

test('the short help is one screen: under 300 words, a few times shorter than the guide', () => {
  const short = help([]);
  assert.ok(words(short) <= 300, words(short) + ' words');
  assert.ok(words(guide) > 4 * words(short), words(guide) + ' against ' + words(short));
});

test('every part of it is the guide\'s own words, and the parts it needs are marked', () => {
  const short = help([]);
  const parts = [...guide.matchAll(/<!-- help -->([\s\S]*?)<!-- \/help -->/g)].map(m => m[1].trim());
  assert.ok(parts.length >= 4, parts.length + ' marked parts');
  for (const p of parts) assert.ok(short.includes(p), p.slice(0, 60));
  // what it must hold: what the plugin does, that nothing is set up (0.9.81), the status line
  assert.match(short, /easier work goes to subagents on cheaper models/);
  assert.match(short, /^Nothing to set up\. The pane shows your budget; `\/pacing setup` changes the models\.$/m);
  assert.doesNotMatch(short, /two steps|model menu|Unsure\?/);
  assert.match(short, /^ {4}Budget: 2h 10m left today · usage: Weekly 36% Fable 40%$/m);
  assert.match(short, /\/pacing-status/);
  assert.doesNotMatch(short, /<!--/);
});

test('the short help names the five commands a user needs; the guide\'s table has every one (0.9.81)', () => {
  const short = help([]);
  for (const c of ['/pacing-pane', '/pacing-status', '/pacing-saved', '/pacing-doctor', '/pacing setup']) assert.match(short, new RegExp('^\\| `' + c + '` \\| ', 'm'), c);
  assert.equal((short.match(/^\| `\/pacing/gm) || []).length, 5);
  // /pacing-usage is another name for /pacing-status: not listed
  assert.doesNotMatch(short, /pacing-usage|Commands, each after/);
  // the rest work as before and are in the guide
  const commands = config.match(/fail\('commands: (.*)'\);/)[1].split(' | ').map(c => c.split(' ')[0]);
  const INTERNAL = ['show', 'json', 'init', 'where', 'note', 'agent', 'apply', 'start', 'part', 'first'];
  for (const c of commands.filter(c => !INTERNAL.includes(c))) assert.ok(guide.includes('`/pacing ' + c), c);
  for (const c of ['usage', 'usage now', 'help full', 'setup', 'week', 'handover done', 'doctor', 'saved']) assert.ok(guide.includes('`/pacing ' + c + '`'), c);
  // removed: the doctor's first line has the version, week and the doctor cover the log, the new-version row is always on
  for (const gone of ['version', 'log', 'reload']) {
    assert.ok(!commands.includes(gone), gone);
    assert.ok(!guide.includes('`/pacing ' + gone), gone);
    assert.ok(!short.includes('/pacing ' + gone), gone);
  }
});

test('help full is the whole guide, its markers left out', () => {
  const full = help(['full']);
  assert.equal(full.trim(), guide.replace(/<!-- \/?help -->/g, '').trim());
});
