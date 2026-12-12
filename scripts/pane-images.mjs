// The pacing pane as pictures for the README: pacing's own drawing
// (pacing/hooks/pane.mjs) with sample figures, laid out as HTML that stands
// in for the desktop app's elements, and shot with a headless Chrome or
// Edge. Nothing is read or measured.
//
//   node scripts/pane-images.mjs            writes the samples in PICTURES in
//                                           both layouts to docs/images, as
//                                           scifi-<sample>.png and
//                                           modern-<sample>.png (the welcome
//                                           in Sci Fi alone), and copies them
//                                           to pacing/images
//   node scripts/pane-images.mjs --html <file.html> [--before <pane.mjs>]
//                                           writes every sample in both
//                                           layouts, Sci Fi and Modern, side by
//                                           side to one page, to see a layout
//                                           change; --before adds one drawn by
//                                           another copy of pane.mjs (one
//                                           without imports, such as
//                                           git show HEAD:pacing/hooks/pane.mjs);
//                                           an agent's hover card shows under
//                                           the pointer there, and one sample
//                                           is drawn with a card shown; a new
//                                           install's welcome, the headline's
//                                           bands and the narrow stress case
//                                           are drawn there too (no picture of
//                                           them is written)
//   node scripts/pane-images.mjs --stress <file.png>
//                                           writes a narrow pane (360 px) of
//                                           agents with long texts, tags and
//                                           unbroken words to <file.png> alone,
//                                           to see that nothing spills
//
// The app draws Box, Text, Button and Svg itself; here they are flex boxes,
// text in the app's dark theme, and the same SVG. Spacing and type sizes
// are close to the app's, not the same.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { paneView, agentTranscriptView } from '../pacing/hooks/pane.mjs';
import { modernView } from '../pacing/hooks/modern.mjs';
import { paneModel, welcomeLines } from '../pacing/hooks/readings.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs', 'images');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// an element is { html }: its markup; a string child is text
const el = html => ({ html });
const kids = c => (Array.isArray(c) ? c : c == null ? [] : [c]).flat(Infinity).filter(x => x != null && x !== false).map(x => (x && typeof x === 'object' ? x.html : esc(x))).join('');
const CELL = 8;
const COLOR = { success: '#4ade80', warning: '#fbbf24', error: '#f87171' };
const SIZE = { title: 28, caption: 12, footnote: 13 };
const WEIGHT = { medium: 500, semibold: 600, bold: 700 };
// Hover, as far as a page can stand in for the app: a Box drawn
// `display: 'none'` whose hover shows it (an agent's card) stays hidden
// in a picture, save the one of the group `reveal` names, drawn as under
// the pointer with its row lit. In the --html page the style rules in
// `rules` do it live: a row under the pointer is lit, and the card of its
// group shows (a group is looked for within one sample, [data-pane]).
let reveal = null;
const rules = new Set();
const attr = s => String(s).replace(/[^\w-]/g, '_');
// the element table the pane is drawn with
const t = {
  Box: p => {
    // (a flex item does not shrink under its content's width unless its
    // minWidth says so, as in the app)
    const h = p.hover || null, group = h && h.scope ? attr(h.scope) : p.key ? attr(p.key) : null;
    const card = !!(h && h.display === 'flex' && p.display === 'none'), lit = !!(h && group && h.scope === reveal && reveal);
    const st = [card && !lit ? 'display:none' : 'display:flex', 'flex-direction:' + (p.flexDirection || 'row')];
    if (p.position) st.push('position:' + p.position);
    // (offsets in cells: a column is CELL wide, a row two of them high)
    for (const side of ['left', 'right']) if (p[side] != null) st.push(side + ':' + p[side] * CELL + 'px');
    for (const side of ['top', 'bottom']) if (p[side] != null) st.push(side + ':' + p[side] * 2 * CELL + 'px');
    if (h && group) {
      if (card) rules.add('[data-pane]:has([data-row="' + group + '"]:hover) [data-card="' + group + '"],[data-card="' + group + '"]:hover{display:flex!important}');
      else if (h.backgroundColor) rules.add('[data-row="' + group + '"]:hover,[data-pane]:has([data-card="' + group + '"]:hover) [data-row="' + group + '"]{background:' + h.backgroundColor + '}');
    }
    const mark = h && group ? ' data-' + (card ? 'card' : 'row') + '="' + group + '"' : '';
    if (p.minWidth != null) st.push('min-width:' + p.minWidth + (typeof p.minWidth === 'number' ? 'px' : ''));
    if (p.overflow) st.push('overflow:' + p.overflow);
    if (p.rowGap) st.push('row-gap:' + p.rowGap * CELL + 'px');
    if (p.marginTop) st.push('margin-top:' + p.marginTop * CELL + 'px');
    if (p.columnGap) st.push('column-gap:' + p.columnGap * CELL + 'px');
    if (p.paddingX) st.push('padding:4px ' + p.paddingX * CELL + 'px');
    if (p.backgroundColor) st.push('background:' + p.backgroundColor);
    else if (lit && !card && h.backgroundColor) st.push('background:' + h.backgroundColor);
    if (p.justifyContent) st.push('justify-content:' + p.justifyContent);
    if (p.alignItems) st.push('align-items:' + p.alignItems);
    if (p.flexShrink != null) st.push('flex-shrink:' + p.flexShrink);
    if (p.flexWrap) st.push('flex-wrap:' + p.flexWrap);
    if (p.flexGrow != null) st.push('flex-grow:' + p.flexGrow);
    // a border: 'round' with round corners, 'dashed' broken, any other plain
    if (p.borderStyle) st.push('border:1px ' + (p.borderStyle === 'dashed' ? 'dashed' : 'solid') + ' ' + (p.borderColor || '#4b5563'), 'border-radius:' + (p.borderStyle === 'round' ? 6 : 2) + 'px', 'padding:' + (p.paddingX != null ? '4px ' + p.paddingX * CELL + 'px' : '6px'));
    if (p.padding != null) st.push('padding:' + p.padding * CELL + 'px');
    return el('<div' + mark + ' style="' + st.join(';') + '">' + kids(p.children) + '</div>');
  },
  Text: p => {
    const st = ['font-size:' + (SIZE[p.size] || 14) + 'px', 'line-height:1.35'];
    if (p.weight) st.push('font-weight:' + (WEIGHT[p.weight] || 400));
    if (p.mono) st.push('font-family:ui-monospace,Consolas,Menlo,monospace');
    if (p.tabular) st.push('font-variant-numeric:tabular-nums');
    if (p.color) st.push('color:' + (COLOR[p.color] || p.color));
    if (p.dimColor) st.push('color:#9ca3af');
    if (p.backgroundColor) st.push('background:' + p.backgroundColor, 'border-radius:3px', 'align-self:center', 'white-space:pre');
    if (p.wrap === 'truncate-end') st.push('white-space:nowrap;overflow:hidden;text-overflow:ellipsis');
    if (p.maxLines) st.push('display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:' + p.maxLines + ';overflow:hidden;flex-shrink:0');
    return el('<div style="' + st.join(';') + '">' + kids(p.children) + '</div>');
  },
  // a plain Button with children: the children alone. Any other is drawn
  // at the app's one button size, 32px high with 12px at each side and the
  // label at body size (14px), whatever it holds: a plain one with a label
  // without the outline (seen in the app at 0.9.51: as large as the app's
  // own in a pane), the rest with it
  Button: p => (p.plain && p.children ? el('<div style="display:flex;cursor:pointer">' + kids(p.children) + '</div>')
    : el('<div style="display:flex"><span style="display:inline-flex;align-items:center;height:32px;box-sizing:border-box;padding:0 12px;' + (p.plain ? '' : 'border:1px solid #4b5563;background:#2b2b2a;') + 'border-radius:6px;font-size:14px;color:' + (p.dimColor ? '#9ca3af' : '#e5e7eb') + '">'
      + (p.label != null ? esc(p.label) : kids(p.children).replace(/<[^>]+>/g, '')) + '</span></div>')),
  Svg: p => el('<div style="' + (p.width ? 'width:' + p.width + 'px;height:' + p.height + 'px;flex-shrink:0' : 'width:100%') + '">'
    + p.source.replace('<svg ', '<svg style="display:block;width:100%;height:auto" ') + '</div>'),
};

