// Which copy of pacing this is: the My Uploads copy stays quiet (0.9.86).
//
// Each publish to the organization library also puts a "My Uploads" copy of
// pacing on the user's claude.ai shelf, switched on. The desktop app syncs it
// and loads it beside the organization library copy, so two copies ran in
// one session: two of every hook, toast, status line and start line. There
// is no fix upstream (anthropics/claude-code#95157); the user removed the
// copy by hand after every publish. The user's word: "Yes, build it". A copy
// that is not the organization library copy now stays quiet while an
// organization library copy of the same plugin is installed and on: its
// hooks module passes every event on (readings.mjs quietNow) and its command
// hooks print and write nothing (hook.mjs).
//
// The app keeps each synced plugin in rpm/<org>/<account>/<plugin id>/, with
// manifest.json beside them naming each; its marketplaceKind is
// "org_library" for the organization library copy, and anything else is not
// that copy. The app's own list, plugin-list/<org uuid>/<account uuid>/
// plugins.json in the same profile folder, says which copies are on
// (`enabled`) and where each came from (`id`, pacing@My Uploads). The engine
// hands a hooks module no list of the loaded plugins ($.plugin is a name and
// a folder), so these files are read, once per load: manifest.json alone for
// the organization copy, the list too for another copy. In every other case
// (one copy, a --plugin-dir copy, the organization copy itself, no manifest,
// a file that cannot be read) the copy runs as before.
//
// No I/O here: the caller hands its own reading (io), so the hooks module and
// the scripts share the decision.

export const ORG_KIND = 'org_library';
export const UPLOADS = 'My Uploads';

const partsOf = p => String(p || '').replace(/[\\/]+$/, '').split(/[\\/]+/);
const entriesOf = j => (j && Array.isArray(j.plugins) ? j.plugins.filter(p => p && typeof p === 'object') : []);
// pacing@My Uploads -> My Uploads
const marketOf = p => (typeof p.id === 'string' && p.id.includes('@') ? p.id.slice(p.id.lastIndexOf('@') + 1) : null);
// a listed copy's plugin id: the last folder of its installPath
const placeOf = p => (typeof p.installPath === 'string' ? partsOf(p.installPath).at(-1) : null);

// The files that say which copy the one in `root` is: the manifest beside it,
// and where the copy sits in rpm/<org>/<account>/, the folder of the app's
// list with the two names it is found by (null for any other folder).
export const copyFiles = root => {
  const parts = partsOf(root);
  if (parts.length < 2 || !parts.at(-1)) return null;
  const synced = parts.length >= 5 && parts.at(-4) === 'rpm';
  return {
    id: parts.at(-1),
    manifest: parts.slice(0, -1).join('/') + '/manifest.json',
    list: synced ? parts.slice(0, -4).join('/') + '/plugin-list' : null,
    org: synced ? parts.at(-3) : null,
    account: synced ? parts.at(-2) : null,
  };
};

// Why the copy with plugin id `id` stays quiet, or null where it runs.
// `manifest` and `list` are manifest.json and plugins.json as read (null:
// not there or not readable). Quiet: this copy is not the organization
// library copy (its manifest entry's marketplaceKind is another, or the list
// has it from My Uploads), and the manifest names another copy of the same
// name that is: one the list has on, or any where there is no list.
export const quietWhy = (id, manifest, list) => {
  const synced = entriesOf(manifest), listed = list ? entriesOf(list) : null;
  const self = synced.find(p => p.id === id);
  if (self && self.marketplaceKind === ORG_KIND) return null;
  const own = (listed || []).find(p => placeOf(p) === id);
  const from = self ? String(self.marketplaceName || self.marketplaceKind || 'another')
    : own && marketOf(own) === UPLOADS ? UPLOADS : null;
  const name = (self && self.name) || (own && own.name);
  if (!from || !name) return null;
  const on = p => !listed || listed.some(l => placeOf(l) === p.id && l.enabled === true);
  const org = synced.find(p => p.id !== id && p.name === name && p.marketplaceKind === ORG_KIND && on(p));
  return org ? name + ': this is the ' + from + ' copy (' + id + '), and the Organization library copy (' + org.id + ') is on: this copy stays quiet.' : null;
};

// The same from the copy's folder: `io.read(path)` gives a file's text and
// `io.list(dir)` a folder's names (either may be async, and may throw).
// Never throws: anything it cannot tell is null, the copy runs.
export const quietCopy = async (root, io) => {
  try {
    const f = copyFiles(root);
    if (!f) return null;
    const manifest = JSON.parse(await io.read(f.manifest));
    const synced = entriesOf(manifest);
    const self = synced.find(p => p.id === f.id);
    // the organization copy itself, or no organization copy: one read
    if ((self && self.marketplaceKind === ORG_KIND) || !synced.some(p => p.id !== f.id && p.marketplaceKind === ORG_KIND)) return null;
    let list = null;
    if (f.list) {
      try {
        const org = (await io.list(f.list)).find(n => n.startsWith(f.org));
        const account = org && (await io.list(f.list + '/' + org)).find(n => n.startsWith(f.account));
        if (account) list = JSON.parse(await io.read(f.list + '/' + org + '/' + account + '/plugins.json'));
      } catch { list = null; }
    }
    return quietWhy(f.id, manifest, list);
  } catch { return null; }
};
