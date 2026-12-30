const { test } = require('node:test');
const assert = require('node:assert/strict');
const { capture, restore } = require('../drafts.js');
const { calculate } = require('../grades.js');

function sample() {
  return { weighted: false, groups: [{ name: 'Tests', rows: [
    { id: '17', name: 'Exam', score: null, max: 50 },
    { name: 'Reading', due: '2026-12-10', score: 8, max: 10, description: 'Private' },
  ] }] };
}

test('capture only the edited row and replay it on top of new work and updated scores', () => {
  const book = sample(), trial = sample();
  assert.deepEqual(capture(book, trial), []);
  trial.groups[0].rows[0].score = 45;
  const edits = capture(book, trial);
  assert.doesNotMatch(JSON.stringify(edits), /Private|Reading/);
  book.groups[0].rows[0].name = 'Renamed';
  book.groups[0].rows[1].score = 10;
  book.groups[0].rows.unshift({ name: 'Quiz', score: 3, max: 5 });
  const result = restore(book, edits);
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(result.changed, []);
  assert.equal(calculate(result.draft).percent, 58 * 100 / 65);
  assert.equal(book.groups[0].rows[1].score, null);
});

test('flag teacher changes before loading a score, including a zero on a previously blank exam', () => {
  const book = sample(), trial = sample();
  trial.groups[0].rows[0].score = 40;
  const edits = capture(book, trial);
  book.groups[0].rows[0].score = 0;
  const { draft, changed } = restore(book, edits);
  assert.equal(changed[0].actual.score, 0);
  assert.equal(changed[0].saved.score, 40);
  assert.equal(draft.groups[0].rows[0].score, 40);
  assert.equal(book.groups[0].rows[0].score, 0);
});

test('skip removed, duplicate, excused, rescaled or moved work without losing safe edits', () => {
  const trial = sample();
  trial.groups[0].rows[0].score = 38;
  trial.groups[0].rows[1].score = 0;
  const edits = capture(sample(), trial);
  for (const change of [rows => rows.shift(), rows => rows.push({ ...rows[0] }),
    rows => rows[0].excluded = true, rows => rows[0].max++, rows => rows[0].factor = 2]) {
    const book = sample();
    change(book.groups[0].rows);
    const { draft, skipped } = restore(book, edits);
    assert.deepEqual(skipped, ['Exam']);
    assert.equal(draft.groups[0].rows.find(r => r.name === 'Reading').score, 0);
  }
  const book = sample();
  book.groups[0].name = 'Other';
  assert.deepEqual(restore(book, edits).skipped, ['Exam', 'Reading']);
});

test('added rows, categories, weights, hidden totals, and rule choices survive a round trip', () => {
  const book = sample();
  book.weighted = true;
  Object.assign(book.groups[0], { weight: 100, offset: { earned: 5, possible: 10 },
    rule: { count: 1, aeriesCount: 1, written: { count: 2 } } });
  const trial = structuredClone(book);
  const group = trial.groups[0];
  group.rule.count = 2;
  group.offset.earned = 6;
  group.weight = 70;
  group.rows.push({ name: 'Penalty', added: true, score: -2, max: 0 });
  trial.groups.push({ name: 'Project', added: true, weight: 30, rows: [
    { name: 'Demo', added: true, score: 12, max: 10 },
  ] });
  const edits = JSON.parse(JSON.stringify(capture(book, trial)));
  const { draft } = restore(book, edits);
  assert.deepEqual(capture(book, draft), edits);
  draft.groups[0].offset.earned++;
  draft.groups[1].rows[0].score = 1;
  assert.deepEqual(capture(book, trial), edits);
  book.groups[0].offset.possible++;
  book.groups[0].weight = 90;
  book.groups[0].rule = null;
  assert.equal(restore(book, edits).skipped.length, 3);
});
