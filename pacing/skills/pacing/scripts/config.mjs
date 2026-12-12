// The skill's configuration: the ladder of models it balances between and the
// next-session model switch. Everything the user owns (config.json, log.jsonl,
// state.json, BRIEF.local.md) lives in ~/.claude/pacing, outside the plugin
// folder, which an update replaces. The SessionStart hook is declared by the
// plugin itself (hooks/hooks.json), so nothing here touches settings.json.
//   node config.mjs                 show the config (creates it from the defaults on first run)
//   node config.mjs init            create ~/.claude/pacing and config.json if missing; prints
//                                   "created" or "exists", and what else it set up. The start
//                                   hook runs it at a session's start while a file is missing
//                                   (hook.mjs), so nothing is set up by hand
//   node config.mjs set <n> <model> <effort>   change tier n (1 = the session model)
//   node config.mjs add <model> <effort>       append a tier at the bottom
//   node config.mjs remove <n>                 drop tier n (at least two must remain)
//   node config.mjs weight <lastDayWeight>
//   node config.mjs next on|off     let budget.mjs set the default model of new sessions
//   node config.mjs nudge on|off    whether a session that does an agent's work itself is told
//                                   to hand it over (on; a new install starts with it off)
//   node config.mjs premium <model>|none   which model the plan's per-model weekly meter
//                                   belongs to (fable by default); none for a plan without one
//   node config.mjs fallback <model> <effort>|none   the tier that takes the top place while
//                                   the premium model's meter is full (opus high by default)
//   node config.mjs reader <model> <effort>|ladder   the model the reader agent reads at
//                                   (haiku medium by default); ladder: the lowest tier
//   node config.mjs verifier <model> <effort>|ladder   the model the verifier runs plain test
//                                   runs at (haiku medium by default); ladder: the lowest tier
//   node config.mjs autocompact <tokens>|auto|off   the window Claude Code's /autocompact is set
//                                   to at each session start (750k by default): 750000, 750k or
//                                   0.75M, from 100k to 1M; auto: Claude Code's own; off: left alone
//   node config.mjs layout scifi|modern   how the side pane is drawn: Sci Fi (the HUD frame and
//                                   the dial, the default) or Modern (flat sections, solid bars)
//   node config.mjs reset           back to the defaults (the ladder, the weight, the reader, the verifier)
//   node config.mjs json            the config as JSON (for scripts)
//   node config.mjs help [full]     the short help cut from GUIDE.md, or the whole guide
//   node config.mjs apply <command> + <command> + ...   several settings, agent records or
//                                   notes in one run, the config shown once at the end
//   node config.mjs where           the data folder
//   node config.mjs handover new [--project <folder>]    the file a session leaving its work
//                                   writes for the next one, and the headings it holds
//   node config.mjs handover [--project <folder>]        the handovers waiting for a project
//   node config.mjs handover done [file] [--project <folder>]   file them away once picked up
//   node config.mjs notes [--project <folder>]   where the role agents' notes for a project
//                                   are, and how long each file is
//   node config.mjs note <role> <one fact> [--project <folder>]   add a line to a role's notes
//   node config.mjs note <role> --replace <words of a stale line> <the fact now> [--project <folder>]
//                                   put the fact in the place of the one line that holds those words
//   node config.mjs agent <role> <agent id> <model> <effort> <tokens> [--spent <in>,<out>,<read>,<write>] [--project <folder>]
//                                   record a task a role agent finished; the first record of
//                                   an id is a fresh agent, the later ones resumed. --spent:
//                                   what the task spent, its requests summed (saved.mjs). The
//                                   hooks module records every task so; a record without
//                                   --spent of an agent recorded in the last 10 minutes is
//                                   a copy: "already recorded", nothing written
//   node config.mjs agents [--project <folder>]   the kept agents (the latest of each role in
//                                   the last 24 h) and the runs' tokens by role and model
//   node config.mjs start [<role>] [--project <folder>]   all a role agent reads before its first
//                                   task, in one call: BRIEF.md's rules, its notes, the user's
//                                   BRIEF.local.md for the project; without a role, what the
//                                   session pastes into a general-purpose agent's prompt
//   node config.mjs part <done> <total>   an agent's progress through a task in parts: one
//                                   line, nothing written (the hooks module reads the call)
//   node config.mjs first           whether this is a new install (first-run.json, written
//                                   as config.json is created where there was none), and what
//                                   it was given. The hooks module runs the rest:
//   node config.mjs first fit none|keep   the ladder fitted to the plan, once: none sets
//                                   premium none (a plan without a per-model meter)
//   node config.mjs first welcome <session id> [pane|start]   the welcome goes to the first
//                                   session that asks: "welcome: yours" or "welcome: taken"
//   node config.mjs first done      the welcome was dismissed
// Models are the Agent tool's ids; the label is what the user sees.
// A refusal (bad input, an unknown command) is one line on standard output
// and exit code 1, as in every script here: the session and the hooks module
// read one stream.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { MODELS, EFFORTS, checkConfig, tier, defaults as settingDefaults, newInstall, setting, LAYOUTS, AUTO_COMPACT_MIN, AUTO_COMPACT_MAX } from './models.mjs';
import { updateFile, updateJson } from './safe.mjs';
import { claudeDir, dataDir, configFile as file, projectRoot as rootOf, notesDir, handoverDir, agentsLog, pendingHandovers, ageText, readJsonl, agentRuns, agentRows, SAME_RUN, firstRunFile, firstOf, firstRun, claimWelcome } from './paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const localBrief = path.join(dataDir, 'BRIEF.local.md');
// scripts/ -> skills/pacing -> skills -> the plugin root
const manifest = path.join(here, '..', '..', '..', '.claude-plugin', 'plugin.json');
// where the standalone skill kept these files before it became a plugin
const legacyDir = path.join(claudeDir(), 'skills', 'pacing');

const version = () => {
  try { return JSON.parse(fs.readFileSync(manifest, 'utf8')).version; } catch { return 'unknown'; }
};

