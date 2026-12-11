// The reports the module answers itself: /pacing-status and the usage
// text. Part of the hooks module (see common.mjs).

import { redraw } from './common.mjs';
import { takeReading } from './meters.mjs';
import { breakdownNow } from './compact.mjs';

// ---- reports the module answers itself ----
// /pacing-status, /pacing-help, /pacing-guide, /pacing-doctor and
// /pacing-saved run the same scripts the skill runs and show their output as
// the command's own: no model call. A command's
// text is drawn as markdown, so the usage report (bars and a table in
// fixed-width columns), the self-check and the savings table go in a fenced
// code block, as the skill shows them, and the help and the guide, markdown
// themselves, as they are. Each is marked for the person alone
// (isTextDisplayOnly): the session never reads it, so the guide's 30 000
// characters cost nothing on later turns. None but /pacing-status is
// `immediate`: a command answered while a turn runs keeps its text in the
// requests, so these wait for the turn to end.
// /pacing-status is the whole status line, what to do now, the context and,
// under them, the usage report. /pacing-usage stays as another name for it,
// shown the same and left out of the typeahead and /help (command.describe).
export async function scriptOut($, script, args) {
  const r = await $.process.run(['node', $.plugin.root + '/skills/pacing/scripts/' + script, ...args], { timeoutMs: 20000 });
  return r.exitCode === 0 ? String(r.stdout || '').replace(/\r/g, '') : null;
}
// "measure: <why>" from `budget.mjs last`: the why, or null for a report
export const measureWhy = out => { const m = /^measure: (.*)$/m.exec(String(out || '')); return m ? m[1].trim() : null; };
// the bars and the tier sheet (every line before "day N of M") in a code
// block, and under it what to do now where that is the point: over the
// budget line or worse, or a model the session should leave. The module
// shows this, and tells the user of a switch itself: the steps for a
// session without the module are left out. `withNow` false: the bars and
// the sheet alone (/pacing-status says what to do now above them).
export const usageText = (out, withNow = true) => {
  const lines = String(out || '').replace(/\r/g, '').split('\n');
  const end = lines.findIndex(l => /^day \d+ of \d+/.test(l));
  const block = (end < 0 ? lines : lines.slice(0, end)).join('\n').trim();
  const level = (lines.find(l => /^(Weekly|All models) used /.test(l)) || '').split(' -> ')[1] || '';
  const now = (lines.find(l => l.startsWith('do: ')) || '').slice(4).replace(/ \(without the hooks module: [^)]*\)/g, '');
  return '```\n' + block + '\n```' + (withNow && now && (/^(over|throttle|stop)/.test(level) || now.includes('a toast tells the user')) ? '\nNow: ' + now : '');
};
// What /pacing-status answers (and /pacing-usage, its other name): the
// session's line in the long form with what to do now and the context
// (`sr.status`, null before a reading; `sr.ctx`), then the report of
// `budget.mjs last`, the bars and the tier sheet. Where the last reading is
// too old to show, the module takes one itself first, if the app's usage
// tool answers. With neither part it says why and where to measure.
export async function statusAnswer($, sr) {
  const show = text => ({ text, isTextDisplayOnly: true });
  // ages and run times as of now, by the engine's clock where it has one
  let now;
  try { now = await $.clock.now(); } catch { now = Date.now(); }
  let out = null;
  try {
    out = await scriptOut($, 'budget.mjs', ['last']);
    if (measureWhy(out) && !sr.rd.running) {
      try {
        if (await takeReading($, sr.rd, { at: now })) {
          $.ui.status(sr.st.lineNow(now));
          redraw($);
          out = await scriptOut($, 'budget.mjs', ['last']);
        }
      } catch { /* the reason stands */ }
    }
  } catch { out = null; }
  const why = measureWhy(out);
  const line = sr.status(now);
  const report = out !== null && !why ? usageText(out, !line || !line.includes('\nNow: ')) : null;
  if (line) return show(line + sr.ctx(await breakdownNow($)) + (report ? '\n\n' + report : why ? '\n\nNo usage bars: ' + why + '. `/pacing usage now` takes a new reading.' : ''));
  if (report) return show(report);
  return show(why ? 'Pacing: no reading to show (' + why + '). `/pacing usage now` takes a new one.'
    : 'Pacing: no automatic reading yet in this session. /pacing usage takes one now.');
}
