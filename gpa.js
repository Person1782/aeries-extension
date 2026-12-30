// FUSD uses the same value for a letter with or without a plus or minus.
const GPA = (() => {
  const scale = { A: 4, B: 3, C: 2, D: 1, F: 0 };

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

  // Each visible letter grade counts once. "Exclude" affects only the UC/CSU estimate.
  function calculate(classes) {
    let sum = 0, weightedSum = 0, count = 0, weightedCount = 0, best = null;
    classes.forEach(({ mark, level, credit }, index) => {
      const value = points(mark);
      if (value === null) return;
      sum += value;
      count++;
      const included = credit !== 'Exclude';
      const bonus = credit === 'Approved' && ['Honors', 'AP', 'Accelerated'].includes(level);
      if (included) {
        weightedSum += value + (bonus && value >= scale.C ? 1 : 0);
        weightedCount++;
      }
      // Compare changing just this grade to an A. Break ties by the weighted gain.
      const gain = scale.A - value;
      const weightedGain = included ? gain + (bonus && value < scale.C ? 1 : 0) : 0;
      if (gain > 0 && (!best || gain > best.gain || (gain === best.gain && weightedGain > best.weightedGain)))
        best = { index, gain, weightedGain };
    });
    return {
      count, weightedCount,
      unweighted: count ? sum / count : null,
      weighted: weightedCount ? weightedSum / weightedCount : null,
      best: best && { index: best.index, increase: best.gain / count },
    };
  }

  // Use attempted credits, including failed courses. Semesters can have different loads.
  function cumulative(records) {
    const terms = new Map();
    let total = 0, credits = 0;
    for (const { grade, term, mark, attempted, repeat = '' } of records) {
      const value = points(mark);
      if (value === null || /^(2|3|5|N|B|A)$/i.test(repeat) || attempted === 0) continue;
      if (!Number.isInteger(grade)) return null;
      if (grade < 9 || grade > 12) continue;
      if (!Number.isFinite(attempted) || attempted < 0 || !/^[46RG]?$/i.test(repeat)) return null;
      const key = grade + '|' + term;
      const row = terms.get(key) || { grade, term, credits: 0, points: 0 };
      row.credits += attempted;
      row.points += value * attempted;
      terms.set(key, row);
      total += value * attempted;
      credits += attempted;
    }
    return { gpa: credits ? total / credits : null, credits, terms: [...terms.values()] };
  }

  return { letters: Object.keys(scale), letter, points, level, calculate, cumulative };
})();
if (typeof module !== 'undefined') module.exports = GPA;