// the prices a reading carries, for the agents' model tags (↑ or ↓ against
// the session's model)
const PRICES = { 'claude-fable-5-2': [8], 'claude-opus-5-5': [4], 'claude-sonnet-5-5': [2], 'claude-haiku-5-5': [0.1] };
// The samples are drawn from readings as paneModel makes them (0.9.91: the
// Modern layout reads fields the Sci Fi one does not): a Tuesday at 10:00,
// the week resetting on Thursday at 12:00, the 5-hour window in 2h 10m; the
// time left today is `left` hours (tokenUsd and paceUsd 1); the context
// `tokens` against a 1M model with pacing's auto-compact at `autoCompact`.
const NOW = new Date(2026, 11, 8, 10, 0).getTime();
const RESET = new Date(2026, 11, 10, 12, 0).toISOString();
// (Claude Code's window: the one pacing set, a buffer above its point, else the model's)
const bdOf = (tokens, ac) => ({ totalTokens: tokens, modelWindow: 1000000, rawMaxTokens: typeof ac === 'number' ? ac + 33000 : 1000000, autocompactSource: typeof ac === 'number' ? 'settings' : 'default', categories: [{ kind: 'buffer', tokens: 33000 }] });
const model = ({ j, left = null, tokens = null, autoCompact = 750000, running = [], ...rest }) => paneModel({
  j: { prices: PRICES, reset: RESET, five: 46, fiveReset: new Date(NOW + 130 * 60000).toISOString(), ...(left === null ? {} : { left: { tokens: left }, tokenUsd: 1, paceUsd: 1 }), ...j },
  now: NOW, bd: tokens === null ? null : bdOf(tokens, autoCompact), autoCompact, session: { model: 'claude-opus-5-5', effort: 'high' }, running, ...rest });
