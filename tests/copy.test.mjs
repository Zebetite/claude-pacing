// The My Uploads copy stays quiet (0.9.86; the user's word: "Yes, build
// it"): hooks/copy.mjs decides from the desktop app's own files whether a
// copy of pacing is a My Uploads copy loaded beside the organization library
// copy. Here a fake profile folder stands for the app's: rpm/<org>/<account>/
// with a folder per copy and manifest.json beside them, and plugin-list/ with
// the app's list of which copies are on. The hooks module's side (no hook
// acts, no command) is in pacing/hooks/readings.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox, plugin } from './helpers.mjs';
import { quietCopy, quietWhy, copyFiles, ORG_KIND } from '../pacing/hooks/copy.mjs';

const ORG = 'plugin_01Org';
const UP = 'plugin_01Up';
const orgEntry = { id: ORG, name: 'pacing', marketplaceName: 'Organization library', marketplaceKind: ORG_KIND };
// its kind string is the app's to choose: anything but org_library is another copy
const upEntry = { id: UP, name: 'pacing', marketplaceName: 'My Uploads', marketplaceKind: 'user_uploads' };
const io = { read: f => fs.readFileSync(f, 'utf8'), list: d => fs.readdirSync(d) };

// a profile folder: `manifest` (an object, or text as it stands; undefined:
// none), `list` the app's plugins.json the same way, a folder per copy in `ids`
const profile = ({ manifest, list, ids = [ORG, UP] } = {}) => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'pacing-copy-'));
  const rpm = path.join(top, 'claude_x', 'rpm', '6cbab818', 'e61a5252');
  for (const id of ids) fs.mkdirSync(path.join(rpm, id, '.claude-plugin'), { recursive: true });
  const text = v => (typeof v === 'string' ? v : JSON.stringify(v));
  if (manifest !== undefined) fs.writeFileSync(path.join(rpm, 'manifest.json'), text(manifest));
  if (list !== undefined) {
    const dir = path.join(top, 'claude_x', 'plugin-list', '6cbab818-eb0e-4e50', 'e61a5252-8b19-493a');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'plugins.json'), text(list));
  }
  return { top, rpm, root: id => path.join(rpm, id), cleanup: () => fs.rmSync(top, { recursive: true, force: true }) };
};
const listed = (id, provenance, enabled = true) => ({ id: provenance, name: 'pacing', enabled, installPath: 'C:\\Users\\x\\rpm\\6cbab818\\e61a5252\\' + id });
const withProfile = (opts, fn) => async () => { const p = profile(opts); try { await fn(p); } finally { p.cleanup(); } };

test('copyFiles: the manifest beside the copy, and the app\'s list only for a copy in rpm/<org>/<account>/', () => {
  const f = copyFiles('C:\\Users\\x\\Claude-Data\\claude_x\\rpm\\6cbab818\\e61a5252\\' + UP + '\\');
  assert.deepEqual(f, { id: UP, manifest: 'C:/Users/x/Claude-Data/claude_x/rpm/6cbab818/e61a5252/manifest.json',
    list: 'C:/Users/x/Claude-Data/claude_x/plugin-list', org: '6cbab818', account: 'e61a5252' });
  assert.deepEqual(copyFiles('/home/me/pacing/pacing'), { id: 'pacing', manifest: '/home/me/pacing/manifest.json', list: null, org: null, account: null });
  assert.equal(copyFiles(''), null);
  assert.equal(copyFiles(null), null);
});

test('the organization library copy alone runs', withProfile({ manifest: { plugins: [orgEntry] }, ids: [ORG] }, async p => {
  assert.equal(await quietCopy(p.root(ORG), io), null);
}));

test('the organization copy and a My Uploads copy: the uploads one is quiet, the organization one runs', withProfile({
  manifest: { plugins: [orgEntry, upEntry] },
  list: { plugins: [listed(ORG, 'pacing@Organization library'), listed(UP, 'pacing@My Uploads')] },
}, async p => {
  assert.equal(await quietCopy(p.root(UP), io),
    'pacing: this is the My Uploads copy (' + UP + '), and the Organization library copy (' + ORG + ') is on: this copy stays quiet.');
  assert.equal(await quietCopy(p.root(ORG), io), null);
}));

test('a My Uploads copy alone runs', withProfile({ manifest: { plugins: [upEntry] }, list: { plugins: [listed(UP, 'pacing@My Uploads')] }, ids: [UP] }, async p => {
  assert.equal(await quietCopy(p.root(UP), io), null);
}));

