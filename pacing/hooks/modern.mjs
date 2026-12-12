// The pane's Modern layout (0.9.91): the same model as Sci Fi (panes.mjs
// paneModel), drawn flat. Part of the hooks module (see common.mjs); it
// imports pane.mjs alone, and readings.mjs picks it or paneView by the
// setting (panes.mjs layoutOf).
//
// The user's words: "let the user choose between current one and the one
// redesign you made with shown examples", "call them Sci Fi and Modern
// layout modes". As the mock the user was shown: no HUD frame, no corner
// brackets, dashed borders, dots or dial; flat sections divided by
// hairlines. The headline is the time figure with a small chip beside it in
// the level's colour, the meters solid rounded bars with a labelled tick at
// the budget line and a row under each (the line today, the reset). One
// accent for the week's usage, Fable in its own colour, the 5-hour window
// neutral; green, amber and red only for the level. The agents, the
// background tasks and the welcome behave as in Sci Fi (pane.mjs kitOf,
// agentKit, tasksRows, welcomeRows).

import { LEVEL_COLORS, PALETTE, toneColor, DONE_MARK, barText, stepsText, memo, kitOf, agentKit, tasksRows, welcomeRows } from './pane.mjs';

// the colours of the Modern layout: the week's accent, Fable's own, the
// 5-hour window's neutral, the context's; the tracks, the hairlines and the
// budget line's tick in greys that read on a dark and a light page
export const MODERN = { week: '#38bdf8', premium: '#a78bfa', five: '#94a3b8', context: '#818cf8', track: 'rgba(148,163,184,0.22)', hair: 'rgba(148,163,184,0.28)', tick: '#94a3b8' };
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = n => (Math.round(n * 100) / 100).toString();
const W = 480;
// A solid rounded bar, 10 px high (8 until 0.9.93, the user's word: "make
// modern bars a little taller"), filled to `pct` in `color` on a grey
// track; with a budget line (`line`, a share of 100) a tick across it.
// Every bar is one shape, W by BAR_H, so the pane scales them alike: until
// 0.9.94 the line's label sat in the bar's drawing, the bar fell between
// pixels when scaled and looked thinner than the context's (the user's
// word: "make other bars above same as context"); the label is its own
// drawing above it now (lineLabelSvg).
export const BAR_H = 10;
export const solidBarSvg = memo('solid', (pct, color, line = null) => {
  const fill = clamp(pct, 0, 100) / 100 * W;
  const tick = line === null ? ''
    : '<rect x="' + num(clamp(clamp(line, 0, 100) / 100 * W, 1, W - 1) - 1) + '" y="0" width="2" height="' + BAR_H + '" fill="' + MODERN.tick + '"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + BAR_H + '" viewBox="0 0 ' + W + ' ' + BAR_H + '">'
    + '<rect x="0" y="0" width="' + W + '" height="' + BAR_H + '" rx="' + BAR_H / 2 + '" fill="' + MODERN.track + '"/>'
    + (fill > 0 ? '<rect x="0" y="0" width="' + num(Math.max(BAR_H, fill)) + '" height="' + BAR_H + '" rx="' + BAR_H / 2 + '" fill="' + color + '"/>' : '')
    + tick + '</svg>';
});
// the budget line's label over its tick, clamped inside the drawing, with a
// short stem down to the bar
export const LABEL_H = 14;
export const lineLabelSvg = memo('label', (line, label = 'line') => {
  const x = clamp(clamp(line, 0, 100) / 100 * W, 1, W - 1), tx = clamp(x, 14, W - 14);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + LABEL_H + '" viewBox="0 0 ' + W + ' ' + LABEL_H + '">'
    + '<text x="' + num(tx) + '" y="9" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="10" fill="' + MODERN.tick + '">' + label + '</text>'
    + '<rect x="' + num(x - 1) + '" y="11" width="2" height="3" fill="' + MODERN.tick + '"/></svg>';
});
// an agent's progress: a thin bar, THIN_H px (4 until 0.9.93, the user's
// word: "make agent modern bars taller"), `k` (0 to 1) of it lit
export const THIN_H = 8;
export const thinBarSvg = memo('thin', (k, color) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + THIN_H + '" viewBox="0 0 ' + W + ' ' + THIN_H + '">'
  + '<rect x="0" y="0" width="' + W + '" height="' + THIN_H + '" rx="' + THIN_H / 2 + '" fill="' + MODERN.track + '"/>'
  + (k > 0 ? '<rect x="0" y="0" width="' + num(Math.max(THIN_H, clamp(k, 0, 1) * W)) + '" height="' + THIN_H + '" rx="' + THIN_H / 2 + '" fill="' + color + '"/>' : '') + '</svg>');