// an agent's work as its hover card tells it (0.9.84, the app's own view of
// an agent): what it said, its runs of calls between, the call under way last
const CARD_SAMPLE = [
  { kind: 'calls', text: 'Ran a command, read readings.mjs', add: 0, del: 0 },
  { kind: 'said', text: 'Now the tests.' },
  { kind: 'calls', text: 'Ran 6 commands, 1 failed', add: 56, del: 67 },
  { kind: 'said', text: 'Now docs edits.' },
  { kind: 'calls', text: 'Ran 2 commands', add: 0, del: 0 },
  { kind: 'said', text: 'Now run both checks.' },
  { kind: 'now', text: 'Running node tests and kit tests' },
];
const SHOTS = [
  {
    // the default ladder (0.9.66): the session on Opus 5.5 high, Fable 5.2
    // high above it as a subagent, agents on several models, one done
    name: 'pane-agents',
    m: model({ j: { all: 55, line: 73.3, premium: 52, premiumLabel: 'Fable 5.2', weekLevel: 'ahead' }, left: 9.5, tokens: 183000,
      running: [
        { id: 'a1', text: 'reviewer: the release notes, step 1 of 3 · 6m', words: 'reviewer: the release notes, reading', prog: '1/3', time: '6m', model: 'claude-fable-5-2', effort: 'high', on: 'Fable 5.2 high', bar: { done: 1, total: 3 },
          full: { task: 'Review the release notes of 0.9.81', rows: [{ kind: 'calls', text: 'Read 2 files, ran a command', add: 0, del: 0 }, { kind: 'said', text: 'The notes miss the reload row.' }, { kind: 'now', text: 'Reading release-notes.md' }] } },
        { id: 'a2', text: 'implementer: step 2 of 4, the band row · 4m, about 3m left', words: 'implementer: the band row, editing', prog: '2/4', time: '4m', model: 'claude-opus-5-5', effort: 'medium', on: 'Opus 5.5 medium', bar: { done: 2, total: 4 },
          full: { task: 'The band row above the prompt: show it only while the pane is not in view',
            rows: CARD_SAMPLE } },
        { id: 'a3', text: 'reader: reading the test logs · 2m 10s, about 1m left', words: 'reader: the test logs, reading', prog: '~65%', time: '2m', model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: { frac: 0.65 },
          full: { task: 'Read the test logs', rows: [{ kind: 'calls', text: 'Searched for 2 patterns', add: 0, del: 0 }, { kind: 'now', text: 'Reading run-3.log' }] } },
        { id: null, text: 'side session 1m 30s, Fix the docs build', words: 'side session, Fix the docs build', prog: '', time: '2m', model: null, effort: null, on: '', bar: null },
        { id: 'a4', done: true, state: 'done', text: 'researcher: the hooks API ✓ done · 3m', words: 'researcher: the hooks API', prog: '', time: '3m', model: 'claude-sonnet-5-5', effort: 'medium', on: 'Sonnet 5.5 medium', bar: null },
      ],
      // a shell in the background, as the pane's last section lists it
      tasks: [{ kind: 'shell', what: 'Run the dev server', state: 'running', time: '12m' }],
      // the implementer's own task list, opened, and the reviewer's, folded
      // (0.9.66); the section itself open, as after a press on its row
      tasksOpen: true,
      todos: [
        { id: 'a2', title: 'implementer: the band row', open: true, items: [
          { text: 'Read the band row code', status: 'completed' }, { text: 'Update the band row tests', status: 'in_progress' },
          { text: 'Run the suite', status: 'pending' }, { text: 'Report what changed', status: 'pending' }] },
        { id: 'a1', title: 'reviewer: the release notes', open: false, items: [
          { text: 'Read the notes', status: 'completed' }, { text: 'Check the links', status: 'pending' }, { text: 'Report', status: 'pending' }] },
      ] }),
  },
  {
    // within budget, an agent above the session's model; the background
    // tasks folded, as at first
    name: 'pane-within',
    m: model({ j: { all: 38, line: 57.1, premium: 44, premiumLabel: 'Fable 5.2', five: 18, weekLevel: 'ahead', unused: 12 }, left: 14, tokens: 96000,
      running: [
        { id: 'a1', text: 'reviewer: the settings page, step 3 of 5 · 7m', words: 'reviewer: the settings page, reading', prog: '3/5', time: '7m', model: 'claude-fable-5-2', effort: 'xhigh', on: 'Fable 5.2 xhigh', bar: { done: 3, total: 5 } },
        { id: 'a2', text: 'verifier: running the test suite · 40s, about 2m left', words: 'verifier: the test suite, running', prog: '~25%', time: '40s', model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: { frac: 0.25 } },
      ],
      tasks: [{ kind: 'shell', what: 'Run the dev server', state: 'running', time: '12m' }, { kind: 'shell', what: 'Build the docs', state: 'done', time: '09:12' }] }),
  },
  {
    // the week itself 4 over its line: close to budget, amber; Fable held;
    // a large session, with pacing's auto-compact at 400k
    name: 'pane-week-over',
    m: model({ j: { all: 77, line: 73.3, premium: 68, premiumLabel: 'Fable 5.2', premiumHeld: true, five: 71, level: 'over', weekLevel: 'over' }, left: -1 - 2 / 3, tokens: 312000, autoCompact: 400000,
      running: [
        { id: 'a1', text: 'researcher: reading the API docs · 1m 20s, about 2m left', words: 'researcher: the API docs, on the web', prog: '~40%', time: '1m', model: 'claude-sonnet-5-5', effort: 'medium', on: 'Sonnet 5.5 medium', bar: { frac: 0.4 } },
        { id: 'a2', text: 'implementer: step 1 of 3, the settings page · 2m', words: 'implementer: the settings page, editing', prog: '1/3', time: '2m', model: 'claude-opus-5-5', effort: 'medium', on: 'Opus 5.5 medium', bar: { done: 1, total: 3 } },
      ] }),
  },
];
// the headline's bands (0.9.91), in the --html page alone: close (2 points,
// on the way from green to amber), over (6 to 10 points), far over (past
// 10; at 16 on the way from orange to red), the week nearly used; Fable
// used up; the context with Claude Code's own auto-compact and with
// pacing's left off
const BANDS = [
  { name: 'pane-close', m: model({ j: { all: 75.3, line: 73.3, premium: 60, premiumLabel: 'Fable 5.2', five: 20, level: 'over', weekLevel: 'over' }, left: 2.1, tokens: 90000 }) },
  { name: 'pane-over', m: model({ j: { all: 81, line: 73.3, premium: 90, premiumLabel: 'Fable 5.2', five: 30, level: 'throttle', weekLevel: 'throttle' }, left: -3.2, tokens: 240000, autoCompact: 'auto' }) },
  { name: 'pane-far-16', m: model({ j: { all: 89.3, line: 73.3, premium: 95, premiumLabel: 'Fable 5.2', five: 60, level: 'throttle', weekLevel: 'throttle' }, left: -6.4, tokens: 500000 }) },
  { name: 'pane-far-over', m: model({ j: { all: 86, line: 73.3, premium: 100, premiumLabel: 'Fable 5.2', premiumOut: true, five: 88, level: 'throttle', weekLevel: 'throttle' }, left: -5.5, tokens: 140000, autoCompact: 'off' }) },
  { name: 'pane-stop', m: model({ j: { all: 97, line: 80, premium: 70, premiumLabel: 'Fable 5.2', five: 12, level: 'stop', weekLevel: 'stop' }, left: -8, tokens: 40000 }) },
];
// a new install's first session (0.9.91): the welcome first in the pane,
// until Got it; the second on a plan without a per-model meter, with the
// line the fitted ladder adds. In the --html page alone.
const WELCOME = [false, true].map(none => ({
  name: 'pane-welcome' + (none ? '-fitted' : ''),
  m: { ...SHOTS[1].m, running: [], tasks: [], ...(none ? { meters: SHOTS[1].m.meters.filter(x => !x.loud) } : {}),
    welcome: paneModel({ welcome: welcomeLines(38, 57.1, none) }).welcome },
}));
// The pictures a normal run writes (0.9.93, for the README): each sample in
// the layouts it names, as <layout>-<sample>.png with the sample's name
// past 'pane-'; the welcome in Sci Fi alone, the default, with its layout
// buttons
const LAYOUTS = { scifi: paneView, modern: modernView };
const PICTURES = [[SHOTS[0], ['scifi', 'modern']], [SHOTS[2], ['scifi', 'modern']], [WELCOME[0], ['scifi']]]
  .flatMap(([s, keys]) => keys.map(key => ({ ...s, key, file: key + '-' + s.name.replace(/^pane-/, '') })));
