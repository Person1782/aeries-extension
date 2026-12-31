const { test } = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../catalog.js');

test('2026–27 snapshot includes the district directory and all nine UC lists', () => {
  assert.equal(catalog.year, '2026-27');
  assert.equal(catalog.district.length, 344);
  assert.equal(new Set(catalog.district.map(r => r[1]).filter(Boolean)).size, 329);
  const counts = {};
  for (const school of Object.keys(catalog.schools)) {
    const rows = catalog.uc.filter(r => r[0].split(' ').includes(school));
    counts[school] = [rows.length, rows.filter(r => r[2]).length];
  }
  assert.deepEqual(counts, {
    AHS: [198, 36], IHS: [169, 25], KHS: [169, 23], MSJHS: [150, 33], WHS: [173, 27],
    RHS: [73, 0], Vista: [77, 0], COIL: [96, 19], FACE: [34, 0],
  });
});

const Courses = require('../courses.js');
const GPA = require('../gpa.js');
const american = Courses.lookup('AHS', '2026–2027');

test('previous semesters use honors approval for that school and year', () => {
  const mission = Courses.honorsLookup('MSJHS');
  const seminar = { name: 'AP Seminar' };
  assert.ok(mission(seminar, 2025));
  assert.ok(!mission(seminar, 2026));
  assert.ok(!Courses.honorsLookup('AHS')(seminar, 2025));
  assert.ok(mission({ code: '41409' }, 2025));
  assert.ok(!mission({ name: 'AP Wld Hist 26-27' }, 2025));
  assert.ok(!mission({ name: 'AP Wld Hist' }, 2023));
  assert.ok(Courses.honorsLookup('WHS')({ name: 'AP European History' }, 2024));
  assert.ok(Courses.honorsLookup('KHS')({ name: 'Linear Algebra' }, 2024));
});

test('all school names and abbreviations match, unrelated names do not', () => {
  for (const [id, [, name]] of Object.entries(catalog.schools)) {
    assert.equal(Courses.schoolId(name + ' - Grade 10'), id);
    assert.equal(Courses.schoolId(id), id);
  }
  assert.equal(Courses.schoolId('JFKHS'), 'KHS');
  assert.equal(Courses.schoolId('School: American High School – 10th Grade'), 'AHS');
  assert.equal(Courses.schoolId('Mission San Jose High School · Grade 11'), 'MSJHS');
  assert.equal(Courses.schoolId('Mission San Jose Elementary School'), '');
  assert.equal(Courses.schoolId('American Government'), '');
  assert.equal(Courses.schoolId(''), '');
});

test('gradebook names, district codes and transcript abbreviations give the same result', () => {
  for (const [name, code, level, credit] of [
    ['E10H 26-27', '11010', 'Honors', 'Standard'],
    ['AP Wld Hist', '41409', 'AP', 'Approved'],
    ['Span 2', '50110', 'Regular', 'Standard'],
    ['Alg2PreCalc-Acc', '21025', 'Accelerated', 'Approved'],
    ['Prin of Engin H', '73000', 'Honors', 'Approved'],
    ['Honors Chemistry', '31181', 'Honors', 'Approved'],
    ['PE 10', '72100', 'Regular', 'Exclude'],
    ['AP Lang', '11120', 'AP', 'Approved'],
    ['APUSH', '41120', 'AP', 'Approved'],
  ]) {
    const match = american({ name });
    assert.equal(match.level, level, name);
    assert.equal(match.credit, credit, name);
    assert.ok(!match.review, name);
    assert.deepEqual(american({ name: code }), match);
    assert.deepEqual(american({ name: 'Period 2', code }), match);
    assert.deepEqual(american({ name: code + ' - ' + name }), match);
  }
});

test('UC approval stays with the school and year that granted it', () => {
  const name = 'AP Music Theory';
  assert.equal(Courses.lookup('MSJHS')({ name }).credit, 'Approved');
  for (const lookup of [Courses.lookup('WHS'), Courses.lookup(''), Courses.lookup('MSJHS', '2025-26')]) {
    assert.equal(lookup({ name }).credit, 'Standard');
    assert.ok(lookup({ name }).review);
  }
  assert.ok(american({ name: 'AP Wld Hist 25-26' }).review);
  assert.ok(Courses.lookup('KHS')({ name: 'Alg2PreCalc-Acc' }).review);
  assert.equal(Courses.lookup('COIL')({ name: 'Eng 10 Honors' }).credit, 'Approved');
  assert.equal(Courses.lookup('COIL')({ name: 'English 10 Honors' }).credit, 'Standard');
});

test('incomplete labels, conflicting codes and conflicting listings need review', () => {
  for (const name of ['Period 2, World', 'AP World History Study Hall', 'Applied Science', 'Comp Intg Manf', '12506', 'Geography']) {
    assert.ok(american({ name }).review, name);
    assert.equal(american({ name }).credit, 'Standard');
  }
  assert.ok(american({ name: 'English 10 Honors', code: '41409' }).review);
  assert.ok(Courses.lookup('IHS')({ name: '60215' }).review);
  assert.equal(american({ name: 'AP Physics C' }).credit, 'Approved');
});

test('check every UC title, transcript name and code against its own campus', () => {
  const ambiguous = new Set(['AHS:Comp Intg Manf', 'AHS:Geography', 'MSJHS:Literature in Film',
    'WHS:Automotive Technology 1', 'WHS:Automotive Technology 2', 'Vista:Nutrition', 'Vista:nutrition']);
  for (const school of Object.keys(catalog.schools)) {
    const get = Courses.lookup(school, catalog.year);
    for (const [sites, , bonus, ...names] of catalog.uc) {
      if (!sites.split(' ').includes(school)) continue;
      for (const name of names) {
        const row = get({ name });
        const key = school + ':' + name;
        const conflict = ambiguous.has(key);
        assert.equal(!!row.review, conflict, key);
        assert.equal(GPA.calculate([{ ...row, mark: 'C-' }]).weighted, conflict ? 2 : 2 + bonus, key);
        assert.equal(GPA.calculate([{ ...row, mark: 'D+' }]).weighted, 1, key);
      }
    }
  }
});
