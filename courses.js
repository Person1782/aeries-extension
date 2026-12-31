// Match only whole names and course codes. A similar name can have different UC credit.
const Courses = (() => {
  const node = typeof module !== 'undefined';
  const db = node ? require('./catalog.js') : CourseCatalog;
  const gpa = node ? require('./gpa.js') : GPA;
  const compact = text => text.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
  const campuses = new Map([
    ['jfkhs', 'KHS'], ['kennedyhs', 'KHS'], ['johnkennedyhs', 'KHS'], ['robertsonhs', 'RHS'],
    ['vistaalternativeschool', 'Vista'], ['circleofindependentlearning', 'COIL'],
  ]);
  for (const [id, [, name]] of Object.entries(db.schools)) {
    campuses.set(compact(id), id);
    campuses.set(compact(name.replace(/High School$/, 'HS')), id);
  }
  function schoolId(label = '') {
    const name = label.replace(/^school\s*:\s*/i, '').split(/\bgrade\b|\s+[-–·|]\s+\d/i)[0];
    const key = compact(name).replace(/highschool$/, 'hs');
    return campuses.get(key) || '';
  }

  // Connect FUSD names and common gradebook shorthand to the names on UC lists.
  const aliases = new Map();
  for (const [title, ...names] of [
    ['AP World History', 'APWH', 'WHAP', 'AP World'],
    ['AP United States History', 'AP US History', 'AP US Hist'],
    ['AP Government and Politics United States', 'AP American Government', 'AP Gov'],
    ['AP Macroeconomics', 'AP Economics'],
    ['AP English Language and Composition', 'AP Lang', 'AP English 11', 'AP English 11 (AP English Language and Composition)'],
    ['AP English Literature and Composition', 'AP Lit', 'AP English 12', 'AP English 12 (AP English Literature and Composition)'],
    ['AP Environmental Science', 'APES'],
    ['AP Computer Science A', 'APCSA'],
    ['AP Computer Science Principles', 'APCSP'],
    ['Accelerated Algebra 2/Trigonometry and PreCalculus', 'Accelerated Algebra 2/Trig/PreCalculus', 'Acc Alg 2 Trig/Pre-Calc'],
    ['Accelerated Geometry/Algebra 2-Trigonometry', 'Accelerated Geometry/Algebra 2/Trig'],
    ['Algebra 1 Common Core', 'Algebra 1'],
    ['Geometry Common Core', 'Geometry'],
    ['Algebra 2 Common Core', 'Algebra 2'],
    ['Chemistry in the Earth Systems', 'Chemistry of the Earth Systems'],
    ['PLTW Principles of Engineering', 'Principles of Engineering', 'Principles of Engineering (PLTW)'],
    ['PLTW Digital Electronics', 'Digital Electronics'],
    ['PLTW Civil Engineering and Architecture', 'Civil Engineering and Architecture (PLTW)'],
    ['CSU Expository Reading and Writing', 'Expository Reading and Writing (ERWC)', 'ERWC'],
    ['2D Animation I', '2-D Animation'],
    ['Chemistry in the Earth Systems Honors', 'Chemistry of the Earth Systems Honors', 'Chemistry of Earth Systems H', 'Honors Chemistry', 'Chemistry Honors'],
    ['Honors PLTW Principles of Engineering', 'Principles of Engineering Honors', 'Prin of Engin H'],
    ['Honors PLTW Digital Electronics', 'Digital Electronics Honors'],
    ['Honors PLTW Biomedical Innovation', 'Honors Medical Interventions/ Honors Biomedical Innovation-PLTW'],
    ['Chem Honors, Chemistry H', 'Chem Honors', 'Chemistry H'],
    ['Physics H, Physics Honors', 'Physics H', 'Physics Honors'],
  ]) for (const name of names) aliases.set(compact(name), compact(title));

  function key(text) {
    const value = compact(text.replace(/^advanced placement\b/i, 'AP'))
      .replace(/^commoncore(.+)$/, '$1commoncore')
      .replace(/^e(9|10|11|12)(h?)$/, 'eng$1$2')
      .replace(/^digitalvideoartsproductions/, 'digitalvideoartsproduction')
      .replace(/^gamedesigninteractivemediaarts/, 'gamedesignandinteractivemedia')
      .replace(/^(musicproduction|sounddesignforfilmandvideogames)[12]$/, '$1')
      .replace(/^pe(9|10|1112)$/, 'physicaleducation$1');
    return aliases.get(value) || value;
  }
  const normalizeYear = year => year.replace(/\s/g, '').replace(/^(\d\d)[-–]/, '20$1-').replace(/[-–](20)?/, '-');
  const supports = year => !year || normalizeYear(year) === db.year;

  // Build once for the selected school. Repeated aliases are safe only if the credit agrees.
  function lookup(school, year, list = supports(year) ? db.uc : null) {
    const index = new Map();
    const review = title => ({ title, level: gpa.level(title), credit: 'Standard', review: true });
    function add(name, entry) {
      const id = key(name);
      const old = index.get(id);
      if (!old) index.set(id, entry);
      else if (old.credit !== entry.credit || old.level !== entry.level ||
               old.review !== entry.review || (/^\d{5}$/.test(id) && old.title !== entry.title)) {
        index.set(id, review(name));
      } else if (name === entry.title || /^\(?APEX\b/i.test(old.title)) index.set(id, entry);
    }
    if (Object.hasOwn(db.schools, school) && list) {
      for (const [sites, , bonus, title, ...names] of list) {
        if (!sites.split(' ').includes(school)) continue;
        const entry = { title, level: gpa.level(title), credit: bonus ? 'Approved' : 'Standard' };
        for (const name of [title, ...names]) add(name, entry);
      }
      for (const [sites, code, title, area] of db.district) {
        if (!sites.split(' ').includes(school)) continue;
        const uc = index.get(key(title));
        // Today's district status cannot override an earlier year's UC approval.
        const entry = area === 'n/a' && list === db.uc
          ? uc ? review(title) : { title, level: gpa.level(title), credit: 'Exclude' }
          : uc || review(title);
        add(title, entry);
        if (code) add(code, entry);
      }
    }
    return ({ name = '', code }) => {
      const suffix = name.match(/\s+((?:20)?2\d\s*[-–]\s*(?:20)?2\d)$/);
      if (suffix && normalizeYear(suffix[1]) !== normalizeYear(year || db.year)) return review(name);
      const label = suffix ? name.slice(0, suffix.index) : name;
      const number = code || label.match(/\b\d{5}\b/)?.[0];
      const byCode = index.get(number);
      const byName = index.get(key(label.replace(/\b\d{5}\b/, '').trim()));
      if (byCode && byName && (byCode.credit !== byName.credit || byCode.level !== byName.level)) return review(name);
      if (byCode || byName) return byCode || byName;
      // A district code alone can identify the level, never a UC bonus at another school.
      const district = number && db.district.filter(row => row[1] === number);
      return review(district?.length === 1 ? district[0][2] : name);
    };
  }
  // Earlier lists contain only honors matches, so use them only for counting past bonuses.
  function honorsLookup(school) {
    const byYear = new Map();
    return (row, start) => {
      if (!byYear.has(start)) byYear.set(start, lookup(school, start + '-' + (start + 1), db.prior[start]));
      return byYear.get(start)(row).credit === 'Approved';
    };
  }
  return { schoolId, lookup, supports, honorsLookup };
})();
if (typeof module !== 'undefined') module.exports = Courses;