test('a --plugin-dir copy runs: no manifest beside it, or one that does not name it', async () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'pacing-copy-'));
  try {
    const root = path.join(top, 'pacing', 'pacing');
    fs.mkdirSync(root, { recursive: true });
    assert.equal(await quietCopy(root, io), null);
    fs.writeFileSync(path.join(top, 'pacing', 'manifest.json'), JSON.stringify({ plugins: [orgEntry] }));
    assert.equal(await quietCopy(root, io), null);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
  // the real plugin folder of this repository
  assert.equal(await quietCopy(plugin, io), null);
});

test('a manifest that cannot be read: the copy runs', async () => {
  for (const manifest of ['{ not json', '', 'null', '[]', '{"plugins":"no"}']) {
    const p = profile({ manifest, list: { plugins: [listed(ORG, 'pacing@Organization library'), listed(UP, 'pacing@My Uploads')] } });
    try { assert.equal(await quietCopy(p.root(UP), io), null, manifest); } finally { p.cleanup(); }
  }
  // a reader that throws, or one with no folders to list
  assert.equal(await quietCopy('C:/x/rpm/a/b/' + UP, { read: () => { throw new Error('denied'); }, list: () => [] }), null);
});

test('the organization copy switched off in the app\'s list: the uploads copy runs; no list to be read: the manifest decides', async () => {
  await withProfile({ manifest: { plugins: [orgEntry, upEntry] },
    list: { plugins: [listed(ORG, 'pacing@Organization library', false), listed(UP, 'pacing@My Uploads')] } }, async p => {
    assert.equal(await quietCopy(p.root(UP), io), null);
  })();
  // a list that does not have the organization copy at all: not installed
  await withProfile({ manifest: { plugins: [orgEntry, upEntry] }, list: { plugins: [listed(UP, 'pacing@My Uploads')] } }, async p => {
    assert.equal(await quietCopy(p.root(UP), io), null);
  })();
  for (const list of [undefined, '{ not json']) {
    await withProfile({ manifest: { plugins: [orgEntry, upEntry] }, list }, async p => {
      assert.match(await quietCopy(p.root(UP), io), /stays quiet\.$/);
    })();
  }
});

test('quietWhy: by the list\'s provenance where the manifest leaves the copy out, and only beside an organization copy of the same name', () => {
  const list = { plugins: [listed(ORG, 'pacing@Organization library'), listed(UP, 'pacing@My Uploads')] };
  assert.match(quietWhy(UP, { plugins: [orgEntry] }, list), /^pacing: this is the My Uploads copy/);
  // another plugin's organization copy says nothing of this one
  assert.equal(quietWhy(UP, { plugins: [{ ...orgEntry, name: 'other' }, upEntry] }, null), null);
  // the copy in no file at all
  assert.equal(quietWhy('plugin_x', { plugins: [orgEntry, upEntry] }, list), null);
  assert.equal(quietWhy(UP, null, null), null);
});

// the SessionStart script from a copy of the plugin in the fake profile
const hookFrom = (s, root, args = []) => {
  fs.cpSync(path.join(plugin, 'skills'), path.join(root, 'skills'), { recursive: true });
  fs.mkdirSync(path.join(root, 'hooks'), { recursive: true });
  fs.copyFileSync(path.join(plugin, 'hooks', 'copy.mjs'), path.join(root, 'hooks', 'copy.mjs'));
  const r = spawnSync(process.execPath, [path.join(root, 'skills', 'pacing', 'scripts', 'hook.mjs'), ...args], {
    cwd: s.project, env: s.env, encoding: 'utf8', input: JSON.stringify({ session_id: 'sess-1', source: 'startup' }) });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

test('hook.mjs in the My Uploads copy prints nothing and writes nothing; in the organization copy it runs', withProfile({
  manifest: { plugins: [orgEntry, upEntry] },
  list: { plugins: [listed(ORG, 'pacing@Organization library'), listed(UP, 'pacing@My Uploads')] },
}, async p => {
  const s = sandbox();
  try {
    for (const args of [[], ['end']]) {
      const up = hookFrom(s, p.root(UP), args);
      assert.deepEqual(up, { code: 0, out: '', err: '' });
      // no settings made, no mark of the session left
      assert.equal(fs.existsSync(s.data), false);
    }
    const org = hookFrom(s, p.root(ORG));
    assert.equal(org.code, 0, org.err);
    assert.match(JSON.parse(org.out).hookSpecificOutput.additionalContext, /# Delegating work \(the pacing plugin\)/);
    assert.equal(s.exists('config.json'), true);
  } finally { s.cleanup(); }
}));