// the line between two sections
export const hairSvg = memo('hair', () => '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="1" viewBox="0 0 ' + W + ' 1" preserveAspectRatio="none"><rect width="' + W + '" height="1" fill="' + MODERN.hair + '"/></svg>');

// `o` as paneView takes it (pane.mjs, "The tree").
export const modernView = (t, m, o = {}) => {
  const k = kitOf(t, o);
  const { Box, Text, hasSvg, col, row, cap } = k;
  const head = text => Text({ size: 'caption', weight: 'semibold', dimColor: true, children: text });
  const between = (left, right, extra = {}) => row([left, right], { justifyContent: 'space-between', columnGap: 1, minWidth: 0, ...extra });
  const bar = (pct, color, line, alt) => (!hasSvg ? Text({ color, children: barText([{ pct }], 24, line ?? null) })
    : line == null ? t.Svg({ source: solidBarSvg(pct, color, null), alt })
    : col([t.Svg({ source: lineLabelSvg(line), alt: 'Budget line ' + Math.round(line) + '%' }), t.Svg({ source: solidBarSvg(pct, color, line), alt })], { minWidth: 0 }));
  const colorOf = x => (x.pct >= 100 ? LEVEL_COLORS.stop : x.kind === 'premium' || x.loud ? MODERN.premium : x.kind === 'five' || x.five ? MODERN.five : MODERN.week);
  const tone = toneColor(m);
  // the level's chip: its words in its colour, a rounded edge round them
  // (0.9.94, the user's word: "make green box much smaller": no edge round
  // it, a dot and the words in a caption, in the level's colour)
  const chip = Box({ flexDirection: 'row', columnGap: 1, alignItems: 'center', flexShrink: 1, minWidth: 0, children: [Text({ size: 'caption', color: tone, children: '●' }), Text({ size: 'caption', weight: 'semibold', color: tone, wrap: 'wrap', children: m.levelText })] });

  // the minimized form: the budget and the week's bar, nothing to press
  if (o.placement === 'widget') {
    const w = m.meters && m.meters[0];
    return col([
      Text({ weight: 'semibold', children: m.budget ? m.budget.big + ' ' + (m.budget.short || m.budget.sub) : (m.empty || 'Pacing') }),
      w ? bar(w.pct, colorOf(w), w.line, w.label + ' ' + Math.round(w.pct) + '% used') : null,
      w ? cap(w.label + ' ' + Math.round(w.pct) + '%') : null,
    ], { minWidth: 0 });
  }

  const sections = [];
  if (m.welcome && m.welcome.length) sections.push(col([head('Welcome'), ...welcomeRows(k, m, o)], { rowGap: 1, minWidth: 0 }));
  // the headline: the time figure, its chip, and under them what it means
  if (m.budget) {
    sections.push(col([
      row([Text({ size: 'title', weight: 'bold', children: m.budget.big }), m.levelText ? chip : null], { columnGap: 1, alignItems: 'center', minWidth: 0 }),
      cap(m.budget.short || m.budget.sub, { wrap: 'wrap' }),
    ], { minWidth: 0 }));
  } else if (m.empty) sections.push(Text({ wrap: 'wrap', children: m.empty }));

  // the meters: the figure, the bar with its line, and under it the line
  // today (Fable's: and its state) and the reset
  if (m.meters && m.meters.length) {
    sections.push(col(m.meters.map(x => {
      const left = [x.lineText, x.kind === 'premium' ? x.state : ''].filter(Boolean).join(' · ');
      return col([
        between(Text({ weight: 'medium', children: x.label }), Text({ tabular: true, weight: 'semibold', color: colorOf(x), children: Math.round(x.pct) + ' %' })),
        bar(x.pct, colorOf(x), x.line, x.label + ' ' + Math.round(x.pct) + '% used' + (x.line != null ? ', budget line ' + Math.round(x.line) + '%' : '')),
        left || x.reset ? between(left ? cap(left, { wrap: 'wrap' }) : null, x.reset ? cap(x.reset) : null, left ? {} : { justifyContent: 'flex-end' }) : null,
      ], { minWidth: 0 });
    }), { rowGap: 1, minWidth: 0 }));
  }

  // the context, against where it compacts (panes.mjs compactPointOf); no
  // Compact button (0.9.93, the user's word: "remove the compact button")
  if (m.context) {
    const c = m.context;
    sections.push(col([
      between(Text({ weight: 'medium', children: 'Context' }), Text({ tabular: true, weight: 'semibold', color: MODERN.context, children: c.used })),
      c.pct != null ? bar(c.pct, MODERN.context, null, 'Context ' + Math.round(c.pct) + '% of the way to where it compacts') : null,
      c.at ? between(cap('compacts at ' + c.at), c.left ? cap(c.left + ' left') : null) : null,
    ], { minWidth: 0 }));
  } else if (m.contextNote) sections.push(col([Text({ weight: 'medium', children: 'Context' }), cap(k.shown(m.contextNote), { wrap: 'wrap' })], { minWidth: 0 }));

  // the agents: the small robot (a check mark once done), the words and the
  // time, a thin bar of its progress, and its model and what it does now
  if (m.running && m.running.length) {
    const a = agentKit(k, m, o);
    sections.push(col([a.headed(head('Agents')), ...m.running.map((x, i) => {
      const c = a.colorOf(x, i);
      const tag = x && typeof x === 'object' && x.tag ? x.tag : '';
      const steps = x && typeof x === 'object' && x.bar ? x.bar : null;
      const own = x && typeof x === 'object' && x.words != null;
      if (!hasSvg) {
        const said = a.done(x) && own ? { ...x, text: x.words + (x.time ? ' · ' + x.time : '') } : x;
        const tagged = tag ? { ...said, text: said.text + ' (' + tag + ')' } : said;
        const lead = a.done(x) ? DONE_MARK + ' ' : '🤖 ';
        return steps ? col([a.words(tagged, lead), a.part(tagged, 'steps', { color: c, wrap: 'truncate-end' }, '   ' + stepsText(steps))], { minWidth: 0 }) : a.words(tagged, lead);
      }
      const at = own ? { ...x, text: x.words } : x;
      const timed = [own && x.prog ? x.prog : '', own && x.time ? x.time : ''].filter(Boolean).join(' · ');
      // what it does now: the call under way, as its card's last row says it
      const rows = x && typeof x === 'object' && x.full && Array.isArray(x.full.rows) ? x.full.rows : [];
      const now = !a.done(x) ? [...rows].reverse().find(r => r && r.kind === 'now' && typeof r.text === 'string') : null;
      const sub = [tag, now ? now.text : ''].filter(Boolean).join(' · ');
      const frac = steps ? (steps.total ? steps.done / steps.total : steps.frac || 0) : null;
      return row([a.mark(x, i, c), Box({ flexDirection: 'column', flexShrink: 1, flexGrow: 1, minWidth: 0, rowGap: 0, children: [
        between(Box({ flexDirection: 'column', flexShrink: 1, minWidth: 0, children: [a.words(at, '')] }),
          timed ? Box({ flexDirection: 'row', flexShrink: 0, children: [a.part(at, 'time', { size: 'caption', tabular: true, dimColor: true }, timed)] }) : null),
        frac !== null ? t.Svg({ source: thinBarSvg(frac, c), alt: steps.total ? 'Step ' + steps.done + ' of ' + steps.total : 'About ' + Math.round(100 * frac) + '% of its time' }) : null,
        sub ? a.part(at, 'tag', { size: 'caption', dimColor: true, wrap: 'truncate-end' }, sub) : null,
      ].filter(Boolean) })], { columnGap: 1, alignItems: 'center', minWidth: 0, ...a.hoverOf(x, i, c) });
    })], { rowGap: 1, minWidth: 0 }));
  }

  // the background tasks, folded, with Refresh at their row's end
  const tasks = tasksRows(k, m, o, label => Text({ weight: 'medium', wrap: 'wrap', children: label }));
  const alone = !(m.tasks && m.tasks.length) && !(m.todos && m.todos.length);
  if (tasks.length && !alone) sections.push(col(tasks, { rowGap: 1, minWidth: 0 }));

  if (m.mix && m.mix.length) {
    sections.push(col([head('Models this session'), ...m.mix.map((x, i) => col([
      between(Text({ wrap: 'truncate-end', children: x.name }), Text({ tabular: true, color: PALETTE[i % PALETTE.length], children: x.share + ' %' })),
      bar(x.share, PALETTE[i % PALETTE.length], null, x.name + ' ' + x.share + '%'),
    ], { minWidth: 0 }))], { rowGap: 1, minWidth: 0 }));
  }

  if (m.notes && m.notes.length) sections.push(col(m.notes.map(n => cap(k.shown(n), { wrap: 'wrap' })), { rowGap: 1, minWidth: 0 }));
  // Refresh alone, without tasks: at the pane's end
  if (tasks.length && alone) sections.push(...tasks);

  // a hairline between two sections, where there are drawings
  const out = hasSvg ? sections.flatMap((s, i) => (i ? [t.Svg({ source: hairSvg(), alt: 'A divider' }), s] : [s])) : sections;
  return col(out, { rowGap: 1, minWidth: 0 });
};