// a fresh config.json: the defaults (models.mjs, the one place they are) and
// the day it was made
const defaults = () => ({ ...settingDefaults(), installed: new Date().toLocaleDateString('sv-SE') });
// A new install's config.json (0.9.91): made where there was no file at
// all, with the notices off (models.mjs newInstall), and flagged as one in
// first-run.json (paths.mjs, "a new install"). The flag is written first
// and once, so whoever finds the config.json finds the flag; one that
// cannot be written is left out, and the install runs without its welcome.
const fresh = () => {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(firstRunFile, JSON.stringify({ at: new Date().toISOString() }, null, 2) + '\n', { flag: 'wx' });
  } catch { /* there already (the config.json was deleted), or not to be written */ }
  return { ...newInstall(), installed: new Date().toLocaleDateString('sv-SE') };
};
const premiumText = c => (c.premium === undefined ? MODELS[settingDefaults().premium].label + ' (default)' : c.premium === null ? 'none' : MODELS[c.premium] ? MODELS[c.premium].label : c.premium);
const fallbackText = c => {
  const f = setting(c, 'fallback');
  return f === null ? 'none (the remaining tiers move up)' : (MODELS[f.model] ? MODELS[f.model].label : f.model) + ' ' + f.effort + ' takes tier 1';
};

// 750000 -> "750k", 1000000 -> "1M"
const windowText = n => (n >= 1e6 ? n / 1e6 + 'M' : Math.round(n / 1000) + 'k');
const autoCompactText = c => {
  const v = setting(c, 'autoCompact');
  return v === 'off' ? 'off (pacing leaves /autocompact alone)' : v === 'auto' ? 'auto (Claude Code\'s own)'
    : windowText(v) + ' tokens (pacing sets /autocompact to it)';
};
// 750000, 750k or 0.75M as tokens; null for anything else
const windowOf = v => {
  const m = /^(\d+(?:\.\d+)?)([km]?)$/i.exec(String(v || ''));
  return m ? Math.round(Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1)) : null;
};

const readerText = c => {
  const r = setting(c, 'reader');
  return r === 'ladder' ? 'the lowest tier' : (MODELS[r.model] ? MODELS[r.model].label : r.model) + ' ' + r.effort;
};

// a plain run (run the suite, quote what failed) asks little judgment: the
// verifier runs it on a model of its own, like the reader. A check with
// acceptance points to judge stays on the lowest tier.
const verifierText = c => {
  const v = setting(c, 'verifier');
  return v === 'ladder' ? 'the lowest tier' : (MODELS[v.model] ? MODELS[v.model].label : v.model) + ' ' + v.effort;
};

// the file's text as the settings that stand: checked (models.mjs
// checkConfig), and filled where a hand edit took something out
const settingsOf = text => {
  const { cfg: c, problems } = checkConfig(JSON.parse(text));
  const d = defaults();
  if (!c.tiers) c.tiers = d.tiers;
  if (c.lastDayWeight === undefined) c.lastDayWeight = d.lastDayWeight;
  if (c.installed === undefined) c.installed = d.installed;
  return { c, problems };
};
const textOf = c => JSON.stringify(c, null, 2) + '\n';
// what the check of the file found, said once with the command's own answer
let configNotes = [];
const read = () => {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
  let found;
  try { found = settingsOf(text); } catch {
    // a file that does not parse is set aside, never overwritten unseen: the
    // commands go on from the defaults
    fs.copyFileSync(file, file + '.damaged');
    configNotes = ['config.json did not parse: a copy is kept as config.json.damaged, and the defaults are used'];
    return null;
  }
  if (found.problems.length) configNotes = ['config.json: ' + found.problems.join('; ')];
  // A repair, or an older config's primary/fallback pair made a ladder,
  // stands in memory only: a command that reads or records (show, and the
  // agent record after every agent task) writes nothing back. It did, and
  // an older installed copy, which does not know a newer model or effort,
  // would so take a tier the user set out of the file, and with fewer than
  // two left write the defaults. A command that changes a setting writes the
  // repair with its change (mutate).
  return found.c;
};
// Every setting is made on the file as it is when it is written, so a
// command another session ran in between is kept (safe.mjs). `fn` changes
// the settings it is handed, or returns new ones; it may run again on fresh
// content, and a refusal inside it (fail) ends the command before any write.
const mutate = fn => {
  let out;
  updateFile(file, text => {
    let c = null;
    if (text !== null) { try { c = settingsOf(text).c; } catch { c = null; } }
    // no file: a new install; one that does not parse: the defaults, as before
    if (!c) c = text === null ? fresh() : defaults();
    out = fn(c) || c;
    return textOf(out);
  });
  cfg = out;
};

// One source: the short help is cut from GUIDE.md, the parts between
// <!-- help --> and <!-- /help -->, so the two cannot drift. Its last part
// names the five commands a user needs (0.9.81: it listed every one, about
// thirty); the rest work as before and are in the guide's command table.
const shortHelp = () => {
  const guide = fs.readFileSync(path.join(here, '..', 'GUIDE.md'), 'utf8');
  // blank lines trimmed, not spaces: an indented line is a code line
  const parts = [...guide.matchAll(/<!-- help -->([\s\S]*?)<!-- \/help -->/g)].map(m => m[1].replace(/^\s*\n|\s+$/g, ''));
  return ['Pacing, the short help (`/pacing-guide` shows the whole guide, with every command; where Claude Code lacks that command, `/pacing help full`).', ...parts].join('\n\n');
};

