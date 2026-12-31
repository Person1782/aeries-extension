const GradeView = (() => {
  const { round, percent, calculate } = GradeMath;
  const MEDIUM_VOLATILITY = 5; // Percent of the category, inclusive.
  const HIGH_VOLATILITY = 10;
  const e = v =>
    String(v ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  const num = v => (Number.isFinite(v) ? String(round(v)) : '—');
  const pct = v => (Number.isFinite(v) ? num(v) + '%' : '—');
  const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  function date(v) {
    const time = v && Date.parse(v + 'T12:00:00');
    return Number.isFinite(time) ? shortDate.format(time) : '—';
  }
  const periodName = value => (value || '').replace(/^P?(?=\d)/i, 'Period ');
  const points = r => `${num(r.score)}/${num(r.max)}`;
  const badge = mark =>
    mark ? `<b class="mark" data-grade="${e(mark.toUpperCase().replace('−', '-'))}">${e(mark)}</b>` : '';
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
  const editable = (id, text, label) => button(id, text, 'editable', label + ' ' + text, 'Click to edit');
  const delta = v =>
    `<span class="${v < 0 ? 'loss' : v > 0 ? 'gain' : 'muted'}">${round(v) > 0 ? '+' : ''}${pct(v)}</span>`;
  const earnedField = id => /^(score|offsetEarned):/.test(id);
  function numberError(id, v) {
    if (v == null || v === '') return '';
    const min = earnedField(id) ? -100000 : 0;
    if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(v) && v >= min && v <= 100000) return '';
    return min < 0 ? 'Use −100,000 to 100,000' : 'Use 0 to 100,000';
  }
  const option = (key, name, active) =>
    `<option value="${e(key)}" ${active ? 'selected' : ''}>${e(name)}</option>`;
  function courseOption(c, i) {
    const term = [c.term, c.dates[0]?.slice(0, 4)].filter(Boolean).join(' ');
    const period = c.period.replace(/^(\d+)$/, 'P$1');
    return option(i, [c.name, term, period].filter(Boolean).join(' · '), c.selected);
  }
  function mount(root, env) {
    const { prefs, book, track, order, drafts } = env;
    const colors = GradeColors.bind(root, env, saveSettings);
    const issue = book ? GradeMath.prepare(book) : '';
    if (!issue) book?.groups.forEach(({ rule }) => {
      if (rule?.aeriesCount != null) rule.count = rule.aeriesCount;
    });
    const unknownDrops = book?.groups.some(g => g.rule?.differs && g.rule.aeriesCount == null);
    const original = book && calculate(book);
    const baseline = book?.groups.some(g => g.rule?.differs) ? book.percent : original?.percent;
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
    function numberField(id, value, label, required = false) {
      const raw = fields.get(id) ?? value;
      const invalid = required || !!numberError(id, raw);
      return `<input type="text" inputmode="${earnedField(id) ? 'text' : 'decimal'}" class="number${String(raw).length > 5 ? ' wide' : ''}" id="${id}" aria-label="${e(label)}" aria-invalid="${invalid}" value="${e(raw)}" placeholder="—" autocomplete="off">`;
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
      for (const [id, value] of fields) {
        const error = numberError(id, value);
        if (error) return error + '.';
      }
      if (draft.groups.some(g => g.rows.some(r => r.score !== null && r.max === null)))
        return 'Enter the maximum score for the highlighted assignment.';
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
    function top() {
      let left = '<h2>Gradebook</h2>';
      if (book) left = button('back', icon('back') + 'All classes', 'link');
      if (env.dashboard) left = prefs.original ? '' : termPicker();
      return `<header>${left}<div class="actions">${env.demo ? '<span class="demo">Sample data</span>' : ''}
        ${button('settings', icon('more'), '', 'Settings')}
        <span class="switch">${button('original', 'Original', prefs.original ? 'on' : '')}${button('enhanced', 'Enhanced', prefs.original ? '' : 'on')}</span>
        </div></header>`;
    }
    const inTerm = i => term === '*' || env.classes[i].term === term;
    const selectedTerm = () => term === '*' ? currentTerms[0] ?? terms[0] : term;
    // Only the calculator sees temporary grades. Aeries and the class list keep their marks.
    const guesses = new Map();
    const honors = {};
    let cumulative, gpaTerm, projectedMark;
    const projectedGpa = () => GPA.project(cumulative, book?.mark, projectedMark);
    let saveError = false;
    let school = env.gpaSchool || '';
    let lookup = !book && Courses.lookup(school, env.year);
    function isOverride(base, choice) {
      return choice && (choice.level !== base.level || choice.credit !== base.credit || (school && base.review));
    }
    function termResult() {
      const all = order.map(i => {
        const c = env.classes[i];
        const base = lookup(c);
        const choice = c.gpa?.[school];
        const custom = isOverride(base, choice);
        const mark = guesses.has(i) ? guesses.get(i) : GPA.letter(c.mark);
        return { i, base, custom, ...(custom ? choice : base), mark, term: c.term };
      });
      const rows = all.filter(row => row.term === gpaTerm);
      const result = GPA.calculate(rows, { grade: env.grade, term: gpaTerm, history: honors[school], otherTerms: all });
      return { rows, result };
    }
    function gpaNumbers(result) {
      const number = value => value == null ? '—' : value.toFixed(2);
      return `<div class="gpa-numbers" role="status">
        <div><small>Unweighted GPA</small><strong>${number(result.unweighted)}</strong></div>
        <div><small>UC/CSU weighted</small><strong>${number(result.weighted)}</strong></div>
      </div>`;
    }
    // Keep only totals for this view. A delayed transcript must never rebuild an open calculator.
    async function loadCumulative() {
      cumulative = 'loading';
      const records = await env.transcript().catch(() => null);
      if (!root.isConnected) return;
      cumulative = records && GPA.cumulative(records, book, env.year);
      if (!book && records) {
        const year = parseInt(env.year || CourseCatalog.year, 10);
        const schools = env.detectedSchool ? [school] : ['', ...Object.keys(CourseCatalog.schools)];
        for (const id of schools) honors[id] = GPA.honorsHistory(records, year, Courses.honorsLookup(id));
        if (modal === 'gpa') {
          const { rows, result } = termResult();
          const panel = get('gpa-panel');
          panel.querySelector('.gpa-numbers').outerHTML = gpaNumbers(result);
          panel.querySelector('.gpa-tip').innerHTML = gpaSuggestion(rows, result);
        }
      }
      const slot = get('gpa-overview');
      if (slot) slot.innerHTML = gpaOverview();
    }
    function gpaOverview() {
      if (book) {
        if (cumulative === null)
          return button('retry-gpa', 'Cumulative GPA · Retry', '', 'Retry cumulative GPA');
        if (!cumulative?.credits)
          return cumulative?.credits === 0 ? 'No high school GPA yet' : 'Cumulative GPA …';
        const actual = cumulative.gpa.toFixed(2);
        const estimate = projectedGpa();
        const next = estimate?.gpa?.toFixed(2) ?? '—';
        const label = estimate ? `Cumulative GPA ${actual}, projected ${next}` : `Cumulative GPA ${actual}`;
        return button('cumulative', `Cumulative GPA ${estimate ? actual + ' → ' : ''}<strong>${estimate ? next : actual}</strong>${icon('right')}`,
          'gpa-total', label, estimate?.note || 'View GPA by term');
      }
      const heading = '<b>Cumulative GPA</b>';
      if (cumulative === null)
        return heading + `<small>Transcript unavailable. ${button('retry-gpa', 'Try again', 'link')}</small>`;
      if (!cumulative?.credits)
        return heading + '<small>' + (cumulative?.credits === 0 ? 'No high school grades to count yet.' : 'Reading transcript…') + '</small>';
      return button('cumulative', `<strong>${cumulative.gpa.toFixed(2)}</strong>
        <span>${heading}<small>Unweighted estimate</small></span>${icon('right')}`,
        'gpa-total');
    }
    function cumulativePanel() {
      const estimate = projectedGpa();
      const rows = cumulative.terms.map(({ grade, term, credits, points }) =>
        `<tr><td>Grade ${grade}<small>${e(term)}</small></td><td>${(points / credits).toFixed(2)}</td></tr>`
      ).join('');
      return `<div class="gpa-numbers">
          <div><small>Unweighted estimate</small><strong>${cumulative.gpa.toFixed(2)}</strong></div>
          ${estimate ? `<div><small>Projected with ${e(projectedMark)}</small><strong>${estimate.gpa?.toFixed(2) ?? '—'}</strong></div>` : ''}
        </div>
        ${estimate ? `<small>${e(estimate.note)}</small>` : ''}
        <table><thead><tr><th>Term</th><th>GPA</th></tr></thead><tbody>${rows}</tbody></table>`;
    }
    function gpaSuggestion(rows, result) {
      const best = result.best;
      return best
        ? `An A in <b>${e(env.classes[rows[best.index].i].name)}</b> would raise your unweighted GPA the most (+${best.increase.toFixed(2)}).`
        : result.count ? 'Your unweighted GPA is already at its highest.' : 'Choose a grade to try it out.';
    }
    function gpaPanel() {
      const { rows, result } = termResult();
      const suggestion = gpaSuggestion(rows, result);
      const { schools, year, yearId } = CourseCatalog;
      const campus = env.detectedSchool ? `<small>${e(schools[school][1])}</small>`
        : `<select id="gpa-school" aria-label="School">${option('', 'Choose school', !school)}${Object.entries(schools)
          .map(([id, [, name]]) => option(id, name.replace(' Charter School', ''), school === id)).join('')}</select>`;
      const source = !Courses.supports(env.year) ? 'No list for this year. Check credit manually.'
        : school ? `<a class="link" target="_blank" rel="noreferrer" href="https://hs-articulation.ucop.edu/agcourselist/institution/${schools[school][0]};academicYearId=${yearId}">${year} UC list</a>`
        : '';
      const controls = rows.map(({ i, base, custom, level, credit, mark, review }) => {
        const c = env.classes[i];
        const select = (field, label, selected, choices) =>
          `<select id="gpa-${field}-${i}" aria-label="${e(c.name)} ${label}">${choices.map(v => option(v, v || '—', v === selected)).join('')}</select>`;
        const grades = GPA.letter(c.mark) ? GPA.letters : ['', ...GPA.letters];
        const reset = custom && button('gpa-auto:' + i, 'Use default', 'link', 'Use default for ' + c.name);
        const notes = [guesses.has(i) && 'Actual ' + e(c.mark || '—'), reset].filter(Boolean).join(' · ');
        const credits = level === 'Regular' ? ['Standard', 'Exclude'] : ['Standard', 'Approved', 'Exclude'];
        if (review && school) credits.unshift('Review');
        const levels = ['Regular', 'Honors', 'AP'];
        if (base.level === 'Accelerated' || level === 'Accelerated') levels.push('Accelerated');
        return `<div class="gpa-row"><div><b title="${e(base.title || c.name)}">${e(c.name)}</b><small>${notes}</small></div>
          ${select('level', 'level', level, levels)}
          ${select('credit', 'UC/CSU credit', review && school ? 'Review' : credit, credits)}
          ${select('mark', 'what if grade', mark, grades)}</div>`;
      }).join('');
      return `<div class="gpa-strip">${gpaNumbers(result)}
          ${terms.length > 1 ? `<select id="gpa-term" aria-label="GPA term">${terms.map(t =>
            option(t, t || 'Term not shown', t === gpaTerm)).join('')}</select>` : `<small>${e(gpaTerm)} estimates</small>`}
          ${guesses.size ? button('gpa-reset', 'Reset grades', 'link') : ''}</div>
        <div class="gpa-school">${campus}
          <small>${source}<a class="link" href="https://fremontunified.org/american/wp-content/uploads/sites/4/2023/07/AHS-STUDENT-HANDBOOK-AND-PLANNER-2023-2024.docx.pdf#page=8" target="_blank" rel="noreferrer">FUSD grade scale</a></small></div>
        ${saveError ? '<small role="alert">Could not save your choices.</small>' : ''}
        <div class="gpa-tip">${suggestion}</div>
        <div class="gpa-row muted"><span>Class</span><span>Level</span><span>UC/CSU</span><span>What if</span></div>
        ${controls}
        <small>Pluses and minuses don’t affect your GPA at FUSD.</small>`;
    }
    function updateGpa(focus, saving) {
      saving?.catch(() => {
        saveError = true;
        if (modal === 'gpa') get('gpa-panel').innerHTML = gpaPanel();
      });
      get('gpa-panel').innerHTML = gpaPanel();
      get(focus)?.focus({ preventScroll: true });
    }
    function summary() {
      const visible = order.filter(inTerm);
      const selected = selectedTerm();
      const average = GPA.calculate(env.classes.filter(c => c.term === selected)).unweighted;
      const termValue = average?.toFixed(2) ?? '—';
      const allBlank = visible.map(i => env.classes[i]).every(c => c.percent == null && !c.mark && !c.reason);
      const courses = visible
        .map(i => {
          const c = env.classes[i];
          const details = [periodName(c.period), c.teacher, term === '*' ? c.term : ''].filter(Boolean);
          const change = Number.isFinite(c.last) && c.percent != null && c.last !== c.percent;
          const grade =
            c.percent != null
              ? pct(c.percent)
              : c.mark || allBlank
                ? ''
                : '<small>' + e(c.reason || 'Grade not shown') + '</small>';
          return `<div class="course" data-course="${i}">
          <div class="course-name">${button('course:' + i, e(c.name), 'stretch')}<small class="details">${details.map(t => `<span>${e(t)}</span>`).join('')}</small></div>
          <div class="counts">${c.count ? button('unread:' + i, c.count + ' new', 'new-btn') : ''}
          ${button('missing:' + i, c.missing != null ? c.missing + ' missing' : '— missing', c.missing > 0 ? 'missing-btn has-missing' : 'missing-btn', c.missing == null ? 'Missing count unavailable' : 'View missing work')}</div>
          <div class="score">${grade}${change ? `<small><span class="previous">From ${pct(c.last)} </span>${delta(c.percent - c.last)}</small>` : ''}</div>
          ${badge(c.mark) || '<span class="mark"></span>'}</div>`;
        })
        .join('');
      return `<main class="${env.dashboard ? 'summary' : ''}">${env.dashboard ? '' : `<div class="toolbar">${termPicker()}</div>`}
        ${allBlank ? `<div class="notice">Aeries didn’t show grades for this selection. Try another term or open a class. ${button('retry', 'Retry', 'link')} ${button('original', 'View original', 'link')}</div>` : ''}
        <div class="gpa-strip"><div id="gpa-overview" role="status">${gpaOverview()}</div>
          ${button('gpa', `<strong>${termValue}</strong><span>Term GPA</span>`, 'link term-gpa', 'Term GPA',
            `${selected || 'Term'} · Unweighted GPA ${termValue}`)}</div>
        <section class="glass">${courses}</section>
        ${env.dashboard ? button('back', 'View all grades', 'link') : ''}</main>`;
    }

    function saveOrder(reset = false) {
      if (env.demo) return;
      if (!env.saveOrder) message = 'Class order lasts until reload because Aeries did not identify this student.';
      else env.saveOrder(reset ? null : order).catch(() => {
        message = 'Could not save the class order on this browser.';
        render();
      });
    }
    function bindOrder(list) {
      let source, target, startY, dragged;
      function move(from, to) {
        if (!to || from === to) return;
        const visible = order.filter(inTerm);
        const id = +from.dataset.course;
        const end = visible.indexOf(+to.dataset.course);
        visible.splice(visible.indexOf(id), 1);
        visible.splice(end, 0, id);
        // Only replace the slots belonging to the visible term.
        let j = 0;
        order.forEach((i, k) => {
          if (inTerm(i)) order[k] = visible[j++];
        });
        saveOrder();
        render();
        root.querySelector(`[data-action="course:${id}"]`).focus();
      }
      list.onkeydown = ev => {
        if (ev.key === 'Escape') return cancel();
        if (!ev.altKey || !ev.target.matches('.stretch') || !['ArrowUp', 'ArrowDown'].includes(ev.key)) return;
        ev.preventDefault();
        const row = ev.target.closest('.course');
        move(row, ev.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling);
      };
      // Keep the gesture inside the list, even if the dashboard cancels native drags.
      function cancel() {
        source?.classList.remove('dragging');
        target?.classList.remove('before', 'after');
        source = target = null;
      }
      list.onmousedown = ev => ev.stopPropagation();
      list.onpointerdown = ev => {
        if (!ev.isPrimary || ev.button !== 0) return;
        dragged = false;
        source = ev.target.closest('.course');
        if (!source) return;
        ev.stopPropagation();
        startY = ev.clientY;
        ev.target.setPointerCapture(ev.pointerId);
      };
      list.onpointermove = ev => {
        if (!source || !ev.isPrimary || (!dragged && Math.abs(ev.clientY - startY) < 5)) return;
        dragged = true;
        source.classList.add('dragging');
        const row = list.getRootNode().elementFromPoint(ev.clientX, ev.clientY)?.closest('.course');
        if (row === target) return;
        target?.classList.remove('before', 'after');
        target = row;
        if (row && row !== source) row.classList.add(source.offsetTop < row.offsetTop ? 'after' : 'before');
      };
      list.onpointerup = ev => {
        if (!ev.isPrimary) return;
        if (source && target) move(source, target);
        cancel();
      };
      list.onpointercancel = list.onlostpointercapture = cancel;
      list.onclick = ev => { if (dragged && ev.detail) ev.stopPropagation(); };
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
      const projected = warning ? null : calc.percent;
      const difference = projected == null ? 0 : round(projected - baseline);
      const mark = GradeMath.letter(projected, b.mark, difference);
      projectedMark = draft && difference ? mark : '';
      const changeLabel = difference ? ` · ${delta(difference)} overall` : '';
      return `<div class="overview${draft ? ' editing' : ''}">
        <div class="who">
          <h1 title="${e(b.name)}"><span>${e(b.name)}</span>${picker}</h1>
          <div class="details"><span>${e([b.term || 'Term not shown', periodName(b.period)].filter(Boolean).join(' · '))}</span>
            <span id="gpa-overview" role="status">${gpaOverview()}</span></div>
        </div>
        <div class="numbers">
          <div><div class="big">${badge(b.mark)}${pct(b.percent)}</div><small>${draft ? 'Actual' : 'Overall grade'}</small></div>
          ${draft ? `<div title="Estimated letter grade. Your teacher’s cutoffs may differ."><div class="big blue" role="status">${badge(mark)}${pct(projected)}</div><small>Projected${changeLabel}</small></div>` : ''}
        </div>
      </div>
      <div class="course-info">
        <div class="details">${/^[\w.+-]+@[\w.-]+$/.test(b.email || '') ? `<a href="mailto:${e(b.email)}" title="${e(b.email)}">${e(b.teacher || b.email)}</a>` : e(b.teacher)}<span>${b.weighted ? 'Weighted' : 'By total score'}</span><span>${e(dates)}</span></div>
        <div class="metrics">${draft ? '' : changeInfo}
          ${button('history', icon('chart') + 'History', 'link', 'Grade history')}</div>
      </div>`;
    }
    let selectedDraft, review, pendingEdits;
    function draftMenu() {
      return drafts.items.map(({ name, edits }, i) => {
        const { draft, changed, skipped } = GradeDrafts.restore(book, edits);
        const grade = issue || changed.length || skipped.length ? 'Review' : pct(calculate(draft).percent);
        return `<div>${button('load-draft:' + i, `<span>${e(name)}</span><b>${grade}</b>`, 'draft-row')}
          ${button('manage-draft:' + i, icon('more'), 'muted', 'Manage ' + name)}</div>`;
      }).join('');
    }

    function openSave() {
      if (!drafts) return 'Aeries didn’t show enough student or term details to save drafts.';
      pendingEdits = GradeDrafts.capture(book, draft);
      if (!pendingEdits.length) return 'Change a score or add an assignment first.';
      if (GradeDrafts.restore(book, pendingEdits).skipped.length)
        return 'Aeries has duplicate assignments or categories. These edits can’t be matched safely.';
      modal = 'save-draft';
    }

    function draftPanel() {
      const items = drafts.items;
      const item = items[selectedDraft];
      const cancel = button('close', 'Cancel', 'muted');
      const actions = (label, action = 'write-draft') =>
        `<div class="toolbar"><i></i>${cancel}${button(action, label, 'primary')}</div>`;
      if (modal === 'review-draft') {
        const { changed, skipped, unsaved } = review;
        const canLoad = skipped.length < item.edits.length;
        return ['Review draft', `<b>${e(item.name)}</b>
          ${changed.map(r => `<p>${e(r.name)} is now ${points(r.actual)} in Aeries. This draft tries ${points(r.saved)}.</p>`).join('')}
          ${skipped.length ? `<p>Changed or missing in Aeries. Skipping ${e(skipped.join(', '))}.</p>` : ''}
          ${canLoad && unsaved ? '<p>Loading this draft will replace your unsaved edits.</p>' : ''}
          ${canLoad ? actions('Load draft', 'apply-draft') : '<p>No edits can be applied.</p>'}`];
      }
      if (modal === 'delete-draft')
        return ['Delete draft?', `<p>${e(item.name)} will be removed from this browser.</p>${actions('Delete')}`];
      const nameField = name => `<label>Draft name<input id="draft-name" required maxlength="60" autocomplete="off" value="${e(name)}"></label>`;
      if (modal === 'manage-draft')
        return ['Manage draft', nameField(item.name) +
          `<div class="toolbar">${button('delete-draft', 'Delete', 'loss')}<i></i>
          ${draft ? button('replace-draft', 'Replace…', 'link', 'Replace with edits') : ''}
          ${button('write-draft', 'Rename', 'primary')}</div>`];
      const full = items.length === GradeDrafts.limit;
      const first = pendingEdits[0];
      const row = first.add || (first.key && first.after);
      const label = first.name || first.add?.name || first.category?.name || first.group || 'New draft';
      const name = row && pendingEdits.length === 1 ? label + ' · ' + points(row) : label;
      const target = full || selectedDraft != null
        ? `<label>Replace<select id="draft-slot" required>${option('', 'Choose a draft', selectedDraft == null)}
          ${items.map((d, i) => option(i, d.name, i === selectedDraft)).join('')}</select></label>` : '';
      return [target ? 'Replace draft' : 'Save draft',
        target + nameField(item?.name ?? name.slice(0, 60)) +
        `<small>${env.demo ? 'Sample drafts clear on reload.' : 'Save up to three drafts for this class and term on this browser.'}</small>` +
        actions(target ? 'Replace' : 'Save')];
    }

    async function writeDraft(btn) {
      const items = drafts.items.slice();
      const slot = get('draft-slot'), input = get('draft-name');
      if (slot && !slot.reportValidity()) return;
      const i = slot ? +slot.value : selectedDraft ?? items.length;
      if (modal === 'delete-draft') items.splice(i, 1);
      else {
        input.value = input.value.trim();
        if (!input.reportValidity()) return;
        items[i] = { name: input.value, edits: modal === 'manage-draft' ? items[i].edits : pendingEdits };
      }
      btn.disabled = true;
      try {
        if (!await drafts.save(items)) message = 'Drafts changed in another tab. Check the updated list and try again.';
      } catch {
        message = 'Couldn’t save drafts on this browser. Your edits are still here.';
      }
      modal = '';
      render();
      (get('drafts') || root.querySelector('[data-action="edit"]'))?.focus({ preventScroll: true });
    }

    function controls(warning) {
      const count = track.unread.length;
      const saved = drafts?.items.length;
      return `<div class="toolbar assignments"><h2>Assignments</h2>
        ${count ? button('new', count + ' new', 'new-btn ' + (filter === 'new' ? 'active' : '')) : ''}<i></i>
        <label class="search">${icon('search')}<input id="search" aria-label="Search assignments" placeholder="Search" value="${e(search)}"></label>
        <select id="filter" aria-label="Filter assignments">${[
          ['all', 'All work'],
          ['new', 'New'],
          ['missing', 'Missing'],
        ]
          .map(([k, v]) => option(k, v, filter === k))
          .join('')}</select>
        <div class="edit-controls">${saved ? `<button type="button" id="drafts" popovertarget="draft-list">Drafts (${saved})${icon('down')}</button>
          <div id="draft-list" popover></div>` : ''}
          ${button('edit', draft ? 'Done' : 'Edit', 'primary')}</div></div>
        ${draft ? `<div class="editbar">${warning && !issue ? `<div class="notice" role="alert">${e(warning)}</div>` : ''}
          ${button('save-draft', 'Save draft', 'link')}<i></i>${button('category', '+ Category', 'link')}${button('reset', 'Reset all', 'muted')}</div>` : ''}`;
    }

    function assignment(r, gi, ri, calc, warning, impactOnly = false) {
      const key = gi + ':' + ri,
        g = current().groups[gi],
        base = book.groups[gi]?.rows[ri];
      const edited = draft && (r.derived === 'impact' || GradeDrafts.changed(r, base));
      const impact =
        warning || (!draft && unknownDrops) || (!edited && r.score === null)
          ? null
          : GradeMath.impact(current(), gi, ri, edited ? base : null, calc);
      const effect = impact === null ? '—' : delta(impact);
      if (impactOnly) return effect;
      const affected = (draft || !g.rule?.differs || g.rule.aeriesCount != null) && calc.groups[gi].affected.includes(r);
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
      const error = numberError('score:' + key, fields.get('score:' + key)) ||
        numberError('max:' + key, fields.get('max:' + key)) || (needsMax ? 'Enter the maximum score' : '');
      const score = draft
        ? `<div class="score-box"><span>${numberField('score:' + key, r.derived ? round(r.score) : r.score, r.name + ' earned')} / ${numberField('max:' + key, r.max, r.name + ' possible', needsMax)}</span>
          ${!edited && !error ? '' : base
            ? button('undo:' + key, icon('undo'), 'link', 'Undo edit', base.score === null ? 'Undo edit · Previously ungraded' : 'Undo edit · Restore ' + points(base))
            : button('remove:' + key, icon('close'), 'link', 'Remove assignment')}</div>${error ? `<small class="loss">${error}</small>` : ''}`
        : editable('score:' + key, num(r.score) + '/', r.name + ' earned') +
          editable('max:' + key, num(r.max), r.name + ' possible');
      const rate = r.score === null ? '—' : r.max === 0 ? (r.score < 0 ? 'Penalty' : 'Extra') : pct(percent(r.score, r.max));
      const extra = expanded === key && [
        r.assigned ? 'Assigned ' + date(r.assigned) : '',
        r.due ? 'Due ' + date(r.due) : '',
        r.done ? 'Completed ' + date(r.done) : '',
        r.status,
        r.description,
        r.notes,
      ].filter(Boolean);
      return `<div class="line ${edited ? 'edited' : ''}">
        <div class="titlecell">${isNew(r) ? '<span class="dot" title="New assignment" tabindex="0" role="img" aria-label="New assignment"></span>' : ''}
        ${title}${status ? `<small class="flag">${status}</small>` : ''}</div>
        <span class="due">${date(r.due)}</span><span class="done">${date(r.done)}</span>
        <div class="points">${score}${r.factor && r.factor !== 1 ? `<small>×${num(r.factor)}</small>` : ''}</div>
        ${button('percent:' + key, rate, 'percent editable', r.name + ' percent', 'Edit assignment %')}
        ${button('impact:' + key, effect, 'impact editable', r.name + ' impact', 'Change the projected grade by this %')}</div>
        ${expanded === key ? `<div class="row-details">${e(extra.join(' · ') || 'No additional notes.')} ${impact !== null ? `<b>Grade impact ${effect}</b>` : ''}</div>` : ''}`;
    }

    function dropChoice(g, gi) {
      const { count, aeriesCount, written } = g.rule;
      const totals = base => `${num(base.earned)}/${num(base.possible)}`;
      if (aeriesCount == null)
        return `<div class="info">Aeries shows ${totals(g)}. No unique drop count matches. Written rules start at ${totals(written)}.</div>`;
      const choice = (mode, label, n, base) => button(`drops:${gi}:${mode}`,
        `${label}<small>${n} ${n === 1 ? 'drop' : 'drops'} · ${totals(base)}</small>`, count === n ? 'on' : '', label);
      return `<div class="drop-choice"><span>Projection starts from</span>
        <div class="switch" role="group" aria-label="${e(g.name)} drop calculation">
          ${choice('aeries', 'Aeries', aeriesCount, g)}
          ${choice('rules', 'Written rules', written.count, written)}
        </div></div>`;
    }

    function category(g, gi, calc, warning, editing) {
      const result = calc.groups[gi],
        isOpen = !folded.has(gi);
      const list = g.rows
        .map((row, i) => ({ row, i }))
        .filter(
          ({ row: r }) =>
            r.added ||
            (r.name.toLowerCase().includes(search.toLowerCase()) &&
              (filter === 'all' || (filter === 'missing' ? missing(r) || r === editing : isNew(r))))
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
      const ruleCount = draft && g.rules?.length;
      const columns = [
        ['name', 'Assignment'],
        ['due', 'Due'],
        ['done', 'Completed'],
        ['score', 'Score'],
        ['percent', 'Percent'],
      ];
      const show = draft && !warning ? result : g;
      return `<section class="category">
        <div class="category-heading"><div class="category-label">
        ${button('collapse:' + gi, icon(isOpen ? 'down' : 'right') + (g.added ? '' : e(g.name)), 'category-title', isOpen ? 'Collapse ' + g.name : 'Expand ' + g.name)}
        ${g.added ? `<input class="name" id="groupname:${gi}" placeholder="Category name" value="${e(g.name)}" aria-label="Category name">${button('delgroup:' + gi, icon('close'), 'link', 'Remove category')}` : ''}
        ${book.weighted ? `<span class="weight">${draft ? numberField('weight:' + gi, g.weight, g.name + ' weight') + '% of grade' : editable('weight:' + gi, pct(g.weight) + ' of grade', g.name + ' weight')}</span>` : ''}
        ${draft && !g.added && g.weight !== book.groups[gi].weight ? button('reweight:' + gi, icon('undo'), 'link', 'Reset weight') : ''}
        ${ruleCount ? button('rules:' + gi, ruleCount + (ruleCount === 1 ? ' rule' : ' rules') + icon('down'), 'link') : ''}
        <div data-volatility="${gi}"></div>
        </div><span class="subtotal">${num(show.earned)}/${num(show.possible)}</span>
        <strong>${pct(show.percent)}</strong></div>
        ${draft && g.rule?.differs && !issue ? dropChoice(g, gi) : ''}
        ${rules.has(gi) ? `<div class="info">${g.rules.map(e).join('<br>')}</div>` : ''}
        ${
          !isOpen
            ? ''
            : `
        ${g.offset ? `<div class="info">Scores outside visible rows ${draft ? numberField('offsetEarned:' + gi, g.offset.earned, 'Other earned') + ' / ' + numberField('offsetMax:' + gi, g.offset.possible, 'Other possible') + button('restore:' + gi, 'Reset', 'link') : editable('offsetEarned:' + gi, num(g.offset.earned) + '/', 'Other earned') + editable('offsetMax:' + gi, num(g.offset.possible), 'Other possible')}. Estimates include this difference.</div>` : ''}
        <div class="line headings">${columns.map(([k, v]) => button('sort:' + k + ':' + gi, v + (sort === k ? (direction === 1 ? ' ↑' : ' ↓') : ''), k)).join('')}<span class="impact" title="Change in course grade (%)">Impact</span></div>
        ${list.map(({ row, i }) => assignment(row, gi, i, calc, warning)).join('') || '<p class="info">No assignments yet.</p>'}
        ${button('add:' + gi, '+ Assignment', 'add link')}`
        }
        </section>`;
    }

    function history() {
      if (issue) return e(issue);
      if (!draft && unknownDrops) return "Aeries totals don’t match the visible scores. Enter Edit to estimate history.";
      const pts = GradeMath.history(book, current().groups).filter(p => Number.isFinite(Date.parse(p.date)) && Number.isFinite(p.value));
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
      // Each date owns the strip halfway to its neighbors, regardless of grade.
      const edges = [46, ...xy.slice(1).map(([cx], i) => (xy[i][0] + cx) / 2), 436];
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
        <svg class="chart" viewBox="-12 0 472 204" aria-label="Estimated grade percentage by due date">
          ${axes}<path d="M52 16V166H430" stroke="var(--muted)" fill="none"/>
          <polyline points="${xy.map(p => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
          ${xy.map(([cx, cy], i) => `<g data-point="${i}">
            <circle cx="${cx}" cy="${cy}" r="3.5" tabindex="0" aria-labelledby="point${i}" fill="currentColor" pointer-events="none"/>
            <rect x="${edges[i]}" width="${edges[i + 1] - edges[i]}" height="204" fill="transparent"/>
          </g>`).join('')}</svg>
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
      if (modal.endsWith('-draft')) {
        [title, body] = draftPanel();
      } else if (modal === 'changes') {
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
      } else if (modal === 'gpa') {
        title = 'Term GPA';
        body = `<div id="gpa-panel">${gpaPanel()}</div>`;
      } else if (modal === 'cumulative') {
        title = 'Cumulative GPA';
        body = `<div id="cumulative">${cumulativePanel()}</div>`;
      } else if (modal === 'history') {
        title = 'Grade history';
        body = history();
      } else {
        title = 'Settings';
        body = `<label>Appearance <select id="theme">${['light', 'dark', 'system'].map(t => option(t, t, prefs.theme === t)).join('')}</select></label>
          <div id="colors"></div>
          <label class="check"><input type="checkbox" id="zeros" ${prefs.zeros ? 'checked' : ''}>Include zeros in the missing filter</label>
          ${!book && order.some((v, i) => v !== i) ? button('reset-order', 'Reset class order', 'link') : ''}`;
      }
      return `<dialog closedby="any"><div class="toolbar"><h2>${title}</h2><i></i>${button('close', icon('close'), 'link', 'Close')}</div>${body}</dialog>`;
    }

    function updateVolatility(calc) {
      const values = GradeMath.fragility(current(), calc);
      const peak = Math.max(...values.map(v => v.current.fragility ?? 0));
      for (const slot of root.querySelectorAll('[data-volatility]')) {
        const i = slot.dataset.volatility;
        const value = values[i].current.fragility;
        const level = value >= HIGH_VOLATILITY ? 'High' : value >= MEDIUM_VOLATILITY ? 'Medium' : 'Low';
        const label = value === null ? 'Not enough data' : level + ' volatility';
        const tip = value === null
          ? 'No graded assignments count toward this category yet.'
          : 'Fewer assignments mean each one counts more. We use the average point value of assignments in this category.';
        slot.innerHTML = `<button type="button" class="volatility${value === peak ? ' peak' : ''}" aria-describedby="vol-${i}">${label}</button>
          <div role="tooltip" id="vol-${i}">${tip}</div>`;
      }
    }

    // Most keystrokes only change one row, the totals and the other rows' impacts.
    function updateScores(editing, calc) {
      updateVolatility(calc);
      root.querySelector('.course-info').remove();
      root.querySelector('.overview').outerHTML = overview(calc, '');
      for (const input of root.querySelectorAll('input[id^="score:"]')) {
        const [, gi, ri] = input.id.split(':').map(Number);
        const row = draft.groups[gi].rows[ri];
        const line = input.closest('.line');
        if (row === editing) {
          const header = line.closest('.category').querySelector('.category-heading');
          const result = calc.groups[gi];
          header.querySelector('.subtotal').textContent = num(result.earned) + '/' + num(result.possible);
          header.querySelector('strong').textContent = pct(result.percent);
          line.outerHTML = assignment(row, gi, ri, calc, '');
        } else {
          const cell = line.querySelector('.impact');
          const effect = assignment(row, gi, ri, calc, '', true);
          if (cell.innerHTML !== effect) cell.innerHTML = effect;
        }
      }
    }
    function render(editing) {
      const warning = book && validation();
      let body = '';
      const calc = draft ? calculate(draft) : original;
      if (editing && !warning && !expanded && !root.querySelector('.notice') && filter !== 'missing' &&
          sort !== 'score' && sort !== 'percent' && !draft.groups.some(g => g.rule))
        return updateScores(editing, calc);
      if (!prefs.original) {
        if (book) {
          const groups = current()
            .groups.map((g, i) => category(g, i, calc, warning, editing))
            .join('');
          body = `<main class="detail">${overview(calc, warning)}${controls(warning)}
            ${issue ? `<div class="notice">${e(issue)} Predictions paused. ${button('original', 'View original', 'link')}</div>` : ''}
            ${groups || `<div class="glass info">No matching assignments. ${button('clearfilters', 'Show all', 'link')}</div>`}</main>`;
        } else body = summary();
      }
      const dark =
        prefs.theme === 'dark' ||
        (prefs.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      root.className = dark ? 'ae dark' : 'ae';
      const keepColorsOpen = modal === 'settings' && root.querySelector('dialog[open] #colors details[open]');
      root.innerHTML = top() +
        (message ? `<div class="notice">${e(message)} ${button('dismiss', 'Dismiss', 'link')}</div>` : '') +
        body +
        (modal ? panel() : '');
      colors.paint();
      const list = get('draft-list');
      if (list) list.onbeforetoggle = ev => {
        if (ev.newState === 'open') list.innerHTML = draftMenu();
      };
      if (book && !prefs.original) updateVolatility(calc);
      if (!book && !prefs.original) bindOrder(root.querySelector('.glass'));
      if (!prefs.original && cumulative === undefined) loadCumulative();
      if (keepColorsOpen) root.querySelector('#colors details').open = true;
      for (const choice of root.querySelectorAll('.switch button')) {
        choice.setAttribute('aria-pressed', String(choice.classList.contains('on')));
      }
      const dialog = root.querySelector('dialog');
      if (dialog) {
        root.querySelector(`[data-action="${modal}"]`)?.focus({ preventScroll: true });
        dialog.setAttribute('aria-label', dialog.querySelector('h2').textContent);
        if (modal === 'history') {
          dialog.addEventListener('focusin', highlightPoint);
          dialog.onpointerover = highlightPoint;
        }
        dialog.showModal();
        get('draft-name')?.select();
        dialog.oncancel = () => {
          modal = '';
        };
      }
      env.showOriginal(prefs.original);
    }

    const get = id => root.querySelector('#' + CSS.escape(id));
    const toggle = (set, k) => (set.has(k) ? set.delete(k) : set.add(k));
    function startEdit() {
      draft = structuredClone(book);
      draft.groups.forEach(({ rule }, i) => {
        if (rule?.aeriesCount != null && env.drops?.[i]?.useAeries === false) rule.count = rule.written.count;
      });
    }
    function reset() {
      rules.clear();
      draft = null;
      fields.clear();
      expanded = '';
      folded.clear();
    }
    // Only renumber fields after the removed row or category. Other drafts can be mid-edit.
    function removeAdded(gi, ri) {
      const index = ri ?? gi, part = ri == null ? 1 : 2;
      const items = ri == null ? draft.groups : draft.groups[gi].rows;
      if (!items[index]?.added) return;
      items.splice(index, 1);
      const saved = [...fields];
      fields.clear();
      for (const [id, raw] of saved) {
        const parts = id.split(':');
        if (ri == null || +parts[1] === gi) {
          if (+parts[part] === index) continue;
          if (+parts[part] > index) parts[part]--;
        }
        fields.set(parts.join(':'), raw);
      }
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
    function action(btn) {
      let key = btn.dataset.action;
      const [name, a, b] = key.split(':'),
        gi = +a,
        ri = +b;
      const direct = !draft && btn.matches('.editable, .add');
      const anchor = el => (name === 'weight' ? el.closest('.category') : el).getBoundingClientRect().top;
      const top = direct && anchor(btn);
      if (direct) startEdit();
      const group = current()?.groups[gi];
      let focus = direct ? key : null;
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
        case 'retry-gpa':
          cumulative = undefined;
          break;
        case 'gpa':
          gpaTerm = selectedTerm();
          guesses.clear();
          modal = 'gpa';
          break;
        case 'gpa-auto':
          delete env.classes[gi].gpa[school];
          return updateGpa('gpa-level-' + gi, env.saveGpa?.(gi));
        case 'gpa-reset':
          guesses.clear();
          get('gpa-panel').innerHTML = gpaPanel();
          root.querySelector('[id^="gpa-mark-"]')?.focus({ preventScroll: true });
          return;
        case 'cumulative':
        case 'history':
        case 'settings':
        case 'changes':
          modal = name;
          break;
        case 'close':
          root.querySelector('dialog').close();
          modal = '';
          return;
        case 'reset-order':
          order.sort((a, b) => a - b);
          saveOrder(true);
          modal = '';
          break;
        case 'new':
          filter = filter === 'new' ? 'all' : 'new';
          folded.clear();
          break;
        case 'clearfilters':
          clearFilter();
          focus = 'search';
          break;
        case 'save-draft':
        case 'replace-draft':
          if (name === 'save-draft') selectedDraft = null;
          modal = '';
          message = validation() || openSave() || '';
          break;
        case 'manage-draft':
          selectedDraft = gi;
          modal = name;
          break;
        case 'delete-draft':
          modal = name;
          break;
        case 'write-draft':
          return writeDraft(btn);
        case 'load-draft': {
          selectedDraft = gi;
          review = GradeDrafts.restore(book, drafts.items[gi].edits);
          const edits = draft && GradeDrafts.capture(book, draft);
          review.unsaved = draft && (validation() || (edits.length &&
            !drafts.items.some(d => JSON.stringify(d.edits) === JSON.stringify(edits))));
          if (review.unsaved || review.changed.length || review.skipped.length) {
            modal = 'review-draft';
            break;
          }
          // No conflicts or unsaved edits. Open directly.
        }
        case 'apply-draft':
          reset();
          clearFilter();
          draft = review.draft;
          modal = '';
          key = 'edit';
          break;
        case 'edit':
          if (draft) reset();
          else startEdit();
          break;
        case 'reset':
          reset();
          startEdit();
          break;
        case 'category':
          clearFilter();
          focus = 'groupname:' + draft.groups.length;
          draft.groups.push({ name: '', weight: 0, earned: 0, possible: 0, rows: [], added: true });
          break;
        case 'delgroup':
          removeAdded(gi);
          folded.clear();
          key = gi ? 'add:' + (gi - 1) : 'category';
          break;
        case 'add':
          focus = 'max:' + gi + ':' + group.rows.length;
          group.rows.push({ name: '', score: null, max: null, added: true });
          break;
        case 'undo':
          group.rows[ri] = structuredClone(book.groups[gi].rows[ri]);
          fields.delete('score:' + gi + ':' + ri);
          fields.delete('max:' + gi + ':' + ri);
          focus = 'score:' + gi + ':' + ri;
          break;
        case 'remove':
          removeAdded(gi, ri);
          key = 'add:' + gi;
          break;
        case 'reweight':
          group.weight = book.groups[gi].weight;
          fields.delete('weight:' + gi);
          focus = 'weight:' + gi;
          break;
        case 'restore':
          group.offset = structuredClone(book.groups[gi].offset);
          fields.delete('offsetEarned:' + gi);
          fields.delete('offsetMax:' + gi);
          break;
        case 'drops': {
          const useAeries = b === 'aeries';
          const { rule } = group;
          rule.count = useAeries ? rule.aeriesCount : rule.written.count;
          const choice = env.drops?.[gi];
          if (choice) choice.useAeries = useAeries;
          choice?.save?.(useAeries).catch(() => {
            message = 'Could not save this drop choice on this browser.';
            render();
          });
          break;
        }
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
          if (draft) focus = 'score:' + gi + ':' + ri;
          if (isNew(r)) {
            markRead(r.key);
            if (filter === 'new') filter = 'all';
          }
          break;
        }
      }
      render();
      if (focus) {
        const input = editField(focus);
        if (!input) return get('filter')?.focus(); // Undo can remove a row from Missing.
        input.focus({ preventScroll: true });
        input.select();
        if (direct) {
          // Keep the clicked score in place as the editing controls appear above it.
          let parent = root.getRootNode().host;
          while (parent && !/auto|scroll/.test(getComputedStyle(parent).overflowY)) parent = parent.parentElement;
          (parent || window).scrollBy(0, anchor(input) - top);
        }
        input.scrollIntoView({ block: 'nearest' });
      } else if (!modal) root.querySelector(`[data-action="${key}"]`)?.focus();
    }

    function highlightPoint(ev) {
      const point = ev.target.closest('[data-point]');
      if (!point) return;
      ev.currentTarget.querySelectorAll('.highlight').forEach(el => el.classList.remove('highlight'));
      point.classList.add('highlight');
      const item = get('point' + point.dataset.point);
      item.classList.add('highlight');
      item.scrollIntoView({ block: 'nearest', container: 'nearest' });
    }
    // Only create a percentage input while it's being edited.
    function editField(id, raw) {
      const field = id.split(':')[0];
      if (field !== 'percent' && field !== 'impact') return get(id);
      const cell = root.querySelector(`button[data-action="${id}"]`);
      const input = document.createElement('input');
      input.id = id;
      input.className = 'number ' + field;
      input.autocomplete = 'off';
      input.ariaLabel = cell.ariaLabel;
      input.value = raw ?? cell.textContent.replace(/[^0-9.\-]/g, '');
      cell.replaceWith(input);
      input.onblur = () => {
        input.closest('.line')?.querySelector('.rate-error')?.remove();
        input.replaceWith(cell);
      };
      return input;
    }
    root.onclick = ev => {
      const btn = ev.target.closest('button[data-action]');
      if (draft && btn?.matches('.editable')) return editField(btn.dataset.action).select();
      if (btn) return action(btn);
      if (ev.target.matches('input') || window.getSelection()?.toString()) return;
      const score = ev.target.closest('.line:not(.headings)')?.querySelector('[data-action^="score:"], input[id^="score:"]');
      if (score) draft ? score.select() : action(score);
    };
    // Keep shortcuts inside the gradebook, even after clicking empty space.
    if (book) root.tabIndex = -1;
    root.onkeydown = ev => {
      const t = ev.target;
      if (t.id === 'draft-name' && ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault();
        return root.querySelector('[data-action="write-draft"]').click();
      }
      if (draft && !modal && !prefs.original && (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's' &&
          !ev.altKey && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        return root.querySelector('[data-action="save-draft"]').click();
      }
      if (!book || modal || prefs.original || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.isComposing) return;
      if (get('draft-list')?.matches(':popover-open')) return;
      if (ev.key === 'Escape' && draft) {
        ev.preventDefault();
        reset();
        render();
        const cell = t.id && root.querySelector(`[data-action="${CSS.escape(t.id)}"]`);
        (cell || root.querySelector('[data-action="edit"]')).focus({ preventScroll: true });
        return;
      }
      const vertical = ev.key === 'ArrowUp' || ev.key === 'ArrowDown';
      const step = ev.key === 'ArrowUp' || ev.key === 'ArrowLeft' ? -1 : 1;
      const enter = ev.key === 'Enter' && t.id.startsWith('max:');
      let target;
      if (vertical && t.matches('[data-action="edit"]')) {
        const rows = root.querySelectorAll('input[id^="score:"], button[data-action^="score:"]');
        target = rows[step > 0 ? 0 : rows.length - 1];
      } else if (vertical && t.matches('input.number, .line .editable, .rowname')) {
        const prefix = (t.id || t.dataset.action).split(':')[0] + ':';
        const cells = [...root.querySelectorAll(`input[id^="${prefix}"], button[data-action^="${prefix}"]`)];
        target = cells[cells.indexOf(t) + step];
      } else if (t.matches('input.number') && (enter || ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
        const cells = [...(t.closest('.line') || t.parentNode).querySelectorAll('input.number, .editable')].filter(el => el.offsetWidth);
        target = cells[cells.indexOf(t) + (enter ? -1 : step)];
      }
      if (!target) return;
      ev.preventDefault();
      const next = draft && target.matches('.editable') ? editField(target.dataset.action) : target;
      next.focus({ preventScroll: true });
      next.select?.();
      next.scrollIntoView({ block: 'nearest' });
    };
    root.onchange = ev => {
      const t = ev.target;
      if (t.id === 'gpa-term') {
        gpaTerm = t.value;
        guesses.clear();
        return updateGpa(t.id);
      }
      if (t.id === 'gpa-school') {
        school = t.value;
        lookup = Courses.lookup(school, env.year);
        return updateGpa(t.id, env.saveSchool?.(school));
      }
      if (t.id.startsWith('gpa-')) {
        const [, field, index] = t.id.split('-');
        const i = +index;
        const c = env.classes[i];
        if (field === 'mark') {
          if (t.value === GPA.letter(c.mark)) guesses.delete(i);
          else guesses.set(i, t.value);
        } else {
          const level = get('gpa-level-' + i).value;
          let credit = get('gpa-credit-' + i).value;
          const base = lookup(c);
          if (credit === 'Review' || (level === 'Regular' && credit === 'Approved')) credit = 'Standard';
          const choice = { level, credit };
          c.gpa ??= {};
          if ((field === 'level' && level === base.level) || !isOverride(base, choice)) delete c.gpa[school];
          else c.gpa[school] = choice;
          return updateGpa(t.id, env.saveGpa?.(i));
        }
        get('gpa-panel').innerHTML = gpaPanel();
        get(t.id)?.focus({ preventScroll: true });
        return;
      }
      switch (t.id) {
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
          prefs[t.id] = t.type === 'checkbox' ? t.checked : t.value;
          saveSettings();
          break;
        default:
          return;
      }
      render();
      if (t.id) get(t.id)?.focus({ preventScroll: true });
    };
    root.oninput = ev => {
      const t = ev.target;
      if (t.tagName !== 'INPUT' || t.type !== 'text' || t.id === 'draft-name') return;
      const [field, a, b] = t.id.split(':');
      const derived = field === 'percent' || field === 'impact';
      const raw = derived ? t.value.trim().replace('−', '-').replace(/%$/, '').trim()
        : earnedField(t.id) ? t.value.replace('−', '-') : t.value;
      const pos = t.selectionStart;
      if (field === 'search') {
        search = raw;
        folded.clear();
      } else if (draft) {
        const g = draft.groups[a],
          row = g.rows[b],
          base = book.groups[a]?.rows[b];
        if (derived) {
          const fail = message => {
            t.setAttribute('aria-invalid', 'true');
            const line = t.closest('.line');
            let error = line.querySelector('.rate-error');
            if (!error) {
              error = document.createElement('small');
              error.className = 'loss rate-error';
              error.setAttribute('role', 'alert');
              line.querySelector('.points').append(error);
            }
            error.textContent = message;
          };
          if (raw && /^[+-]?\.?$/.test(raw)) return; // Still typing a sign or decimal.
          if (raw && !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)) return fail('Enter a number');
          if (raw && (row.max === null || (field === 'percent' && !row.max))) return fail('Enter a positive maximum score');
          if (raw && field === 'impact' && validation()) return fail('Resolve the grade warning first');
          const score = !raw ? base?.score ?? null : field === 'percent' ? Number(raw) * row.max / 100
            : GradeMath.scoreForImpact(draft, +a, +b, base, Number(raw));
          if (raw && (!Number.isFinite(score) || Math.abs(score) > 100000)) return fail('No score gives this result');
          fields.delete('score:' + a + ':' + b);
          row.score = score;
          row.derived = raw && field;
          row.excluded = raw ? false : base?.excluded;
        } else if (field === 'rowname') row.name = raw;
        else if (field === 'groupname') g.name = raw;
        else {
          const value = raw && !numberError(t.id, raw) ? Number(raw) : null;
          if (raw) fields.set(t.id, raw);
          else fields.delete(t.id);
          if (field === 'weight') g.weight = value ?? book.groups[a]?.weight ?? 0;
          if (field === 'offsetEarned') g.offset.earned = value ?? book.groups[a].offset.earned;
          if (field === 'offsetMax') g.offset.possible = value ?? book.groups[a].offset.possible;
          if (field === 'score' || field === 'max') {
            if (field === 'score') row.derived = '';
            row[field] = raw === '' ? (base?.[field] ?? null) : value;
            if (field === 'score')
              row.excluded = raw === '' ? base?.excluded : !!base?.excluded && value === null;
          }
        }
      } else return;
      render(draft?.groups[a]?.rows[b]);
      const next = editField(t.id, raw);
      // Leave room to type a replacement until the user leaves a cleared field.
      if (raw === '' && next?.value) {
        next.value = '';
        next.onblur = () => { next.value = next.defaultValue; };
      }
      next?.focus();
      next?.setSelectionRange(pos, pos);
    };
    render();
    return changes => {
      colors.sync(changes);
      if (env.syncOrder?.(changes)) render();
    };
  }
  return { mount };
})();
