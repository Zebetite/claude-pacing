// An agent's hover card shows the task, not the housekeeping (0.9.82):
// readings.mjs cardTextOf, what is kept of a brief as it comes (an Agent
// call, a SendMessage follow-up), and pane.mjs cardLines, the rows the card
// gives it. The card as it is drawn is tested under the engine's kit
// (pacing/hooks/readings.test.ts).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cardTextOf, fullOf, CARD_MAX, HOUSEKEEPING } from '../pacing/hooks/readings.mjs';
import { cardLines, CARD_ROWS, CARD_COLS } from '../pacing/hooks/pane.mjs';

// a brief as a session writes one: the housekeeping first, the task after it
const HOUSE = [
  'Pacing plugin, repo X:\\pacing (plugin X:\\pacing\\pacing), released 0.9.81. Never commit, push, publish or bump the version.',
  '',
  'This brief has 3 parts: run `node "X:/pacing/pacing/skills/pacing/scripts/config.mjs" part 0 3` first, then `part <k> 3` as each is done. Read X:\\pacing\\pacing\\skills\\pacing\\BRIEF.md first and follow its standing rules. **Your files only:** X:\\pacing\\pacing\\hooks\\readings.mjs, pacing/hooks/pane.mjs. Another implementer works at the same time on scripts/release.mjs and does not touch yours.',
].join('\n');
const TASK = [
  'The user\'s word: "the band row is too loud".',
  '',
  '1. **The row.** In X:\\pacing\\pacing\\hooks\\readings.mjs:1405 the AbovePrompt',
  '   hook shows the agents\' row and/or the switch row; show it only while the pane is hidden.',
  '2. **Tests.** Update pacing/hooks/readings.test.ts and run `node --test tests/*.test.mjs` and `"C:/Users/someone/AppData/Local/claude-code/2.1.335/claude.exe" plugin test X:/pacing/pacing`; both must pass.',
  '   - before/after of ~/.claude/pacing/config.json',
  '',
  'Report under 350 words: files and lines, test counts.',
].join('\n');
const CLEAN = [
  'The user\'s word: "the band row is too loud".',
  '1. The row. In readings.mjs:1405 the AbovePrompt hook shows the agents\' row and/or the switch row; show it only while the pane is hidden.',
  '2. Tests. Update readings.test.ts and run node --test *.test.mjs and "claude.exe" plugin test pacing; both must pass.',
  '- before/after of config.json',
].join('\n');

