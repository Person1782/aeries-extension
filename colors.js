// Match subjects, including common abbreviated gradebook titles. Students can override any match.
const GradeColors = (() => {
  const palette = {
    Red: '#d93c4a', Orange: '#eb8023', Gold: '#dba414', Green: '#179358', Teal: '#138b90',
    Blue: '#3169d9', Indigo: '#5354cc', Purple: '#894dce', Pink: '#cf468a', Slate: '#667992',
  };
  const subjects = [
    [/\b(comp(uter)?\s*sci|cs[ap]?\b|programming|coding|robotics|engin|engr|pltw)/i, 'Teal'],
    [/\b(hist|soc(ial)?\s*stud|geog|gov|civics|econ|apush|apwh|whap|euro)/i, 'Orange'],
    [/\b(math|alg(ebra)?(?=\d|\b)|geo(m|metry)?\b|trig|pre[- ]?calc|calc|stat(s|istics)?\b|apcalc)/i, 'Red'],
    [/\b(sci|bio|chem|physics|phys\s*sci|anatomy|environmental|apes\b)/i, 'Green'],
    [/\b(span|french|fran|mandarin|chin(ese)?\b|japan|german|italian|latin|asl\b|world lang|foreign lang)/i, 'Purple'],
    [/\b(eng(lish)?(?=\b|\d)|e(9|1[0-2])h?\b|ela\b|lang(uage)? arts|literature|lit\b|ap\s*lang|writing)/i, 'Blue'],
    [/\b(art|music|band|choir|design|drama|theat|dance|orchestra|photo)/i, 'Pink'],
    [/\b(p\.?e\b|physical ed|health|fitness|athletic)/i, 'Gold'],
  ];
  const defaultColor = name => palette[subjects.find(([re]) => re.test(name))?.[1] || 'Indigo'];
  const valid = value => /^#[\da-f]{6}$/i.test(value);
  const schemes = { class: 'By class', classic: 'Classic', cobalt: 'Cobalt', navy: 'Navy', custom: 'Custom' };

  function bind(root, env, saveSettings) {
    const { book, prefs, colors = [{}] } = env;
    const courses = book ? [book] : env.classes;
    const defaults = courses.map(c => defaultColor(c.name));
    const color = i => valid(colors[i].value) ? colors[i].value : defaults[i];
    let index = 0;

    function paint() {
      root.dataset.scheme = prefs.scheme;
      const fixed = { navy: '#108685', cobalt: palette.Blue, custom: prefs.accent }[prefs.scheme];
      const tint = (el, i) => el.style.setProperty('--course', valid(fixed) ? fixed : color(i));
      if (book) tint(root, 0);
      else root.querySelectorAll('.course').forEach(el => tint(el, +el.dataset.course));
      const controls = root.querySelector('#colors');
      if (!controls) return;
      if (!controls.firstChild) setup(controls);
      controls.querySelector('#scheme').value = prefs.scheme;
      const accent = controls.querySelector('#accent');
      accent.hidden = prefs.scheme !== 'custom';
      accent.value = prefs.accent;
      const selected = color(index);
      controls.style.setProperty('--course', selected);
      controls.querySelector('#customColor').value = selected;
      controls.querySelectorAll('[data-color]').forEach(el =>
        el.setAttribute('aria-pressed', String(el.dataset.color === selected)));
      controls.querySelector('#resetColor').disabled = !colors[index].value;
      controls.querySelector('small').textContent = !env.demo && !colors[index].key
        ? 'Aeries did not identify this class. Changes last until reload.'
        : prefs.scheme !== 'class' ? 'Picking a color switches the scheme to By class.' : '';
    }

    function choose(value, save = true) {
      const item = colors[index];
      item.value = value;
      if (prefs.scheme !== 'class') {
        prefs.scheme = 'class';
        saveSettings();
      }
      paint();
      if (save && item.key) GradeTracking.saveColor(item.key, value).catch(() => {
        const status = root.querySelector('#colors small');
        if (status) status.textContent = 'Could not save this color on this browser.';
      });
    }

    function setup(box) {
      const swatches = Object.entries(palette).map(([name, hex]) =>
        `<button type="button" aria-label="${name}" title="${name}" data-color="${hex}" style="background:${hex}"></button>`
      ).join('');
      box.innerHTML = `<div class="scheme"><label for="scheme">Color scheme</label>
        <input type="color" id="accent" aria-label="Custom accent"><select id="scheme"></select></div>
        <details><summary>${book ? 'Change class color' : 'Class colors'}</summary>
          <div class="color-picker">
            ${book ? '<strong></strong>' : '<select aria-label="Choose class"></select>'}
            <div class="swatches">${swatches}</div>
            <div class="color-actions"><label><input type="color" id="customColor">Custom color</label>
              <button type="button" class="link" id="resetColor">Reset to default</button></div>
            <small role="status"></small>
          </div>
        </details>`;
      const scheme = box.querySelector('#scheme');
      for (const [id, name] of Object.entries(schemes)) scheme.add(new Option(name, id));
      scheme.onchange = () => {
        prefs.scheme = scheme.value;
        paint();
        saveSettings();
      };
      const accent = box.querySelector('#accent');
      accent.oninput = () => { prefs.accent = accent.value; paint(); };
      accent.onchange = saveSettings;
      if (book) box.querySelector('strong').textContent = book.name;
      else {
        const select = box.querySelector('.color-picker select');
        courses.forEach((c, i) => select.add(new Option(
          [c.name, c.term, c.period].filter(Boolean).join(' · '), i, false, index === i)));
        select.onchange = () => { index = +select.value; paint(); };
      }
      box.querySelector('.swatches').onclick = ev => {
        if (ev.target.dataset.color) choose(ev.target.dataset.color);
      };
      const custom = box.querySelector('#customColor');
      custom.oninput = () => choose(custom.value, false);
      custom.onchange = () => choose(custom.value);
      box.querySelector('#resetColor').onclick = () => choose(null);
    }

    // Repaint other open tabs without replacing draft inputs or resetting scroll.
    function sync(changes) {
      const updated = changes.preferences?.newValue;
      let dirty = false;
      if (updated && (updated.scheme !== prefs.scheme || updated.accent !== prefs.accent)) {
        prefs.scheme = updated.scheme || 'class';
        prefs.accent = updated.accent || GradeTracking.defaults.accent;
        dirty = true;
      }
      for (const c of colors) {
        if (changes[c.key] && c.value !== changes[c.key].newValue) {
          c.value = changes[c.key].newValue;
          dirty = true;
        }
      }
      if (dirty) paint();
    }
    return { paint, sync };
  }
  return { bind, defaultColor };
})();
