const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculate, fragility, impact, scoreForImpact, prepare, parseRule, history, round, letter } = require('../grades.js');
const row = (score, max = 100, factor = 1) => ({ score, max, factor });
const group = (weight, ...rows) => ({ name: 'Tests', weight, rows });
const book = (...groups) => ({ weighted: true, groups });
const grade = b => calculate(b).percent;

test('volatility uses possible points, independent of scores earned', () => {
  const homework = group(25, ...Array.from({ length: 100 }, () => row(0, 10)));
  const classwork = group(75, ...Array.from({ length: 10 }, () => row(10, 10)));
  const b = book(homework, classwork);
  const result = fragility(b);
  assert.deepEqual(result[0].current,
    { count: 100, possible: 1000, avgAssignmentPoints: 10, fragility: 1, classImpact: 0.25 });
  assert.deepEqual(result[1].current,
    { count: 10, possible: 100, avgAssignmentPoints: 10, fragility: 10, classImpact: 7.5 });
  homework.rows.forEach(r => r.score = 9);
  assert.deepEqual(fragility(b), result);
});

test('one counted project is the whole category, even with an excused assignment', () => {
  const g = group(15, row(20, 25), { ...row(null, 10), excluded: true });
  const [result] = fragility(book(g));
  assert.equal(result.current.fragility, 100);
  assert.equal(result.current.classImpact, 15);
  assert.deepEqual(result.upcoming, result.current);
  g.rows[0].score = null;
  const [pending] = fragility(book(g));
  assert.equal(pending.current.fragility, null);
  assert.equal(pending.upcoming.fragility, 100);
});

test('two graded assignments give 50% volatility, with pending work counted separately', () => {
  const g = group(0, row(0, 5), row(-2, 10), row(null, 10, 1.5), row(null, null),
    row(5, 0), row(0, 20, 0), { ...row(10), excluded: true }, { ...row(null), excluded: true });
  const [{ current, upcoming }] = fragility(book(g));
  assert.equal(current.count, 2);
  assert.equal(current.fragility, 50);
  assert.equal(current.classImpact, 0);
  assert.deepEqual(upcoming,
    { count: 3, possible: 30, avgAssignmentPoints: 10, fragility: 100 / 3, classImpact: 0 });
  assert.equal(fragility(book(group(100, row(3, 0))))[0].upcoming.fragility, null);
});

test('total-points class impact includes other categories and their ungraded work', () => {
  const b = { weighted: false, groups: [
    group(null, row(5, 10), row(6, 10, 2), row(8, 30), row(null, 20)),
    group(null, row(50, 40), row(null, 80)),
  ] };
  const [{ current, upcoming }] = fragility(b);
  assert.equal(current.avgAssignmentPoints, 20);
  assert.equal(current.classImpact, 20);
  assert.equal(upcoming.fragility, 25);
  assert.equal(upcoming.classImpact, 10);
});

test('drops remove the assignment and its points, replacements keep both', () => {
  const g = group(100, row(0, 40), row(10, 10), row(8, 10), row(9, 10), row(null, 10));
  g.rule = { count: 1, replace: 'nothing' };
  const copy = structuredClone(g);
  const [result] = fragility(book(g));
  assert.equal(result.current.count, 3);
  assert.equal(result.current.possible, 30);
  assert.equal(result.upcoming.possible, 40);
  assert.deepEqual(g, copy);
  g.rule.replace = 'average score';
  assert.equal(fragility(book(g))[0].current.fragility, 25);
  assert.equal(fragility(book(g))[0].current.possible, 70);
});

test('editing impact keeps other edits, weights, multipliers and the original row intact', () => {
  const original = row(8, 10, 2);
  const b = book(group(40, row(3, 10, 2), row(12, 20)), group(60, row(75)));
  const copy = structuredClone(b);
  assert.equal(scoreForImpact(b, 0, 0, original, 1), 8.5);
  assert.equal(scoreForImpact(b, 0, 0, original, -18), -1);
  assert.deepEqual(b, copy);
  b.weighted = false;
  b.groups[0].rows[0] = row(null, 0);
  assert.equal(scoreForImpact(b, 0, 0, null, -1), -1.2);
  assert.equal(scoreForImpact(book(group(100, row(null))), 0, 0, null, 1), null);
  assert.equal(scoreForImpact(book(group(0, row(0)), group(100, row(85))), 0, 0, null, 1), null);
});

