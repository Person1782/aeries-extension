const PageSearch = (() => {
  const read = () => Navigation.index(AeriesReader.navigation(document));
  const student = () => document.querySelector('.StudentName')?.textContent.trim();

  function bind(box) {
    const input = box.querySelector('input');
    const panel = box.querySelector('.page-results');
    const list = box.querySelector('[role=listbox]');
    const status = box.querySelector('[role=status]');
    let pages, who, results = [], selected = -1, timer, revision = 0;
    function refresh() {
      if (!input.isConnected || who !== student()) {
        input.value = '';
        input.blur();
        return stop();
      }
      const next = read();
      if (next.length === pages.length && next.every((p, i) =>
        p.link === pages[i].link && p.url === pages[i].url && p.title === pages[i].title)) return;
      pages = next;
      if (!panel.hidden) update();
    }
    const observer = new MutationObserver(refresh);

    function select(index) {
      list.children[selected]?.setAttribute('aria-selected', 'false');
      selected = index;
      const option = list.children[index];
      if (!option) return input.removeAttribute('aria-activedescendant');
      option.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }

    function close() {
      revision++;
      clearTimeout(timer);
      select(-1);
      results = [];
      list.replaceChildren();
      panel.hidden = true;
      status.textContent = '';
      input.setAttribute('aria-expanded', 'false');
    }
    function stop() {
      observer.disconnect();
      window.removeEventListener('resize', refresh);
      close();
      pages = null;
    }

    function append(matches) {
      // Never replace or reorder a result under the keyboard or pointer.
      for (const page of matches) {
        if (results.length === 6) break;
        if (results.includes(page)) continue;
        const i = results.length;
        results.push(page);
        const option = document.createElement('div');
        option.id = 'page-option-' + i;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.textContent = page.title;
        if (page.description) {
          const detail = document.createElement('small');
          detail.textContent = page.description;
          option.append(detail);
        }
        option.onclick = () => open(page);
        list.append(option);
      }
      panel.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      status.textContent = results.length ? results.length + ' matching pages' : 'No results';
    }

    function update() {
      close();
      const query = Navigation.normalize(input.value);
      if (!query || !who || !pages) return;
      append(Navigation.search(pages, query));
      if (results.length === 6 || results[0]?.name.startsWith(query) ||
          query.length < 3 || !/^[a-z ]+$/i.test(input.value) ||
          Navigation.normalize(who).split(' ').some(word => word && query.split(' ').includes(word))) return;

      // Only static catalog keys and a short, typed page query leave this isolated view.
      const names = [...new Set(pages.filter(p => p.description).map(p => p.name))];
      if (!names.length) return;
      if (!results.length) status.textContent = 'Searching pages…';
      const current = revision;
      timer = setTimeout(async () => {
        let hits = [];
        try {
          hits = await chrome.runtime.sendMessage({ type: 'page-search', query, names }) || [];
        } catch { /* The local spelling results remain usable without the worker. */ }
        if (current !== revision || !input.isConnected || who !== student()) return;
        append(hits.flatMap(name => pages.filter(p => p.name === name)));
      }, 160);
    }

    function open(page) {
      // Never follow a stale URL or synthesize a route. Let Aeries handle its own link.
      if (!page || !who || who !== student() || !read().some(p =>
        p.link === page.link && p.url === page.url && p.title === page.title)) return close();
      input.value = '';
      input.blur();
      page.link.click();
    }

    input.onfocus = () => {
      who = student();
      pages = read();
      window.addEventListener('resize', refresh);
      observer.observe(document.body, { subtree: true, childList: true, characterData: true,
        attributes: true, attributeFilter: ['href', 'download', 'role', 'aria-label', 'class', 'style', 'disabled', 'hidden', 'inert', 'aria-hidden', 'aria-disabled'] });
      update();
    };
    input.onblur = stop;
    input.oninput = e => {
      e.stopPropagation();
      if (!e.isComposing) update();
    };
    input.onkeyup = e => e.stopPropagation();
    input.onclick = () => { if (panel.hidden) update(); };
    list.onmousedown = e => e.preventDefault(); // Keep focus while clicking an option.
    input.onkeydown = e => {
      e.stopPropagation();
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        open(results[Math.max(0, selected)]);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (panel.hidden) update();
        const n = results.length;
        if (n) select(e.key === 'ArrowDown' ? (selected + 1) % n : selected < 1 ? n - 1 : selected - 1);
      }
    };
  }
  return { bind };
})();