// the stress sample: many agents, long tasks and tags, a path, a URL, a
// word of 200 letters, a finished run
const LONG = 'x'.repeat(200);
const STRESS = {
  name: 'pane-stress',
  m: model({ j: { all: 55, line: 73.3, premium: 52, premiumLabel: 'Fable 5.2', weekLevel: 'ahead' }, left: 9.5, tokens: 183000,
    running: [
      { id: 'a1', text: 'implementer: rework the whole settings page so that every toggle is saved at once and the old ones are migrated, step 2 of 7 · 14m, about 20m left', model: 'claude-sonnet-5-5', effort: 'medium', on: 'Sonnet 5.5 medium', bar: { done: 2, total: 7 } },
      { id: 'a2', text: 'researcher: https://example.com/a/very/long/url/that/goes/on/and/on/without/any/space/at/all/index.html · 3m', model: 'claude-fable-5-2', effort: 'xhigh', on: 'Fable 5.2 xhigh with a very long model tag that will not fit', bar: { frac: 0.3 } },
      { id: 'a3', text: 'reader: ' + LONG, model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: { done: 30, total: 40 } },
      { id: 'a4', text: 'reviewer: X:/pacing/pacing/skills/pacing/scripts/very-long-file-name-that-keeps-going.mjs · 1m', model: 'claude-opus-5-5', effort: 'high', on: 'Opus 5.5 high', bar: { done: 1, total: 24 } },
      { id: null, text: 'side session 1m 30s, ' + LONG, model: null, effort: null, on: '', bar: null },
      { id: 'a5', done: true, state: 'done', text: 'verifier: check every page of the docs for broken links and pinned wording ✓ done · 9m', words: 'verifier: check every page of the docs for broken links and pinned wording', prog: '', time: '9m', model: 'claude-sonnet-5-5', effort: 'medium', on: 'Sonnet 5.5 medium', bar: null },
      { id: 'a6', text: 'tester: run the suite', model: 'claude-haiku-5-5', effort: 'low', on: 'Haiku 5.5 low', bar: { frac: 0.9 } },
      { id: 'a7', text: 'reader: ' + LONG, words: 'reader: ' + LONG, prog: '3/9', time: '12m', model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: { done: 3, total: 9 }, full: { task: LONG, rows: [{ kind: 'now', text: 'Reading ' + LONG }] } },
    ],
    tasks: [{ kind: 'shell', what: 'node ' + LONG, state: 'running', time: '12m' }], tasksOpen: true }),
};
// an agent's transcript pane (0.9.77), with sample rows
const AGENT_SAMPLE = { title: 'verifier: run all of pacing\x27s checks for 0.9.77', status: 'Running · Haiku 5.5 medium', rows: [
  { kind: 'task', text: 'Run all of pacing\x27s checks on the uncommitted 0.9.77 work and report pass/fail with every failure quoted verbatim.' },
  { kind: 'said', text: 'Starting with the node tests and the docs checks.' },
  { kind: 'tool', text: 'Bash: Report part 0 of 2' }, { kind: 'tool', text: 'Bash: Run pacing\x27s node tests and docs checks' },
  { kind: 'said', text: 'Part 1 passed: 412 tests, 0 failed, 1m 48s. Now the kit tests.' },
  { kind: 'tool', text: 'Bash: Run the hooks module\x27s kit tests' }, { kind: 'tool', text: 'Read: X:/pacing/pacing/hooks/readings.test.ts' },
] };
const htmlAt = process.argv.indexOf('--html');
if (htmlAt >= 0) {
  const file = process.argv[htmlAt + 1];
  if (!file) { console.log('pane-images: --html needs a file to write'); process.exit(1); }
  const beforeAt = process.argv.indexOf('--before');
  // (each with its layout's key: the welcome marks the layout drawn)
  const views = [['Sci Fi', paneView, 'scifi'], ['Modern', modernView, 'modern']];
  if (beforeAt >= 0) views.unshift(['Before', (await import(pathToFileURL(path.resolve(process.argv[beforeAt + 1])).href)).paneView]);
  const cell = (view, s, width = 368, o = {}) => '<div data-pane style="width:' + width + 'px;padding:16px;background:#1f1f1e;border-radius:8px;flex:none">'
    + view(t, s.m, { surface: 'desktop', placement: 'dock', onRefresh: () => {}, ...o }).html + '</div>';
  const label = (name, body) => '<div style="flex:none"><div style="font-size:13px;color:#9ca3af;margin:0 0 6px">' + name + '</div>' + body + '</div>';
  const both = (title, s, width, o) => '<h2 style="font-size:15px;margin:20px 0 8px">' + title + '</h2><div style="display:flex;gap:16px;overflow-x:auto;align-items:flex-start">'
    + views.map(([name, view, key]) => label(name, cell(view, s, width, { picked: key, ...o }))).join('') + '</div>';
  // the first sample once more, as with the pointer over its second agent
  reveal = 'pacing-agent-a2';
  const shown = views.map(([name, view]) => label(name, cell(view, SHOTS[0]))).join('');
  reveal = null;
  const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pane layouts: Sci Fi and Modern</title></head>'
    + '<body style="margin:0;padding:16px;background:#141413;color:#e5e7eb;font-family:system-ui,Segoe UI,sans-serif">'
    + '<p style="margin:0 0 12px;color:#9ca3af;font-size:13px">Drawn by pane.mjs (Sci Fi) and modern.mjs (Modern) from the same sample readings; the app’s own buttons and spacing are close to this, not the same.</p>'
    + SHOTS.map(s => both(s.name, s)).join('')
    + BANDS.map(s => both(s.name + ': ' + s.m.levelText, s)).join('')
    + both('A new install\u2019s first session: the welcome, until Got it', WELCOME[0])
    + both('The welcome on a plan without a per-model meter', WELCOME[1])
    + both('Narrow (360 px): long texts, tags and unbroken words', STRESS, 328)
    + '<h2 style="font-size:15px;margin:20px 0 8px">An agent under the pointer: its card</h2><div style="display:flex;gap:16px;align-items:flex-start">' + shown + '</div>'
    + '<style>' + [...rules].join('\n') + '</style>'
    + '<h2 style="font-size:15px;margin:20px 0 8px">Agent transcript</h2><div style="width:368px;padding:16px;background:#1f1f1e;border-radius:8px">'
    + agentTranscriptView(t, AGENT_SAMPLE, { surface: 'desktop', now: 0 }).html + '</div></body></html>';
  fs.writeFileSync(file, html);
  console.log('wrote ' + file);
  process.exit(0);
}
const stressAt = process.argv.indexOf('--stress');
const stress = stressAt >= 0 ? process.argv[stressAt + 1] : null;
if (stressAt >= 0 && !stress) { console.log('pane-images: --stress needs a file to write'); process.exit(1); }

