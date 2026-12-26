const GradeView = (() => {
  const { round, percent, calculate } = GradeMath;
  const e = v =>
    String(v ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  const num = v => (Number.isFinite(v) ? String(round(v)) : '—');
  const pct = v => (Number.isFinite(v) ? num(v) + '%' : '—');
  const date = v =>
    v ? new Date(v + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
  const periodName = value => (value || '').replace(/^P?(?=\d)/i, 'Period ');
  const points = r => `${num(r.score)}/${num(r.max)}`;
  const badge = mark =>
    mark ? `<b class="mark ${/^A/.test(mark) ? 'a' : /^B/.test(mark) ? 'b' : 'other'}">${e(mark)}</b>` : '';
  const paths = {
    back: 'm15 5-7 7 7 7',
    right: 'm9 5 7 7-7 7',
    down: 'm5 8.5 7 7 7-7',
    chart: 'M3 3v18h18M6 15l4-5 4 3 6-8',
    search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6',
    close: 'M5 5l14 14M19 5 5 19',
    undo: 'M4 10h10a6 6 0 0 1 0 12M10 4l-6 6 6 6',
    more: 'M5 12h.1M12 12h.1M19 12h.1',
  };
  function icon(name) {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'more' ? 4 : 1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  }
  const button = (action, body, cls = '', label = '', title = label) =>
    `<button type="button" class="${cls}" data-action="${e(action)}" ${label ? `aria-label="${e(label)}" title="${e(title)}"` : ''}>${body}</button>`;
  const delta = v =>
    `<span class="${v < 0 ? 'loss' : v > 0 ? 'gain' : 'muted'}">${round(v) > 0 ? '+' : ''}${num(v)} pts</span>`;
  const validNumber = v => /^(?:\d+\.?\d*|\.\d+)$/.test(v) && Number(v) <= 100000;
  const option = (key, name, active) =>
    `<option value="${e(key)}" ${active ? 'selected' : ''}>${e(name)}</option>`;
  function courseOption(c, i) {
    const term = [c.term, c.dates[0]?.slice(0, 4)].filter(Boolean).join(' ');
    const period = c.period.replace(/^(\d+)$/, 'P$1');
    return option(i, [c.name, term, period].filter(Boolean).join(' · '), c.selected);
  }
  function mount(root, env) {
    const { prefs, book, track } = env;
    const issue = book ? GradeMath.prepare(book) : '';
    const original = book && calculate(book);
    // Keep the sticky header mounted so its scroll state survives each keystroke.
    root.innerHTML = '<header></header><div></div>';
    const [header, content] = root.children;
    let draft,
      search = '',
      filter = env.filter || 'all';
    const terms = [...new Set((env.classes || []).map(c => c.term))];
    const available = (env.classes || []).filter(c => /current/i.test(c.section || ''));
    const currentTerms = [...new Set(available.map(c => c.term))];
    let term =
      terms.length === 1 ? terms[0] : env.dashboard && currentTerms.length === 1 ? currentTerms[0] : '*';
    let sort = 'due',
      direction = -1,
      expanded = '',
      modal = '',
      message = '';
    const folded = new Set(),
      rules = new Set(),
      fields = new Map();
    const current = () => draft || book;
    const isNew = r => track.unread.includes(r.key);
    const missing = r => r.status === 'Missing' || (prefs.zeros && !r.excluded && r.score === 0);
    const changed = (r, base) =>
      !base || r.score !== base.score || r.max !== base.max || !!r.excluded !== !!base.excluded;
    const invalidNumber = v => v != null && v !== '' && !validNumber(v);
    function numberField(id, value, label, required = false) {
      const raw = fields.get(id) ?? value;
      const invalid = required || invalidNumber(raw);
      return `<input type="text" inputmode="decimal" class="number" id="${id}" aria-label="${e(label)}" aria-invalid="${invalid}" value="${e(raw)}" placeholder="—" autocomplete="off">`;
    }
    function markRead(key) {
      track.unread = track.unread.filter(id => id !== key);
      track.markRead?.(key).catch(() => {
        message = 'Could not save on this browser.';
        render();
      });
    }
    function validation() {
      if (issue || !draft) return issue;
      for (const value of fields.values()) {
        if (invalidNumber(value)) return 'Enter a nonnegative number up to 100,000.';
      }
      if (draft.groups.some(g => g.rows.some(r => r.score !== null && r.max === null)))
        return 'Enter possible points for the highlighted score.';
      if (draft.weighted) {
        const sum = b => round(b.groups.reduce((n, g) => n + g.weight, 0));
        if (sum(draft) !== 100 && sum(draft) !== sum(book))
          return `Weights total ${sum(draft)}%. Adjust them to 100% to see a projection.`;
      }
      return '';
    }

    function termPicker() {
      const options = [...terms, '*']
        .map(t => option(t, t === '*' ? 'All terms' : t || 'Term not shown', term === t))
        .join('');
      return `<select id="term" aria-label="Term">${options}</select><span class="muted">${e(env.year)}</span>`;
    }
    function top(calc, warning) {
      let left = '<h2>Gradebook</h2>';
      if (book) left = button('back', icon('back') + 'All classes', 'link');
      if (env.dashboard) left = prefs.original ? '' : termPicker();
      const context = book && !prefs.original ? `<div class="context">
        <div class="pinned-class">${e(book.name)}<small>${e([book.term, periodName(book.period)].filter(Boolean).join(' · '))}</small></div>
        <div>${draft ? '<small>Actual</small>' : ''}${badge(book.mark)}${pct(book.percent)}</div>
        ${draft ? `<div class="projection blue"><small>Projected</small>${warning ? '—' : pct(calc.percent)}</div>` : ''}
      </div>` : '';
      return `${left}${context}<div class="actions">${env.demo ? '<span class="demo">Sample data</span>' : ''}
        ${button('settings', icon('more'), '', 'Settings')}
        <span class="switch">${button('original', 'Original', prefs.original ? 'on' : '')}${button('enhanced', 'Enhanced', prefs.original ? '' : 'on')}</span>
        </div>`;
    }
    function summary() {
      const allBlank = env.classes
        .filter(c => term === '*' || term === c.term)
        .every(c => c.percent == null && !c.mark && !c.reason);
      const courses = env.classes
        .map((c, i) => {
          if (term !== '*' && term !== c.term) return '';
          const details = [periodName(c.period), c.teacher, term === '*' ? c.term : ''].filter(Boolean);
          const change = Number.isFinite(c.last) && c.percent != null && c.last !== c.percent;
          const grade =
            c.percent != null
              ? pct(c.percent)
              : c.mark || allBlank
                ? ''
                : '<small>' + e(c.reason || 'Grade not shown') + '</small>';
          return `<div class="course">
          <div class="course-name">${button('course:' + i, e(c.name), 'stretch')}<small class="details">${details.map(t => `<span>${e(t)}</span>`).join('')}</small></div>
          <div class="counts">${c.count ? button('unread:' + i, c.count + ' new', 'new-btn') : ''}
          ${button('missing:' + i, c.missing != null ? c.missing + ' missing' : '— missing', 'missing-btn', c.missing == null ? 'Missing count unavailable' : 'View missing work')}</div>
          <div class="score">${grade}${change ? `<small><span class="previous">From ${pct(c.last)} </span>${delta(c.percent - c.last)}</small>` : ''}</div>
          ${badge(c.mark) || '<span class="mark"></span>'}</div>`;
        })
        .join('');
      return `<main class="${env.dashboard ? 'summary' : ''}">${env.dashboard ? '' : `<div class="toolbar">${termPicker()}</div>`}
        ${allBlank ? `<div class="notice">Aeries didn’t show grades for this selection. Try another term or open a class. ${button('retry', 'Retry', 'link')} ${button('original', 'View original', 'link')}</div>` : ''}
        <section class="glass">${courses}</section>
        ${env.dashboard ? button('back', 'View all grades', 'link') : ''}</main>`;
    }
    function overview(calc, warning) {
      const b = book;
      const dates =
        b.dates?.length === 2
          ? `${date(b.dates[0])}${b.dates[0].slice(0, 4) !== b.dates[1].slice(0, 4) ? ', ' + b.dates[0].slice(0, 4) : ''} – ${date(b.dates[1])}, ${b.dates[1].slice(0, 4)}`
          : '';
      const picker =
        env.options?.length > 1
          ? `<select id="course" aria-label="Switch class">${env.options.map(courseOption).join('')}</select>${icon('down')}`
          : '';
      const change = Number.isFinite(track.last) && b.percent != null && b.percent !== track.last;
      const changeInfo = change
        ? button('changes', delta(b.percent - track.last) + ' since last visit', 'muted')
        : track.changes.length ? button('changes', 'Score updates', 'link') : '';
      const difference = !warning && calc.percent != null ? round(calc.percent - original.percent) : 0;
      return `<div class="overview"><div class="who"><h1>${e(b.name)}${picker}</h1>
        <div class="details">${/^[\w.+-]+@[\w.-]+$/.test(b.email || '') ? `<a href="mailto:${e(b.email)}" title="${e(b.email)}">${e(b.teacher || b.email)}</a>` : e(b.teacher)}<span>${e(periodName(b.period))}</span><span>${b.weighted ? 'Weighted' : 'Total points'}</span></div>
        <div class="dates"><b>${e(b.term || 'Term not shown')}</b> ${e(dates)}</div></div>
        <div class="numbers"><div><small>${draft ? 'Actual' : 'Overall grade'}</small>
          <div class="big">${badge(b.mark)}${pct(b.percent)}</div></div>
          ${draft ? `<div class="projection"><small>Projected</small><div class="big blue" role="status">${warning ? '—' : pct(calc.percent)}</div></div>` : ''}
          <div class="metrics">${draft ? (difference ? `<span>${delta(difference)} overall</span>` : '') : changeInfo}
          ${button('history', icon('chart') + 'History', 'link', 'Grade history')}</div>
        </div></div>`;
    }
    function controls(warning) {
      const count = track.unread.length;
      return `<div class="toolbar assignments"><h2>Assignments</h2>
        ${count ? button('new', count + ' new', 'new-btn ' + (filter === 'new' ? 'active' : '')) : ''}<i></i>
        <label class="search">${icon('search')}<input id="search" aria-label="Search assignments" placeholder="Search assignments" value="${e(search)}"></label>
        <select id="filter" aria-label="Filter assignments">${[
          ['all', 'All work'],
          ['new', 'New'],
          ['missing', 'Missing'],
        ]
          .map(([k, v]) => option(k, v, filter === k))
          .join('')}</select>
        ${button('edit', draft ? 'Done' : 'What if', 'primary')}</div>
        ${draft ? `<div class="editbar">${warning && !issue ? `<div class="notice" role="alert">${e(warning)}</div>` : '<span>What-if scores stay in this tab.</span>'}<i></i>${button('category', '+ Category', 'link')}${button('reset', 'Reset all', 'muted')}</div>` : ''}`;
    }

    function assignment(r, gi, ri, calc, warning) {
      const key = gi + ':' + ri,
        g = current().groups[gi],
        base = book.groups[gi]?.rows[ri];
      const edited = draft && changed(r, base);
      const impact =
        warning || (!edited && r.score === null)
          ? null
          : GradeMath.impact(current(), gi, ri, edited ? base : null, calc.percent);
      const affected = calc.groups[gi].affected.includes(r);
      const status =
        !warning && affected
          ? g.rule.replace === 'nothing'
            ? 'Dropped'
            : 'Replaced'
          : !edited && missing(r)
            ? r.status === 'Missing'
              ? 'Missing'
              : 'Zero flagged'
            : !edited && r.excluded
              ? 'Excused'
              : '';
      const title = r.added
        ? `<input class="name" id="rowname:${key}" value="${e(r.name)}" placeholder="Assignment name" aria-label="Assignment name">`
        : button('expand:' + key, e(r.name), 'rowname');
      const needsMax = r.score !== null && r.max === null;
      const invalid = invalidNumber(fields.get('score:' + key)) || invalidNumber(fields.get('max:' + key));
      const error = invalid ? 'Use 0 to 100,000' : needsMax ? 'Enter possible points' : '';
      const score = draft
        ? `<div class="score-box"><span>${numberField('score:' + key, r.score, r.name + ' earned')} / ${numberField('max:' + key, r.max, r.name + ' possible', needsMax)}</span>
          ${!edited && !error ? '' : base
            ? button('undo:' + key, icon('undo'), 'link', 'Undo edit', base.score === null ? 'Undo edit · Previously ungraded' : 'Undo edit · Restore ' + points(base))
            : button('remove:' + key, icon('close'), 'link', 'Remove assignment')}</div>${error ? `<small class="loss">${error}</small>` : ''}`
        : points(r);
      const extra = [
        r.assigned ? 'Assigned ' + date(r.assigned) : '',
        r.due ? 'Due ' + date(r.due) : '',
        r.done ? 'Completed ' + date(r.done) : '',
        r.status,
        r.description,
        r.notes,
      ].filter(Boolean);
      return `<div class="line ${edited ? 'edited' : ''}">
        <div class="titlecell">${isNew(r) ? '<span class="dot" title="New assignment" tabindex="0" role="img" aria-label="New assignment"></span>' : ''}
        ${title}${status ? `<small class="flag">${status}</small>` : ''}${edited ? '<small class="sim">Simulated</small>' : ''}</div>
        <span class="due">${date(r.due)}</span><span class="done">${date(r.done)}</span>
        <div class="points">${score}${r.factor && r.factor !== 1 ? `<small>×${num(r.factor)}</small>` : ''}</div>
        <b class="percent">${r.score === null ? '—' : r.max === 0 ? 'Extra' : pct(percent(r.score, r.max))}</b>
        <div class="impact">${impact === null ? '—' : delta(impact)}</div></div>
        ${expanded === key ? `<div class="row-details">${e(extra.join(' · ') || 'No additional notes.')} ${impact !== null ? `<b>Grade impact ${delta(impact)}</b>` : ''}</div>` : ''}`;
    }

    function category(g, gi, calc, warning) {
      const result = calc.groups[gi],
        isOpen = !folded.has(gi);
      const list = g.rows
        .map((row, i) => ({ row, i }))
        .filter(
          ({ row: r }) =>
            r.added ||
            (r.name.toLowerCase().includes(search.toLowerCase()) &&
              (filter === 'all' || (filter === 'missing' ? missing(r) : isNew(r))))
        );
      if (!list.length && (search || filter !== 'all')) return '';
      function value(row) {
        if (sort === 'percent') return row.score === null ? null : percent(row.score, row.max);
        return row[sort];
      }
      list.sort((a, b) => {
        if (a.row.added || b.row.added) return Number(!!a.row.added) - Number(!!b.row.added);
        const x = value(a.row),
          y = value(b.row);
        if (x == null || x === '') return y == null || y === '' ? 0 : 1;
        if (y == null || y === '') return -1;
        return direction * (typeof x === 'string' ? x.localeCompare(y) : x - y);
      });
      const ruleCount = g.rules?.length;
      const columns = [
        ['name', 'Assignment'],
        ['due', 'Due'],
        ['done', 'Completed'],
        ['score', 'Score'],
        ['percent', 'Percent'],
      ];
      const show = draft && !warning ? result : g;
      return `<section class="glass category">
        <div class="category-heading"><div class="category-label">
        ${button('collapse:' + gi, icon(isOpen ? 'down' : 'right') + (g.added ? '' : e(g.name)), 'category-title', isOpen ? 'Collapse ' + g.name : 'Expand ' + g.name)}
        ${g.added ? `<input class="name" id="groupname:${gi}" placeholder="Category name" value="${e(g.name)}" aria-label="Category name">${button('delgroup:' + gi, icon('close'), 'link', 'Remove category')}` : ''}
        ${book.weighted ? `<span class="weight">${draft ? numberField('weight:' + gi, g.weight, g.name + ' weight') : num(g.weight)}% weight</span>` : ''}
        ${draft && !g.added && g.weight !== book.groups[gi].weight ? button('reweight:' + gi, icon('undo'), 'link', 'Reset weight') : ''}
        ${ruleCount ? button('rules:' + gi, ruleCount + (ruleCount === 1 ? ' rule' : ' rules') + icon('down'), 'link') : ''}
        </div><span class="subtotal">${num(show.earned)}/${num(show.possible)}</span>
        <strong>${pct(show.percent)}</strong></div>
        ${g.rule?.inferred ? `<div class="info">Aeries lists the same rule twice. Estimates use ${g.rule.count} dropped score${g.rule.count === 1 ? '' : 's'} to match both point totals.</div>` : ''}
        ${rules.has(gi) ? `<div class="info">${g.rules.map(e).join('<br>')}</div>` : ''}
        ${
          !isOpen
            ? ''
            : `
        ${g.offset ? `<div class="info">Points outside visible rows ${draft ? numberField('offsetEarned:' + gi, g.offset.earned, 'Other earned') + ' / ' + numberField('offsetMax:' + gi, g.offset.possible, 'Other possible') + button('restore:' + gi, 'Reset', 'link') : num(g.offset.earned) + '/' + num(g.offset.possible)}. Estimates include this difference.</div>` : ''}
        <div class="line headings">${columns.map(([k, v]) => button('sort:' + k, v + (sort === k ? (direction === 1 ? ' ↑' : ' ↓') : ''), k)).join('')}<span class="impact" title="Change in course percentage points">Impact</span></div>
        ${list.map(({ row, i }) => assignment(row, gi, i, calc, warning)).join('') || '<p class="info">No assignments yet.</p>'}
        ${draft ? button('add:' + gi, '+ Assignment', 'add link') : ''}`
        }
        </section>`;
    }

    function history() {
      if (issue) return e(issue);
      const pts = GradeMath.history(book).filter(p => Number.isFinite(Date.parse(p.date)) && Number.isFinite(p.value));
      if (!pts.length) return 'No dated scores yet.';
      const values = pts.map(p => p.value);
      const low = Math.min(...values), high = Math.max(...values);
      const step = [1, 2, 5, 10, 20, 25].find(n => high - low <= 4 * n) || Math.ceil((high - low) / 4);
      const min = low === high && low >= 1 ? Math.floor(low) - 1 : Math.floor(low / step) * step;
      const max = Math.max(min + 2 * step, Math.ceil(high / step) * step);
      const start = Date.parse(pts[0].date);
      const days = (Date.parse(pts.at(-1).date) - start) / 86400000;
      const x = day => days ? 52 + 378 * day / days : 241;
      const y = value => 166 - 150 * (value - min) / (max - min);
      const xy = pts.map(p => [x((Date.parse(p.date) - start) / 86400000), y(p.value)]);
      const ticks = Math.min(days, 3);
      let axes = '';
      for (let i = 0; i <= (max - min) / step; i++) {
        const value = min + i * step;
        axes += `<line x1="52" x2="430" y1="${y(value)}" y2="${y(value)}"/>
          <text x="44" y="${y(value) + 4}" text-anchor="end">${value}%</text>`;
      }
      for (let i = 0; i <= ticks; i++) {
        const day = Math.round(days * i / (ticks || 1));
        const label = date(new Date(start + day * 86400000).toISOString().slice(0, 10));
        axes += `<line x1="${x(day)}" x2="${x(day)}" y1="166" y2="172"/>
          <text x="${x(day)}" y="190" text-anchor="middle">${label}</text>`;
      }
      return `<p class="muted">Estimated from visible scores by due date.</p>
        <svg class="chart" viewBox="0 0 460 204" aria-label="Estimated grade percentage by due date">
          ${axes}<path d="M52 16V166H430" stroke="var(--muted)" fill="none"/>
          <polyline points="${xy.map(p => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
          ${xy.map(([cx, cy], i) => `<circle cx="${cx}" cy="${cy}" r="3.5" tabindex="0" data-point="${i}" fill="currentColor"><title>${date(pts[i].date)} · ${pct(pts[i].value)}</title></circle>`).join('')}</svg>
        <div class="history-list">${pts
          .map((p, i) => {
            const names = book.groups
              .flatMap(g => g.rows)
              .filter(r => r.due === p.date && r.score !== null && !r.excluded)
              .map(r => e(r.name));
            return `<div id="point${i}">${date(p.date)} · <b>${pct(p.value)}</b><small>${names.join(' · ')}</small></div>`;
          })
          .reverse()
          .join('')}</div>`;
    }
    function panel() {
      let title, body;
      if (modal === 'changes') {
        title = 'Since your last visit';
        body =
          `<h3>${pct(track.last)} → ${pct(book.percent)}</h3>` +
          track.changes
            .map(({ id, old }) => {
              const row = book.groups.flatMap(g => g.rows).find(r => r.key === id);
              return row
                ? `<p>${e(row.name)} · ${old[0] === null ? 'Graded' : num(old[0]) + '/' + num(old[1]) + ' →'} ${points(row)}</p>`
                : '';
            })
            .join('') +
          '<small>Only changes visible in this class are listed.</small>';
      } else if (modal === 'history') {
        title = 'Grade history';
        body = history();
      } else {
        title = 'Settings';
        const checkbox = (id, label) =>
          `<label class="check"><input type="checkbox" id="${id}" ${prefs[id] ? 'checked' : ''}>${label}</label>`;
        body = `<label>Appearance <select id="theme">${['light', 'dark', 'system'].map(t => option(t, t, prefs.theme === t)).join('')}</select></label>
          ${checkbox('zeros', 'Include zeros in the missing filter')}
          ${checkbox('remember', 'Remember grades and new work on this browser')}
          <small>Updates when you open a class. No cross-device sync. Clearing local data also turns off tracking.</small>
          ${env.demo ? '' : `<p>${button('clear', 'Clear local grade data', 'link')}</p>`}
          <details class="advanced" ${prefs.developer ? 'open' : ''}><summary>Advanced settings</summary>
          ${checkbox('developer', 'Developer tools')}
          ${prefs.developer ? `<div class="toolbar">${book ? button('download', 'Export test data', 'subtle') : ''}${button('import', 'Preview test file', 'subtle')}<input hidden type="file" id="load" accept=".json"></div><small>Test files include scores, dates, categories and rule text. Review before sharing.</small>` : ''}
          </details><small>Aeries Enhanced 0.1.6</small>`;
      }
      return `<dialog><div class="toolbar"><h2>${title}</h2><i></i>${button('close', icon('close'), 'link', 'Close')}</div>${body}</dialog>`;
    }

    function render() {
      const previous = root.querySelector('.big.blue')?.textContent;
      const warning = book && validation();
      let body = '';
      const calc = draft ? calculate(draft) : original;
      if (!prefs.original) {
        if (book) {
          const groups = current()
            .groups.map((g, i) => category(g, i, calc, warning))
            .join('');
          body = `<main class="${draft ? 'editing' : ''}">${overview(calc, warning)}${controls(warning)}
            ${issue ? `<div class="notice">${e(issue)} Predictions paused. ${button('original', 'View original', 'link')}</div>` : ''}
            ${groups || `<div class="glass info">No matching assignments. ${button('clearfilters', 'Show all', 'link')}</div>`}</main>`;
        } else body = summary();
      }
      const dark =
        prefs.theme === 'dark' ||
        (prefs.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      root.className = dark ? 'ae dark' : 'ae';
      header.innerHTML = top(calc, warning);
      content.innerHTML =
        (message ? `<div class="notice">${e(message)} ${button('dismiss', 'Dismiss', 'link')}</div>` : '') +
        body +
        (modal ? panel() : '');
      const projected = root.querySelector('.big.blue');
      if (previous && projected && previous !== projected.textContent && matchMedia('(prefers-reduced-motion: no-preference)').matches)
        projected.animate([{ backgroundColor: 'var(--tint)' }, { backgroundColor: 'transparent' }], 300);
      for (const choice of root.querySelectorAll('.switch button')) {
        choice.setAttribute('aria-pressed', String(choice.classList.contains('on')));
      }
      const dialog = root.querySelector('dialog');
      if (dialog) {
        if (modal === 'history') {
          dialog.addEventListener('focusin', highlightPoint);
          dialog.onmouseover = highlightPoint;
        }
        dialog.showModal();
        dialog.oncancel = () => {
          modal = '';
        };
      }
      env.showOriginal(prefs.original);
    }

    const get = id => root.querySelector('#' + CSS.escape(id));
    const toggle = (set, k) => (set.has(k) ? set.delete(k) : set.add(k));
    function clearFields() {
      fields.clear();
      expanded = '';
    }
    function reset() {
      draft = null;
      clearFields();
      folded.clear();
    }
    function clearFilter() {
      search = '';
      filter = 'all';
    }
    function saveSettings() {
      if (!env.demo)
        GradeTracking.savePrefs(prefs)?.catch(() => {
          message = 'Unable to save preferences.';
        });
    }
    function action(key) {
      const [name, a, b] = key.split(':'),
        gi = +a,
        ri = +b;
      const group = current()?.groups[gi];
      let focus;
      message = '';
      switch (name) {
        case 'dismiss':
          break;
        case 'retry':
          return env.retry?.();
        case 'back':
          return env.back();
        case 'course':
        case 'unread':
        case 'missing':
          return env.open(gi, name === 'unread' ? 'new' : name === 'missing' ? 'missing' : 'all');
        case 'original':
        case 'enhanced':
          prefs.original = name === 'original';
          saveSettings();
          break;
        case 'history':
        case 'settings':
        case 'changes':
          modal = name;
          break;
        case 'close':
          modal = '';
          break;
        case 'clear':
          if (
            !env.demo &&
            confirm('Clear saved grades and read status for this extension on this browser?')
          ) {
            prefs.remember = false;
            GradeTracking.savePrefs(prefs)
              .then(GradeTracking.clear)
              .then(env.retry)
              .catch(() => {
                modal = '';
                message = 'Failed to clear local data. Please try again.';
                render();
              });
          }
          return;
        case 'download':
          return env.download();
        case 'import':
          return get('load').click();
        case 'new':
          filter = filter === 'new' ? 'all' : 'new';
          folded.clear();
          break;
        case 'clearfilters':
          clearFilter();
          break;
        case 'edit':
          if (draft) reset();
          else draft = structuredClone(book);
          break;
        case 'reset':
          reset();
          draft = structuredClone(book);
          break;
        case 'category':
          clearFilter();
          focus = 'groupname:' + draft.groups.length;
          draft.groups.push({ name: '', weight: 0, earned: 0, possible: 0, rows: [], added: true });
          break;
        case 'delgroup':
          if (group.added) {
            draft.groups.splice(gi, 1);
            clearFields();
            folded.clear();
          }
          break;
        case 'add':
          focus = 'rowname:' + gi + ':' + group.rows.length;
          group.rows.push({ name: '', score: null, max: null, added: true });
          break;
        case 'undo':
          group.rows[ri] = structuredClone(book.groups[gi].rows[ri]);
          fields.delete('score:' + gi + ':' + ri);
          fields.delete('max:' + gi + ':' + ri);
          break;
        case 'remove':
          if (group.rows[ri].added) {
            group.rows.splice(ri, 1);
            clearFields();
          }
          break;
        case 'reweight':
          group.weight = book.groups[gi].weight;
          fields.delete('weight:' + gi);
          break;
        case 'restore':
          group.offset = structuredClone(book.groups[gi].offset);
          fields.delete('offsetEarned:' + gi);
          fields.delete('offsetMax:' + gi);
          break;
        case 'rules':
          toggle(rules, gi);
          break;
        case 'collapse':
          toggle(folded, gi);
          break;
        case 'sort':
          direction = sort === a ? -direction : a === 'name' ? 1 : -1;
          sort = a;
          break;
        case 'expand': {
          const r = group.rows[ri];
          expanded = expanded === a + ':' + b ? '' : a + ':' + b;
          if (isNew(r)) {
            markRead(r.key);
            if (filter === 'new') filter = 'all';
          }
          break;
        }
      }
      render();
      if (focus) get(focus)?.focus();
    }

    function highlightPoint(ev) {
      const id = ev.target.dataset.point;
      if (id == null) return;
      root.querySelector('.history-list .highlight')?.classList.remove('highlight');
      const item = get('point' + id);
      item.classList.add('highlight');
      item.scrollIntoView({ block: 'nearest', container: 'nearest' });
    }
    root.onclick = ev => {
      const btn = ev.target.closest('button[data-action]');
      if (btn) action(btn.dataset.action);
    };
    root.onchange = ev => {
      const t = ev.target;
      switch (t.id) {
        case 'load':
          if (t.files[0]) env.importFile(t.files[0]);
          return;
        case 'course':
          return env.switchCourse(+t.value);
        case 'term':
          term = t.value;
          break;
        case 'filter':
          filter = t.value;
          folded.clear();
          break;
        case 'theme':
        case 'zeros':
        case 'remember':
        case 'developer':
          prefs[t.id] = t.type === 'checkbox' ? t.checked : t.value;
          if (t.id === 'remember' && !env.demo) {
            GradeTracking.savePrefs(prefs)
              .then(env.retry)
              .catch(() => {
                modal = '';
                message = 'Unable to save preferences.';
                render();
              });
            return;
          }
          saveSettings();
          break;
        default:
          return;
      }
      render();
    };
    root.oninput = ev => {
      const t = ev.target;
      if (t.tagName !== 'INPUT' || t.type !== 'text') return;
      const [field, a, b] = t.id.split(':'),
        raw = t.value,
        value = validNumber(raw) ? +raw : null;
      const pos = t.selectionStart;
      if (field === 'search') {
        search = raw;
        folded.clear();
      } else if (draft) {
        const g = draft.groups[a],
          row = g.rows[b],
          base = book.groups[a]?.rows[b];
        if (field === 'rowname') row.name = raw;
        else if (field === 'groupname') g.name = raw;
        else {
          if (raw) fields.set(t.id, raw);
          else fields.delete(t.id);
          if (field === 'weight') g.weight = value ?? book.groups[a]?.weight ?? 0;
          if (field === 'offsetEarned') g.offset.earned = value ?? book.groups[a].offset.earned;
          if (field === 'offsetMax') g.offset.possible = value ?? book.groups[a].offset.possible;
          if (field === 'score' || field === 'max') {
            row[field] = raw === '' ? (base?.[field] ?? null) : value;
            if (field === 'score')
              row.excluded = raw === '' ? base?.excluded : !!base?.excluded && value === null;
          }
        }
      } else return;
      render();
      const next = get(t.id);
      // Leave room to type a replacement until the user leaves a cleared field.
      if (raw === '' && next?.value) {
        next.value = '';
        next.onblur = () => { next.value = next.defaultValue; };
      }
      next?.focus({ preventScroll: true });
      next?.setSelectionRange(pos, pos);
    };
    render();
  }
  return { mount };
})();
