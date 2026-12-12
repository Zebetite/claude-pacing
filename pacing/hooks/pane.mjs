// The pacing pane's drawing: a plain model in, a tree out. No `$`, and no
// state but the drawings already built (memo):
// readings.mjs builds the model (paneModel) and hands it here with the
// surface's element table. Where the table has `Svg` (desktop, vscode,
// mobile) the meters are drawn as vector bars and a ring; the terminal has
// none, and gets the same figures as rows of block characters.
//
// A drawing inside an Svg cannot see the theme, so its colours are fixed and
// chosen to read on a dark and on a light page: the tracks are a translucent
// grey, and every figure is a Text beside the drawing, never inside it.

export const LEVEL_COLORS = { ok: '#22d3ee', over: '#fbbf24', throttle: '#fb923c', stop: '#f43f5e' };
// the head-up display's own line colour: the frames, ticks and headings
export const HUD = '#22b8d8';
const LINE = HUD;
// The agents' colours (by slot) and the models' shares: cool ones only, none
// a level's (0.9.81: the third was the amber of "over", the fourth a pink
// near the red of "stop"; a teal and an indigo now).
export const PALETTE = ['#22d3ee', '#a78bfa', '#0d9488', '#6366f1', '#34d399', '#60a5fa', '#94a3b8'];
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
// A level's colour run: a lit bar passes through these from its
// start to its end, so more of it lit shows more colours.
export const SWEEPS = {
  '#22d3ee': ['#22d3ee', '#818cf8', '#e879f9'],
  '#fbbf24': ['#fde047', '#fb923c', '#f472b6'],
  '#fb923c': ['#fb923c', '#f43f5e', '#e879f9'],
  '#f43f5e': ['#fb7185', '#e11d48', '#c026d3'],
  '#34d399': ['#34d399', '#22d3ee', '#818cf8'],
};
// each section's own accent: its heading and its figures
// (welcome: a new install's welcome, 0.9.91: near white, no level's colour;
// context: since 0.9.91 half way between the green it had (#34d399) and a
// muted slate (#94a3b8), the user's words: "change context frame color in sci
// fi to more bland so it does not pop out as much", then "make context not as
// bland, something in the middle of before")
export const ACCENTS = { week: '#22d3ee', models: '#a78bfa', agents: '#f472b6', context: '#64bba9', tasks: '#60a5fa', welcome: '#e2e8f0' };
// the context bar's own green, half way between the bright one it was
// (#34d399) up to 0.9.90 and a dull one (#6ea58f)
export const CONTEXT_FILL = '#51bc94';
// the fill of a run of tool calls in an agent's transcript pane: darker than the section
export const OUT_FILL = 'rgba(2,6,23,0.45)';
// how strong an agent's own colour lies under its whole row while the
// pointer is over it (a row a press opens): a little over the section's TINT
export const AGENT_HOVER = 0.16;
// an agent's hover card (its whole task): a fill nothing shows through, for
// it lies over the rows above it, its edge in the agent's colour this strong,
// and its own text colours, since the fill is dark whatever the theme
export const CARD_FILL = '#0b1220';
export const CARD_EDGE = 0.6;
export const CARD_TEXT = '#e5e7eb';
export const CARD_DIM = '#cbd5e1';
// the lines a run of edits added and took out, on the card's dark fill
export const CARD_ADD = '#4ade80';
export const CARD_DEL = '#fb7185';
// The card's room: it grows upward from just above the list and is cut
// where the pane ends, and a Box has no greatest height. What it holds is
// short by itself: the description, and the agent's steps (0.9.83), a
// Text of one row each (`maxLines` 1), a dozen at most as the model keeps
// them.
const blend = (a, b, k) => {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const c = s => Math.round(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * k);
  return '#' + [16, 8, 0].map(s => c(s).toString(16).padStart(2, '0')).join('');
};
// How far a figure is over its budget line, in points, sets its colour (the
// user's word). From the line it blends from its normal colour to yellow,
// yellow at OVER_CALM points over (the user's word, 0.9.49: a blend from
// the line, not a switch at 5); past that it runs on to orange and red, red
// at OVER_RED points and beyond. A bar's cells do the same,
// each by how far past the line it stands, from its own colour.
export const OVER_CALM = 5;
export const OVER_RED = 30;
export const YELLOW = '#facc15';
export const ORANGE = '#fb923c';
export const OVER_RUN = [YELLOW, ORANGE, '#f43f5e'];
// the colour at `k` (0 to 1) along OVER_RUN
const runAt = k => {
  const at = clamp(k, 0, 1) * 2, i = Math.min(1, Math.floor(at));
  return blend(OVER_RUN[i], OVER_RUN[i + 1], at - i);
};
export const overShade = by => runAt((by - OVER_CALM) / (OVER_RED - OVER_CALM));
// How much of the normal colour (`base`) every shade keeps, to the far end
// of the run (the user's word, 0.9.49: 30% of the base colour, as the
// context bar keeps its green); none without a base.
export const OVER_KEEP = 0.3;
export const kept = (shade, base) => (base ? blend(shade, base, OVER_KEEP) : shade);
// the colour at `by` points over its line: null (its normal colour) on or
// under the line; given `base` (that normal colour, #rrggbb), a blend from
// it to yellow up to OVER_CALM; without one, null up to OVER_CALM; past it
// the run
export const overText = (by, base = null) => (typeof by !== 'number' || by <= 0 ? null
  : by <= OVER_CALM ? (base ? kept(blend(base, YELLOW, by / OVER_CALM), base) : null) : kept(overShade(by), base));
// The context (the user's word, 0.9.49): its own green up to CONTEXT_WARM
// tokens, then blending to yellow, orange and red, red at the bar's end
// (the model's window). `k`: 0 at CONTEXT_WARM, 1 at the end.
export const CONTEXT_WARM = 300000;
export const CONTEXT_RUN = [CONTEXT_FILL, YELLOW, ORANGE, '#f43f5e'];
// how much of the context's own green stays in every cell of the blend, to
// its end (the user's word, 0.9.49: keep the base colour somewhat all the way)
export const CONTEXT_KEEP = 0.3;
export const contextShade = k => {
  const at = clamp(k, 0, 1) * (CONTEXT_RUN.length - 1), i = Math.min(CONTEXT_RUN.length - 2, Math.floor(at));
  return blend(blend(CONTEXT_RUN[i], CONTEXT_RUN[i + 1], at - i), CONTEXT_FILL, CONTEXT_KEEP);
};
// where on the bar (a share of 100) the blend starts, for a window of `max`
// tokens; null when the window is no larger than CONTEXT_WARM
export const contextWarmAt = max => (max > CONTEXT_WARM ? CONTEXT_WARM / max * 100 : null);
// the context's colour at `pct` of the bar, the blend starting at `warm`
export const contextTone = (pct, warm) => (warm != null && pct > warm ? contextShade((pct - warm) / (100 - warm)) : CONTEXT_FILL);
// The per-model meter (Fable's, `loud`) is used more freely than the week,
// so it has a scale of its own (the user's word): from the line its normal
// colours blend to yellow, yellow at PREM_CALM points over, everywhere
// (cells, line, tag, figure, words; 0.9.49: a blend, not a switch at 20);
// yellow up to PREM_YELLOW, orange at half way to PREM_RED, red from PREM_RED.
export const PREM_CALM = 20;
export const PREM_YELLOW = 40;
export const PREM_RED = 80;
export const premShade = by => runAt((by - PREM_YELLOW) / (PREM_RED - PREM_YELLOW));
// its colour at `by` points over its line, as overText on its own scale:
// given `base`, a blend from it to yellow up to PREM_CALM
export const premText = (by, base = null) => (typeof by !== 'number' || by <= 0 ? null
  : by <= PREM_CALM ? (base ? kept(blend(base, YELLOW, by / PREM_CALM), base) : null) : kept(premShade(by), base));
// the words' normal colours, as #rrggbb to blend from: the level's words
// (drawn 'success' on or under the line) and a dim caption
export const SUCCESS_HEX = '#22c55e';
export const DIM_HEX = '#94a3b8';
// the width, in characters, of an agent's progress figure beside its bar
// ("2/4", "~60%", "12/24"): shorter ones are padded, so the bars line up
export const PROG_CELLS = 5;
// the colour at `k` (0 to 1) along a level's run; a colour without a run is itself
export const sweepAt = (color, k) => {
  const stops = SWEEPS[color];
  if (!stops) return color;
  const at = clamp(k, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(at));
  return blend(stops[i], stops[i + 1], at - i);
};
const num = n => (Math.round(n * 100) / 100).toString();
// A text that wraps breaks only at a space, so a path, a URL or a long word
// stood past the pane's edge. In a run of more than BREAK_AT letters
// without a space, a break is allowed (a zero-width space) after each / \ . _
// ? & = - and in any stretch still longer than BREAK_AT; nothing is shown.
export const BREAK_AT = 24;
export const breakable = s => String(s ?? '').replace(new RegExp('\\S{' + (BREAK_AT + 1) + ',}', 'g'),
  w => w.replace(/[/\\._?&=-]/g, '$&​').replace(new RegExp('[^​]{' + BREAK_AT + '}(?=[^​])', 'g'), '$&​'));

