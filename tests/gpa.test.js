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

const fall = { name: 'History', dates: ['2026-08-11'], term: 'Fall', mark: 'A-' };
const past = { grade: 9, name: 'History', term: '2025–26 · Term 1', mark: 'A', attempted: 5 };

test('the projected letter adds one unposted semester without changing the transcript GPA', () => {
  const result = GPA.cumulative(Array(12).fill(past), fall);
  assert.equal(GPA.project(result, 'A-', 'C+').gpa.toFixed(2), '3.85');
  assert.equal(GPA.project(result, 'A-', 'F').gpa, 240 / 65);
  assert.equal(GPA.project(result, 'A-', 'A+'), null);
  assert.equal(GPA.project(result, 'A-', ''), null);
  assert.equal(GPA.project(null, 'A-', 'B'), null);
  assert.equal(result.gpa, 4);
  assert.equal(result.credits, 60);
});

test('an existing grade uses that term’s actual credits once, including a posted F', () => {
  const row = { ...past, term: '2026-2027 · Term 1', attempted: 2.5, mark: 'F' };
  const result = GPA.cumulative([past, row], fall);
  assert.equal(GPA.project(result, fall.mark, 'B+').gpa, 27.5 / 7.5);
  const spring = { ...fall, term: 'Spring', dates: ['2027-01-04'], code: '12345' };
  const current = { ...row, code: '12345', name: 'Other title', term: '2026–27 · Term 2' };
  assert.equal(GPA.project(GPA.cumulative([row, current], spring), 'A-', 'C+').gpa, 1);
  const full = { ...past, name: 'AP World History', term: '2026-27 · Fall' };
  const history = GPA.cumulative([full, past], { ...fall, name: 'AP Wld Hist' });
  assert.equal(GPA.project(history, 'A-', 'C+').gpa, 3);
});

test('an ambiguous or excluded course cannot silently add a second grade', () => {
  const row = { ...past, term: '2026–27 · Fall', name: '' };
  const project = (...rows) => GPA.project(GPA.cumulative([past, ...rows], fall), 'A-', 'C+');
  assert.equal(project(row, row).gpa, 50 / 15);
  assert.equal(project(row, { ...row, attempted: 10 }).gpa, undefined);
  assert.equal(project({ ...row, name: 'History', repeat: 'N' }).gpa, undefined);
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

const approved = { mark: 'A', level: 'AP', credit: 'Approved' };
const honors = n => Array(n).fill(approved);

test('UC caps bonuses at eight total and four in grade 10, without dropping any classes', () => {
  assert.equal(GPA.calculate(honors(10)).weighted, 4.8);
  for (const [grade, weighted] of [[9, 4], [10, 4.4], [11, 4.8], [12, 4]]) {
    const result = GPA.calculate(honors(10), { grade, term: 'Fall' });
    assert.equal(result.weighted, weighted);
    assert.equal(result.unweighted, 4);
    assert.equal(result.weightedCount, 10);
  }
});

test('the selected term uses only the bonuses left after earlier semesters', () => {
  const tenth = { name: 'AP', grade: 10, term: '25-26 · Term 1', mark: 'C-', attempted: 5 };
  const junior = { ...tenth, grade: 11, term: '2026–27 · Fall' };
  const records = [
    ...Array(6).fill(tenth), ...Array(3).fill(junior),
    { ...junior, term: '2026–27 · Term 2' }, { ...junior, mark: 'D' }, { ...junior, mark: 'F' },
    { ...junior, attempted: 0 }, { ...junior, repeat: 'N' }, { ...junior, name: 'Standard' },
  ];
  const history = GPA.honorsHistory(records, 2026, row => row.name === 'AP');
  const otherTerms = honors(5).map(row => ({ ...row, term: 'Fall' }));
  const spring = { term: 'Spring', history, otherTerms };
  assert.equal(GPA.calculate(honors(4), { term: 'Fall', history }).weighted, 5);
  assert.equal(GPA.calculate(honors(4), spring).weighted, 4.25); // Four plus three used, one left.
  assert.equal(GPA.calculate([...honors(3), { ...approved, mark: 'D' }], spring).weighted, 3.5);
  assert.equal(GPA.calculate(honors(2), { term: 'Summer', history }).weighted, 4);
});

test('when fall has not posted, visible grades share the sophomore cap with spring', () => {
  const otherTerms = ['A', 'A', 'C', 'D'].map(mark => ({ ...approved, term: 'Fall', mark }));
  const spring = { grade: 10, term: 'Semester 2', otherTerms };
  assert.equal(GPA.calculate(honors(2), spring).weighted, 4.5);
  assert.equal(GPA.calculate(honors(2), { ...spring, term: 'Fall' }).weighted, 5);
});

test('both summers around tenth grade share its four points and junior summer uses the overall cap', () => {
  const summer = { name: 'AP', grade: 9, term: '2024–25 · Summer', mark: 'B', attempted: 5 };
  const history = GPA.honorsHistory([summer, { ...summer, grade: 10, term: '2025–26 · Summer' }], 2026, () => true);
  assert.equal(history.tenth, 2);
  assert.equal(GPA.calculate(honors(5), { grade: 9, term: 'Summer' }).weighted, 4.8);
  assert.equal(GPA.calculate(honors(8), { grade: 11, term: 'Summer', history }).weighted, 4.75);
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
  assert.equal(GPA.calculate(rows, { grade: 11, history: { tenth: 4, eleventh: 4 } }).best.index, 0);
  const edited = rows.map(row => ({ ...row, mark: 'A-' }));
  assert.equal(GPA.calculate(edited).best, null);
  assert.equal(rows[1].mark, 'D');
});
