// The pacing pane as pictures for the README: pacing's own drawing
// (pacing/hooks/pane.mjs) with sample figures, laid out as HTML that stands
// in for the desktop app's elements, and shot with a headless Chrome or
// Edge. Nothing is read or measured.
//
//   node scripts/pane-images.mjs            writes docs/images/pane-*.png,
//                                           and copies them to pacing/images
//   node scripts/pane-images.mjs --html <file.html> [--before <pane.mjs>]
//                                           writes the samples side by side to
//                                           one page, to see a layout change;
//                                           --before adds a row drawn by
//                                           another copy of pane.mjs (one
//                                           without imports, such as
//                                           git show HEAD:pacing/hooks/pane.mjs);
//                                           an agent's hover card shows under
//                                           the pointer there, and one sample
//                                           is drawn with a card shown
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
import { paneModel, cardTextOf } from '../pacing/hooks/readings.mjs';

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
// the session's model); the agents' rows as readings.mjs makes them
const PRICES = { 'claude-fable-5-2': [8], 'claude-opus-5-5': [4], 'claude-sonnet-5-5': [2], 'claude-haiku-5-5': [0.1] };
const made = (j, session, running) => ({ running: paneModel({ j: { prices: PRICES, ...j }, session, running }).running });
const base = {
  level: 'ok', levelText: 'Within budget',
  budget: { big: '9h 30m', sub: 'left to use today to stay on budget' },
  notes: [],
  // Models this session is hidden by default since 0.9.66 (/pacing models on)
  mix: [],
  context: { used: '183k', of: '1M', pct: 18 }, contextNote: '', empty: '',
};
// a brief as a session writes one, housekeeping first and last: the card
// shows what cardTextOf leaves of it (0.9.82)
const BRIEF_SAMPLE = [
  'Pacing plugin, repo X:\\pacing (plugin X:\\pacing\\pacing), released 0.9.81. Never commit, push, publish or bump the version.',
  '',
  'This brief has 3 parts: run `node "X:/pacing/pacing/skills/pacing/scripts/config.mjs" part 0 3` first, then `part <k> 3` as each is done. Read X:\\pacing\\pacing\\skills\\pacing\\BRIEF.md first and follow its standing rules. **Your files only:** X:\\pacing\\pacing\\hooks\\readings.mjs, X:\\pacing\\pacing\\hooks\\readings.test.ts. Another implementer works at the same time on X:\\pacing\\pacing\\hooks\\pane.mjs.',
  '',
  'The user\'s word: "the row above the prompt says what the pane says already".',
  '',
  '1. **The row.** In X:\\pacing\\pacing\\hooks\\readings.mjs:3180, the AbovePrompt ui.render hook: the background agents\' row shows only while pacing\'s pane is not in view (paneShown).',
  '2. **Tests.** Update the kit tests in pacing/hooks/readings.test.ts: a ui.panes stub with a paneUp switch, and a check at its end.',
  '3. **Checks.** Run `claude plugin test X:/pacing/pacing` and `node --test tests/*.test.mjs`; both must pass.',
  '',
  'Report under 300 words: files and lines, test counts.',
].join('\n');
const SHOTS = [
  {
    // the default ladder (0.9.66): the session on Opus 5.5 high, Fable 5.2
    // high above it as a subagent, agents on several models
    name: 'pane-agents',
    m: {
      ...base,
      meters: [
        { label: 'Weekly', pct: 55, line: 73.3, note: 'budget line 73%' },
        { label: 'Fable 5.2', pct: 52, line: 73.3, loud: true, over: false, note: '' },
        { label: '5-hour', pct: 46, line: null, five: true, note: 'resets in 2h 10m' },
      ],
      ...made({ all: 55, line: 73.3, premium: 52, premiumLabel: 'Fable 5.2' },
      { model: 'claude-opus-5-5', effort: 'high' }, [
        { id: 'a1', text: 'reviewer: the release notes, step 1 of 3 · 6m', words: 'reviewer: the release notes, reading', prog: '1/3', time: '6m', model: 'claude-fable-5-2', effort: 'high', on: 'Fable 5.2 high', bar: { done: 1, total: 3 },
          full: { task: 'Review the release notes of 0.9.81', brief: 'Read docs/auto-readings.md and the notes file against the diff. Say what the notes leave out and what they say that the code does not do.', step: 'reading' } },
        { id: 'a2', text: 'implementer: step 2 of 4, the band row · 4m, about 3m left', words: 'implementer: the band row, editing', prog: '2/4', time: '4m', model: 'claude-opus-5-5', effort: 'medium', on: 'Opus 5.5 medium', bar: { done: 2, total: 4 },
          full: { task: 'The band row above the prompt: show it only while the pane is not in view',
            brief: cardTextOf(BRIEF_SAMPLE), step: 'editing' } },
        { id: 'a3', text: 'reader: reading the test logs · 2m 10s, about 1m left', words: 'reader: the test logs, reading', prog: '~65%', time: '2m', model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: { frac: 0.65 },
          full: { task: 'Read the test logs', brief: 'Read the last three runs of the suite in the logs folder and list each failing test with its first error line.', step: 'reading' } },
        { id: null, text: 'side session 1m 30s, Fix the docs build', words: 'side session, Fix the docs build', prog: '', time: '2m', model: null, effort: null, on: '', bar: null },
        { id: 'a4', done: true, text: 'researcher: the hooks API ✓ done · 3m', model: 'claude-sonnet-5-5', effort: 'medium', on: 'Sonnet 5.5 medium', bar: null },
      ]),
      // a shell in the background, as the pane's last section lists it
      tasks: [{ kind: 'shell', what: 'Run the dev server', state: 'running', time: '12m' }],
      // the implementer's own task list, opened, and the reviewer's, folded (0.9.66)
      todos: [
        { id: 'a2', title: 'implementer: the band row', open: true, items: [
          { text: 'Read the band row code', status: 'completed' }, { text: 'Update the band row tests', status: 'in_progress' },
          { text: 'Run the suite', status: 'pending' }, { text: 'Report what changed', status: 'pending' }] },
        { id: 'a1', title: 'reviewer: the release notes', open: false, items: [
          { text: 'Read the notes', status: 'completed' }, { text: 'Check the links', status: 'pending' }, { text: 'Report', status: 'pending' }] },
      ],
    },
  },
  {
    // within budget, an agent above the session's model
    name: 'pane-within',
    m: {
      ...base,
      budget: { big: '14h', sub: 'left to use today to stay on budget' },
      meters: [
        { label: 'Weekly', pct: 38, line: 57.1, note: 'budget line 57%' },
        { label: 'Fable 5.2', pct: 44, line: 57.1, loud: true, over: false, note: '' },
        { label: '5-hour', pct: 18, line: null, five: true, note: 'resets in 3h 40m' },
      ],
      ...made({ all: 38, line: 57.1, premium: 44, premiumLabel: 'Fable 5.2' },
      { model: 'claude-opus-5-5', effort: 'high' }, [
        { id: 'a1', text: 'reviewer: the settings page, step 3 of 5 · 7m', words: 'reviewer: the settings page, reading', prog: '3/5', time: '7m', model: 'claude-fable-5-2', effort: 'xhigh', on: 'Fable 5.2 xhigh', bar: { done: 3, total: 5 } },
        { id: 'a2', text: 'verifier: running the test suite · 40s, about 2m left', words: 'verifier: the test suite, running', prog: '~25%', time: '40s', model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: { frac: 0.25 } },
      ]),
      context: { used: '96k', of: '1M', pct: 10 },
      // the auto-compact row: the window pacing sets, with − and +
      autoCompact: paneModel({ autoCompact: 750000 }).autoCompact,
    },
  },
  {
    // the week itself 4 over its line: close to budget, the words in their
    // normal colours (up to 5 over); a large session: Compact
    name: 'pane-week-over',
    m: {
      ...base,
      level: 'over', levelText: 'Close to budget · +4',
      budget: { big: '1h 40m', sub: 'over today\'s budget' },
      meters: [
        { label: 'Weekly', pct: 77, line: 73.3, note: 'budget line 73%' },
        { label: 'Fable 5.2', pct: 68, line: 73.3, loud: true, over: false, note: '' },
        { label: '5-hour', pct: 71, line: null, five: true, note: 'resets in 1h 30m' },
      ],
      ...made({ all: 77, line: 73.3, premium: 68, premiumLabel: 'Fable 5.2', level: 'over', weekLevel: 'over' },
      { model: 'claude-opus-5-5', effort: 'high' }, [
        { id: 'a1', text: 'researcher: reading the API docs · 1m 20s, about 2m left', words: 'researcher: the API docs, on the web', prog: '~40%', time: '1m', model: 'claude-sonnet-5-5', effort: 'medium', on: 'Sonnet 5.5 medium', bar: { frac: 0.4 } },
        { id: 'a2', text: 'implementer: step 1 of 3, the settings page · 2m', words: 'implementer: the settings page, editing', prog: '1/3', time: '2m', model: 'claude-opus-5-5', effort: 'medium', on: 'Opus 5.5 medium', bar: { done: 1, total: 3 } },
      ]),
      context: { used: '312k', of: '1M', pct: 31 },
      compact: 'offer',
      autoCompact: paneModel({ autoCompact: 400000 }).autoCompact,
    },
  },
];
// the stress sample: many agents, long tasks and tags, a path, a URL, a
// word of 200 letters, a finished run
const LONG = 'x'.repeat(200);
const STRESS = {
  name: 'pane-stress',
  m: {
    ...base,
    meters: [{ label: 'Weekly', pct: 55, line: 73.3, note: 'budget line 73%' }],
    ...made({ all: 55, line: 73.3 }, { model: 'claude-opus-5-5', effort: 'high' }, [
      { id: 'a1', text: 'implementer: rework the whole settings page so that every toggle is saved at once and the old ones are migrated, step 2 of 7 · 14m, about 20m left', model: 'claude-sonnet-5-5', effort: 'medium', on: 'Sonnet 5.5 medium', bar: { done: 2, total: 7 } },
      { id: 'a2', text: 'researcher: https://example.com/a/very/long/url/that/goes/on/and/on/without/any/space/at/all/index.html · 3m', model: 'claude-fable-5-2', effort: 'xhigh', on: 'Fable 5.2 xhigh with a very long model tag that will not fit', bar: { frac: 0.3 } },
      { id: 'a3', text: 'reader: ' + LONG, model: 'claude-haiku-5-5', effort: 'medium', on: 'Haiku 5.5 medium', bar: { done: 30, total: 40 } },
      { id: 'a4', text: 'reviewer: X:/pacing/pacing/skills/pacing/scripts/very-long-file-name-that-keeps-going.mjs · 1m', model: 'claude-opus-5-5', effort: 'high', on: 'Opus 5.5 high', bar: { done: 1, total: 24 } },
      { id: null, text: 'side session 1m 30s, ' + LONG, model: null, effort: null, on: '', bar: null },
      { id: 'a5', done: true, text: 'verifier: check every page of the docs for broken links and pinned wording ✓ done · 9m', model: 'claude-sonnet-5-5', effort: 'medium', on: 'Sonnet 5.5 medium', bar: null },
      { id: 'a6', text: 'tester: run the suite', model: 'claude-haiku-5-5', effort: 'low', on: 'Haiku 5.5 low', bar: { frac: 0.9 } },
    ]),
    tasks: [{ kind: 'shell', what: 'node ' + LONG, state: 'running', time: '12m' }],
  },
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
  const rows = [['Now', paneView]];
  if (beforeAt >= 0) rows.unshift(['Before', (await import(pathToFileURL(path.resolve(process.argv[beforeAt + 1])).href)).paneView]);
  const cell = (view, s) => '<div data-pane style="width:368px;padding:16px;background:#1f1f1e;border-radius:8px;flex:none">'
    + view(t, s.m, { surface: 'desktop', placement: 'dock', onRefresh: () => {} }).html + '</div>';
  // the first sample once more, as with the pointer over its second agent
  reveal = 'pacing-agent-a2';
  const shown = cell(paneView, SHOTS[0]);
  reveal = null;
  const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pane preview</title></head>'
    + '<body style="margin:0;padding:16px;background:#141413;color:#e5e7eb;font-family:system-ui,Segoe UI,sans-serif">'
    + '<p style="margin:0 0 12px;color:#9ca3af;font-size:13px">Drawn by pane.mjs with sample figures; the app’s own buttons and spacing are close to this, not the same.</p>'
    + rows.map(([name, view]) => '<h2 style="font-size:15px;margin:16px 0 8px">' + name + '</h2><div style="display:flex;gap:16px;overflow-x:auto;align-items:flex-start">'
      + SHOTS.map(s => cell(view, s)).join('') + '</div>').join('')
    + '<h2 style="font-size:15px;margin:16px 0 8px">An agent under the pointer: its card</h2><div style="display:flex">' + shown + '</div>'
    + '<style>' + [...rules].join('\n') + '</style>'
    + '<h2 style="font-size:15px;margin:16px 0 8px">Agent transcript</h2><div style="width:368px;padding:16px;background:#1f1f1e;border-radius:8px">'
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
for (const s of stress ? [STRESS] : SHOTS) {
  // (no Refresh: the app shows it only while a figure is stale, 0.9.66)
  const body = paneView(t, s.m, { surface: 'desktop', placement: 'dock', onRefresh: null });
  // (the pane's own width; in the stress shot what is drawn past it shows on red)
  const html = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:' + (stress ? '#7f1d1d' : '#1f1f1e') + ';color:#e5e7eb;font-family:system-ui,Segoe UI,sans-serif">'
    + '<div id="pane" style="width:' + (W - 32) + 'px;padding:16px;background:#1f1f1e">' + body.html + '</div></body>';
  const file = path.join(tmp, s.name + '.html');
  fs.writeFileSync(file, html);
  const png = stress ? path.resolve(stress) : path.join(out, s.name + '.png');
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
for (const s of SHOTS) fs.copyFileSync(path.join(out, s.name + '.png'), path.join(shipped, s.name + '.png'));