test('impact targets survive a change in the dropped or replacement score', () => {
  for (const replace of ['nothing', 'best score', 'average score']) {
    for (const lostPoints of [true, false]) {
      const b = book(group(100, row(8, 10), row(18, 20), row(null, 20)));
      b.groups[0].rule = { replace, lostPoints, count: 1 };
      const edited = b.groups[0].rows[2];
      for (const score of [-1, 17, 25]) {
        edited.score = score;
        const target = impact(b, 0, 2);
        edited.score = 20;
        edited.score = scoreForImpact(b, 0, 2, null, target);
        assert.notEqual(edited.score, null);
        assert.equal(impact(b, 0, 2), target);
      }
    }
  }
});

test('a rounded impact at a best-score tie must match the forward calculation', () => {
  const b = book(group(100, row(null, 20), row(24, 40), row(100)));
  b.groups[0].rule = { count: 1, replace: 'best score' };
  const edited = b.groups[0].rows[0];
  edited.score = scoreForImpact(b, 0, 0, null, -5);
  assert.ok(edited.score > 12);
  assert.equal(impact(b, 0, 0), -5);
});

test('projected letters follow the displayed percentage and never turn a blank into an F', () => {
  assert.deepEqual([null, -5, 59.99, 60, 63, 67, 70, 73, 77, 80, 83, 87, 89.99, 90, 92.995, 105].map(v => letter(v)),
    ['', 'F', 'F', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'B+', 'A-', 'A', 'A']);
  assert.equal(letter(91, 'A', 1), 'A');
  assert.equal(letter(90, 'B+', -1), 'B+');
  assert.equal(letter(null, 'A'), '');
});
test('negative scores and zero-point deductions count in points and weighted grades', () => {
  const b = book(group(100, row(9, 10), row(-1.5, 5), row(-3, 0)));
  for (const weighted of [false, true]) {
    b.weighted = weighted;
    assert.equal(grade(b), 30);
    assert.equal(impact(b, 0, 2), -20);
  }
});
test('weighted categories and scenario reset', () => {
  const actual = book(group(60, row(90)), group(40, row(80)));
  const scenario = structuredClone(actual);
  scenario.groups[0].weight = 50;
  scenario.groups[1].weight = 30;
  scenario.groups.push(group(20, row(95)));
  assert.equal(grade(scenario), 88);
  assert.equal(grade(actual), 86);
});
test('empty, excluded and zero-weight rows do not masquerade as scored zeros', () => {
  const g = group(100, row(null), { ...row(72), excluded: true });
  const b = book(g, group(0, row(10)));
  assert.equal(grade(b), null);
  g.rows.push(row(0));
  assert.equal(grade(b), 0);
  g.rows.push(row(80));
  assert.equal(grade(b), 40);
});
test('total points, multipliers and extra credit', () => {
  const b = { weighted: false, groups: [group(null, row(4, 5, 2), row(5, 10), row(4, 0))] };
  assert.equal(grade(b), 85);
  assert.equal(impact(b, 0, 2), 20);
});
test('an ungraded final can have blank totals but a partial category cannot', () => {
  const b = book(group(80, row(92)), group(20, row(null)));
  Object.assign(b.groups[0], { earned: 92, possible: 100, percent: 92 });
  Object.assign(b.groups[1], { earned: null, possible: null, percent: null });
  b.percent = 92;
  assert.equal(prepare(b), '');
  assert.equal(round(grade(b)), 92);
  b.groups[0].earned = null;
  assert.match(prepare(b), /Incomplete/);
});
test('grade impact removes one edit without changing other rows', () => {
  const b = book(group(100, row(70), row(100)));
  assert.equal(impact(b, 0, 0, row(50)), 10);
  assert.equal(impact(b, 0, 1), 15);
  assert.equal(grade(b), 85);
});
test('reusing category totals matches a full recalculation with drop rules and edits', () => {
  const g = group(40, row(-1, 10), row(80), row(95), row(4, 0));
  const b = book(g, group(60, row(8, 10, 0.5), row(90)));
  for (const replace of ['nothing', 'best score', 'average score']) {
    g.rule = { count: 1, replace };
    const calc = calculate(b);
    for (const original of [null, row(-5, 10)]) {
      for (const i of g.rows.keys()) {
        const copy = structuredClone(b);
        copy.groups[0].rows[i] = original ?? row(null);
        assert.equal(impact(b, 0, i, original, calc), round(calc.percent - grade(copy)));
      }
    }
    assert.deepEqual(calc, calculate(b));
  }
});
test('drop, average, best and points lost rules', () => {
  const g = group(100, row(5, 10), row(80), row(90));
  const b = book(g);
  for (const [replace, expected] of [
    ['Nothing', 85],
    ['Best Score', (179 / 210) * 100],
    ['Average Score', ((170 + 22 / 3) / 210) * 100],
  ]) {
    g.rule = parseRule(
      'Rule 1 - Drop the Lowest 1 Scores in Tests According To % Score and Replace with ' + replace + '.'
    );
    assert.equal(round(grade(b)), round(expected));
  }
  g.rule = parseRule(
    'Drop the Lowest 1 Scores in Tests According To Negative Weight and Replace with Nothing.'
  );
  assert.equal(round(grade(b)), 86.36);
});
test('an unclear rule pauses predictions', () => {
  const b = book(group(100, row(90)));
  b.percent = 90;
  b.groups[0].rules = ['drop', 'drop'];
  assert.match(prepare(b), /rules/);
});
test('each numbered rule drops a distinct score, regardless of the published totals', () => {
  const text = 'Drop the Lowest 1 Scores in Tests According To % Score and Replace with Nothing.';
  for (const [earned, possible, percent] of [[180, 200, 90], [100, 100, 100]]) {
    const g = {
      ...group(100, row(50), row(80), row(100)),
      earned, possible, percent,
      rules: ['Rule 1 - ' + text, 'Rule 2 - ' + text],
    };
    const b = { ...book(g), percent };
    assert.equal(prepare(b), '');
    assert.equal(g.rule.count, 2);
    assert.equal(!!g.rule.differs, percent !== 100);
    if (g.rule.differs) assert.equal(g.rule.aeriesCount, 1);
    assert.deepEqual(calculate(b).groups[0].affected, g.rows.slice(0, 2));
    assert.equal(grade(b), 100);
    assert.equal(b.percent, percent);
    assert.equal(g.offset, null);
    const original = g.rows[0];
    g.rows[0] = row(105);
    assert.deepEqual(calculate(b).groups[0].affected, g.rows.slice(1));
    assert.equal(impact(b, 0, 0, original), 5);
    assert.equal(scoreForImpact(b, 0, 0, original, 6), 106);
  }
});
test('Aeries drops require a unique match to earned and possible before editing', () => {
  const text = 'Drop the Lowest 1 Scores in Tests According To % Score and Replace with Nothing.';
  const g = { ...group(100, row(50), row(80), row(100)), rules: [text, text] };
  const b = book(g);
  for (const [earned, possible, matched] of [[230, 300, 0], [180, 200, 1], [179, 200, null], [180, 201, null]]) {
    Object.assign(g, { earned, possible });
    b.percent = round(earned / possible * 100);
    assert.equal(prepare(b), '');
    assert.equal(g.rule.aeriesCount, matched);
    assert.equal(g.rule.count, 2);
  }
  g.rows[0].factor = 0;
  Object.assign(g, { earned: 180, possible: 200 });
  b.percent = 90;
  assert.equal(prepare(b), '');
  assert.equal(g.rule.aeriesCount, null);
});
test('multiple drops skip blanks, excused work and extra credit, and keep validation intact', () => {
  const text = 'Drop the Lowest 1 Scores in Tests According To % Score and Replace with Nothing.';
  const g = { ...group(100, row(null), { ...row(0), excluded: true }, row(5, 0), row(30), row(80), row(90)),
    earned: 175, possible: 200, rules: ['Rule 1 - ' + text, 'Rule 2 - ' + text] };
  const b = { ...book(g), weighted: false, percent: 87.5 };
  assert.equal(prepare(b), '');
  assert.equal(grade(b), 95);
  assert.equal(g.rule.aeriesCount, 1);
  assert.deepEqual(calculate(b).groups[0].affected, g.rows.slice(3, 5));
  b.percent = 60;
  assert.match(prepare(b), /grade/);
  g.rules[1] = text.replace('Nothing', 'Average Score');
  assert.match(prepare(b), /rules/);
  g.rules[1] = text.replace('% Score', 'Negative Weight');
  assert.match(prepare(b), /rules/);
});
test('a category with contradictory points and percentage pauses predictions', () => {
  const g = { ...group(100, row(90)), earned: 90, possible: 100, percent: 89 };
  assert.match(prepare({ ...book(g), percent: 90 }), /percentage/);
});
test('reconcile aggregates and reject conflicting totals', () => {
  const b = book({ ...group(100, row(80)), earned: 90, possible: 110 });
  b.percent = 81.81;
  assert.equal(prepare(b), '');
  assert.deepEqual(b.groups[0].offset, { earned: 10, possible: 10 });
  assert.equal(prepare(b), '');
  b.percent = 94;
  assert.match(prepare(b), /grade/);
  b.percent = null;
  assert.match(prepare(b), /percentage/);
});
test('chronological history combines due dates and ignores blanks', () => {
  const b = book(
    group(
      100,
      { ...row(100), due: '2026-11-01' },
      { ...row(80), due: '2026-10-01' },
      { ...row(60), due: '2026-10-01' },
      row(null)
    )
  );
  assert.deepEqual(history(b), [
    { date: '2026-10-01', value: 70 },
    { date: '2026-11-01', value: 80 },
  ]);
});
