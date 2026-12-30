const { test } = require('node:test');
const assert = require('node:assert/strict');
const GPA = require('../gpa.js');

test('cumulative GPA uses attempted credits across terms, without an AP bonus or intermediate rounding', () => {
  const result = GPA.cumulative([
    { grade: 9, term: 'Fall', mark: 'A-', attempted: 5, level: 'AP' },
    { grade: 9, term: 'Fall', mark: 'B+', attempted: 2.5 },
    { grade: 9, term: 'Spring', mark: 'F', attempted: 5 },
    { grade: 9, term: 'Spring', mark: 'CR', attempted: 5 },
    { grade: 9, term: 'Spring', mark: 'A', attempted: 0 },
  ]);
  assert.equal(result.gpa, 2.2);
  assert.equal(result.credits, 12.5);
  assert.deepEqual(result.terms, [
    { grade: 9, term: 'Fall', credits: 7.5, points: 27.5 },
    { grade: 9, term: 'Spring', credits: 5, points: 0 },
  ]);
});

test('cumulative GPA starts in ninth grade even for high school courses taken earlier', () => {
  const records = [6, 7, 8, 9, 10, 11, 12, 13].map(grade => ({
    grade, term: 'Fall', mark: grade >= 9 && grade <= 12 ? 'B' : 'A', attempted: 5,
  }));
  const result = GPA.cumulative(records);
  assert.equal(result.gpa, 3);
  assert.equal(result.credits, 20);
  assert.deepEqual(result.terms.map(row => row.grade), [9, 10, 11, 12]);
  assert.equal(GPA.cumulative(records.slice(0, 3)).gpa, null);
});

test('transcript repeat tags follow the Aeries Count in GPA column', () => {
  const row = { grade: 10, mark: 'F', attempted: 5 };
  for (const repeat of ['', 'R', '4', '6', 'G'])
    assert.equal(GPA.cumulative([{ ...row, repeat }]).gpa, 0);
  for (const repeat of ['N', '2', 'B', '3', 'A', '5'])
    assert.equal(GPA.cumulative([{ ...row, repeat }]).gpa, null);
});

test('no partial GPA for unreadable credits, unknown repeat tags or no posted letters', () => {
  const valid = { grade: 11, mark: 'A', attempted: 5 };
  for (const attempted of [NaN, undefined, null, -1, Infinity])
    assert.equal(GPA.cumulative([valid, { ...valid, mark: 'D', attempted }]), null);
  assert.equal(GPA.cumulative([valid, { ...valid, grade: null }]), null);
  assert.equal(GPA.cumulative([valid, { ...valid, repeat: '?' }]), null);
  assert.equal(GPA.cumulative([]).gpa, null);
  assert.equal(GPA.cumulative([{ grade: 9, mark: 'P', attempted: 5 }]).gpa, null);
});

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
