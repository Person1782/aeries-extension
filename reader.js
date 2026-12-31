// Only this file knows about the school's page structure. Read text, never page scripts.
const AeriesReader = (() => {
  const clean = value => (value || '').replace(/\s+/g, ' ').trim();
  const text = node => clean(node?.textContent);
  const find = (node, name) => node.querySelector('[id$="_subGBS_' + name + '"]');
  const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();
  function number(value) {
    const s = clean(value).replace('−', '-').replace(/,/g, '').replace(/%$/, '').trim();
    return /^-?(?:\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
  }
  function date(value) {
    const parts = value?.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return parts ? [parts[3], parts[1].padStart(2, '0'), parts[2].padStart(2, '0')].join('-') : '';
  }
  function lines(node) {
    if (!node) return [];
    // A detached summary document has no rendered line breaks.
    const walker = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const values = [];
    while (walker.nextNode()) {
      const value = clean(walker.currentNode.nodeValue);
      if (value) values.push(value);
    }
    return values;
  }
  function summary(doc) {
    const classes = [];
    let section = '';
    for (const card of doc.querySelectorAll('.SubHeaderRow,.CardWithPeriod')) {
      if (card.matches('.SubHeaderRow')) {
        section = text(card);
        continue;
      }
      const name = text(card.querySelector('[class*="TextHeading"]'));
      if (!name) continue;
      const row = card.closest('tr')?.previousElementSibling;
      const cells = row?.cells || [];
      const term = text(card.querySelector('[class*="Term"]')) || text(cells[3]);
      const period = text(card.querySelector('[class*="Period"]')) || text(cells[4]);
      const teacher = [...card.childNodes]
        .filter(n => n.nodeType === 3)
        .map(text)
        .filter(Boolean)
        .join(' ')
        .replace(/^\*\s*/, '');
      const right = card.querySelector('[class*="RightSide"]');
      const info = lines(right).join(' ');
      const mark = info.match(/(?:^|\s)([A-F][+\-−]?|P|NP|CR|NC|I)(?=$|\s|\()/i)?.[1] || '';
      const raw =
        info.match(/([-−]?\d+(?:\.\d+)?)\s*%/) ||
        info.match(/\(\s*([-−]?\d+(?:\.\d+)?)\s*\)/) ||
        info.match(/^([-−]?\d+(?:\.\d+)?)$/);
      const footer = card.querySelector('[class*="footer" i]');
      const missingText = lines(footer).join(' ');
      const missing = missingText.match(/(\d+)\s*missing|missing(?: assignments)?\s*:?\s*(\d+)/i);
      const reason = /hidden|not visible/i.test(info)
        ? 'Hidden in Aeries'
        : /no graded (work|assignments)/i.test(info)
          ? 'No graded work yet'
          : '';
      const code = card.getAttribute('data-course-code') || text(card.querySelector('.CourseCode,.CourseNumber'));
      classes.push({
        name,
        code: code.match(/\b\d{5}\b/)?.[0],
        term,
        period,
        teacher,
        mark: mark.toUpperCase().replace('−', '-'),
        section,
        reason,
        percent: number(raw?.[1]),
        missing: number(missing?.[1] || missing?.[2] || text(footer?.children[1])),
      });
    }
    return classes;
  }

  // Each transcript section repeats its headings. Gr is the school grade, Mark is the letter.
  function transcript(doc) {
    const history = doc.querySelector('[id$="_subHIS_Histories_UpdatePanel"]');
    if (!history) return null;
    const records = [];
    let columns;
    for (const row of history.querySelectorAll('tr')) {
      if (row.id.endsWith('_trHeader')) {
        columns = [...row.cells].map(cell => text(cell).toLowerCase());
        if (!['year', 'tm', 'gr', 'mark', 'atmp', 'rt'].every(key => columns.includes(key))) return null;
        continue;
      }
      // Section controls share the course row ID but span several columns.
      if (!row.id.includes('_ReadRow') || row.cells.length <= 1 || row.querySelector('[id*="_tdReadRow"]')) continue;
      if (!columns || row.cells.length !== columns.length) return null;
      const field = key => text(row.cells[columns.indexOf(key)]);
      const tm = field('tm');
      records.push({
        grade: number(field('gr')),
        term: [field('year'), /^\d+$/.test(tm) ? 'Term ' + tm : tm].filter(Boolean).join(' · '),
        code: field('crs id'),
        name: field('course title') || field('crs title') || field('course name') || field('course'),
        mark: field('mark'),
        attempted: number(field('atmp')),
        repeat: field('rt'),
      });
    }
    return columns ? records : null;
  }

  function course(label) {
    // Split at spaced separators only. The hyphen in "English 1-A" belongs to the course.
    const dates = (label.match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || []).map(date);
    const prefix = clean(label.split(/\d{1,2}\/\d{1,2}\/\d{4}/)[0]).replace(/^<<\s*/, '');
    const chunks = prefix.split(/\s*[-–—]\s+/);
    const period = chunks.length > 1 ? chunks.shift().replace(/^(?:<<|>>)\s*/, '') : '';
    const tail = chunks.length > 1 ? chunks.pop() : '';
    const term = clean(tail.replace(/>>|<</g, ''));
    return { name: chunks.join(' - '), period, term, dates };
  }
  function matchOption(select, requested) {
    const period = s => clean(s).replace(/^(?:period\s*|p)(?=\d)/i, '');
    const matches = [...select.options].filter(option => {
      const c = course(option.text);
      return (
        same(c.name, requested.name) &&
        (!requested.term || same(c.term, requested.term)) &&
        (!requested.period || same(period(c.period), period(requested.period)))
      );
    });
    return matches.length === 1 ? matches[0] : null;
  }
  function assignment(card) {
    const title = text(card.querySelector('[class*="TextHeading"]'));
    const heading = title.match(/^#?(\d+)\s*[-–]\s*(.+)$/);
    const category = text(card.querySelector('[class*="TextSubSectionCategory"]'));
    const right = card.querySelector('[class*="RightSide"]');
    // Aeries shows weighted points first, then raw points. A blank can still say "Complete 0 / 20".
    const raw = lines(right).join(' ');
    const [shown, points = shown] = raw.matchAll(/([-−]?[\d,.]+)?\s*(?:\/|Max|Possible)\s*([\d,.]+)/gi);
    const max = number(points?.[2]);
    const weightedMax = number(shown?.[2]);
    const factor = weightedMax !== null && max > 0 ? weightedMax / max : 1;
    const excused = /\b(?:NA|TX|EX|Excused|N\/A)\b/i.test(raw);
    let score = excused || !shown?.[1] ? null : number(points[1]);
    const missing =
      (/\bmissing\b/i.test(raw) || (score === null && right?.querySelector('[style*="#ff0000" i]'))) &&
      !excused;
    if (missing && score === null && max !== null) score = 0;
    const info = lines(card).join(' ');
    const readDate = key =>
      date(info.match(new RegExp(key + '(?: date| on)?\\s*:?\\s*(\\d+/\\d+/\\d{4})', 'i'))?.[1]);
    const description = text(card.querySelector('[title="Long Description"]')?.parentElement);
    const notes = lines(card.querySelector('[style*="max-height: 50px"],[class*="Comment"]')).join(' ');
    return {
      id: heading?.[1] || card.dataset.assignmentId || '',
      name: heading?.[2] || title,
      category,
      score,
      max,
      factor,
      excluded: excused,
      status: excused ? 'Excused' : missing ? 'Missing' : score === null ? 'No score' : '',
      due: readDate('Due'),
      done: readDate('Completed'),
      assigned: readDate('Assigned'),
      description,
      notes,
    };
  }

  function detail(doc) {
    const select = find(doc, 'dlGN');
    const view = find(doc, 'assignmentsView');
    if (!select?.selectedOptions.length || !view) return null;
    const info = course(select.selectedOptions[0].text);
    const rows = [...view.querySelectorAll('tr')];
    const header = rows.find(r => same(text(r.cells[0]), 'Category') && r.cells.length >= 4);
    if (!header) return null;
    const titles = [...header.cells].map(text);
    const points = titles.findIndex(t => /^Points\b/i.test(t));
    if (![1, 2].includes(points) || !/^Max/i.test(titles[points + 1]) || !/^Perc/i.test(titles[points + 2])) {
      throw new Error('This grading method is not supported. Use the original gradebook.');
    }
    const weighted = points === 2;
    const groups = [];
    let overall = null,
      problem = '';
    const tableRows = [...header.closest('table').rows];
    for (const tr of tableRows.slice(tableRows.indexOf(header) + 1)) {
      const values = [...tr.cells].map(text);
      if (tr === header || !values[0] || values.length < points + 3) continue;
      const [name] = values;
      const percent = number(values[points + 2]);
      if (/^total$/i.test(name)) {
        const mark = values[points + 3] || '';
        overall = { percent, mark: /^(?:n\/?a|[-—])$/i.test(mark) ? '' : mark };
        break;
      }
      groups.push({
        name,
        weight: weighted ? number(values[1]) : null,
        earned: number(values[points]),
        possible: number(values[points + 1]),
        percent,
        rows: [],
        rules: [],
      });
    }
    if (!overall || !groups.length) return null;
    for (const card of doc.querySelectorAll('#AeriesFullPageContent .Card:not(.CardWithPeriod)')) {
      if (!card.querySelector('[class*="TextSubSectionCategory"]')) continue;
      const item = assignment(card);
      const group = groups.find(g => same(g.name, item.category));
      if (group && item.name) group.rows.push(item);
      else problem = 'Some assignments could not be matched to their category.';
    }
    if (!groups.some(g => g.rows.length) && groups.some(g => g.possible)) return null;
    const rules = lines(find(doc, 'gbkRules'))
      .join(' ')
      .split(/(?=Rule\s+\d+\s*[-–—])/i)
      .filter(r => /drop|replace|rule\s+\d/i.test(r));
    for (const rule of rules) {
      const category = rule.match(/\bin (.*?) According To/i)?.[1];
      const group = groups.find(g => same(g.name, category));
      if (group) group.rules.push(clean(rule));
      else problem = 'Some grading rules could not be matched to a category.';
    }
    if (!info.name) return null;
    return {
      ...info,
      code: select.selectedOptions[0].dataset.courseCode || text(find(doc, 'lblCourseNumber')),
      ...overall,
      weighted,
      groups,
      problem,
      teacher: text(find(doc, 'lblTeacherName')),
      email: text(find(doc, 'EMailTeacher')),
    };
  }
  function studentInfo(doc) {
    const student = doc.querySelector('.StudentName');
    const label = doc.querySelector('.SchoolName,.schoolName,.StudentSchool,.StudentSchoolName,[id$="_lblSchoolName"],[id$="_lblSchool"]');
    let school, grade;
    // Aeries can split the school and grade across several elements in the student header.
    for (const node of [student?.nextSibling, student?.nextElementSibling, label, student?.parentElement?.nextElementSibling,
      student?.nextElementSibling?.nextElementSibling, label?.nextElementSibling]) {
      if (!node || node.textContent.length > 160) continue;
      school ||= Courses.schoolId(text(node)) || lines(node).map(Courses.schoolId).find(Boolean);
      const match = text(node).match(/\bgrade\s*:?\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+grade\b/i);
      if (match) grade ??= Number(match[1] || match[2]);
      if (school && grade) break;
    }
    return { school, grade };
  }
  function schoolYear(doc) {
    const el = doc.querySelector('[id$="_lblSchoolYear"], .SchoolYear, .schoolYear');
    return text(el).match(/\b20\d\d\s*[-–]\s*(?:20)?\d\d\b/)?.[0] || '';
  }
  return { summary, transcript, detail, course, matchOption, find, studentInfo, schoolYear };
})();