const ROLE = ['the session: judgment work', 'subagents: routine work', 'subagents: bulky output'];
const show = c => {
  c.tiers.forEach((t, i) => {
    const role = ROLE[Math.min(i, ROLE.length - 1)] + (i >= ROLE.length ? ' (lower)' : '');
    console.log('tier ' + (i + 1) + '  ' + (t.label + ' ' + t.effort).padEnd(20) + ' [' + t.model + ']  ' + role);
  });
  console.log('last day weight: ' + c.lastDayWeight + '  (installed ' + c.installed + ', plugin ' + version() + ')');
  // off the ladder (the default since 0.9.66) the model runs as subagents
  // alone, by the room in its meter, and the fallback has nothing to replace
  const prem = setting(c, 'premium');
  const premOff = prem && MODELS[prem] && !c.tiers.some(t => t.model === prem);
  console.log('per-model meter: ' + premiumText(c) + (premOff
    ? '; above the ladder: subagents at tier 1\'s effort, more work the more room its meter has'
    : '; when it is full: ' + fallbackText(c)));
  console.log('reader agent: ' + readerText(c) + ' (bulky reading)');
  console.log('verifier agent: ' + verifierText(c) + ' (plain test runs; checks to judge: the lowest tier)');
  console.log('next-session model switch: ' + (c.setNextModel === false ? 'off' : 'on'));
  console.log('toasts about running subagents: ' + (c.agentNotices === false ? 'off' : 'on'));
  console.log('offers to switch this session to the recommended model or effort: ' + (c.switchAsk === false ? 'off' : 'on'));
  console.log('role agents held to the routing\'s model and effort: ' + (c.enforceRouting === false ? 'off' : 'on'));
  console.log('nudge when the session does an agent\'s work itself: ' + (c.workNudge === false ? 'off' : 'on'));
  console.log('auto-compact window: ' + autoCompactText(c));
  console.log('pane layout: ' + (setting(c, 'layout') === 'modern' ? 'Modern' : 'Sci Fi'));
  console.log('Models this session in the pane: ' + (c.paneModels === true ? 'on' : 'off'));
  console.log('data folder: ' + dataDir);
};
const fail = m => { console.log(m); process.exit(1); };
// what compact on|off answers since the offers to compact went
const COMPACT_GONE = 'pacing no longer offers to compact (0.9.95): compact on and compact off change nothing; type /compact when you want to compact.';
const checkModel = m => { if (!MODELS[m]) fail('model must be one of ' + Object.keys(MODELS).join(', ')); };
const checkEffort = e => { if (!EFFORTS.includes(e)) fail('effort must be one of ' + EFFORTS.join(', ')); };
const tierNo = (c, a) => { const n = Number(a); if (!(Number.isInteger(n) && n >= 1 && n <= c.tiers.length)) fail('tier must be 1 to ' + c.tiers.length); return n; };

