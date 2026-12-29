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

  const regularScore = r => r.score !== null && r.max > 0 && !r.excluded;
  const ratio = r => r.score / r.max;
  const rank = (r, rule) => rule.lostPoints ? (r.score - r.max) * (r.factor ?? 1) : ratio(r);
  function total(group, affected) {
    const rule = group.rule;
    const regular = rule && group.rows.filter(regularScore);
    let low = [],
      replacement = null;
    if (rule && regular.length) {
      low = affected ?? regular
        .slice()
        .sort((a, b) => rank(a, rule) - rank(b, rule))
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

  // One average assignment's share of the available points, regardless of the score earned.
  function fragility(book, calc = calculate(book)) {
    const groups = book.groups.map((g, i) => {
      const dropped = g.rule?.replace === 'nothing' ? new Set(calc.groups[i].affected) : null;
      let count = 0, possible = 0, pending = 0, pendingPoints = 0;
      for (const row of g.rows) {
        const points = row.max * (row.factor ?? 1);
        if (row.excluded || dropped?.has(row) || !Number.isFinite(points) || points <= 0) continue;
        if (Number.isFinite(row.score)) {
          count++;
          possible += points;
        } else if (row.score == null) {
          pending++;
          pendingPoints += points;
        }
      }
      return { count, possible, pending, pendingPoints };
    });
    // Even a category too small to rate contributes points to an unweighted class.
    const classTotal = groups.reduce((sum, g, i) => sum + g.possible + (book.groups[i].offset?.possible ?? 0), 0);
    const futureTotal = groups.reduce((sum, g) => sum + g.pendingPoints, classTotal);
    function estimate(count, possible, allPoints, weight) {
      if (count < 3) return { count, possible, fragility: null, classImpact: null };
      const share = book.weighted ? weight / 100 : possible / allPoints;
      const fragility = 100 / count;
      return {
        count, possible, avgAssignmentPoints: possible / count, fragility,
        classImpact: book.weighted && !Number.isFinite(weight) ? null : fragility * share,
      };
    }
    return groups.map(({ count, possible, pending, pendingPoints }, i) => ({
      current: estimate(count, possible, classTotal, book.groups[i].weight),
      upcoming: estimate(count + pending, possible + pendingPoints, futureTotal, book.groups[i].weight),
    }));
  }

  // Consecutive drops using the same ranking remove the next lowest scores.
  function resolveRule(group) {
    const rules = group.rules.map(parseRule);
    if (rules.some(r => !r || r.category.toLowerCase() !== group.name.toLowerCase())) return null;
    const first = rules[0];
    if (rules.length === 1) return first;
    if (rules.some(r => r.replace !== 'nothing' || r.lostPoints !== first.lostPoints)) return null;
    return { ...first, count: rules.reduce((sum, r) => sum + r.count, 0) };
  }

  // Undo the last drop first. Only offer a second mode for a unique match
  // to both published totals, using the unedited scores.
  function matchingDrops(group, { earned, possible, affected }) {
    let match = null;
    for (let i = affected.length - 1; i >= 0; i--) {
      const row = affected[i];
      earned += row.score * (row.factor ?? 1);
      possible += row.max * (row.factor ?? 1);
      if (Math.abs(round(group.earned - earned)) <= 0.01 && Math.abs(round(group.possible - possible)) <= 0.01) {
        if (match !== null) return null;
        match = i;
      }
    }
    return match;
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
        return 'The totals do not match the percentage for ' + g.name + '.';
      }
      if (g.rows.some(r => r.score !== null && r.max === null))
        return 'Missing maximum score in ' + g.name + '.';
      const visible = total({ ...g, offset: null });
      const earned = round(g.earned - visible.earned),
        possible = round(g.possible - visible.possible);
      const mismatch = Math.abs(earned) > 0.01 || Math.abs(possible) > 0.01;
      if (mismatch && g.rule?.replace === 'nothing') {
        const count = matchingDrops(g, visible);
        if (count === null && g.rules?.length === 1)
          return 'The visible scores do not match the total for ' + g.name + '.';
        g.rule.differs = true;
        g.rule.aeriesCount = count;
        g.rule.written = { count: g.rule.count, earned: visible.earned, possible: visible.possible };
        g.offset = null;
        continue;
      }
      if (earned < -0.01 || possible < -0.01 || (g.rule && mismatch)) {
        return 'The visible scores do not match the total for ' + g.name + '.';
      }
      g.offset =
        earned > 0.01 || possible > 0.01
          ? { earned: Math.max(0, earned), possible: Math.max(0, possible) }
          : null;
    }
    // Validate the published grade independently of the drops used for projections.
    const predicted = calculate(book, book.groups.map(g => g.rule?.differs
      ? { earned: g.earned, possible: g.possible, percent: percent(g.earned, g.possible) }
      : total(g))).percent;
    if (predicted === null || Math.abs(predicted - book.percent) > 0.011)
      return 'The visible totals do not reproduce the Aeries grade.';
    return '';
  }

  function gradeWithRow(book, gi, ri, original, calc) {
    const group = book.groups[gi], groups = calc.groups.slice(), rows = group.rows.slice();
    // Removing a non-dropped score leaves the lowest scores in place.
    const low = groups[gi].affected;
    const rerank = original || low.includes(rows[ri]);
    rows[ri] = original ?? { score: null };
    groups[gi] = total({ ...group, rows }, rerank ? undefined : low);
    return calculate(book, groups).percent;
  }

  // Compare with the same scenario minus one edit, keeping all other scores fixed.
  function impact(book, gi, ri, original, calc = calculate(book)) {
    const before = gradeWithRow(book, gi, ri, original, calc);
    return before === null || calc.percent === null ? null : round(calc.percent - before);
  }

  function scoreForImpact(book, gi, ri, original, target) {
    const { rows, rule } = book.groups[gi], row = rows[ri];
    const calc = calculate(book);
    const before = gradeWithRow(book, gi, ri, original, calc);
    if (before === null || row.max === null || row.factor === 0) return null;
    const grade = score => gradeWithRow(book, gi, ri, { ...row, score, excluded: false }, calc);
    const matches = score => {
      const after = grade(score);
      return after !== null && round(after - before) === round(target);
    };
    if (target === 0 && matches(original?.score ?? 0)) return original?.score ?? 0;
    // The grade is linear between changes to the dropped or best score.
    const cuts = [-100000, 100000];
    if (rule && row.max > 0) {
      const others = rows.filter(r => r !== row && regularScore(r));
      const cutoff = others.map(r => rank(r, rule)).sort((a, b) => a - b)[rule.count - 1];
      const drop = rule.lostPoints ? row.max + cutoff / (row.factor ?? 1) : row.max * cutoff;
      const best = rule.replace === 'best score' && Math.max(...others.map(ratio)) * row.max;
      for (const cut of [drop, best]) if (Number.isFinite(cut) && Math.abs(cut) < 100000) cuts.push(cut);
      cuts.sort((a, b) => a - b);
    }
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1], hi = cuts[i], mid = (lo + hi) / 2;
      if (lo === hi) continue;
      const x = (lo + mid) / 2, y = (mid + hi) / 2;
      const a = grade(x), b = grade(y);
      if (a === null || b === null) continue;
      // On a flat segment use a valid score just inside the cutoff to avoid a tie.
      const margin = Math.min(0.01, (hi - lo) / 2);
      const score = a === b ? Math.max(lo + margin, Math.min(hi - margin, row.score ?? 0))
        : x + (before + target - a) * (y - x) / (b - a);
      const candidate = Math.max(lo, Math.min(hi, Number(score.toFixed(8))));
      if (matches(candidate)) return candidate;
      // The cutoff itself may drop the other row, even for the same displayed %.
      if (candidate === lo || candidate === hi) {
        const inside = candidate + Math.sign(mid - candidate) * Math.min(margin, 1e-8);
        if (matches(inside)) return inside;
      }
    }
    return null;
  }

  // A reconstruction by due date, not a record of when the teacher posted marks.
  function history(book, groupsForRules = book.groups) {
    const dates = new Set();
    for (const group of book.groups)
      for (const r of group.rows) {
        if (r.score !== null && !r.excluded && r.due) dates.add(r.due);
      }
    return [...dates]
      .sort()
      .map(date => {
        const groups = book.groups.map((g, i) => ({
          ...g,
          rule: groupsForRules[i].rule,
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
    fragility,
    prepare,
    impact,
    scoreForImpact,
    history,
  };
})();
if (typeof module !== 'undefined') module.exports = GradeMath;