describe('cardTextOf: what an agent\'s hover card shows of its brief', () => {
  test('the housekeeping a brief opens and ends with is left out, the task after it is all there, a part to a line', () => {
    assert.equal(cardTextOf(HOUSE + '\n\n' + TASK), CLEAN);
    // the same brief with Windows line ends, and cleaned once more: the same
    assert.equal(cardTextOf((HOUSE + '\n\n' + TASK).replace(/\n/g, '\r\n')), CLEAN);
    assert.equal(cardTextOf(CLEAN), CLEAN);
  });

  test('a SendMessage follow-up: its rules go, its lines stay; an object or nothing is no text', () => {
    assert.equal(cardTextOf('Next:\n   the switch under the context bar.'), 'Next: the switch under the context bar.');
    assert.equal(cardTextOf('Never commit. Now update the tests in X:\\pacing\\pacing\\hooks\\readings.test.ts:\n- the card\'s text\n- the store\n\nReport under 200 words.'),
      'Now update the tests in readings.test.ts:\n- the card\'s text\n- the store');
    assert.equal(cardTextOf({ type: 'shutdown_request' }), '');
    assert.equal(cardTextOf(undefined), '');
    assert.equal(cardTextOf('   \n  '), '');
  });

  test('each kind of housekeeping, wherever it stands', () => {
    for (const s of [
      'Pacing plugin, repo X:\\pacing (plugin X:\\pacing\\pacing), released 0.9.81.',
      'Run `node "X:/pacing/pacing/skills/pacing/scripts/config.mjs" part 0 2` first, then `part <k> 2` as each is done.',
      'This brief has 2 parts.',
      'Never commit, push, publish or bump the version.',
      'Do not commit.',
      'Commit nothing.',
      'No version bump.',
      'Read-only: change no file.',
      'Plain run: no judging.',
      'Read X:\\pacing\\pacing\\skills\\pacing\\BRIEF.md first and follow its standing rules.',
      '**Your files only:** readings.mjs, pane.mjs.',
      'Files: readings.mjs, pane.mjs.',
      'Another implementer works at the same time on the docs.',
      'Report what you found, under 300 words.',
    ]) {
      assert.equal(cardTextOf('Fix the row. ' + s + ' Then run the suite.'), 'Fix the row. Then run the suite.', s);
      // (as a bullet too; a list of files takes the bullets under it along)
      assert.equal(cardTextOf('Fix the row.\n- ' + s + '\n- Then run the suite.'), /files/i.test(s) ? 'Fix the row.' : 'Fix the row.\n- Then run the suite.', s);
    }
    assert.ok(HOUSEKEEPING.length >= 10 && HOUSEKEEPING.every(re => re instanceof RegExp));
    // words that only look alike stay
    for (const s of ['The report has a count under 300 words.', 'It never commits a file.', 'The plugin reads the repo.', 'Read the files first.'])
      assert.equal(cardTextOf(s), s);
    // a brief of rules alone is shown whole: a card is never empty of a brief that was given
    assert.equal(cardTextOf('Never commit. Read-only: change no file.'), 'Never commit. Read-only: change no file.');
  });

  test('a "Your files only:" or "Files:" line takes the bullets and indented lines under it along, up to a numbered part, a heading or a blank line', () => {
    assert.equal(cardTextOf('Make the change:\n**Your files only:**\n- pacing/hooks/readings.mjs\n- pacing/hooks/pane.mjs\n   and its tests\n1. the row\n2. its tests'), 'Make the change:\n1. the row\n2. its tests');
    assert.equal(cardTextOf('Files:\n  X:\\pacing\\a.mjs\n  X:\\pacing\\b.mjs\n## The task\nFix the row.'), '## The task\nFix the row.');
    assert.equal(cardTextOf('Your files only: a.mjs\n- b.mjs\n\n- a bullet of the task\n* Files: c.mjs\n  * d.mjs\nA plain line ends it.\n- so this stays'), '- a bullet of the task\nA plain line ends it.\n- so this stays');
    // other lists stay
    assert.equal(cardTextOf('The files:\n- a.mjs\n- b.mjs'), 'The files:\n- a.mjs\n- b.mjs');
  });

  test('no marks of emphasis or code: the text inside stays, and so does a star that is none', () => {
    assert.equal(cardTextOf('**The row.** Show *only* the `paneShown` row, **never `both`**.'), 'The row. Show only the paneShown row, never both.');
    assert.equal(cardTextOf('* a bullet with *one* word\n- run `node --test tests/*.test.mjs` or src/*.mjs, 2 * 3 * 4 and a*b*c'), '* a bullet with one word\n- run node --test *.test.mjs or *.mjs, 2 * 3 * 4 and a*b*c');
  });

  test('a file\'s path is cut to its name, its line kept; what only looks like one stays', () => {
    assert.equal(cardTextOf('See X:\\pacing\\pacing\\hooks\\readings.mjs:1405-1411 and C:/Users/someone/bin/claude.exe.'), 'See readings.mjs:1405-1411 and claude.exe.');
    assert.equal(cardTextOf('In X:\\…\\BRIEF.md, ~/.claude/pacing/config.json, ./scripts/release.mjs and docs/auto-readings.md'), 'In BRIEF.md, config.json, release.mjs and auto-readings.md');
    assert.equal(cardTextOf('The folder X:\\pacing\\pacing (and X:/pacing).'), 'The folder pacing (and pacing).');
    for (const s of ['before/after and/or spawn/follow-up', 'see https://xios3.com/docs/a.html', 'run /pacing-status, then /usr/local/bin', 'from 0.9.81/0.9.82 on', 'file:///X:/pacing/pacing/hooks/readings.mjs'])
      assert.equal(cardTextOf(s), s);
  });

  test('lines: a numbered part, a bullet and a heading open one, a blank line ends one, a wrapped line goes on', () => {
    assert.equal(cardTextOf('  You are the implementer.\n\n   Make the change.  '), 'You are the implementer.\nMake the change.');
    assert.equal(cardTextOf('A line wrapped\nby hand   goes on.\n1. one\n   more of one\n2) two\n* three\n\n## Tests\nrun them\nall'), 'A line wrapped by hand goes on.\n1. one more of one\n2) two\n* three\n## Tests\nrun them all');
  });

  test('all of what is left up to CARD_MAX, then "…"; the card has the text as kept, its lines too', () => {
    assert.equal(CARD_MAX, 1600);
    const long = cardTextOf(HOUSE + '\n\n' + 'Every toggle saves at once. '.repeat(100));
    assert.equal([...long].length, CARD_MAX);
    assert.ok(long.startsWith('Every toggle saves at once. Every') && long.endsWith('…'));
    assert.deepEqual(fullOf({ description: 'The band row', brief: CLEAN, step: 'editing' }), { task: 'The band row', brief: CLEAN, step: 'editing' });
  });
});

describe('cardLines: the brief within the card\'s rows', () => {
  test('a Text to a line, each with the rows it needs; never more than CARD_ROWS in all', () => {
    assert.deepEqual(cardLines('one\n\ntwo'), [{ text: 'one', rows: 1 }, { text: 'two', rows: 1 }]);
    assert.deepEqual(cardLines(''), []);
    assert.deepEqual(cardLines(undefined), []);
    assert.deepEqual(cardLines('x'.repeat(CARD_COLS) + '\n' + 'y'.repeat(CARD_COLS + 1)).map(l => l.rows), [1, 2]);
    const sum = ls => ls.reduce((n, l) => n + l.rows, 0);
    // one long paragraph: all the rows, and the engine's own ellipsis where it is cut
    const para = cardLines('word '.repeat(320));
    assert.deepEqual([para.length, para[0].rows], [1, CARD_ROWS]);
    // many parts: whole lines while there are rows, the last one says there is more
    const parts = cardLines(Array.from({ length: 40 }, (_, i) => (i + 1) + '. ' + 'x'.repeat(CARD_COLS + 10)).join('\n'));
    assert.equal(sum(parts), CARD_ROWS);
    assert.equal(parts.length, CARD_ROWS / 2);
    assert.ok(parts[parts.length - 1].text.endsWith(' …') && !parts[0].text.endsWith('…'));
    // all of a brief that fits: nothing added
    const fits = cardLines(CLEAN);
    assert.equal(fits.map(l => l.text).join('\n'), CLEAN);
    assert.ok(sum(fits) <= CARD_ROWS);
  });
});
