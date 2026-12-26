(() => {
  const reader = AeriesReader;
  const dashboard = /Dashboard\.aspx$/i.test(location.pathname);
  const detail = /GradebookDetails\.aspx$/i.test(location.pathname);
  const student = () => document.querySelector('.StudentName')?.textContent.trim() || '';
  const target = () => document.querySelector(dashboard ? '.classesSection' : '#AeriesFullPageContent');
  const summaryURL = new URL('GradebookSummary.aspx', location.href);
  const request = new URLSearchParams(location.search);
  let requested = request.has('class')
    ? { name: request.get('class'), term: request.get('term'), period: request.get('period') }
    : null;
  let filter = ['new', 'missing'].includes(request.get('show')) ? request.get('show') : 'all';
  let shadow,
    notice,
    timer,
    revision = 0;
  let waitingFor, lastStudent, errorTimer, lastView;

  // Aeries positions dashboard widgets on resize, even when only Classes changed size.
  const layout = dashboard ? new ResizeObserver(() => window.dispatchEvent(new Event('resize'))) : null;

  // Keep Aeries' own layout box and project its original controls into it on demand.
  const original = document.createElement('slot');
  function restore() {
    notice?.remove();
    original.style.display = '';
    shadow?.replaceChildren(original);
  }
  function fallback(problem) {
    restore();
    const parent = target();
    if (!parent) return;
    notice = document.createElement('div');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry';
    retry.onclick = refresh;
    notice.style.cssText = 'padding:12px;background:#eef5ff;color:#183768;font:15px system-ui';
    notice.append('Aeries Enhanced · ' + problem + ' ', retry);
    parent.prepend(notice);
  }

  // Only the dashboard needs an additional read. Require the district's own summary.
  async function classes() {
    let list = reader.summary(document);
    if (!list.length && dashboard) {
      const response = await fetch(summaryURL, {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('Could not load the grade summary.');
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      const returned = doc.querySelector('.StudentName')?.textContent.trim();
      if (returned && returned !== student()) throw new Error('Student changed.');
      list = reader.summary(doc);
    }
    return list;
  }
  function openClass(c, show) {
    const url = new URL('GradebookDetails.aspx', location.href);
    url.search = new URLSearchParams({ class: c.name, term: c.term, period: c.period, show });
    location.assign(url);
  }
  // Track both native and enhanced menu changes until the new assignments arrive.
  function startSwitch(option) {
    requested = null;
    revision++;
    restore();
    const view = reader.find(document, 'assignmentsView');
    waitingFor = { option: option.value, view, content: view?.textContent };
    const targetCourse = reader.course(option.text);
    const url = new URL(location.href);
    url.search = new URLSearchParams({
      class: targetCourse.name,
      term: targetCourse.term,
      period: targetCourse.period,
      show: filter,
    });
    history.replaceState(history.state, '', url);
    clearTimeout(errorTimer);
    errorTimer = setTimeout(() => {
      if (!waitingFor) return;
      fallback('Please confirm the selected class in Aeries.');
    }, 8000);
  }
  function switchTo(select, option) {
    if (!option || !option.value) return fallback('Choose a class in Aeries.');
    startSwitch(option);
    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.addEventListener(
    'change',
    event => {
      if (detail && event.isTrusted && event.target === reader.find(document, 'dlGN')) {
        filter = 'all';
        startSwitch(event.target.selectedOptions[0]);
      }
    },
    true
  );

  async function refresh() {
    const current = ++revision;
    restore();
    const page = target();
    layout?.disconnect();
    if (page) layout?.observe(page);
    if (!page || document.querySelector('#aeriesgradesplusmain, [id="aeriesgrades+main"], .gradesPlusSection'))
      return;
    const who = student();
    lastStudent = who;
    const select = reader.find(document, 'dlGN');
    const view = reader.find(document, 'assignmentsView');
    if (waitingFor) {
      if (
        !view ||
        (waitingFor.option && select?.value !== waitingFor.option) ||
        (view === waitingFor.view && view.textContent === waitingFor.content)
      )
        return fallback('Waiting for Aeries to update this gradebook.');
      waitingFor = null;
      clearTimeout(errorTimer);
    }
    if (view) lastView = { view, content: view.textContent };
    if (detail && select && requested) {
      const match = reader.matchOption(select, requested);
      requested = null;
      if (!match) return fallback('Choose the class and term in the original menu.');
      if (!match.selected) return switchTo(select, match);
    }
    try {
      const prefs = await GradeTracking.prefs();
      const book = detail ? reader.detail(document) : null;
      const list = detail ? [] : await classes();
      if (current !== revision || !page.isConnected || who !== student()) return;
      if (detail ? !book : !list.length) return fallback('No supported gradebook found on this page.');
      const year = reader.schoolYear(document);
      const identity = who ? who + '|' + year : '';
      const track = book
        ? await GradeTracking.connect(
            identity,
            book,
            prefs.remember,
            () => current === revision && who === student()
          )
        : null;
      if (!book) await GradeTracking.decorate(identity, list, prefs.remember);
      if (current !== revision || !page.isConnected || who !== student()) return;
      if (page.shadowRoot && page.shadowRoot !== shadow) return;
      shadow = page.shadowRoot || page.attachShadow({ mode: 'open' });
      const link = document.createElement('link'),
        root = document.createElement('div');
      root.id = 'aeries-enhanced';
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('gradebook.css');
      const environment = {
        prefs,
        book,
        track,
        classes: list,
        dashboard,
        filter,
        showOriginal: show => { original.style.display = show ? '' : 'none'; },
        year,
        options: select ? [...select.options].map(o => ({ ...reader.course(o.text), selected: o.selected })) : [],
        open: (i, show) => openClass(list[i], show),
        back: () => location.assign(summaryURL),
        switchCourse: i => {
          filter = 'all';
          switchTo(select, select.options[i]);
        },
        retry: dashboard || detail ? refresh : () => location.reload(),
        download: () => GradeFiles.download(book),
        importFile: file => GradeFiles.preview(file, root, refresh),
      };
      link.onload = () => {
        if (revision !== current) return;
        try {
          GradeView.mount(root, environment);
        } catch {
          fallback('This layout could not be displayed.');
        }
      };
      link.onerror = () => {
        if (current === revision) restore();
      };
      shadow.replaceChildren(link, root, original);
      root.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault();
        ev.stopPropagation();
      });
    } catch (error) {
      if (revision === current)
        fallback(
          error.message.includes('grading method') ? error.message : 'The gradebook is not available yet.'
        );
    }
  }

  // Aeries can replace a gradebook in place after a menu change.
  const observer = new MutationObserver(changes => {
    const changedStudent = lastStudent !== student();
    const changedBook = changes.some(
      c =>
        (c.target.nodeType === 1 ? c.target : c.target.parentElement)?.closest(
          '[id$="_subGBS_upEverything"],[id$="_subGBS_assignmentsView"],.CardWithPeriod'
        ) ||
        [...c.addedNodes, ...c.removedNodes].some(
          n =>
            n.nodeType === 1 &&
            (n.matches(
              '#AeriesFullPageContent,.classesSection,[id$="_subGBS_assignmentsView"],.CardWithPeriod,[id$="_subGBS_upEverything"]'
            ) ||
              n.querySelector('.CardWithPeriod,[id$="_subGBS_assignmentsView"]'))
        )
    );
    if (!changedStudent && !changedBook) return;
    if (changedStudent) {
      requested = null;
      filter = 'all';
      waitingFor = detail ? lastView : null;
      lastStudent = student();
    }
    revision++;
    restore();
    clearTimeout(timer);
    timer = setTimeout(refresh, 200);
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener('pageshow', ev => {
    if (ev.persisted) refresh();
  });
  refresh();
})();
