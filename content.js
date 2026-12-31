(async () => {
  // Ask before reading any student data.
  if (!(await chrome.storage.local.get('gradeAccess')).gradeAccess) {
    const host = document.createElement('div');
    const panel = host.attachShadow({ mode: 'open' });
    panel.innerHTML = `
      <style>
        section { background:#f5f5f7; color:#1d1d1f; font:15px/1.5 system-ui; padding:18px; border-bottom:1px solid #e2e2e6 }
        p { margin:6px 0 12px; max-width:72ch }
        button { padding:8px 12px; border:0; border-radius:6px; background:#0066cc; color:white; cursor:pointer; font:inherit }
        button + button { background:transparent }
        button + button, a { color:#0066cc }
      </style>
      <section><strong>Enable Aeries Enhanced?</strong>
        <p>To estimate grades and flag new work, this extension reads your name, school, classes, teacher details and scores from Aeries. It automatically reads your transcript for cumulative GPA without saving it. Grade comparisons, preferences and any drafts you save stay in this browser profile. The developer receives no student data.
        <a href="https://github.com/Person1782/aeries-extension/blob/main/PRIVACY.md" target="_blank" rel="noreferrer">Privacy policy</a></p>
        <button type="button" id="allow">Enable Aeries Enhanced</button>
        <button type="button">Keep original</button>
      </section>`;
    const target = document.querySelector('.classesSection, #AeriesFullPageContent');
    if (!target) return;
    target.prepend(host);
    const accepted = await new Promise(resolve => {
      panel.addEventListener('click', event => {
        if (event.isTrusted && event.target.tagName === 'BUTTON') resolve(event.target.id === 'allow');
      });
    });
    host.remove();
    if (!accepted) return;
    await chrome.storage.local.set({ gradeAccess: true });
  }
  const reader = AeriesReader;
  const styles = fetch(chrome.runtime.getURL('gradebook.css'))
    .then(r => r.ok ? r.text() : null)
    .then(css => css && new CSSStyleSheet().replace(css))
    .catch(() => null);
  const dashboard = /Dashboard\.aspx$/i.test(location.pathname);
  const detail = /GradebookDetails\.aspx$/i.test(location.pathname);
  const student = (doc = document) => doc.querySelector('.StudentName')?.textContent.trim() || '';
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
  let waitingFor, lastStudent = student(), errorTimer, lastView, syncSettings;
  chrome.storage.local.onChanged.addListener(changes => syncSettings?.(changes));

  // Aeries positions dashboard widgets on resize, even when only Classes changed size.
  const layout = dashboard ? new ResizeObserver(() => window.dispatchEvent(new Event('resize'))) : null;

  // Keep Aeries' own layout box and project its original controls into it on demand.
  const original = document.createElement('slot');
  function restore() {
    syncSettings = null;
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
    notice.style.cssText = 'padding:12px;background:#f5f5f7;color:#1d1d1f;font:15px system-ui';
    notice.append('Aeries Enhanced · ' + problem + ' ', retry);
    parent.prepend(notice);
  }

  async function readPage(url) {
    const response = await fetch(url, {
      mode: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Could not load the Aeries page.');
    return new DOMParser().parseFromString(await response.text(), 'text/html');
  }

  async function classes() {
    let doc = document;
    let list = reader.summary(doc);
    if (!list.length && dashboard) {
      doc = await readPage(summaryURL);
      const returned = student(doc);
      if (returned && returned !== student()) throw new Error('Student changed.');
      list = reader.summary(doc);
    }
    const header = reader.studentInfo(document);
    const info = doc === document ? header : reader.studentInfo(doc);
    return {
      list,
      school: header.school || info.school || '',
      grade: header.grade ?? info.grade,
      year: reader.schoolYear(document) || (doc === document ? '' : reader.schoolYear(doc)),
    };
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
      // Let Aeries install its menu handler before asking it to load another class.
      if (!match?.selected && document.readyState !== 'complete') {
        window.addEventListener('load', () => { if (current === revision) refresh(); }, { once: true });
        return;
      }
      requested = null;
      if (!match) return fallback('Choose the class and term in the original menu.');
      if (!match.selected) return switchTo(select, match);
    }
    try {
      const [prefs, summary] = await Promise.all([GradeTracking.prefs(), detail ? {} : classes()]);
      const { list = [], school, year = reader.schoolYear(document) } = summary;
      if (current !== revision || !page.isConnected || who !== student()) return;
      const book = detail ? reader.detail(document) : null;
      if (detail ? !book : !list.length) return fallback('No supported gradebook found on this page.');
      const identity = who ? who + '|' + year : '';
      const saved = await GradeTracking.load(
        identity, book, list, prefs.remember, () => current === revision && who === student(), school
      );
      const sheet = await styles;
      if (!sheet || current !== revision || !page.isConnected || who !== student()) return;
      if (page.shadowRoot && page.shadowRoot !== shadow) return;
      shadow = page.shadowRoot || page.attachShadow({ mode: 'open' });
      shadow.adoptedStyleSheets = [sheet];
      const root = document.createElement('div');
      root.id = 'aeries-enhanced';
      const environment = {
        prefs,
        ...saved,
        book,
        classes: list,
        grade: summary.grade,
        dashboard,
        filter,
        showOriginal: show => { original.style.display = show ? '' : 'none'; },
        year,
        transcript: async () => {
          if (!who || who !== student() || current !== revision) return null;
          const doc = await readPage(new URL('Transcripts.aspx', location.href));
          if (student(doc) !== who || who !== student() || current !== revision) return null;
          return reader.transcript(doc);
        },
        options: select ? [...select.options].map(o => ({ ...reader.course(o.text), selected: o.selected })) : [],
        open: (i, show) => openClass(list[i], show),
        back: () => location.assign(summaryURL),
        switchCourse: i => {
          filter = 'all';
          switchTo(select, select.options[i]);
        },
        retry: dashboard || detail ? refresh : () => location.reload(),
      };
      shadow.replaceChildren(root, original);
      syncSettings = GradeView.mount(root, environment);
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
  const data = '[id$="_subGBS_upEverything"],[id$="_subGBS_assignmentsView"],[id$="_subGBS_dlGN"],.CardWithPeriod';
  const containers = '#AeriesFullPageContent,.classesSection,' + data;
  const observer = new MutationObserver(changes => {
    const changedStudent = lastStudent !== student();
    const changedBook = changes.some(
      c =>
        (c.target.nodeType === 1 ? c.target : c.target.parentElement)?.closest(data) ||
        [...c.addedNodes, ...c.removedNodes].some(
          n => n.nodeType === 1 && (n.matches(containers) || n.querySelector(containers))
        )
    );
    if (!changedStudent && !changedBook) return;
    if (changedStudent && lastStudent) {
      requested = null;
      filter = 'all';
      waitingFor = detail ? lastView : null;
      lastStudent = student();
    }
    revision++;
    restore();
    clearTimeout(timer);
    timer = setTimeout(refresh, 32);
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener('pageshow', ev => {
    if (ev.persisted) refresh();
  });
  refresh();
})();
