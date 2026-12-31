// FUSD uses the same value for a letter with or without a plus or minus.
const GPA = (() => {
  const scale = { A: 4, B: 3, C: 2, D: 1, F: 0 };
  const semesterCredits = 5; // Estimate for a class that hasn't posted yet.

  function letter(mark) {
    return String(mark).trim().toUpperCase().match(/^([ABCDF])[+−-]?$/)?.[1] || '';
  }

  function points(mark) {
    return scale[letter(mark)] ?? null;
  }

  function level(name) {
    if (/\b(AP|APUSH|APWH|WHAP|APES|APCSA|APCSP|APCALC|APLANG|APLIT|advanced placement)\b/i.test(name)) return 'AP';
    if (/\b(honou?rs?|hon|h)\b|\dH\b/i.test(name)) return 'Honors';
    if (/^Accelerated\b/i.test(name)) return 'Accelerated';
    return 'Regular';
  }

  const approved = row => row.credit === 'Approved' && ['Honors', 'AP', 'Accelerated'].includes(row.level);
  const earnsBonus = row => approved(row) && points(row.mark) >= scale.C;
  const maxHonors = 8, maxTenth = 4;

  // Each visible letter grade counts once. Earlier semesters use honors points first.
  function calculate(classes, context = {}) {
    const limit = honorsLimit(context);
    const bonuses = classes.filter(earnsBonus).length;
    let sum = 0, weightedSum = 0, count = 0, weightedCount = 0, best = null;
    classes.forEach((row, index) => {
      const value = points(row.mark);
      if (value === null) return;
      sum += value;
      count++;
      const included = row.credit !== 'Exclude';
      if (included) {
        weightedSum += value;
        weightedCount++;
      }
      // Compare changing just this grade to an A. Break ties by the weighted gain.
      const gain = scale.A - value;
      const weightedGain = included ? gain + (bonuses < limit && approved(row) && value < scale.C ? 1 : 0) : 0;
      if (gain > 0 && (!best || gain > best.gain || (gain === best.gain && weightedGain > best.weightedGain)))
        best = { index, gain, weightedGain };
    });
    return {
      count, weightedCount,
      unweighted: count ? sum / count : null,
      weighted: weightedCount ? (weightedSum + Math.min(bonuses, limit)) / weightedCount : null,
      best: best && { index: best.index, increase: best.gain / count },
    };
  }

  const excluded = row => /^(2|3|5|N|B|A)$/i.test(row.repeat) || row.attempted === 0;
  const semester = term => String(term || '').trim().toLowerCase()
    .replace(/^(?:term|semester|sem|s)\s*(?=\d)/, '').replace(/^(fall|f|01)$/, '1').replace(/^(spring|s|02)$/, '2')
    .replace(/^(summer.*|ss)$/, 'summer');

  // UC groups the summers after both 9th and 10th with 10th grade.
  const ucGrade = (grade, term) => grade === 9 && term === 'summer' ? 10 : grade;

  // Keep totals only. A posted grade for the selected term must never use its own bonus twice.
  function honorsHistory(records, year, isApproved) {
    const history = { tenth: 0, eleventh: 0 };
    let latest = 0;
    for (const row of records) {
      const [schoolYear, label] = (row.term || '').split(' · ');
      const start = parseInt(schoolYear.replace(/^(\d\d)(?=\s*[-–])/, '20$1'), 10);
      if (!start || start > year || !(row.grade >= 9 && row.grade <= 12) || excluded(row) || !(row.attempted > 0)) continue;
      const term = semester(label);
      if (start > latest && (term === '1' || term === '2')) {
        latest = start;
        history.grade = row.grade + year - start;
      }
      const grade = ucGrade(row.grade, term);
      if (grade !== 10 && grade !== 11) continue;
      const key = start === year ? term : grade === 10 ? 'tenth' : 'eleventh';
      if (start === year && term !== '1' && term !== '2') continue;
      if (points(row.mark) === null || !(row.name || row.code)) continue;
      history[key] ??= 0;
      if (points(row.mark) >= scale.C && isApproved(row, start)) history[key]++;
    }
    return history;
  }

  function honorsLimit({ grade, term = '', history = {}, otherTerms = [] }) {
    const selected = semester(term);
    const level = grade ?? history.grade;
    const current = ucGrade(level, selected);
    if (current && current !== 10 && current !== 11) return 0;
    const tenth = Math.min(history.tenth || 0, maxTenth);
    let remaining = current === 10 ? maxTenth - tenth : maxHonors - tenth - (history.eleventh || 0);
    // Before a semester posts to the transcript, use its visible gradebook marks.
    const earlier = selected === '2' ? ['1'] : selected === 'summer' && level !== 9 ? ['1', '2'] : [];
    for (const key of earlier) {
      remaining -= history[key] ?? otherTerms.filter(row => semester(row.term) === key && earnsBonus(row)).length;
    }
    return Math.max(0, remaining);
  }
  const courseName = name => (name || '').toLowerCase().replace(/\s+(?:20)?\d\d[-–](?:20)?\d\d$/, '')
    .replace(/\bwld\b/g, 'world').replace(/\bhist\b/g, 'history').replace(/[^a-z0-9]/g, '');

  // Resolve this course once when the transcript arrives. Keep only its GPA contribution.
  function contribution(records, book, year) {
    const term = semester(book.term || '');
    const start = book.dates?.[0];
    let schoolYear = parseInt(start || year, 10);
    if (start && Number(start.slice(5, 7)) < 7) schoolYear--;
    if (!term || !schoolYear) return null;
    const rows = records.filter(r => {
      const [y, label] = (r.term || '').split(' · ');
      return r.grade >= 9 && r.grade <= 12 && parseInt(y, 10) % 100 === schoolYear % 100 &&
        label && semester(label) === term;
    });
    const matches = rows.filter(r => book.code && r.code ? r.code === book.code :
      r.name && courseName(r.name) === courseName(book.name));
    if (matches.length > 1) return null;
    const row = matches[0];
    if (row && (excluded(row) || (row.mark && points(row.mark) === null))) return null;
    if (row && points(row.mark) !== null)
      return { credits: row.attempted, previous: points(row.mark) };
    // With no course titles, replacing any identical mark of the same weight has the same effect.
    const unknown = rows.filter(r => !r.name && !(r.code && book.code));
    if (!row && unknown.length) {
      const possible = unknown.filter(r => !excluded(r) && points(r.mark) === points(book.mark));
      if (!possible.length || points(book.mark) === null || possible.some(r => r.attempted !== possible[0].attempted)) return null;
      return { credits: possible[0].attempted, previous: points(book.mark), inferred: true };
    }
    return { credits: row?.attempted || semesterCredits, previous: null, estimated: !row?.attempted };
  }

  function project(result, actual, mark) {
    const value = points(mark);
    if (!result?.credits || value === null || value === points(actual)) return null;
    if (!result.course) return { note: 'Couldn’t match this class to a graded transcript entry.' };
    const { credits, previous, estimated, inferred } = result.course;
    const total = result.points + (value - (previous ?? 0)) * credits;
    const gpa = total / (result.credits + (previous === null ? credits : 0));
    const note = estimated ? `Adds just this class to your transcript, assuming ${credits} credits.`
      : inferred ? 'Assumes this class is one of the matching grades already on your transcript.'
      : previous === null ? 'Adds this class to your transcript.' : 'Replaces this class’s posted grade in the estimate.';
    return { gpa, note };
  }

  // Use attempted credits, including failed courses. Semesters can have different loads.
  function cumulative(records, book, year) {
    const terms = new Map();
    let total = 0, credits = 0;
    for (const row of records) {
      const { grade, term, mark, attempted, repeat = '' } = row;
      const value = points(mark);
      if (value === null || excluded(row)) continue;
      if (!Number.isInteger(grade)) return null;
      if (grade < 9 || grade > 12) continue;
      if (!Number.isFinite(attempted) || attempted < 0 || !/^[46RG]?$/i.test(repeat)) return null;
      const key = grade + '|' + term;
      const subtotal = terms.get(key) || { grade, term, credits: 0, points: 0 };
      subtotal.credits += attempted;
      subtotal.points += value * attempted;
      terms.set(key, subtotal);
      total += value * attempted;
      credits += attempted;
    }
    return { gpa: credits ? total / credits : null, credits, points: total, terms: [...terms.values()],
      course: book && contribution(records, book, year) };
  }

  return { letters: Object.keys(scale), letter, points, level, calculate, honorsHistory, cumulative, project };
})();
if (typeof module !== 'undefined') module.exports = GPA;
