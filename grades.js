// All scores are numbers. A blank score is null, including on an ungraded exam.
const GradeMath = (() => {
  const round = value => Math.round((value + 1e-10) * 100) / 100;
  const percent = (earned, possible) => (possible > 0 ? (earned * 100) / possible : null);

  // Estimate from the displayed percentage when the teacher's cutoffs aren't shown.
  const scale = [
    [93, 'A'], [90, 'A-'], [87, 'B+'], [83, 'B'], [80, 'B-'], [77, 'C+'],
    [73, 'C'], [70, 'C-'], [67, 'D+'], [63, 'D'], [60, 'D-'], [-Infinity, 'F'],
  ];
  function letter(value, actual = '', change = 0) {
    if (!Number.isFinite(value)) return '';
    const score = round(value);
    const estimate = scale.findIndex(([min]) => score >= min);
    if (actual) {
      if (!change) return actual;
      // A higher percentage can't lower the published letter, or vice versa.
      const current = scale.findIndex(([, mark]) => mark === actual.replace('−', '-'));
      if (current >= 0 && (change > 0 ? estimate > current : estimate < current)) return actual;
    }
    return scale[estimate][1];
  }

  // Apply one fully specified rule. Never silently ignore a second rule or a constraint.
  function parseRule(text) {
    const match = text.match(
      /^(?:Rule\s+\d+\s*[-–—]\s*)?Drop the Lowest (\d+) Scores? in (.+?) According To (%\s*Score|Negative Weight) and Replace with (Nothing|Average Score|Best Score)\.?$/i
    );
    if (!match) return null;
    return {
      count: Number(match[1]),
      category: match[2],
      lostPoints: /^negative/i.test(match[3]),
      replace: match[4].toLowerCase(),
    };
  }

  function total(group, affected) {
    const rule = group.rule;
    const regular = rule && group.rows.filter(r => r.score !== null && r.max > 0 && !r.excluded);
    let low = [],
      replacement = null;
    if (rule && regular.length) {
      const ratio = r => r.score / r.max;
      const rank = r => (rule.lostPoints ? (r.score - r.max) * (r.factor ?? 1) : ratio(r));
      low = affected ?? regular
        .slice()
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, rule.count);
      if (rule.replace === 'best score') replacement = Math.max(...regular.map(ratio));
      if (rule.replace === 'average score')
        replacement = regular.reduce((sum, r) => sum + ratio(r), 0) / regular.length;
    }
    let earned = group.offset?.earned ?? 0,
      possible = group.offset?.possible ?? 0;
    for (const row of group.rows) {
      if (row.score === null || row.max === null || row.excluded) continue;
      const changed = rule && low.includes(row);
      if (changed && replacement === null) continue;
      const factor = row.factor ?? 1;
      earned += (changed ? replacement * row.max : row.score) * factor;
      possible += row.max * factor;
    }
    return { earned, possible, percent: percent(earned, possible), affected: low };
  }

  function calculate(book, groups = book.groups.map(g => total(g))) {
    let earned = 0,
      possible = 0;
    groups.forEach((result, i) => {
      const group = book.groups[i];
      if (!book.weighted) {
        earned += result.earned;
        possible += result.possible;
      } else if (result.percent !== null) {
        earned += (result.percent / 100) * group.weight;
        possible += group.weight;
      }
    });
    return { groups, percent: percent(earned, possible) };
  }

  // Repeated drop rules can describe one drop or two. Require a unique match
  // against both published totals, and keep both original rules in the UI.
  function resolveRule(group) {
    const rules = group.rules.map(parseRule);
    const first = rules[0];
    if (!first || first.category.toLowerCase() !== group.name.toLowerCase()) return null;
    if (rules.length === 1) return first;
    if (rules.length !== 2 || first.replace !== 'nothing' || JSON.stringify(first) !== JSON.stringify(rules[1]))
      return null;
    const matches = [first.count, first.count * 2].filter(count => {
      const result = total({ ...group, offset: null, rule: { ...first, count } });
      return Math.abs(group.earned - result.earned) < 0.01 && Math.abs(group.possible - result.possible) < 0.01;
    });
    return matches.length === 1 ? { ...first, count: matches[0], inferred: true } : null;
  }

  // Compare to Aeries *before* editing. Accept display rounding or truncation.
  function prepare(book) {
    if (book.problem) return book.problem;
    if (!Number.isFinite(book.percent)) return 'Aeries did not show an overall percentage.';
    for (const g of book.groups) {
      if (book.weighted && !Number.isFinite(g.weight)) return 'A category weight is missing.';
      if (g.rules?.length) {
        const rule = resolveRule(g);
        if (!rule) {
          return 'Check the rules for ' + g.name + '. Their combined effect is unclear.';
        }
        g.rule = rule;
      }
      if (
        g.earned === null &&
        g.possible === null &&
        g.percent === null &&
        g.rows.every(r => r.score === null || r.excluded)
      )
        continue;
      if (!Number.isFinite(g.earned) || !Number.isFinite(g.possible))
        return 'Incomplete totals for ' + g.name + '.';
      if (
        g.possible > 0 &&
        Number.isFinite(g.percent) &&
        Math.abs(g.percent - percent(g.earned, g.possible)) > 0.011
      ) {
        return 'The points do not reproduce the percentage for ' + g.name + '.';
      }
      if (g.rows.some(r => r.score !== null && r.max === null))
        return 'Missing possible points in ' + g.name + '.';
      const visible = total({ ...g, offset: null });
      const earned = round(g.earned - visible.earned),
        possible = round(g.possible - visible.possible);
      if (
        earned < -0.01 ||
        possible < -0.01 ||
        (g.rule && (Math.abs(earned) > 0.01 || Math.abs(possible) > 0.01))
      ) {
        return 'The visible scores do not match the total for ' + g.name + '.';
      }
      g.offset =
        earned > 0.01 || possible > 0.01
          ? { earned: Math.max(0, earned), possible: Math.max(0, possible) }
          : null;
    }
    const predicted = calculate(book).percent;
    if (predicted === null || Math.abs(predicted - book.percent) > 0.011)
      return 'The visible totals do not reproduce the Aeries grade.';
    return '';
  }

  // Compare with the same scenario minus one edit, keeping all other scores fixed.
  function impact(book, gi, ri, original, calc = calculate(book)) {
    const group = book.groups[gi], groups = calc.groups.slice(), rows = group.rows.slice();
    // Removing a non-dropped score leaves the lowest scores in place.
    const low = groups[gi].affected;
    const rerank = original || low.includes(rows[ri]);
    rows[ri] = original ?? { score: null };
    groups[gi] = total({ ...group, rows }, rerank ? undefined : low);
    const before = calculate(book, groups).percent;
    return before === null || calc.percent === null ? null : round(calc.percent - before);
  }

  // A reconstruction by due date, not a record of when the teacher posted marks.
  function history(book) {
    const dates = new Set();
    for (const group of book.groups)
      for (const r of group.rows) {
        if (r.score !== null && !r.excluded && r.due) dates.add(r.due);
      }
    return [...dates]
      .sort()
      .map(date => {
        const groups = book.groups.map(g => ({
          ...g,
          offset: null,
          rows: g.rows.filter(r => r.due && r.due <= date),
        }));
        return { date, value: calculate({ ...book, groups }).percent };
      })
      .filter(p => p.value !== null);
  }
  return {
    round,
    percent,
    letter,
    parseRule,
    calculate,
    prepare,
    impact,
    history,
  };
})();
if (typeof module !== 'undefined') module.exports = GradeMath;