// ---- the role agents' notes: one file per project and role, in the data
//      folder. A retained agent ends with its session; what it learned that
//      the next one would have to find again goes here, a line per fact. ----
const ROLES = ['reader', 'implementer', 'verifier', 'researcher'];
const argv = process.argv.slice(2);
// the words as they were given: `apply` hands each of its commands its own
const given = [...argv];
const projectAt = argv.indexOf('--project');
// --project without a folder (the last word, or another flag after it) fell
// back to the folder the command ran in without a word: refused
if (projectAt >= 0 && (!argv[projectAt + 1] || argv[projectAt + 1].startsWith('--'))) fail('--project needs a folder: --project "<project folder>"');
const projectArg = projectAt >= 0 ? argv.splice(projectAt, 2)[1] : null;
const replaceAt = argv.indexOf('--replace');
const replaceArg = replaceAt >= 0 ? argv.splice(replaceAt, 2)[1] : null;
// the project is the repository the command runs in, or the one --project names
const projectRoot = () => rootOf(projectArg);
// what a handover holds, in this order; the session that leaves writes it
const HANDOVER_HEADINGS = ['Goal', 'State: done, verified, not verified', 'Decisions and why', 'Open items, in order', 'Files and commands', 'Ruled out and traps'];
const noteLines = f => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(l => l.startsWith('- ')) : []);
const withoutDate = l => l.slice(2).replace(/ \(\d{4}-\d{2}-\d{2}\)$/, '');
// The user's BRIEF.local.md as it applies to one project: its general
// additions and anything else it holds, with the blocks of other projects
// left out (a block is a "### <folder>" heading under "## Project blocks", or
// names its folder in "Project rules (<folder>):"). A file without "## "
// headings is given whole.
const localFor = root => {
  let text;
  try { text = fs.readFileSync(localBrief, 'utf8').replace(/\r\n/g, '\n'); } catch { return 'BRIEF.local.md: none (' + localBrief + ').'; }
  const lines = text.split('\n');
  const first = lines.findIndex(l => l.startsWith('## '));
  const ours = folder => {
    if (!path.isAbsolute(folder)) return false;
    const rel = path.relative(path.resolve(folder), root);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  };
  const kept = [];
  if (first < 0) kept.push(...lines);
  else {
    let inBlocks = false, block = null, found = 0;
    const close = () => {
      if (!block) return;
      const named = [block[0].slice(4).trim(), ...block.flatMap(l => { const m = /^\s*Project rules \((.+)\):\s*$/.exec(l); return m ? [m[1]] : []; })];
      if (named.some(ours)) { kept.push(...block); found++; }
      block = null;
    };
    const leave = () => { close(); if (inBlocks && !found) kept.push('', '(none for this project)', ''); inBlocks = false; };
    for (const l of lines.slice(first)) {
      if (l.startsWith('## ')) { leave(); inBlocks = /^## Project blocks/i.test(l); kept.push(l); } else if (inBlocks && l.startsWith('### ')) { close(); block = [l]; } else if (block) block.push(l);
      else kept.push(l);
    }
    leave();
  }
  // nothing but headings, fences and empty bullets: the template as created
  const said = kept.some(l => { const t = l.trim(); return t && !t.startsWith('#') && !t.startsWith('```') && t !== '-' && t !== '(none for this project)' && !/^Project rules \(.*\):$/.test(t); });
  if (!said) return 'BRIEF.local.md: no rules for this project (' + localBrief + ').';
  return 'The user\'s own rules (' + localBrief + ', the blocks for this project):\n' + kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

// ---- the kept agents: a session whose history was summarised has lost the
//      ids it kept, and nobody knows what a kept agent costs against a fresh
//      one. Each finished task is a line in agents/<project>.jsonl. ----
// A kept agent's whole history is re-sent with every task, so after this
// many tasks, or a notification this large, the next task goes to a fresh
// one (SKILL.md, "Retain them"). The totals below are what tunes them.
const KEEP_TASKS = 5, KEEP_TOKENS = 150000, KEPT_HOURS = 24;
// Resuming is not cheaper as such (0.9.77, the recorded runs: a verifier 24k
// tokens fresh against 61k resumed, an Opus 5.5 high implementer 184k against
// 207k). So the verifier and the researcher, whose tasks rarely build on the
// one before, start fresh by default, and any role does where its own
// recorded averages (the same model and effort) show a fresh run cheaper:
// one fresh run and three resumed ones at least, the resumed ones a tenth dearer.
const FRESH_ROLES = ['verifier', 'researcher'];
const BUILDS = 'keep this one only for a task that builds on its last';
const mean = l => l.reduce((x, n) => x + n, 0) / l.length;
const cheaperFresh = (runs, role, model, effort) => {
  const mine = runs.filter(r => r.role === role && r.model === model && r.effort === effort);
  const fresh = mine.filter(r => !r.resumed).map(r => r.tokens), resumed = mine.filter(r => r.resumed).map(r => r.tokens);
  return fresh.length >= 1 && resumed.length >= 3 && mean(resumed) >= mean(fresh) * 1.1 ? { fresh: mean(fresh), resumed: mean(resumed) } : null;
};
// every run once: a copy recorded by hand beside the hooks module's row is
// left out (paths.mjs agentRuns), so the five tasks and the averages count runs;
// the hooks module's row may be in another project's file (agentRows)
const readRuns = f => agentRuns(readJsonl(f).rows, agentRows());
// 84000, 84k or 84.5k
const parseTokens = v => { const m = /^(\d+(?:\.\d+)?)(k?)$/i.exec(String(v || '')); return m ? Math.round(Number(m[1]) * (m[2] ? 1000 : 1)) : null; };
const kTok = n => (n >= 1000 ? Math.round(n / 1000) + 'k' : String(n));
const agoText = t => { const h = (Date.now() - Date.parse(t)) / 3600000; return h < 1 ? Math.max(0, Math.round(h * 60)) + ' min ago' : Math.round(h) + ' h ago'; };
const modelText = r => (MODELS[r.model] ? MODELS[r.model].label : r.model) + ' ' + r.effort;

const [cmd, a, b, d] = argv;
// an agent's start-up and its progress lines need no settings, and must not
// add a note about config.json to their answer
let cfg = cmd === 'start' || cmd === 'part' ? null : read();
process.on('exit', () => { for (const n of configNotes) console.log(n); });
// Several commands in one run. Every tool call a session makes re-reads its
// whole history, so a setup that writes eight settings, or three agent
// records after a batch of tasks, is one call this way and not eight.
if (cmd === 'apply') {
  const APPLY = ['set', 'add', 'remove', 'weight', 'next', 'compact', 'notify', 'switch', 'enforce', 'nudge', 'models', 'layout', 'autocompact', 'premium', 'fallback', 'reader', 'verifier', 'agent', 'note'];
  // The commands are cut from the words as given, not from argv, which has
  // lost --project and --replace by now: a note's --replace stays with its
  // note (without it the note was added and the stale line left), and a
  // --project stays with its command. One named anywhere in the run counts
  // for every command that names none (the first, where several are named).
  const groups = [];
  let cur = [];
  const from = given.indexOf('apply');
  for (const w of given.slice(from + 1)) { if (w === '+') { if (cur.length) groups.push(cur); cur = []; } else cur.push(w); }
  if (cur.length) groups.push(cur);
  if (!groups.length) fail('apply <command> + <command> + ...   (' + APPLY.join(', ') + ')');
  const projectOf = g => { const i = g.indexOf('--project'); return i >= 0 && g[i + 1] !== undefined ? g[i + 1] : null; };
  // a command's own words, its flags aside
  const bare = g => { const c = [...g]; for (const f of ['--project', '--replace']) { const i = c.indexOf(f); if (i >= 0) c.splice(i, 2); } return c; };
  const unknown = groups.find(g => !APPLY.includes(bare(g)[0]));
  if (unknown) fail('apply takes ' + APPLY.join(', ') + '; not ' + (bare(unknown)[0] || unknown.join(' ')));
  const shared = [given.slice(0, from), ...groups].map(projectOf).find(Boolean) || null;
  let settings = false;
  for (const g of groups) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...g, ...(shared && !g.includes('--project') ? ['--project', shared] : [])], { encoding: 'utf8' });
    if (r.status !== 0) {
      console.log(g.join(' ') + ': ' + (r.stdout + r.stderr).trim());
      fail('stopped there: the commands before it were applied, the ones after it were not');
    }
    // an agent record or a note answers in a line of its own; a setting shows
    // the whole config, once at the end
    // (and compact, which sets nothing since 0.9.95: its one line)
    if (['agent', 'note', 'compact'].includes(bare(g)[0])) process.stdout.write(r.stdout);
    else settings = true;
  }
  configNotes = [];
  if (settings) show(read());
  process.exit(0);
}

