(() => {
  // This page is independent of the portal. All scores and changes are sample data.
  const prefs = { ...GradeTracking.defaults };
  const shadow = document.getElementById('host').attachShadow({ mode: 'open' });
  shadow.append(document.getElementById('layout').content.cloneNode(true));
  const root = shadow.querySelector('div'),
    native = document.getElementById('native');
  const row = (name, score, max, due) => ({
    name,
    score,
    max,
    key: name,
    due: '2026-' + due,
    done: score == null ? '' : '2026-' + due,
  });
  function group(name, weight, rows, rules = []) {
    const data = { name, weight, rows, rules };
    data.rule = rules.length ? GradeMath.parseRule(rules[0]) : null;
    const { earned, possible, percent } = GradeMath.calculate({ groups: [data] }).groups[0];
    return { ...data, earned, possible, percent };
  }
  function course(name, teacher, period, groups, weighted = true) {
    const c = {
      name,
      teacher,
      period: 'P' + period,
      term: 'Fall',
      dates: ['2026-08-11', '2026-12-18'],
      weighted,
      groups,
    };
    c.percent = GradeMath.round(GradeMath.calculate(c).percent);
    c.mark = GradeMath.letter(c.percent);
    c.missing = groups.flatMap(g => g.rows).filter(r => r.status === 'Missing').length;
    c.track = { unread: [], changes: [], last: null };
    return c;
  }
  const english = course('English 1-A', 'Morgan, Riley', 1, [
    group('Classwork & Homework', 25, [
      row('Writing prompt 2', null, 20, '11-09'),
      row('Character study', 8, 8, '10-21'),
      row('Sonnet analysis', 12, 12, '10-16'),
      row('Group project on setting and point of view', 2, 2, '10-14'),
      row('Vocabulary practice', null, 15, '09-24'),
      row('Short story outline', null, 8, '09-17'),
      row('Peer feedback', 8, 8, '09-16'),
      row('Literary terms', 10, 10, '09-11'),
      row('Writing prompt 1', 20, 20, '09-04'),
      row('Reading portfolio', 59, 60, '08-25'),
    ]),
    group('Essays & Assessments', 55, [
      row('Argument essay', 48, 50, '10-31'),
      row('Reading quiz', 49, 50, '10-16'),
      row('Narrative essay', 48, 50, '09-20'),
    ]),
    group('Final exam', 20, [row('Semester final', null, 100, '12-17')]),
  ]);
  english.track = {
    unread: ['Writing prompt 2', 'Character study'],
    changes: [{ id: 'Argument essay', old: [46, 50] }],
    last: GradeMath.round((((25 * 119) / 120 + (55 * 143) / 150) * 100) / 80),
  };
  const courses = [
    english,
    course('AP World History', 'Garcia, Alex', 2, [
      group(
        'Classwork',
        40,
        [
          row('Silk Roads map', 20, 20, '11-12'),
          row('Source analysis', 19, 20, '10-18'),
          row('Reading notes', 7, 10, '09-18'),
        ],
        ['Drop the Lowest 1 Scores in Classwork According To % Score and Replace with Nothing.']
      ),
      group('Tests', 60, [row('Unit 2 assessment', 44, 50, '11-05')]),
    ]),
    course(
      'Algebra 1',
      'Patel, Jordan',
      3,
      [
        group('Problem sets', null, [
          row('Polynomials', 85, 100, '10-30'),
          row('Trigonometry', 92, 100, '11-02'),
        ]),
      ],
      false
    ),
    course('Engineering Design H', 'Kim, Robin', 4, [
      group('Design', 100, [
        row('Mechanical advantage', 97, 100, '10-30'),
        row('Design review', 100, 100, '10-21'),
        row('Prototype', 80, 100, '10-10'),
      ], [1, 2].map(n => `Rule ${n} - Drop the Lowest 1 Scores in Design According To % Score and Replace with Nothing.`)),
    ]),
    course('Chemistry Lab', 'Wong, Casey', 5, [
      group('Labs', 50, [row('Lab report', 48, 50, '11-05')]),
      group('Homework', 10, [
        { ...row('Practice set', 0, 5, '11-04'), status: 'Missing' },
        row('Ions', 45, 45, '10-20'),
      ]),
      group('Tests', 40, [row('Bonding quiz', 45, 50, '10-30')]),
    ]),
  ];
  const colors = courses.map(() => ({}));
  const order = courses.map((_, i) => i);
  const drafts = courses.map(() => ({
    items: [],
    async save(items) { this.items = items; return true; },
  }));
  function show(i, filter = 'all', summary = false) {
    const book = courses[i],
      track = book?.track;
    for (const c of courses) {
      c.count = c.track.unread.length;
      c.last = c.track.last;
    }
    native.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = 'Original view · Sample only';
    native.append(title);
    for (const c of book ? [book] : courses) {
      const p = document.createElement('p');
      p.textContent = c.name + ' · ' + c.term + ' · ' + c.percent + '%';
      native.append(p);
      if (book)
        for (const g of book.groups) {
          const section = document.createElement('div');
          section.textContent =
            g.name + ' — ' + g.rows.map(r => r.name + ' ' + (r.score ?? '—') + '/' + r.max).join(' · ');
          native.append(section);
        }
    }
    GradeView.mount(root, {
      demo: true,
      gpaSchool: 'AHS',
      detectedSchool: 'AHS',
      transcript: async () => ['AABBBA', 'AAABAA', 'BBABAA', 'AAAAAB'].flatMap((marks, i) =>
        [...marks].map(mark => ({
          grade: 9 + Math.floor(i / 2),
          term: ['2024–25', '2025–26'][Math.floor(i / 2)] + ' · ' + (i % 2 ? 'Spring' : 'Fall'),
          mark, attempted: 5,
        }))
      ),
      book,
      drafts: drafts[i],
      track,
      classes: courses,
      order,
      colors: book ? [colors[i]] : colors,
      prefs,
      filter,
      year: '2026–27',
      dashboard: !book && !summary,
      options: courses.map(c => ({ ...c, selected: book === c })),
      showOriginal: on => {
        native.hidden = !on;
      },
      open: show,
      back: () => show(undefined, 'all', !book),
      switchCourse: j => show(j),
    });
  }
  show(location.hash === '#classes' ? undefined : 0);
})();