const browser =['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
if (!browser) { console.error('pane-images: no Chrome or Edge found'); process.exit(1); }
// the shot is the window's height: cut it under the last row that is not
// the page's background, with 32 px to spare (Windows: System.Drawing)
const crop = png => {
  const ps = "Add-Type -AssemblyName System.Drawing; $p='" + png.replace(/'/g, "''") + "'; $b=[System.Drawing.Bitmap]::FromFile($p); "
    + "$bg=$b.GetPixel(2,$b.Height-2).ToArgb(); $last=0; for($y=$b.Height-1;$y -ge 0;$y-=2){ for($x=0;$x -lt $b.Width;$x+=6){ if($b.GetPixel($x,$y).ToArgb() -ne $bg){ $last=$y; break } }; if($last){ break } }; "
    + "$h=[Math]::Min($b.Height,$last+32); $c=$b.Clone((New-Object System.Drawing.Rectangle 0,0,$b.Width,$h),$b.PixelFormat); $b.Dispose(); $c.Save($p,[System.Drawing.Imaging.ImageFormat]::Png); $c.Dispose()";
  execFileSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'ignore' });
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pane-images-'));
const W = stress ? 360 : 400, H = stress ? 3200 : 2200;
for (const s of stress ? [{ ...STRESS, key: 'scifi', file: STRESS.name }] : PICTURES) {
  // (no Refresh: the app shows it only while a figure is stale, 0.9.66)
  const body = LAYOUTS[s.key](t, s.m, { surface: 'desktop', placement: 'dock', onRefresh: null, picked: s.key });
  // (the pane's own width; in the stress shot what is drawn past it shows on red)
  const html = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:' + (stress ? '#7f1d1d' : '#1f1f1e') + ';color:#e5e7eb;font-family:system-ui,Segoe UI,sans-serif">'
    + '<div id="pane" style="width:' + (W - 32) + 'px;padding:16px;background:#1f1f1e">' + body.html + '</div></body>';
  const file = path.join(tmp, s.file + '.html');
  fs.writeFileSync(file, html);
  const png = stress ? path.resolve(stress) : path.join(out, s.file + '.png');
  fs.mkdirSync(path.dirname(png), { recursive: true });
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
    '--window-size=' + (stress ? W + 160 : W) + ',' + H, '--screenshot=' + png, pathToFileURL(file).href], { stdio: 'ignore' });
  if (process.platform === 'win32') crop(png);
  console.log('wrote ' + (stress ? png : path.relative(root, png)));
}
fs.rmSync(tmp, { recursive: true, force: true });
if (stress) process.exit(0);
// the plugin ships them too: the organization library's page shows the
// plugin's README and not images from other sites
const shipped = path.join(root, 'pacing', 'images');
fs.mkdirSync(shipped, { recursive: true });
for (const s of PICTURES) fs.copyFileSync(path.join(out, s.file + '.png'), path.join(shipped, s.file + '.png'));
