const GradeFiles = (() => {
  function download(book) {
    const data = structuredClone(book);
    delete data.track;
    data.teacher = data.email = '';
    data.name = 'Test course';
    let index = 0;
    data.groups.forEach(g =>
      g.rows.forEach(row => {
        row.name = 'Assignment ' + ++index;
        row.description = row.notes = row.key = row.id = '';
      })
    );
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.download = 'test-gradebook.json';
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function preview(file, root, back) {
    try {
      if (file.size > 2e6) throw new Error();
      const data = JSON.parse(await file.text());
      const numeric = v => v === null || Number.isFinite(v);
      if (!numeric(data.percent) || !data.groups?.length || data.groups.length > 50) throw new Error();
      const groups = data.groups.map(g => {
        if (
          typeof g.name !== 'string' ||
          ![g.weight, g.earned, g.possible, g.percent].every(numeric) ||
          !Array.isArray(g.rows) ||
          g.rows.length > 500
        )
          throw new Error();
        const rows = g.rows.map(r => {
          if (typeof r.name !== 'string' || !numeric(r.score) || !numeric(r.max)) throw new Error();
          return {
            name: r.name,
            score: r.score,
            max: r.max,
            factor: Number.isFinite(r.factor) ? r.factor : 1,
            due: String(r.due || ''),
            done: String(r.done || ''),
            excluded: !!r.excluded,
          };
        });
        return {
          name: g.name,
          earned: g.earned,
          possible: g.possible,
          percent: g.percent,
          weight: g.weight,
          rules: Array.isArray(g.rules) ? g.rules.map(String) : [],
          rows,
        };
      });
      const book = {
        name: 'Test file',
        teacher: 'Local preview',
        period: 'Test',
        term: 'Sample',
        percent: data.percent,
        weighted: !!data.weighted,
        groups,
      };
      GradeView.mount(root, {
        book,
        back,
        demo: true,
        track: { unread: [], changes: [] },
        prefs: { ...GradeTracking.defaults },
        showOriginal: show => {
          if (show) back();
        },
        cleared: back,
        download: () => download(book),
        importFile: f => preview(f, root, back),
      });
    } catch {
      alert('Choose a valid test gradebook exported by Aeries Enhanced.');
    }
  }
  return { download, preview };
})();
