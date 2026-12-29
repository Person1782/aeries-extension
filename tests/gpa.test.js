const { test } = require('node:test');
const assert = require('node:assert/strict');
const GPA = require('../gpa.js');

test('FUSD ignores plus and minus, including the Aeries minus sign', () => {
  for (const [index, letter] of [...'ABCDF'].entries())
    for (const suffix of ['', '+', '-', '−']) assert.equal(GPA.points(letter + suffix), 4 - index);
  assert.equal(GPA.points(' b- '), 3);
});

test('detect course levels without confusing similar names', () => {
  for (const name of ['AP Wld Hist', 'APUSH', 'Advanced Placement Chemistry']) assert.equal(GPA.level(name), 'AP');
  for (const name of ['E10H 26-27', 'Honors Chemistry', 'Engineering H']) assert.equal(GPA.level(name), 'Honors');
  for (const name of ['Applied Math', 'History', 'Algebra 2']) assert.equal(GPA.level(name), 'Regular');
});

test('only approved advanced classes with a C or better earn a bonus', () => {
  const classes = ['A-', 'B+', 'C-', 'D+', 'F'].map(mark => ({ mark, level: 'AP', credit: 'Approved' }));
  assert.equal(GPA.calculate(classes).unweighted, 2);
  assert.equal(GPA.calculate(classes).weighted, 2.6);
  for (const [level, credit, value] of [['Honors', 'Approved', 5], ['Honors', 'Standard', 4], ['Regular', 'Approved', 4]])
    assert.equal(GPA.calculate([{ mark: 'A', level, credit }]).weighted, value);
});

test('missing and non-letter marks are skipped, while F is a real zero', () => {
  const rows = ['', null, 'P', 'NP', 'I', 'CR', 'NC', '85%', 'E'].map(mark => ({ mark }));
  assert.deepEqual(GPA.calculate(rows), { count: 0, weightedCount: 0, unweighted: null, weighted: null, best: null });
  rows.push({ mark: 'F', credit: 'Exclude' });
  assert.equal(GPA.calculate(rows).unweighted, 0);
  assert.equal(GPA.calculate(rows).weighted, null);
  rows.push({ mark: 'A' });
  assert.equal(GPA.calculate(rows).weighted, 4);
  assert.equal(GPA.calculate(rows).unweighted, 2);
});

test('best change uses the largest unweighted gain, breaking ties by weighted gain', () => {
  const rows = [{ mark: 'D' }, { mark: 'D', level: 'AP', credit: 'Approved' }, { mark: 'A-' }];
  assert.deepEqual(GPA.calculate(rows).best, { index: 1, increase: 1 });
  const edited = rows.map(row => ({ ...row, mark: 'A-' }));
  assert.equal(GPA.calculate(edited).best, null);
  assert.equal(rows[1].mark, 'D');
});