// ---- a drawing's own names, and each drawing built once ----
// Every drawing named its glow filter "glow", each with a region of its own
// (a bar's, a dial's). A surface that puts several drawings into one
// document (the README's pictures do) has one name space for them all:
// url(#glow) then meant the first drawing's filter in every other one, and
// its region cut their glow. So each drawing's names end in a name of its
// own, its kind and a hash of what it was drawn from: the same input gives
// the same text, and two drawings alike in every input share a name for
// definitions that are alike too.
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export const drawingId = (kind, ...inputs) => kind + '-' + hash(JSON.stringify(inputs));
// the glow filter under the name `id`; `y` and `h` (percent) are its region
const glow = (id, y = -80, h = 260) => '<filter id="' + id + '" x="-30%" y="' + y + '%" width="160%" height="' + h + '%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
// While agents run the pane is drawn again every 5 seconds and at every
// step, each time from strings, though the bars, the frames and
// the robots seldom change between two draws. Each builder is a pure
// function of its arguments, so what it built is kept by them, the last
// MEMO_MAX drawings in all (the one used longest ago goes first), and an
// unchanged drawing is not built again.
export const MEMO_MAX = 64;
const built = new Map();
let builds = 0;
export const memo = (kind, build) => (...args) => {
  // (an argument left out is not one given as null: each takes its default)
  const key = kind + JSON.stringify(args, (k, v) => (v === undefined ? '\u0000' : v));
  let svg = built.get(key);
  if (svg === undefined) {
    svg = build(...args);
    builds++;
    if (built.size >= MEMO_MAX) built.delete(built.keys().next().value);
  } else built.delete(key);
  built.set(key, svg);
  return svg;
};
// how many drawings are kept now, and how many were built in all (for the tests)
export const builtCount = () => built.size;
export const buildsDone = () => builds;

// ---- animations that go on across a redraw ----
// The robots blink without end (and until 0.9.91 the dial's rings turned
// and its core breathed). A surface that is handed a drawing starts its animations at their
// first frame, and the pane is drawn again every few seconds while agents
// run and at every reading: the rings snapped back to where they began and
// the core's breath started over, which showed as the dial jumping (the
// user's word). So where a drawing stands in each animation is taken from
// the clock, not from when it was handed over: phased(svg, now) writes
// every animation's begin as the negative of how far into its turn it is at
// `now` (ms), `begin="-12.3s"`, and a drawing handed over again goes on
// where the last one was. Each builder writes `dur` and then `begin` (the
// delay that staggers it), and that pair is what is rewritten; the builders
// stay pure, and what they built is kept (memo) without the time in it.
// Rounded so the text holds still between two draws close together: to a
// tenth of a second for a turn of PHASE_SLOW seconds or more (a third of a
// degree of the slowest ring), to a twentieth under it. Without a time
// (`now` absent or 0: a still picture) the drawing is left as built.
export const PHASE_SLOW = 10;
export const phaseOf = (dur, delay, now) => {
  const step = dur >= PHASE_SLOW ? 0.1 : 0.05;
  const at = Math.round(Math.round((((now / 1000 - delay) % dur) + dur) % dur / step) * step * 100) / 100;
  // (rounded up to a whole turn is its start)
  return at >= dur ? 0 : at;
};
export const phased = (svg, now) => (!(now > 0) ? svg
  : svg.replace(/dur="([\d.]+)s" begin="([\d.]+)s"/g, (all, dur, delay) => { const p = phaseOf(+dur, +delay, now); return 'dur="' + dur + 's" begin="' + (p ? '-' + p : '0') + 's"'; }));

// One horizontal bar, as a row of slanted cells: segments side by side (each
// a share of 100) light their cells in their colour, the rest stay dim; an
// optional marker (a share of 100) is a bright tick with a small arrow head.
// A thin frame with corner marks runs under it.
export const BAR_CELLS = 36;
// `loud` (a per-model meter's budget line): under the line it is drawn as
// the week's, a white tick with an arrow; past it, a thick line with a tag
// saying by how much, on a band behind the cells over the line (still: the
// user's word, a pulse drew too much), in the shade of how far over it is.
// On every bar with a line the cells past it take overText by how far past
// the line each stands: from their own colours blending to yellow at
// OVER_CALM past, then the run (a loud bar's premText: yellow at PREM_CALM
// past); the cells up to it keep the bar's own colours.
export const LINE_TAG = 18;
// how many whole points a bar's figure is past its line: of the figure as
// it is, not as the bar draws it (a bar ends at 100; 104 against a line at
// 90 is 14 over, as the words say, not 10)
export const overBy = (segments, marker) => Math.round(segments.reduce((a, s) => a + Math.max(0, s.pct), 0) - marker);
// an arrow's top edge, `half` to each side of the line at x, kept inside a
// drawing w wide: its tip stays on the line (on the week's last day the
// line is at 100 and the arrow's right half was cut off: 0.9.53)
const arrowLeft = (x, half, w) => num(clamp(x, half + 0.5, w - half - 0.5) - half);
// the bars' cells and drawing a little taller (0.9.92, the user's word: "make
// progressbars a little bigger"): 18 high in a 38 drawing, from 14 in 34
const BAR_CH = 18, BAR_H = 38;
export const barSvg = memo('bar',(segments, marker = null, w = 480, h = BAR_H, loud = false, warm = null) => {
  const total = clamp(segments.reduce((a, s) => a + Math.max(0, s.pct), 0), 0, 100);
  // (not by `loud`: under the line a loud bar is the plain one, name and all)
  const g = 'glow-' + drawingId('bar', segments, marker, w, h);
  // loud only past the line: under it, the week's own tick and arrow (the
  // user's word: Fable's line like the weekly one)
  // (past it by a whole point, rounded as the words under the bar round it:
  // by any amount, less than half a point over drew the tag "OVER +0"
  // above words that said it was not over: 0.9.53)
  if (loud && marker !== null && overBy(segments, marker) >= 1) return loudBarSvg(segments, marker, w, h + LINE_TAG + 10);
  // with a marker, room above the cells for its arrow
  if (marker !== null) h += 5;
  const n = BAR_CELLS, gap = 3, slant = 5, top = marker !== null ? 13 : 8, ch = BAR_CH;
  const cw = (w - slant - gap * (n - 1)) / n;
  // at least one cell for anything above nothing
  const lit = total > 0 ? Math.max(1, Math.round(total / 100 * n)) : 0;
  const colorAt = i => {
    // (a cell's middle, in points of the bar)
    const mid = (i + 0.5) / n * 100;
    const past = marker !== null && segments.length === 1 && mid > marker ? (loud ? premText : overText)(Math.min(mid, total) - marker, sweepAt(segments[0].color, i / (n - 1))) : null;
    if (past) return past;
    // `warm` (the context's bar): its own colour up to it, the cells past it blending by where they stand
    if (warm !== null && segments.length === 1) return mid > warm ? contextShade((mid - warm) / (100 - warm)) : segments[0].color;
    if (segments.length === 1) return sweepAt(segments[0].color, i / (n - 1));
    const at = (i + 0.5) / lit * total;
    let run = 0;
    for (const s of segments) { run += Math.max(0, s.pct); if (at <= run) return s.color; }
    return segments.length ? segments[segments.length - 1].color : HUD;
  };
  const cell = (i, fill, extra) => {
    const x = i * (cw + gap);
    return '<path d="M' + num(x + slant) + ' ' + top + 'h' + num(cw) + 'l' + (-slant) + ' ' + ch + 'h' + num(-cw) + 'z" fill="' + fill + '"' + extra + '/>';
  };
  let on = '', off = '';
  for (let i = 0; i < n; i++) { if (i < lit) on += cell(i, colorAt(i), ''); else off += cell(i, '#808080', ' fill-opacity="0.2"'); }
  let tick = '';
  if (marker !== null) {
    const x = num(clamp(marker, 0, 100) / 100 * (w - slant) + slant / 2);
    // a rect, not a line: a filter on a zero-wide box draws nothing
    // the arrow above it, large and edged dark (the user's word: more visible)
    tick = '<rect x="' + num(x - 1.75) + '" y="6" width="3.5" height="' + (h - 11) + '" rx="1.5" fill="' + BUDGET_LINE + '" filter="url(#' + g + ')"/>'
      + '<path d="M' + x + ' 12L' + arrowLeft(+x, 7, w) + ' 1h14z" fill="' + BUDGET_LINE + '" stroke="#0b1220" stroke-width="1" stroke-linejoin="round"/>';
  }
  const by = h - 4;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">'
    + '<defs>' + glow(g) + '</defs>'
    + '<path d="M0 ' + (by - 4) + 'v4h' + w + 'v-4" fill="none" stroke="' + HUD + '" stroke-opacity="0.55" stroke-width="1"/>'
    + off + '<g filter="url(#' + g + ')">' + on + '</g>' + tick + '</svg>';
});
const loudBarSvg = (segments, marker, w, h) => {
  const g = 'glow-' + drawingId('loud', segments, marker, w, h);
  const n = BAR_CELLS, gap = 3, slant = 5, ch = BAR_CH, top = LINE_TAG + 14;
  const cw = (w - slant - gap * (n - 1)) / n;
  const total = clamp(segments.reduce((a, s) => a + Math.max(0, s.pct), 0), 0, 100);
  const lit = total > 0 ? Math.max(1, Math.round(total / 100 * n)) : 0;
  const m = clamp(marker, 0, 100);
  // only drawn past the line (barSvg): the line, its tag and its arrow in
  // BUDGET_LINE, always; the band over the line in the shade of how far
  // over the meter is (from HUD, yellow at PREM_CALM)
  const lineCol = premText(total - m, HUD) || HUD;
  const x = clamp(m / 100 * (w - slant) + slant / 2, 2, w - 2);
  const base = segments.length ? segments[0].color : HUD;
  const cell = (i, fill, extra) => {
    const cx = i * (cw + gap);
    return '<path d="M' + num(cx + slant) + ' ' + top + 'h' + num(cw) + 'l' + (-slant) + ' ' + ch + 'h' + num(-cw) + 'z" fill="' + fill + '"' + extra + '/>';
  };
  let on = '', hot = '', off = '';
  for (let i = 0; i < n; i++) {
    const mid = i * (cw + gap) + slant / 2 + cw / 2;
    if (i >= lit) off += cell(i, '#808080', ' fill-opacity="0.2"');
    else if (mid > x) hot += cell(i, premText(Math.min((mid - slant / 2) / (w - slant) * 100, total) - m, sweepAt(base, i / (n - 1))) || sweepAt(base, i / (n - 1)), '');
    else on += cell(i, sweepAt(base, i / (n - 1)), '');
  }
  // the stretch over the line, as a band behind the cells
  const xEnd = lit / n * (w - slant) + slant / 2;
  const band = xEnd > x
    ? '<rect x="' + num(x) + '" y="' + (top - 3) + '" width="' + num(xEnd - x) + '" height="' + (ch + 6) + '" fill="' + lineCol + '" fill-opacity="0.22"/>' : '';
  const word = 'OVER +' + overBy(segments, marker);
  const tw = word.length * 8 + 12, lw = 6;
  const tx = clamp(x - tw / 2, 0, w - tw);
  const tag = '<g>'
    + '<rect x="' + num(tx) + '" y="0" width="' + num(tw) + '" height="' + LINE_TAG + '" rx="2" fill="' + BUDGET_LINE + '"/>'
    + '<text x="' + num(tx + tw / 2) + '" y="' + (LINE_TAG - 5) + '" text-anchor="middle" ' + FONT + ' font-size="12.5" font-weight="700" letter-spacing="0.5" fill="#0b1220">' + word + '</text>'
    + '<rect x="' + num(x - lw / 2) + '" y="' + (LINE_TAG + 6) + '" width="' + lw + '" height="' + (h - 9 - LINE_TAG) + '" rx="1.5" fill="' + BUDGET_LINE + '" filter="url(#' + g + ')"/>'
    // an arrow under the tag, as the weekly bar has, larger
    + '<path d="M' + num(x) + ' ' + (LINE_TAG + 13) + 'L' + arrowLeft(x, 8, w) + ' ' + (LINE_TAG + 1) + 'h16z" fill="' + BUDGET_LINE + '" stroke="#0b1220" stroke-width="1" stroke-linejoin="round"/>'
    + '</g>';
  const by = h - 4;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">'
    + '<defs>' + glow(g) + '</defs>'
    + '<path d="M0 ' + (by - 4) + 'v4h' + w + 'v-4" fill="none" stroke="' + HUD + '" stroke-opacity="0.55" stroke-width="1"/>'
    + band + off + '<g filter="url(#' + g + ')">' + on + hot + '</g>' + tag + '</svg>';
};