switch (cmd || 'show') {
  case 'show':
    if (!cfg) { mutate(() => {}); console.log('config.json created from the defaults'); }
    show(cfg);
    break;
  case 'json':
    if (!cfg) mutate(() => {});
    console.log(JSON.stringify(cfg));
    break;
  case 'help': {
    // Printed text costs output tokens, so the whole guide (about 2 600
    // words) only on `help full`; the skill sends the user to /pacing-guide
    // for it where the hooks module answers that without the model.
    if (a !== undefined && a !== 'full') fail('help | help full');
    if (a === 'full') { console.log(fs.readFileSync(path.join(here, '..', 'GUIDE.md'), 'utf8').replace(/<!-- \/?help -->/g, '')); break; }
    console.log(shortHelp());
    break;
  }
  case 'where':
    console.log(dataDir);
    break;
  case 'handover': {
    // A session that has grown long leaves its work to a new one: `new` gives
    // the file to write, the SessionStart hook names it to the next session of
    // the project, and `done` files it away once the work is picked up.
    const root = projectRoot(), dir = handoverDir(root);
    if (a === 'new') {
      fs.mkdirSync(dir, { recursive: true });
      const t = new Date(), p2 = n => String(n).padStart(2, '0');
      const stamp = t.getFullYear() + '-' + p2(t.getMonth() + 1) + '-' + p2(t.getDate()) + '-' + p2(t.getHours()) + p2(t.getMinutes());
      // The name is reserved by an empty marker made with the exclusive flag
      // (<name>.new, which no session takes for a handover): two sessions
      // asking in the same minute get two names. Markers older than a day,
      // their handover long written or given up, are cleared.
      for (const old of fs.readdirSync(dir).filter(n => n.endsWith('.md.new'))) {
        try { if (Date.now() - fs.statSync(path.join(dir, old)).mtimeMs > 24 * 3600000) fs.unlinkSync(path.join(dir, old)); } catch { /* another session cleared it */ }
      }
      let f = path.join(dir, stamp + '.md');
      for (let i = 2; ; i++) {
        if (!fs.existsSync(f)) { try { fs.closeSync(fs.openSync(f + '.new', 'wx')); break; } catch (e) { if (e.code !== 'EEXIST') throw e; } }
        f = path.join(dir, stamp + '-' + i + '.md');
      }
      console.log('write the handover to: ' + f);
      console.log('headings: ' + HANDOVER_HEADINGS.join(' | '));
      break;
    }
    if (a === 'done') {
      const pending = pendingHandovers(root);
      const which = b ? pending.filter(f => path.resolve(f) === path.resolve(b) || path.basename(f) === b) : pending;
      if (!which.length) { console.log(b ? 'no waiting handover named ' + b : 'no handover is waiting for ' + root); break; }
      fs.mkdirSync(path.join(dir, 'done'), { recursive: true });
      for (const f of which) {
        // two sessions filing the same handover away: one claims it, the
        // other finds it claimed or gone. The claim is a hard link into done/,
        // made or refused at once (EEXIST); a rename alone let three sessions
        // at once all succeed on Windows. Where links are not supported, a
        // rename.
        const to = path.join(dir, 'done', path.basename(f));
        try {
          try { fs.linkSync(f, to); } catch (e) {
            if (!['EPERM', 'ENOTSUP', 'EXDEV', 'ENOSYS'].includes(e.code)) throw e;
            fs.renameSync(f, to);
          }
          try { fs.unlinkSync(f); } catch (e) { if (e.code !== 'ENOENT') throw e; }
        } catch (e) {
          if (e.code !== 'ENOENT' && e.code !== 'EEXIST') throw e;
          console.log('already picked up: ' + path.basename(f));
          continue;
        }
        try { fs.unlinkSync(f + '.new'); } catch { /* no marker, or an older handover */ }
        console.log('picked up: ' + path.basename(f) + ' (kept in ' + path.join(dir, 'done') + ')');
      }
      break;
    }
    if (a) fail('usage: handover | handover new | handover done [file]');
    const pending = pendingHandovers(root);
    if (!pending.length) { console.log('no handover is waiting for ' + root); break; }
    console.log('waiting for ' + root + ':');
    for (const f of pending) console.log('  ' + f + '  (' + ageText(f) + ')');
    break;
  }
  case 'notes': {
    const root = projectRoot(), dir = notesDir(root);
    console.log('notes for ' + root + ': ' + dir);
    for (const r of ROLES) {
      const n = noteLines(path.join(dir, r + '.md')).length;
      console.log('  ' + r.padEnd(12) + (n ? String(n).padStart(3) + ' lines  ' : ' none yet  ') + path.join(dir, r + '.md'));
    }
    break;
  }
  case 'note': {
    if (!ROLES.includes(a)) fail('role must be one of ' + ROLES.join(', '));
    const text = argv.slice(2).join(' ').replace(/\s+/g, ' ').trim();
    if (!text) fail('usage: note <role> "<one durable fact>"');
    if (text.length > 300) fail('one fact, one line: at most 300 characters (this one has ' + text.length + ')');
    const root = projectRoot(), dir = notesDir(root), f = path.join(dir, a + '.md');
    const dated = '- ' + text + ' (' + new Date().toLocaleDateString('sv-SE') + ')';
    // a fact that changed takes the place of its old line, so the file never
    // holds two lines that contradict each other
    if (replaceAt >= 0) {
      const words = String(replaceArg || '').toLowerCase().trim();
      if (!words) fail('usage: note <role> --replace "<a few words of the stale line>" "<the fact as it is now>"');
      if (!fs.existsSync(f)) fail('no notes yet in ' + f + ': nothing to replace');
      // the whole file is rewritten: on the file as it is at that moment, so
      // a line another agent added meanwhile is kept (safe.mjs)
      updateFile(f, now => {
        if (now === null) fail('no notes yet in ' + f + ': nothing to replace');
        const all = now.split(/\r?\n/);
        const hits = all.map((l, i) => (l.startsWith('- ') && l.toLowerCase().includes(words) ? i : -1)).filter(i => i >= 0);
        if (hits.length !== 1) {
          fail(hits.length ? hits.length + ' lines hold "' + replaceArg + '": give more of the stale line\'s words'
            : 'no line holds "' + replaceArg + '": read ' + f + ' and quote the stale line');
        }
        all[hits[0]] = dated;
        return all.join('\n');
      });
      console.log('replaced in ' + f + ' (' + noteLines(f).length + ' lines)');
      break;
    }
    // the header and the check for a line already there are made on the file
    // as it is when it is written: two agents noting at once both keep their line
    let count = 0, already = false;
    updateFile(f, now => {
      const head = now !== null ? now : ['# ' + a + ' notes for ' + root, '',
        'What the next ' + a + ' agent in this project would otherwise have to find again.',
        'One fact per line; edit or remove a line that went stale.', '', ''].join('\n');
      const lines = head.split(/\r?\n/).filter(l => l.startsWith('- '));
      already = lines.some(l => withoutDate(l) === text);
      count = lines.length + 1;
      return already ? null : head + (head.endsWith('\n') ? '' : '\n') + dated + '\n';
    });
    if (already) { console.log('already noted'); break; }
    console.log('noted in ' + f + ' (' + count + ' lines)'
      + (count > 60 ? '; over 60 lines: say so in your report, the file needs consolidating' : ''));
    break;
  }
  case 'agent': {
    if (!ROLES.includes(a)) fail('role must be one of ' + ROLES.join(', '));
    // what the task spent, every request of its run summed: input, output,
    // cache read, cache write; kept only when all four are whole numbers
    const spentAt = argv.indexOf('--spent');
    const spentArg = spentAt > 1 ? argv.splice(spentAt, 2)[1] : null;
    const split = /^(\d+),(\d+),(\d+),(\d+)$/.exec(String(spentArg || ''));
    const spent = split ? { in: +split[1], out: +split[2], read: +split[3], write: +split[4] } : null;
    const [id, model, effort, tokText] = argv.slice(2);
    if (argv.length !== 6) fail('usage: agent <role> <agent id> <model> <effort> <tokens> [--spent <in>,<out>,<read>,<write>]');
    checkModel(model); checkEffort(effort);
    const tokens = parseTokens(tokText);
    if (tokens === null) fail('tokens must be a number, such as 84000 or 84k');
    const f = agentsLog(projectRoot());
    const rows = readJsonl(f).rows, at = Date.now();
    // The hooks module records every finished task, with what it spent. A
    // record without that, of an agent with a row under SAME_RUN old, is the
    // same task recorded again by hand: nothing is written (0.9.81: 30 of 95
    // rows were such copies). One with --spent is a run of its own, however
    // soon after the last: a kept agent's next task can end within the minute.
    // The row may be in any project's file (0.9.82: the module's row went to
    // one project's file, the record by hand to another's).
    const every = agentRows();
    if (!spent && [...rows, ...every].some(r => r.id === id && Math.abs(at - Date.parse(r.t)) < SAME_RUN)) {
      console.log('already recorded: ' + a + ' ' + id + ' (a record of it is under ' + SAME_RUN / 60000 + ' min old); nothing written');
      break;
    }
    const entry = { t: new Date(at).toISOString(), role: a, id, model, effort, tokens, resumed: false, ...(spent ? { spent } : {}) };
    // the runs with this one among them, each counted once (agentRuns: a
    // copy here of a row the module wrote to another project's file is none)
    const runs = agentRuns([...rows, entry], every);
    const tasks = runs.filter(r => r.id === id).length;
    entry.resumed = tasks > 1;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify(entry) + '\n');
    const full = tasks >= KEEP_TASKS || tokens >= KEEP_TOKENS;
    const less = cheaperFresh(runs, a, model, effort);
    // one sentence, without a closing bracket inside: the hooks module hands
    // it to the session as it stands (readings.mjs freshOf)
    const why = full ? KEEP_TASKS + ' tasks or ' + kTok(KEEP_TOKENS) + ' tokens reached'
      : less ? 'fresh is cheaper for this role, ' + kTok(Math.round(less.fresh)) + ' tokens a run against ' + kTok(Math.round(less.resumed)) + ' resumed; ' + BUILDS
        : FRESH_ROLES.includes(a) ? 'a ' + a + ' starts fresh by default; ' + BUILDS : null;
    console.log('recorded: ' + a + ' ' + id + ', task ' + tasks + ', ' + kTok(tokens) + ' tokens'
      + (why ? '; the next ' + a + ' task goes to a fresh agent (' + why + ')' : ''));
    break;
  }
  case 'agents': {
    const root = projectRoot(), runs = readRuns(agentsLog(root));
    if (!runs.length) { console.log('no role agent recorded for ' + root); break; }
    const since = Date.now() - KEPT_HOURS * 3600000;
    console.log('kept agents for ' + root + ' (the latest of each role, last ' + KEPT_HOURS + ' h):');
    for (const r of ROLES) {
      const last = runs.filter(x => x.role === r && Date.parse(x.t) >= since).pop();
      if (!last) { console.log('  ' + r.padEnd(12) + 'none'); continue; }
      const tasks = runs.filter(x => x.id === last.id).length;
      const full = tasks >= KEEP_TASKS || last.tokens >= KEEP_TOKENS;
      const less = cheaperFresh(runs, r, last.model, last.effort);
      console.log('  ' + r.padEnd(12) + last.id + '  ' + modelText(last) + ', ' + tasks + (tasks === 1 ? ' task, ' : ' tasks, ')
        + kTok(last.tokens) + ' tokens last, ' + agoText(last.t) + (full ? '; next task: a fresh one'
          : less ? '; next task: a fresh one (fresh is cheaper), unless it builds on the last'
            : FRESH_ROLES.includes(r) ? '; next task: a fresh one, unless it builds on the last' : ''));
    }
    // what a fresh start costs against a resumed task, per role and model
    const groups = new Map();
    for (const x of runs) {
      const key = x.role + '\t' + modelText(x);
      const g = groups.get(key) || { role: x.role, model: modelText(x), fresh: [], resumed: [] };
      (x.resumed ? g.resumed : g.fresh).push(x.tokens);
      groups.set(key, g);
    }
    const sum = l => l.reduce((s, n) => s + n, 0);
    const avg = l => (l.length ? kTok(Math.round(sum(l) / l.length)) : '-');
    const rows = [['role', 'model', 'runs', 'fresh', 'resumed', 'tokens', 'avg fresh', 'avg resumed']];
    for (const g of groups.values()) {
      rows.push([g.role, g.model, String(g.fresh.length + g.resumed.length), String(g.fresh.length), String(g.resumed.length),
        kTok(sum(g.fresh) + sum(g.resumed)), avg(g.fresh), avg(g.resumed)]);
    }
    const w = rows[0].map((_, c) => Math.max(...rows.map(r => r[c].length)));
    console.log('');
    console.log('runs since ' + runs[0].t.slice(0, 10) + ', by role and model:');
    for (const r of rows) console.log('  ' + r.map((v, c) => (c < 2 ? v.padEnd(w[c]) : v.padStart(w[c]))).join('  '));
    // where the averages show it: a fresh agent is the cheaper one
    for (const g of groups.values()) {
      if (g.fresh.length >= 1 && g.resumed.length >= 3 && mean(g.resumed) >= mean(g.fresh) * 1.1) {
        console.log('  fresh is cheaper: ' + g.role + ' on ' + g.model + ', ' + avg(g.fresh) + ' tokens a run against ' + avg(g.resumed) + ' resumed; keep one only for a task that builds on its last');
      }
    }
    break;
  }
  case 'start': {
    // Everything an agent reads before its first task, in one call: every
    // tool call re-reads the agent's whole context, and a start used to make
    // three or four (agents/*.md, "Before your first task").
    if (a !== undefined && !ROLES.includes(a)) fail('usage: start [<role>] --project "<project folder>"; role: ' + ROLES.join(', '));
    const root = projectRoot();
    const out = [];
    // BRIEF.md is the one source of the rules: section 1 for every subagent,
    // section 3 for the role agents, with the role, the project and this
    // script's path filled in
    const brief = fs.readFileSync(path.join(here, '..', 'BRIEF.md'), 'utf8').replace(/\r\n/g, '\n');
    const section = n => (brief.match(new RegExp('^## ' + n + '\\..*\\n[\\s\\S]*?^```\\n([\\s\\S]*?)^```', 'm')) || [])[1] || '';
    const self = fileURLToPath(import.meta.url).replace(/\\/g, '/');
    const fill = t => t.replace(/\$\{CLAUDE_PLUGIN_ROOT\}\/skills\/pacing\/scripts\/config\.mjs/g, self)
      .replace(/<role>/g, a).replace(/<project folder>/g, root).trimEnd();
    out.push((a ? 'Pacing start-up for the ' + a : 'Pacing brief for a subagent') + ', project ' + root
      + '. Follow all of it; the project\'s own CLAUDE.md rules come first.', '', section(1).trimEnd());
    if (a) {
      const f = path.join(notesDir(root), a + '.md'), lines = noteLines(f);
      out.push('', fill(section(3)), '', lines.length ? 'Your notes (' + f + '):\n' + lines.join('\n') : 'Your notes: none yet (' + f + ').');
    }
    out.push('', localFor(root));
    console.log(out.join('\n'));
    break;
  }
  case 'part': {
    // An agent's progress through a task in parts (BRIEF.md section 3). The
    // hooks module reads the call from the agent's own tool use and shows it;
    // the command only answers, and writes nothing.
    const whole = v => /^\d+$/.test(String(v));
    if (argv.length !== 3 || !whole(a) || !whole(b) || Number(b) < 1 || Number(a) > Number(b)) fail('usage: part <done> <total>, whole numbers with done at most total (part 0 4 at the start, part 1 4 after the first)');
    console.log('part ' + Number(a) + ' of ' + Number(b));
    break;
  }
  case 'first': {
    // What a new install is given once (paths.mjs, "a new install"). Where
    // the install is not new, or the thing was given already, one line says
    // so and nothing is written.
    const flag = firstRun();
    if (a === undefined) {
      console.log(!flag ? 'not a new install: no first-run.json in ' + dataDir
        : 'new install since ' + flag.at + ': ladder ' + (flag.fitted ? (flag.fitted === 'none' ? 'fitted, premium none' : 'fitted, kept') : 'not fitted yet')
          + ', welcome ' + (!flag.welcome ? 'not shown yet' : (flag.welcome.by === 'start' ? 'said by the start line' : 'in the pane') + (flag.welcome.done ? ', done' : '')));
      break;
    }
    if (a === 'fit') {
      if (argv.length !== 3 || (b !== 'none' && b !== 'keep')) fail('first fit none | first fit keep');
      if (!flag) { console.log('not a new install: nothing fitted'); break; }
      // premium none only over the default: a model the user chose for the
      // meter already, or none, stays
      const none = b === 'none' && setting(cfg, 'premium') === settingDefaults().premium;
      let mine = false;
      updateJson(firstRunFile, cur => {
        const now = firstOf(cur);
        mine = !!now && !now.fitted;
        return mine ? { ...now, fitted: none ? 'none' : 'kept' } : null;
      });
      if (!mine) { console.log('already fitted'); break; }
      if (none) mutate(c => { c.premium = null; });
      console.log(none ? 'fitted: premium none (the plan has no per-model weekly meter)' : 'fitted: kept (the per-model meter stays ' + premiumText(cfg || {}) + ')');
      break;
    }
    if (a === 'welcome') {
      if (!b || argv.length > 4 || (d !== undefined && d !== 'pane' && d !== 'start')) fail('first welcome <session id> [pane|start]');
      console.log(claimWelcome(updateJson, b, d || 'pane', { done: d === 'start' }) ? 'welcome: yours' : flag ? 'welcome: taken' : 'not a new install: no welcome');
      break;
    }
    if (a === 'done') {
      updateJson(firstRunFile, cur => {
        const now = firstOf(cur);
        return now && now.welcome && !now.welcome.done ? { ...now, welcome: { ...now.welcome, done: new Date().toISOString() } } : null;
      });
      console.log('welcome: done');
      break;
    }
    fail('first | first fit none|keep | first welcome <session id> [pane|start] | first done');
    break;
  }
  case 'init': {
    fs.mkdirSync(dataDir, { recursive: true });
    if (cfg) {
      console.log('exists');
    } else {
      // a machine that ran the standalone skill keeps its ladder, readings and
      // rules. Each line is a sentence the session passes on as it stands.
      // Each file only where the data folder has none: the readings logged
      // here since (the plugin's, with no config.json yet) are never written
      // over by the older ones. The exclusive flag: of two first runs at
      // once, one copies it.
      const legacy = ['config.json', 'log.jsonl', 'state.json', 'BRIEF.local.md'].filter(f => {
        try { fs.copyFileSync(path.join(legacyDir, f), path.join(dataDir, f), fs.constants.COPYFILE_EXCL); return true; } catch (e) {
          if (e.code === 'ENOENT' || e.code === 'EEXIST') return false;
          throw e;
        }
      });
      if (legacy.length) {
        console.log('migrated ' + legacy.join(', ') + ' from ' + legacyDir + ': the earlier standalone skill\'s files were taken over (the originals are still there).');
        cfg = read();
      }
      if (!cfg) mutate(() => {});
      console.log('created: pacing is set up in ' + dataDir + '.');
    }
    // the user's own subagent rules, outside the plugin folder
    if (!fs.existsSync(localBrief)) {
      let made = true;
      try { fs.writeFileSync(localBrief, [
        '# Local brief (this machine only)', '',
        'Blocks pasted into subagent prompts after the general rules of BRIEF.md.',
        'See BRIEF.md section 2 for the template.', '',
        '## General additions', '', '```', '- ', '```', '',
        '## Project blocks', '', '### <project folder>', '', '```', 'Project rules (<project folder>):', '- ', '```', '',
      // the exclusive flag: of two first runs at once, one creates it
      ].join('\n'), { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; made = false; }
      if (made) console.log('BRIEF.local.md created in ' + dataDir + ': your own rules for subagents go there.');
    }
    break;
  }
  case 'set': {
    mutate(cfg => {
      const n = tierNo(cfg, a); checkModel(b); checkEffort(d);
      cfg.tiers[n - 1] = tier(b, d);
    }); show(cfg);
    break;
  }
  case 'add': {
    mutate(cfg => {
      checkModel(a); checkEffort(b);
      if (cfg.tiers.length >= 6) fail('six tiers is the most');
      cfg.tiers.push(tier(a, b));
    }); show(cfg);
    break;
  }
  case 'remove': {
    mutate(cfg => {
      const n = tierNo(cfg, a);
      if (cfg.tiers.length <= 2) fail('two tiers must remain');
      cfg.tiers.splice(n - 1, 1);
    }); show(cfg);
    break;
  }
  case 'weight': {
    mutate(cfg => {
      const w = Number(a);
      if (!(w >= 1 && w <= 3)) fail('weight must be a number from 1 to 3');
      cfg.lastDayWeight = w;
    }); show(cfg);
    break;
  }
  case 'next': {
    mutate(cfg => {
      if (a !== 'on' && a !== 'off') fail('next on | next off');
      cfg.setNextModel = a === 'on';
    }); show(cfg);
    break;
  }
  case 'switch': {
    mutate(cfg => {
      if (a !== 'on' && a !== 'off') fail('switch on | switch off');
      cfg.switchAsk = a === 'on';
    }); show(cfg);
    break;
  }
  case 'enforce': {
    mutate(cfg => {
      if (a !== 'on' && a !== 'off') fail('enforce on | enforce off');
      cfg.enforceRouting = a === 'on';
    }); show(cfg);
    break;
  }
  // the line a session gets when it does an agent's work itself (workNudge,
  // 0.9.91; until then enforce alone turned it off, with the hold)
  case 'nudge': {
    mutate(cfg => {
      if (a !== 'on' && a !== 'off') fail('nudge on | nudge off');
      cfg.workNudge = a === 'on';
    }); show(cfg);
    break;
  }
  case 'notify': {
    mutate(cfg => {
      if (a !== 'on' && a !== 'off') fail('notify on | notify off');
      cfg.agentNotices = a === 'on';
    }); show(cfg);
    break;
  }
  // The offers to compact went (0.9.95, the user's word: "remove compact
  // now"): compact on and compact off, from an older setup or habit, answer
  // so and change nothing. A config.json's compactAsk is ignored (RETIRED).
  case 'compact': {
    console.log(COMPACT_GONE);
    break;
  }
  // the pane's Models this session: hidden unless set on (paneModels; the
  // user's word, 0.9.66: hidden by default, shown by command)
  case 'models': {
    mutate(cfg => {
      if (a !== 'on' && a !== 'off') fail('models on | models off');
      if (a === 'on') cfg.paneModels = true; else delete cfg.paneModels;
    }); show(cfg);
    break;
  }
  // the pane's layout (0.9.91, the user's word: a choice at the first
  // install and a setting that can be changed)
  case 'layout': {
    mutate(cfg => {
      if (!LAYOUTS.includes(a) || argv.length !== 2) fail('layout scifi | layout modern');
      cfg.layout = a;
    }); show(cfg);
    break;
  }
  case 'autocompact': {
    mutate(cfg => {
      const usage = 'autocompact <tokens> | auto | off: a window from 100k to 1M, such as 750000, 750k or 0.75M';
      if (argv.length !== 2) fail(usage);
      const w = a.toLowerCase();
      if (w === 'auto' || w === 'off') { cfg.autoCompact = w; return; }
      const n = windowOf(a);
      if (n === null) fail(usage + '; not ' + a);
      if (n < AUTO_COMPACT_MIN || n > AUTO_COMPACT_MAX) fail('the auto-compact window must be from 100k to 1M tokens, not ' + a);
      cfg.autoCompact = n;
    }); show(cfg);
    break;
  }
  case 'premium': {
    mutate(cfg => {
      if (a === undefined) fail('premium <model> | premium none');
      if (a === 'none') cfg.premium = null;
      else { checkModel(a); cfg.premium = a; }
    }); show(cfg);
    break;
  }
  case 'fallback': {
    mutate(cfg => {
      if (a === 'none') cfg.fallback = null;
      else { checkModel(a); checkEffort(b); cfg.fallback = { model: a, effort: b }; }
    }); show(cfg);
    break;
  }
  case 'reader': {
    mutate(cfg => {
      if (a === 'ladder') cfg.reader = 'ladder';
      else { checkModel(a); checkEffort(b); cfg.reader = { model: a, effort: b }; }
    }); show(cfg);
    break;
  }
  case 'verifier': {
    mutate(cfg => {
      if (a === 'ladder') cfg.verifier = 'ladder';
      else { checkModel(a); checkEffort(b); cfg.verifier = { model: a, effort: b }; }
    }); show(cfg);
    break;
  }
  case 'reset': {
    // the ladder and the weight go back to the defaults; the install date, the
    // per-model meter and the user's choice about the next-session switch stay
    mutate(keep => {
      const c = defaults();
      c.installed = keep.installed || c.installed;
      if (keep.setNextModel === false) c.setNextModel = false;
      if (keep.agentNotices === false) c.agentNotices = false;
      if (keep.switchAsk === false) c.switchAsk = false;
      if (keep.enforceRouting === false) c.enforceRouting = false;
      if (keep.workNudge === false) c.workNudge = false;
      if (keep.paneModels === true) c.paneModels = true;
      if (keep.layout !== undefined) c.layout = keep.layout;
      if (keep.autoCompact !== undefined) c.autoCompact = keep.autoCompact;
      if (keep.premium !== undefined) c.premium = keep.premium;
      return c;
    });
    console.log('reset to the defaults'); show(cfg);
    break;
  }
  default:
    fail('commands: show | json | init | help [full] | apply <command> + <command> ... | set <n> <model> <effort> | add <model> <effort> | remove <n> | weight <n> | next on|off | notify on|off | switch on|off | enforce on|off | nudge on|off | models on|off | layout scifi|modern | autocompact <tokens>|auto|off | premium <model>|none | fallback <model> <effort>|none | reader <model> <effort>|ladder | verifier <model> <effort>|ladder | reset | where | notes | note <role> <fact> | agent <role> <id> <model> <effort> <tokens> | agents | start [<role>] | part <done> <total> | first [fit|welcome|done] | handover [new|done]');
}