// An agent at work, as a small robot: a head with eyes that blink, an
// antenna whose light pulses, and a mouth of bars that move while it works.
// `i` staggers the animations so a row of them does not move as one.
// The eyes and the antenna's light glow, and they are what moves: each was
// one shape under the blur filter, so the blur was worked out again at every
// frame of the blink and the pulse, for as long as the pane is open. Their
// glow is now a shape of its own behind each, filled with a gradient that
// fades out as the blur did, and it moves with its shape (the eye's glow
// closes with the eye, the light's fades with the light): the same look, and
// nothing blurred is animated. The robot has no filter left.
export const robotSvg = memo('robot', (color = HUD, i = 0, size = 48) => {
  const d = (0.37 * i) % 2;
  const halo = 'halo-' + drawingId('robot', color, i, size);
  const anim = (attr, values, dur, begin = 0) => '<animate attributeName="' + attr + '" values="' + values + '" dur="' + dur + 's" begin="' + num(begin + d) + 's" repeatCount="indefinite"/>';
  const eye = x => '<rect x="' + num(x - 2.5) + '" y="16.5" width="12" height="13" rx="5" fill="url(#' + halo + ')">' + anim('height', '13;13;2.4;13;13', 3.6) + anim('y', '16.5;16.5;21.8;16.5;16.5', 3.6) + '</rect>'
    + '<rect x="' + x + '" y="20" width="7" height="6" rx="1.5" fill="' + color + '">' + anim('height', '6;6;0.8;6;6', 3.6) + anim('y', '20;20;22.6;20;20', 3.6) + '</rect>';
  const bar = (x, k) => '<rect x="' + x + '" y="32" width="3" height="4" fill="' + color + '">' + anim('height', '2;6;3;5;2', 0.9, k * 0.15) + anim('y', '34;30;33;31;34', 0.9, k * 0.15) + '</rect>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 48 48">'
    + '<defs><radialGradient id="' + halo + '"><stop offset="0" stop-color="' + color + '" stop-opacity="0.75"/><stop offset="0.5" stop-color="' + color + '" stop-opacity="0.4"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></radialGradient></defs>'
    // antenna
    + '<path d="M24 12V6" stroke="' + color + '" stroke-width="2" stroke-linecap="round"/>'
    + '<g><circle cx="24" cy="5" r="5.6" fill="url(#' + halo + ')"/><circle cx="24" cy="5" r="2.6" fill="' + color + '"/>' + anim('opacity', '1;0.25;1', 1.4) + '</g>'
    // ears
    + '<rect x="4" y="20" width="4" height="10" rx="1.5" fill="' + color + '" fill-opacity="0.7"/><rect x="40" y="20" width="4" height="10" rx="1.5" fill="' + color + '" fill-opacity="0.7"/>'
    // head
    + '<rect x="9" y="12" width="30" height="28" rx="6" fill="' + color + '" fill-opacity="0.12" stroke="' + color + '" stroke-width="2"/>'
    + eye(14.5) + eye(26.5)
    + bar(16.5, 0) + bar(20.5, 1) + bar(24.5, 2) + bar(28.5, 3)
    // a scan line passing over the face
    + '<rect x="11" y="14" width="26" height="1.5" fill="' + color + '" fill-opacity="0.5">' + anim('y', '14;37;14', 2.8) + '</rect>'
    + '</svg>';
});
// The robot's side in an agent's row, in CSS pixels: two thirds of the 36 it
// had (the user's word, 0.9.91: "smaller robot in agents"), in both layouts.
export const ROBOT_SIZE = 24;
// An agent whose run is done: a check mark in its robot's place (the user's
// word, 0.9.91: "with check mark when done"), a ring and a tick, still.
export const checkSvg = memo('check', (color = SUCCESS_HEX, size = ROBOT_SIZE) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 24 24">'
  + '<circle cx="12" cy="12" r="10" fill="' + color + '" fill-opacity="0.14" stroke="' + color + '" stroke-width="1.6"/>'
  + '<path d="M7 12.5l3.2 3.2L17 8.8" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
// the row's mark on a surface without Svg, for a run done
export const DONE_MARK = '✓';

// the same bar in block characters, for a surface without Svg
// (`marker`: a budget line drawn as ┃ in its place)
export const barText = (segments, cells = 24, marker = null) => {
  const full = clamp(Math.round(segments.reduce((n, s) => n + s.pct, 0) / 100 * cells), 0, cells);
  const s = ('█'.repeat(full) + '░'.repeat(cells - full)).split('');
  if (marker !== null) s[clamp(Math.round(clamp(marker, 0, 100) / 100 * cells) - 1, 0, cells - 1)] = '┃';
  return s.join('');
};

// An agent's progress right under its words (readings.mjs stepBarOf), the
// most visible part of its row (the user's word: the bars matter more than
// the text): a slanted segment a step, the steps done lit in `color`, the
// one at work a lit border, glowing, over the track (half lit, it
// read as done: the user's word, 0.9.60), the rest a dim track edged in the colour; past
// STEPS_MAX steps, or with no steps, one bar lit by the share done (the
// time run against the estimate: `frac`). Twice the height it had (0.9.44).
export const STEPS_MAX = 24;
export const STEPS_H = 24;
const TRACK = c => 'fill="' + c + '" fill-opacity="0.14" stroke="' + c + '" stroke-opacity="0.45" stroke-width="1"';
const AT_WORK_CELL = (c, g) => 'fill="' + c + '" fill-opacity="0.08" stroke="' + c + '" stroke-width="2" filter="url(#' + g + ')"';
export const stepsSvg = memo('steps', (bar, color = HUD, w = 480) => {
  const h = STEPS_H, slant = 6;
  let body = '';
  if (bar.total && bar.total <= STEPS_MAX) {
    const n = bar.total, gap = 6, sw = (w - slant - 1 - gap * (n - 1)) / n;
    const g = 'glow-' + drawingId('steps', bar, color, w);
    if (bar.done < n) body += '<defs>' + glow(g, -40, 180) + '</defs>';
    for (let i = 0; i < n; i++) {
      const fill = i < bar.done ? 'fill="' + color + '"' : i === bar.done ? AT_WORK_CELL(color, g) : TRACK(color);
      body += '<path d="M' + num(i * (sw + gap) + slant + 0.5) + ' 3h' + num(sw) + 'l' + (-slant) + ' 18h' + num(-sw) + 'z" ' + fill + '/>';
    }
  } else {
    const k = bar.total ? bar.done / bar.total : clamp(bar.frac || 0, 0, 1);
    body = '<rect x="0.5" y="4.5" width="' + (w - 1) + '" height="15" rx="4" ' + TRACK(color) + '/>'
      + (k > 0 ? '<rect x="0.5" y="4.5" width="' + num(Math.max(8, k * (w - 1))) + '" height="15" rx="4" fill="' + color + '"/>' : '');
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + body + '</svg>';
});
// the same in full blocks, for a surface without Svg: a step two cells (one
// past 12 steps), done █, at work ▓, to come ░; the time as 24 cells
export const stepsText = bar => {
  if (!(bar.total && bar.total <= STEPS_MAX)) return barText([{ pct: 100 * (bar.total ? bar.done / bar.total : clamp(bar.frac || 0, 0, 1)) }], 24);
  const per = bar.total <= 12 ? 2 : 1, done = Math.min(bar.done, bar.total);
  return '█'.repeat(per * done) + (done < bar.total ? '▓'.repeat(per) + '░'.repeat(per * (bar.total - done - 1)) : '');
};

// ---- marks the drawings share ----
// (The reactor dial for the week went in 0.9.91, the user's word: "remove
// reactor dial in scifi"; the headline is the time left today in words.)
const FONT = 'font-family="ui-monospace,Consolas,Menlo,monospace"';
export const AMBER = '#fbbf24';
// every budget line, on the bars: one white, the same however far over (the
// user's word, 0.9.49: #EEEEEE all the time)
export const BUDGET_LINE = '#eeeeee';

// A console's ruler: a base line with fine marks, three solid blocks at its
// start and a bracket at its end. Drawn under the headline, between it and
// the meters.
export const rulerSvg = memo('ruler', (w = 480, h = 12) => {
  let marks = '';
  for (let x = 60, i = 0; x < w - 16; x += 10, i++) marks += '<path d="M' + x + ' ' + (i % 5 ? 5 : 2) + 'V8" stroke="' + HUD + '" stroke-opacity="' + (i % 5 ? 0.4 : 0.85) + '" stroke-width="1"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">'
    + '<rect x="0" y="2" width="12" height="6" fill="' + HUD + '"/><rect x="16" y="2" width="12" height="6" fill="' + HUD + '" fill-opacity="0.65"/><rect x="32" y="2" width="12" height="6" fill="' + AMBER + '"/>'
    + '<path d="M52 8H' + (w - 8) + '" stroke="' + HUD + '" stroke-opacity="0.7" stroke-width="1"/>' + marks
    + '<path d="M' + (w - 8) + ' 1h7v10h-7" fill="none" stroke="' + HUD + '" stroke-width="1.2"/></svg>';
});


// The pane's frame: an edge across its top (a tab with a cut corner, a step
// down to the line, fine marks at the far end) and one across its bottom (a
// notch in the middle holding three blocks).
export const edgeSvg = memo('edge', (bottom = false, w = 480, h = 16, HUD = LINE) => {
  const s = 'fill="none" stroke="' + HUD + '" stroke-width="1.3"';
  let marks = '';
  for (let x = w - 96; x < w - 14; x += 8) marks += '<path d="M' + x + ' 10v4" stroke="' + HUD + '" stroke-opacity="0.55" stroke-width="1"/>';
  const body = bottom
    ? '<path d="M1 1v7l6 6h' + (w / 2 - 47) + 'l6 -6h68l6 6h' + (w / 2 - 47) + 'l6 -6V1" ' + s + '/>'
      + '<rect x="' + (w / 2 - 24) + '" y="11" width="12" height="3" fill="' + HUD + '"/><rect x="' + (w / 2 - 6) + '" y="11" width="12" height="3" fill="' + HUD + '" fill-opacity="0.6"/><rect x="' + (w / 2 + 12) + '" y="11" width="12" height="3" fill="' + AMBER + '"/>'
    : '<path d="M1 15V7l6 -6h130l7 7H' + (w - 8) + 'l7 7" ' + s + '/>'
      + '<rect x="12" y="5" width="46" height="4" fill="' + HUD + '"/><rect x="64" y="5" width="14" height="4" fill="' + AMBER + '"/><rect x="84" y="5" width="8" height="4" fill="' + HUD + '" fill-opacity="0.55"/>' + marks;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + body + '</svg>';
});

// A section's frame: an edge above it and one below, each section's its own
// shape, in the section's accent, filled with the same light tint the
// section's body has so the three read as one panel.
//   week:    a tab at the left with blocks, fine marks at the right; below, a
//            cut corner at the left and a notch at the right
//   agents:  a raised tab in the middle with three lights; below, a notch in
//            the middle with three blocks
//   models:  a tab at the right, slanted hatching at the left; below, the
//            mirror of it
//   context: a bracket at each end and a broken line between; the same below
export const TINT = 0.09;
export const FRAMES = ['week', 'agents', 'models', 'context'];
export const frameSvg = memo('frame', (kind = 'week', bottom = false, accent = HUD, w = 480) => {
  const h = bottom ? 12 : 14, e = w - 1;
  const st = 'fill="none" stroke="' + accent + '" stroke-width="1.3"';
  const rect = (x, y, rw, rh, op = 1) => '<rect x="' + x + '" y="' + y + '" width="' + rw + '" height="' + rh + '" fill="' + accent + '"' + (op < 1 ? ' fill-opacity="' + op + '"' : '') + '/>';
  let hatch = '';
  const hatchAt = (from, y) => { for (let x = from; x < from + 64; x += 7) hatch += '<path d="M' + x + ' ' + (y + 4) + 'l4 -4" stroke="' + accent + '" stroke-opacity="0.7" stroke-width="1.1"/>'; };
  let line, extra = '';
  if (!bottom) {
    if (kind === 'agents') {
      line = 'M1 14V7H' + (w / 2 - 60) + 'l6 -6h108l6 6H' + e + 'V14';
      extra = [-18, 0, 18].map((d, i) => '<circle cx="' + (w / 2 + d) + '" cy="5" r="2" fill="' + accent + '"><animate attributeName="opacity" values="1;0.25;1" dur="1.8s" begin="' + (i * 0.3) + 's" repeatCount="indefinite"/></circle>').join('')
        + rect(8, 10, 22, 2, 0.6) + rect(w - 30, 10, 22, 2, 0.6);
    } else if (kind === 'models') {
      line = 'M1 14V7H' + (w - 104) + 'l6 -6h91l6 6V14';
      hatchAt(10, 9);
      extra = rect(w - 90, 4, 34, 3.5) + rect(w - 51, 4, 10, 3.5, 0.55) + rect(w - 36, 4, 10, 3.5, 0.55) + hatch;
    } else if (kind === 'context') {
      line = 'M11 4H1V14M' + (e - 10) + ' 4H' + e + 'V14';
      extra = '<path d="M17 4H' + (e - 16) + '" ' + st + ' stroke-dasharray="20 6"/>' + rect(17, 8, 40, 2, 0.6) + rect(w - 57, 8, 40, 2, 0.6);
    } else {
      line = 'M1 14V6l5 -5h92l6 6H' + e + 'V14';
      let marks = '';
      for (let x = w - 92; x < w - 10; x += 8) marks += '<path d="M' + x + ' 10v3" stroke="' + accent + '" stroke-opacity="0.6" stroke-width="1"/>';
      extra = rect(10, 4.5, 34, 3.5) + rect(49, 4.5, 10, 3.5, 0.55) + marks;
    }
  } else if (kind === 'agents') {
    line = 'M1 0V5l6 6H' + (w / 2 - 46) + 'l6 -6h80l6 6H' + (e - 6) + 'l6 -6V0';
    extra = rect(w / 2 - 26, 8, 12, 3) + rect(w / 2 - 6, 8, 12, 3, 0.6) + rect(w / 2 + 14, 8, 12, 3, 0.35);
  } else if (kind === 'models') {
    line = 'M1 0V5l6 6h86l6 -6H' + e + 'V0';
    hatchAt(w - 74, 1);
    extra = rect(12, 7, 30, 2.5) + rect(47, 7, 9, 2.5, 0.55) + hatch;
  } else if (kind === 'context') {
    line = 'M1 0V8H11M' + (e - 10) + ' 8H' + e + 'V0';
    extra = '<path d="M17 8H' + (e - 16) + '" ' + st + ' stroke-dasharray="20 6"/>';
  } else {
    line = 'M1 0V5l6 6H' + (w - 96) + 'l6 -6H' + e + 'V0';
    extra = rect(w - 84, 7, 12, 3) + rect(w - 68, 7, 12, 3, 0.6) + rect(w - 52, 7, 12, 3, 0.35);
  }
  // the tint under the edge: the outline closed along the body's side; the
  // bracket frame has no closed outline, so a plain band
  const fill = kind === 'context'
    ? '<rect x="1" y="' + (bottom ? 0 : 4) + '" width="' + (w - 2) + '" height="' + (bottom ? 8 : 10) + '" fill="' + accent + '" fill-opacity="' + TINT + '"/>'
    : '<path d="' + line + 'Z" fill="' + accent + '" fill-opacity="' + TINT + '"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">'
    + fill + '<path d="' + line + '" ' + st + '/>' + extra + '</svg>';
});

// The tree. `t` is the surface's element table; `m` the model:
//   level 'ok' | 'over' | 'throttle' | 'stop', levelText, tone (what the
//     words say: 'ok', 'close', 'over', 'far' or 'stop'; their colour)
//   budget { big, sub, short } | null: the time left today, what that means
//     (Sci Fi's words) and the same said short (Modern's)
//   meters [{ label, pct, line?, note?, kind?, lineText?, state?, reset? }]
//   notes [text]
//   mix [{ name, share }]
//   running [text | { text, id }]: with an id (and o.onAgent) the row's words
//     are a Button, and a press on them asks for that agent's transcript
//   context { used, text, tokens, max, pct, at, left } | null, contextNote:
//     its size, measured against where it compacts (max, at; none where
//     that is not known: pct null)
//   compact 'offer' | 'running' | null: a Compact button in the Context
//     section (o.onCompact), reading "Compacting…" while one runs; on the
//     terminal a line of text in its place
//   todos [{ id, title, items: [{ text, status }], open }]: each running
//     agent's own task list, first in Background tasks, folded unless open
//   tasks [{ kind, what, state, time }]: the background tasks, the last
//     section; state 'running', 'done', 'failed' or 'stopped'; tasksOpen:
//     the section open (folded to its one row at first)
//   running items may also carry tag (the model, ↑ or ↓ against the
//     session's), bar (stepBarOf: { done, total } or { frac }), done (a
//     run that ended) and state (how it ended)
//   empty (text, when there is no reading)
//   welcome [text] | absent: a new install's welcome, first in the pane: its
//     lines, the two layouts to pick (o.onLayout) and a Got it button
//     (o.onWelcome), on every surface
// `o`: surface, placement, onRefresh, onAgent(id), onCompact, onTodo(id),
// onTasks, onWelcome, onLayout(name), picked (the layout pressed in the
// welcome), now (ms: where the animations stand, see phased; absent in a
// still picture).
// The pane has two layouts (0.9.91, the user's word: "graphics should be a
// choice when first installing and a setting you can change"): Sci Fi,
// drawn here (paneView), and Modern (modern.mjs modernView), from the one
// model. What both draw alike is below: the welcome, an agent's row's
// presses and hover card, the background tasks folded with Refresh.
export const TASK_MARKS = { done: '✓ done', failed: '✗ failed', stopped: '■ stopped' };
// an agent's own task's mark in Background tasks: done, under way, to do
export const TODO_MARKS = { completed: '✓', in_progress: '▸', pending: '○' };
// the layouts as the setting names them, and as the user reads them
export const LAYOUT_NAMES = { scifi: 'Sci Fi', modern: 'Modern' };
// The headline's colour, by what its words say (m.tone, the week's own
// points over its line; the user's word, 0.9.91: an over-budget headline
// was drawn green): one scale by the week's points over its line (m.toneBy),
// linear within each band (the user's words: "close to budget should be a
// gradient from normal color to next amber", "so 5-10 is amber to orange
// gradient and 10+ orange to red gradient"): green on the line, amber at 5
// over, orange at 10, red from 20 and when the week is nearly used. The
// words stay by band; in both layouts.
export const TONE_STOPS = [[0, SUCCESS_HEX], [5, LEVEL_COLORS.over], [10, ORANGE], [20, LEVEL_COLORS.stop]];
export const toneShade = by => {
  const i = TONE_STOPS.findIndex(([at]) => by < at);
  if (i < 0) return TONE_STOPS[TONE_STOPS.length - 1][1];
  if (i === 0) return TONE_STOPS[0][1];
  const [a, x] = TONE_STOPS[i - 1], [b, y] = TONE_STOPS[i];
  return blend(x, y, (by - a) / (b - a));
};
// a band's colour where no points are known (the level alone): its top
export const TONE_COLORS = { ok: SUCCESS_HEX, close: toneShade(5), over: toneShade(10), far: toneShade(20), stop: LEVEL_COLORS.stop };
export const toneColor = m => (m.tone === 'stop' || typeof m.toneBy !== 'number' ? TONE_COLORS[m.tone] || TONE_COLORS.ok : toneShade(m.toneBy));

// ---- what both layouts draw alike ----
// the elements and the small helpers each layout builds with
export const kitOf = (t, o = {}) => {
  const { Box, Text, Button } = t;
  // the terminal's table may carry an Svg that draws nothing: go by the surface
  const hasSvg = o.surface !== 'terminal' && typeof t.Svg === 'function';
  const col = (children, extra = {}) => Box({ flexDirection: 'column', ...extra, children: children.filter(Boolean) });
  const row = (children, extra = {}) => Box({ flexDirection: 'row', ...extra, children: children.filter(Boolean) });
  const cap = (text, extra = {}) => Text({ size: 'caption', dimColor: true, ...extra, children: text });
  // The pane's buttons (Compact, Got it, the layouts): the surface's own
  // button with its label, on every surface. The user asked for smaller
  // ones (0.9.50), and three tries did not give one: a caption Text in it
  // (0.9.49) and a footnote Text (0.9.50) changed nothing, since a desktop
  // draws its button at one size whatever it holds, and a `plain` one in a
  // Box that drew an outline (0.9.51) came out larger, the plain button as
  // large as the app's own in a pane and the outline's padding round it.
  // Shown nine ways to draw them side by side in the app, the user chose
  // the app's own (0.9.53). Nothing a plugin passes makes it smaller.
  // Its label is dim at rest and full under the pointer or the focus: less
  // to see where it is not in use (the user's word, 0.9.63).
  const small = (key, words, onPress) => Button({ key, label: words, variant: 'secondary', dimColor: true, onPress });
  const shown = s => (hasSvg ? breakable(s) : s);
  const tint = (hex, a = TINT) => { const v = parseInt(hex.slice(1), 16); return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')'; };
  return { Box, Text, Button, Svg: t.Svg, hasSvg, col, row, cap, small, shown, tint };
};

// A new install's welcome (0.9.91; panes.mjs welcomeOf), first in the pane,
// above everything: its lines as text that wraps, the first one (the week's
// figures) in the medium weight; then the two layouts, Sci Fi and Modern (a
// press sets `layout` and the pane redraws in it at once, so the pane is
// the example; the one pressed is marked), and Got it, which ends it and
// keeps the layout chosen. Each button holds its label alone, as every
// button here.
export const welcomeRows = (k, m, o) => [
  ...m.welcome.map((line, i) => k.Text({ wrap: 'wrap', ...(i === 0 ? { weight: 'medium' } : {}), children: k.shown(line) })),
  k.row([k.cap('Layout'), ...Object.entries(LAYOUT_NAMES).map(([key, name]) => k.small('pacing-pane-layout-' + key, (o.picked === key ? '✓ ' : '') + name, () => (o.onLayout ? o.onLayout(key) : undefined)))],
    { columnGap: 1, alignItems: 'center', marginTop: 1, minWidth: 0 }),
  k.row([k.small('pacing-pane-welcome', 'Got it', o.onWelcome || (() => {}))], { minWidth: 0 }),
];

// A Compact button in the Context section from a size worth cutting
// (m.compact). A second press while one runs does nothing (o.onCompact sees
// to that); the terminal gets the words, since /compact is typed there. A
// line of room above it (the user's word, 0.9.50).
export const compactRow = (k, m, o) => (!m.compact ? null
  : o.surface === 'terminal' ? k.cap(m.compact === 'running' ? 'Compacting…' : '/compact cuts it.')
  : k.row([k.small('pacing-pane-compact', m.compact === 'running' ? 'Compacting…' : 'Compact', o.onCompact || (() => {}))], { marginTop: 1 }));

// An agent's row: its presses and its hover card, the same in both layouts.
// Nothing here may draw past the pane (the user's word): every Box gives
// way (minWidth 0), the words wrap with a long path, URL or word made
// breakable, a tag and the output lines are cut with an ellipsis, and the
// drawings take the slot's width.
// The whole agent opens its transcript, not its words alone (the user's
// word, 0.9.80: "you should probably be able to click entire agent and not
// just text line"). A Button is the one thing a press lands on and it holds
// text only, so every text of the row is a Button of its own with the same
// press (`part`: the words, the tag, the figures; its key the words' key and
// a suffix), drawn as the text it holds. The robot and the bars are
// drawings and stay outside one: a press on them does nothing. On a desktop
// the row's Box is a hover scope (`hoverOf`), and the agent's colour lies
// under the whole row while the pointer is over it, so it reads as one card
// to click.
// An agent's whole task in a card while the pointer is over its row (the
// user's word, 0.9.81: "add hover tooltip to agents to see their full text
// of current task"): x.full, its description whole (bold) and its rows,
// oldest first, as the app's own view of an agent (the user's word, 0.9.84:
// "agent tooltip should show this"): what the agent said in CARD_TEXT, each
// run of calls in CARD_DIM with the lines its edits added (CARD_ADD) and
// took out (CARD_DEL) beside it, the call under way last in the agent's
// colour; one line each, cut at the card's width. A desktop alone: a
// terminal has no pointer over a row.
// The card is drawn `display: 'none'` and the row and its card share a
// hover group (`scope`), so the pointer anywhere over the row reveals it.
// It is placed (`position: 'absolute'`: no row moves) and all the cards hang
// in one Box without height right under the heading (`cards`), each from
// that Box's bottom upward (`bottom: 0`), the pane's width (`left` and
// `right` 0). So a card lies over the heading and the section above, never
// over an agent, whichever row it belongs to:
// - a placed Box is painted over what is drawn before it, and the types
//   promise no more: a card under its row would lie on the rows after it;
// - the pointer on a card counts as on its row, so a card over another
//   agent would keep that agent from the pointer and from a press;
// - a card under the last row is cut where the pane ends;
// - and a row's height is not known, to hang a card under it.
// A scope is one to 64 characters with no control character: the agent's id
// where that holds, else a hash of it; a row without an id (not yet
// spawned, a workflow's) by its place.
// An agent's colour and robot: by its slot (x.slot, its own from its first
// row to its last, so no row changes colour as another ends: the user's
// word, 0.9.81), else by its place as before (a row without one).
// A run done has a check mark in its robot's place (`mark`, 0.9.91), and
// its words say neither "done" nor its time apart from the time's place.
export const agentKit = (k, m, o) => {
  const { Box, Text, Button } = k;
  const pressed = x => !!(x && typeof x === 'object' && x.id && o.onAgent);
  // an agent's words: a Button where a press can open its transcript, the
  // words as a Text child, which wraps (a label alone stays on one line and
  // the narrow pane cut it, seen live in 0.9.41); else text. `plain`: no
  // brackets round it on the terminal; a desktop draws its own button for
  // it either way
  const words = (x, lead, props = {}) => (pressed(x)
    ? Button({ key: 'pacing-agent-' + x.id, plain: true, label: lead + x.text, onPress: () => o.onAgent(x.id, x.text), children: Text({ wrap: 'wrap', ...props, children: k.shown(lead + x.text) }) })
    : Text({ wrap: 'wrap', ...props, children: k.shown(lead + (x && typeof x === 'object' ? x.text : x)) }));
  const part = (x, suffix, props, s) => {
    const text = Text({ ...props, children: s });
    return pressed(x) ? Button({ key: 'pacing-agent-' + x.id + '-' + suffix, plain: true, label: s, onPress: () => o.onAgent(x.id, x.text), children: text }) : text;
  };
  const scopeOf = (x, i) => {
    const name = 'pacing-agent-' + (x.id ? String(x.id) : 'row-' + i);
    return name.length <= 64 && !/[\u0000-\u001f\u007f]/.test(name) ? name : 'pacing-agent-' + hash(name);
  };
  const rowsOf = x => (Array.isArray(x.full.rows) ? x.full.rows.filter(r => r && typeof r === 'object' && typeof r.text === 'string' && r.text) : []);
  const carded = x => !!(k.hasSvg && x && typeof x === 'object' && x.full && (x.full.task || rowsOf(x).length));
  const cardLine = (color, s) => Text({ size: 'caption', color, wrap: 'wrap', maxLines: 1, children: breakable(s) });
  const cardRow = (r, c) => {
    if (r.kind === 'said') return cardLine(CARD_TEXT, r.text);
    if (r.kind === 'now') return cardLine(c, r.text);
    const add = r.add > 0 ? Text({ size: 'caption', color: CARD_ADD, children: '  +' + r.add }) : null;
    const del = r.del > 0 ? Text({ size: 'caption', color: CARD_DEL, children: (add ? ' ' : '  ') + '−' + r.del }) : null;
    return add || del ? Box({ flexDirection: 'row', minWidth: 0, children: [Box({ flexShrink: 1, minWidth: 0, children: [cardLine(CARD_DIM, r.text)] }), add, del].filter(Boolean) })
      : cardLine(CARD_DIM, r.text);
  };
  const slotOf = (x, i) => (x && typeof x === 'object' && typeof x.slot === 'number' && x.slot >= 0 ? x.slot : i);
  const colorOf = (x, i) => PALETTE[slotOf(x, i) % PALETTE.length];
  const running = m.running || [];
  const cards = running.map((x, i) => (!carded(x) ? null : Box({ position: 'absolute', display: 'none', bottom: 0, left: 0, right: 0, flexDirection: 'column', minWidth: 0, padding: 1,
    borderStyle: 'round', borderColor: k.tint(colorOf(x, i), CARD_EDGE), backgroundColor: CARD_FILL, hover: { scope: scopeOf(x, i), display: 'flex' }, children: [
      x.full.task ? Text({ weight: 'bold', color: CARD_TEXT, wrap: 'wrap', children: breakable(x.full.task) }) : null,
      ...rowsOf(x).map(r => cardRow(r, colorOf(x, i))),
    ].filter(Boolean) }))).filter(Boolean);
  // the heading with the cards hung under it
  const headed = head => (cards.length ? k.col([head, Box({ position: 'relative', flexDirection: 'column', minWidth: 0, children: cards })], { minWidth: 0 }) : head);
  // the row's Box: its key and hover (the row lights where a press opens
  // it; with a card, as one group with it)
  const hoverOf = (x, i, c) => ({ ...(pressed(x) ? { key: 'pacing-agent-box-' + x.id } : {}),
    ...(pressed(x) || carded(x) ? { hover: { ...(carded(x) ? { scope: scopeOf(x, i) } : {}), ...(pressed(x) ? { backgroundColor: k.tint(c, AGENT_HOVER) } : {}) } } : {}) });
  // a run done: its check mark in the robot's place
  const done = x => !!(x && typeof x === 'object' && x.done && (x.state || 'done') === 'done');
  const mark = (x, i, c) => (done(x)
    ? k.Svg({ source: checkSvg(), alt: 'An agent done', width: ROBOT_SIZE, height: ROBOT_SIZE })
    : k.Svg({ source: phased(robotSvg(c, slotOf(x, i)), o.now), alt: 'An agent at work', width: ROBOT_SIZE, height: ROBOT_SIZE }));
  return { words, part, pressed, carded, colorOf, slotOf, headed, hoverOf, done, mark };
};

// The background tasks, under the agents (the user's word, 0.9.66): the
// kind, what it is, and how long it has run; one that ended, its minute,
// with how it ended. Above them each running agent's own task list
// (m.todos), as the app's Running panel shows it (the user's word, 0.9.66):
// one row that folds and opens it (o.onTodo), "▸ update tests · 8 tasks, 3
// done", folded at first; open, each task under it with its mark.
// The section is folded to one row at first (the user's word, 0.9.91:
// "background tasks collapsed with small refresh text"): "▸ Background
// tasks · 2 running", a press opens it (o.onTasks) and folds it again. At
// that row's end Refresh, small text (a plain Button), where the figures
// are stale (`onRefresh: null` draws none: they are fresh, see readings.mjs
// staleIn, or a second drawing of the pane in one tree); without tasks it
// stands alone at the end of the pane. "Running" counts the tasks that run
// and the agents' task lists not done yet. `heading(label)`: the row's
// words as the layout draws a heading.
export const tasksRows = (k, m, o, heading) => {
  const { Text, Button } = k;
  const refresh = o.onRefresh === null ? null
    : Button({ key: 'pacing-pane-refresh', plain: true, dimColor: true, label: 'Refresh', onPress: o.onRefresh || (() => {}), children: Text({ size: 'caption', dimColor: true, children: 'Refresh' }) });
  const tasks = m.tasks || [], todos = m.todos || [];
  if (!tasks.length && !todos.length) return refresh ? [k.row([refresh], { justifyContent: 'flex-end' })] : [];
  const open = !!m.tasksOpen;
  const running = tasks.filter(x => x.state === 'running').length + todos.filter(x => x.items.some(i => i.status !== 'completed')).length;
  const label = (open ? '▾ ' : '▸ ') + 'Background tasks · ' + running + ' running';
  const toggle = o.onTasks ? Button({ key: 'pacing-pane-tasks', plain: true, label, onPress: () => o.onTasks(), children: heading(label) }) : heading(label);
  const top = k.row([k.Box({ flexDirection: 'column', flexShrink: 1, minWidth: 0, children: [toggle] }), refresh], { justifyContent: 'space-between', alignItems: 'center', columnGap: 1, minWidth: 0 });
  if (!open) return [top];
  const todoRows = todos.flatMap(x => {
    const done = x.items.filter(i => i.status === 'completed').length;
    const label = (x.open ? '▾ ' : '▸ ') + x.title + ' · ' + x.items.length + (x.items.length === 1 ? ' task' : ' tasks') + ', ' + done + ' done';
    const words = Text({ wrap: 'wrap', children: k.shown(label) });
    const head = o.onTodo ? Button({ key: 'pacing-todo-' + x.id, plain: true, label, onPress: () => o.onTodo(x.id), children: words }) : words;
    if (!x.open) return [head];
    return [head, ...x.items.map(i => k.row([
      Text({ mono: true, ...(i.status === 'completed' ? { color: 'success' } : i.status === 'in_progress' ? { color: ACCENTS.tasks } : { dimColor: true }), children: TODO_MARKS[i.status] || TODO_MARKS.pending }),
      Text({ wrap: 'wrap', dimColor: i.status === 'completed', children: k.shown(i.text) }),
    ], { columnGap: 1, paddingLeft: 2, flexShrink: 1, minWidth: 0 }))];
  });
  return [top, ...todoRows, ...tasks.map(x => {
    const mark = TASK_MARKS[x.state];
    return k.row([
      k.row([Text({ mono: true, ...(mark ? { dimColor: true } : { color: ACCENTS.tasks }), children: x.kind }), Text({ wrap: 'wrap', dimColor: !!mark, children: k.shown(x.what || '') })], { columnGap: 1, flexShrink: 1, minWidth: 0 }),
      Text({ tabular: true, mono: true, ...(x.state === 'done' ? { color: 'success' } : x.state === 'failed' ? { color: 'error' } : { dimColor: true }), children: (mark ? mark + ' · ' : '') + x.time }),
    ], { justifyContent: 'space-between', columnGap: 1, minWidth: 0 });
  })];
};

// Sci Fi: the head-up display (the HUD frame, sections with drawn edges,
// slanted bars), the pane's look from 0.9.30 to 0.9.90, without the dial
// since 0.9.91.
export const paneView = (t, m, o = {}) => {
  const k = kitOf(t, o);
  const { Box, Text, hasSvg, col, row, cap } = k;
  // a drawing that moves, as it stands now
  const moving = svg => phased(svg, o.now);
  const head = (text, accent = HUD) => Text({ size: 'caption', mono: true, weight: 'semibold', color: accent, children: '▸ ' + text.toUpperCase() });
  const bar = (segments, marker, alt, loud = false) => (hasSvg
    ? t.Svg({ source: barSvg(segments, marker, 480, BAR_H, loud), alt })
    // (the week's line too: only the per-model bar had its ┃, 0.9.30 to
    // 0.9.53, and a terminal has no dial to show the week's)
    : Text({ color: segments[0] ? segments[0].color : undefined, children: barText(segments, 24, marker) }));
  // a section: its drawn upper edge in its accent, then its rows (no box)
  const panel = (kind, children, extra = {}) => {
    const accent = ACCENTS[kind] || HUD;
    if (!hasSvg) return col(children, extra);
    // (it gives way to the pane's width: minWidth 0)
    return col([
      t.Svg({ source: moving(frameSvg(kind, false, accent)), alt: 'The upper edge of a section' }),
      Box({ flexDirection: 'column', paddingX: 1, backgroundColor: k.tint(accent), minWidth: 0, ...extra, children: children.filter(Boolean) }),
      t.Svg({ source: frameSvg(kind, true, accent), alt: 'The lower edge of a section' }),
    ], { minWidth: 0 });
  };
  const between = (left, right) => row([left, right], { justifyContent: 'space-between', columnGap: 1 });
  const dot = c => Text({ color: c, children: '● ' });
  const legend = (c, name, value) => between(
    row([dot(c), Text({ wrap: 'truncate-end', children: name })], { flexShrink: 1 }),
    Text({ tabular: true, mono: true, color: c, children: value }));
  // A bar's cells past its line are shaded in barSvg; one without a line
  // turns red when full. A figure and a meter's words blend from their
  // normal colours at the line to yellow at OVER_CALM points over, then
  // take overShade; the per-model meter's (loud) yellow at PREM_CALM, then
  // premShade; a meter used up is red.
  const byOf = x => (x && x.line != null ? x.pct - x.line : null);
  const shadeOf = (x, base = null) => (x.loud ? premText : overText)(byOf(x), base);
  const meterColor = x => (x.line == null && x.pct >= 100 ? LEVEL_COLORS.stop : LEVEL_COLORS.ok);
  const figureColor = x => (x.pct >= 100 ? LEVEL_COLORS.stop : shadeOf(x, sweepAt(LEVEL_COLORS.ok, x.pct / 100)) || sweepAt(LEVEL_COLORS.ok, x.pct / 100));
  // the headline's colour by what its words say (m.tone, toneColor): the
  // level's chip in it, the figure white, as in Modern (0.9.91)
  const tone = toneColor(m);
  const chip = Box({ paddingX: 1, borderStyle: 'round', borderColor: tone, flexShrink: 1, minWidth: 0, children: [Text({ size: 'caption', weight: 'semibold', color: tone, wrap: 'wrap', children: m.levelText })] });

  // the minimized form: the budget in its short words, as Modern's (0.9.91),
  // and the week's bar, nothing to press
  if (o.placement === 'widget') {
    const w = m.meters && m.meters[0];
    return col([
      Text({ weight: 'semibold', children: m.budget ? m.budget.big + ' ' + (m.budget.short || m.budget.sub) : (m.empty || 'Pacing') }),
      w ? bar([{ pct: w.pct, color: meterColor(w) }], w.line ?? null, w.label + ' ' + Math.round(w.pct) + '% used') : null,
      w ? cap(w.label + ' ' + Math.round(w.pct) + '%') : null,
    ]);
  }

  const sections = [];
  // A new install's welcome, first in the pane, a section like the others
  // in its own accent (welcomeRows)
  if (m.welcome && m.welcome.length) sections.push(panel('welcome', [head('Welcome', ACCENTS.welcome), ...welcomeRows(k, m, o)], { minWidth: 0 }));
  // the time left today under the HUD's upper edge, the ruler under it,
  // arranged as Modern's (0.9.91, the user's word: "make top text above
  // weekly usage about est left today in sci fi look just like modern"):
  // the figure with the level's chip beside it, the short words under them
  if (m.budget) {
    sections.push(col([
      row([Text({ size: 'title', weight: 'bold', mono: true, children: m.budget.big }), m.levelText ? chip : null], { columnGap: 1, alignItems: 'center', minWidth: 0 }),
      cap(m.budget.short || m.budget.sub, { wrap: 'wrap' }),
    ], { minWidth: 0 }));
    if (hasSvg) sections.push(t.Svg({ source: rulerSvg(), alt: 'A divider' }));
  } else if (m.empty) sections.push(Text({ children: m.empty }));

  if (m.meters && m.meters.length) {
    sections.push(panel('week', [head('This week', ACCENTS.week), ...m.meters.map(x => col([
      between(Text({ weight: 'medium', children: x.label }), Text({ tabular: true, mono: true, weight: 'semibold', color: figureColor(x), children: Math.round(x.pct) + '%' })),
      bar([{ pct: x.pct, color: meterColor(x) }], x.line ?? null, x.label + ' ' + Math.round(x.pct) + '% used'
        + (x.loud && x.line != null ? ', budget line ' + Math.round(x.line) + '%' : ''), !!x.loud),
      // a loud line's words: from dim at the line blending to yellow at
      // PREM_CALM points over, then bold with ▲ in the shade of how far over
      x.note ? (x.loud && shadeOf(x, DIM_HEX) ? Text({ size: 'caption', weight: shadeOf(x) ? 'semibold' : undefined, color: shadeOf(x, DIM_HEX), children: (shadeOf(x) ? '▲ ' : '') + x.note }) : cap(x.note)) : null,
    ]))], { rowGap: 1 }));
  }

  // The context: its size and where it compacts, "183k, compacts at 300k"
  // (0.9.91, the user's word: "auto compact settings not in layout and text
  // saying when it compacts"; the − and + went, the setting stays in
  // /pacing autocompact and /pacing setup), and one bar measured against
  // that point; where it is not known, the size alone. Then Compact.
  const compact = compactRow(k, m, o);
  if (m.context) {
    const c = m.context;
    // its own green up to CONTEXT_WARM tokens, then blending to red at the
    // bar's end: the drawn bar cell by cell, the figure and a text bar by
    // where the figure stands
    const warm = contextWarmAt(c.max);
    const ctone = c.pct != null ? contextTone(c.pct, warm) : CONTEXT_FILL;
    const alt = c.pct != null ? 'Context ' + Math.round(c.pct) + '% of the way to where it compacts' : '';
    sections.push(panel('context', [head('Context', ACCENTS.context),
      // (0.9.91, the user's word: "compacts at" under the bar, as in Modern)
      between(Text({ weight: 'medium', wrap: 'wrap', children: c.at ? c.used : c.text }), c.pct != null ? Text({ tabular: true, mono: true, weight: 'semibold', color: ctone, children: Math.round(c.pct) + '%' }) : null),
      c.pct == null ? null
        : hasSvg ? t.Svg({ source: barSvg([{ pct: c.pct, color: CONTEXT_FILL }], null, 480, BAR_H, false, warm), alt })
        : bar([{ pct: c.pct, color: ctone }], null, alt),
      c.at ? cap('compacts at ' + c.at) : null, // (0.9.91, the user's word: no "left" figure in Sci Fi; Modern says "117k left")
      compact,
    ]));
  } else if (m.contextNote) sections.push(panel('context', [head('Context', ACCENTS.context), cap(m.contextNote), compact]));

  if (m.running && m.running.length) {
    const a = agentKit(k, m, o);
    // under the words its step bar and its model as a tag (↑ or ↓ against
    // the session's); no box of its output under them (0.9.81, the user's word)
    sections.push(panel('agents', [a.headed(head('Agents at work', ACCENTS.agents)), ...m.running.map((x, i) => {
      const c = a.colorOf(x, i);
      const tag = x && typeof x === 'object' && x.tag ? x.tag : '';
      const steps = x && typeof x === 'object' && x.bar ? x.bar : null;
      const own = x && typeof x === 'object' && x.words != null;
      if (!hasSvg) {
        // (a run done: its mark, its words and its time, once)
        const said = a.done(x) && own ? { ...x, text: x.words + (x.time ? ' · ' + x.time : '') } : x;
        const tagged = tag ? { ...said, text: said.text + ' (' + tag + ')' } : said;
        const lead = a.done(x) ? DONE_MARK + ' ' : '🤖 ';
        return steps ? col([a.words(tagged, lead), a.part(tagged, 'steps', { color: c, wrap: 'truncate-end' }, '   ' + stepsText(steps))], { minWidth: 0 }) : a.words(tagged, lead);
      }
      // the words, then the step bar right under them (the most visible
      // part), then the model tag.
      // The figures have places of their own (the user's word, 0.9.51): the
      // progress ("2/4", "~60%": x.prog) at the bar's right end, the time
      // run (x.time) at the right end of the tag's line, so neither moves
      // when the words change; the words (x.words) then say neither. A
      // figure is PROG_CELLS wide in the mono face, so the bars of all the
      // rows end at one place. A row without those fields (x.text alone)
      // is drawn as before. A figure is short and never gives way (`fixed`):
      // cut to "…" it would say nothing; the bar and the tag give way.
      const prog = own && x.prog ? x.prog : '';
      const time = own && x.time ? x.time : '';
      // (what a press hands on, the same from every part of the row)
      const at = own ? { ...x, text: x.words } : x;
      const fixed = text => Box({ flexDirection: 'row', flexShrink: 0, minWidth: 0, children: [text] });
      const figure = s => a.part(at, 'prog', { size: 'caption', mono: true, tabular: true, color: c }, s.padStart(PROG_CELLS, ' '));
      const stepsAlt = steps ? (steps.total ? 'Step ' + steps.done + ' of ' + steps.total : 'About ' + Math.round(100 * steps.frac) + '% of its time') : '';
      const stepsDrawn = steps ? t.Svg({ source: stepsSvg(steps, c), alt: stepsAlt }) : null;
      const tagged = tag ? a.part(at, 'tag', { size: 'caption', mono: true, color: c, wrap: 'truncate-end' }, tag) : null;
      const timed = [prog && !steps ? prog : '', time].filter(Boolean).join(' · ');
      return row([a.mark(x, i, c), Box({ flexDirection: 'column', flexShrink: 1, flexGrow: 1, minWidth: 0, justifyContent: 'center', children: [
        a.words(at, ''),
        steps && prog ? row([Box({ flexDirection: 'column', flexGrow: 1, flexShrink: 1, minWidth: 0, children: [stepsDrawn] }), fixed(figure(prog))], { alignItems: 'center', columnGap: 1, minWidth: 0 }) : stepsDrawn,
        // (a figure without a bar, an estimate the run has passed, goes
        // before the time)
        timed ? row([
          tagged ? Box({ flexDirection: 'column', flexShrink: 1, minWidth: 0, children: [tagged] }) : null,
          fixed(a.part(at, 'time', { size: 'caption', mono: true, tabular: true, dimColor: true }, timed)),
        ], { justifyContent: tagged ? 'space-between' : 'flex-end', columnGap: 1, minWidth: 0 }) : tagged,
      ].filter(Boolean) })], { columnGap: 1, alignItems: 'center', minWidth: 0, ...a.hoverOf(x, i, c) });
    })], { rowGap: 1, minWidth: 0 }));
  }

  // the background tasks, folded, with Refresh at their row's end (tasksRows);
  // its frame is the week's shape in its own accent
  const tasks = tasksRows(k, m, o, label => Text({ size: 'caption', mono: true, weight: 'semibold', color: ACCENTS.tasks, wrap: 'wrap', children: label.toUpperCase() }));
  const alone = !(m.tasks && m.tasks.length) && !(m.todos && m.todos.length);

  if (tasks.length && !alone) sections.push(panel('tasks', tasks));

  if (m.mix && m.mix.length) {
    const segs = m.mix.map((x, i) => ({ pct: x.share, color: PALETTE[i % PALETTE.length] }));
    sections.push(panel('models', [head('Models this session', ACCENTS.models),
      bar(segs, null, m.mix.map(x => x.name + ' ' + x.share + '%').join(', ')),
      ...m.mix.map((x, i) => legend(segs[i].color, x.name, x.share + '%'))]));
  }

  if (m.notes && m.notes.length) sections.push(col(m.notes.map(n => cap(n)), { rowGap: 1 }));

  // Refresh alone, without tasks: at the pane's end
  if (tasks.length && alone) sections.push(...tasks);
  // framed, where there are drawings: an edge above and one below
  if (hasSvg && o.frame !== false) { sections.unshift(t.Svg({ source: edgeSvg(false), alt: 'The upper edge of the pane' })); sections.push(t.Svg({ source: edgeSvg(true), alt: 'The lower edge of the pane' })); }
  return col(sections, { rowGap: 1 });
};

// An agent's transcript (agentview.mjs: the rows), in the main pane's look
// (the user's word, 0.9.77: "make the agent pane look like the same theme
// as main pane"): the pane's edges, an Agents section with its robot, the
// words, its status and model, then a Task section and a Transcript section
// in which each run of tool calls is the small dim box an agent's output has
// in the main pane. `v`: { title, status, rows, deny, color }. `o`: surface,
// now (where the robot's animation stands).
export const agentTranscriptView = (t, v, o = {}) => {
  const { Box, Text } = t;
  const hasSvg = o.surface !== 'terminal' && typeof t.Svg === 'function';
  // (its agent's own colour, by its slot as its row in the pane has it)
  const c = v && typeof v.slot === 'number' && v.slot >= 0 ? PALETTE[v.slot % PALETTE.length] : (v && v.color) || ACCENTS.agents;
  const col = (children, extra = {}) => Box({ flexDirection: 'column', ...extra, children: children.filter(Boolean) });
  const row = (children, extra = {}) => Box({ flexDirection: 'row', ...extra, children: children.filter(Boolean) });
  const head = (text, accent = HUD) => Text({ size: 'caption', mono: true, weight: 'semibold', color: accent, children: '▸ ' + text.toUpperCase() });
  const cap = (text, extra = {}) => Text({ size: 'caption', dimColor: true, wrap: 'wrap', ...extra, children: text });
  const tint = (hex, a = TINT) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; };
  const shown = s => (hasSvg ? breakable(s) : s);
  const panel = (kind, children) => (!hasSvg ? col(children, { minWidth: 0 }) : col([
    t.Svg({ source: phased(frameSvg(kind, false, ACCENTS[kind] || HUD), o.now), alt: 'The upper edge of a section' }),
    Box({ flexDirection: 'column', paddingX: 1, backgroundColor: tint(ACCENTS[kind] || HUD), minWidth: 0, rowGap: 1, children: children.filter(Boolean) }),
    t.Svg({ source: frameSvg(kind, true, ACCENTS[kind] || HUD), alt: 'The lower edge of a section' }),
  ], { minWidth: 0 }));
  const rows = v && Array.isArray(v.rows) ? v.rows : [];
  const task = rows.find(r => r.kind === 'task');
  // the rest, with each run of tool calls as one box
  const blocks = [];
  for (const r of rows) {
    if (r === task) continue;
    const lastBlock = blocks[blocks.length - 1];
    if (r.kind === 'tool') { if (lastBlock && lastBlock.tools) lastBlock.tools.push(r.text); else blocks.push({ tools: [r.text] }); } else blocks.push(r);
  }
  const box = lines => Box({ flexDirection: 'column', minWidth: 0, overflow: 'hidden', paddingX: 1, borderStyle: 'round', borderColor: tint(c, 0.35), backgroundColor: OUT_FILL,
    children: lines.map(l => Text({ size: 'caption', mono: true, dimColor: true, wrap: 'truncate-end', children: '⚙ ' + l })) });
  const said = r => (r.kind === 'said' ? Text({ wrap: 'wrap', children: shown(r.text) }) : cap('Asked: ' + r.text, { children: shown('Asked: ' + r.text) }));
  const title = Text({ weight: 'medium', wrap: 'wrap', children: shown((v && v.title) || 'Agent') });
  const status = v && v.status ? Text({ size: 'caption', mono: true, color: c, wrap: 'truncate-end', children: v.status }) : null;
  const sections = [
    panel('agents', [head('Agent', ACCENTS.agents), hasSvg
      ? row([t.Svg({ source: phased(robotSvg(c, 0), o.now), alt: 'An agent', width: 36, height: 36 }), col([title, status], { flexShrink: 1, flexGrow: 1, minWidth: 0, justifyContent: 'center' })], { columnGap: 1, alignItems: 'center', minWidth: 0 })
      : col([Text({ wrap: 'wrap', children: '🤖 ' + ((v && v.title) || 'Agent') }), status], { minWidth: 0 })]),
    task ? panel('tasks', [head('Task', ACCENTS.tasks), cap(task.text, { children: shown(task.text) })]) : null,
    panel('context', [head('Transcript', ACCENTS.context), ...(v && v.deny
      ? [cap('Its transcript cannot be read here: ' + v.deny)]
      : blocks.length ? blocks.map(b => (b.tools ? box(b.tools) : said(b))) : [cap('Nothing yet.')])]),
  ];
  if (hasSvg) { sections.unshift(t.Svg({ source: edgeSvg(false), alt: 'The upper edge of the pane' })); sections.push(t.Svg({ source: edgeSvg(true), alt: 'The lower edge of the pane' })); }
  return col(sections, { rowGap: 1, minWidth: 0 });
};
