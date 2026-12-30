// Device-local preferences, grade comparisons and explicitly saved edits.
const GradeTracking = (() => {
  const defaults = {
    theme: 'light',
    scheme: 'class',
    accent: '#7154cb',
    zeros: false,
    original: false,
    remember: true,
  };
  const local = globalThis.chrome?.storage?.local;
  // Keep view preferences directly readable for live updates between tabs.
  async function protectedRecords(gradeStorage) {
    const result = await chrome.runtime.sendMessage({ gradeStorage });
    if (!result) throw new Error('Unable to open local grade storage.');
    return result;
  }
  async function readRecords(keys) {
    const data = await local.get(keys);
    const read = Object.fromEntries(Object.entries(data).filter(([, value]) => value?.sealed));
    if (Object.keys(read).length) Object.assign(data, await protectedRecords({ read }));
    return data;
  }
  async function saveRecord(key, value) {
    return local.set(await protectedRecords({ write: { [key]: value } }));
  }
  const prefix = 'aeries:';
  const prefs = async () => ({ ...defaults, ...(await local?.get('preferences'))?.preferences });
  const savePrefs = preferences => local?.set({ preferences });
  async function hash(parts) {
    const data = new TextEncoder().encode(JSON.stringify(parts));
    const result = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(result), b => b.toString(16).padStart(2, '0')).join('');
  }
  async function keyFor(student, course) {
    const period = course.period.replace(/^(period\s*|p)(?=\d)/i, '');
    if (!student || !course.term || !period || !course.name) return null;
    return prefix + (await hash([student, course.name.toLowerCase(), course.term.toLowerCase(), period]));
  }

  const saveColor = (key, value) => value ? local.set({ [key]: value }) : local.remove(key);

  function draftStore(key, saved, isCurrent) {
    if (!key) return null;
    return {
      get items() { return saved?.items || []; },
      // Check for another open tab's changes before replacing anything.
      save: items => navigator.locks.request('aeries-enhanced-drafts', async () => {
        const latest = (await readRecords(key))[key];
        if (!isCurrent() || items.length > GradeDrafts.limit) throw new Error();
        if (latest?.version !== saved?.version) {
          saved = latest;
          return false;
        }
        const next = items.length ? { version: crypto.randomUUID(), items } : null;
        if (next) await saveRecord(key, next);
        else await local.remove(key);
        saved = next;
        return true;
      }),
    };
  }

  // A renamed row with the same school ID remains the same assignment.
  async function observe(book, previous) {
    const scores = {},
      unread = [],
      changes = [];
    for (const group of book.groups) {
      for (const row of group.rows) {
        const id = await hash(row.id ? ['id', row.id] : [group.name, row.name]);
        if (Object.hasOwn(scores, id)) return null; // ambiguous identities
        row.key = id;
        scores[id] = [row.score, row.max];
        if (!previous) continue;
        const old = previous.scores[id];
        if (!old || previous.unread.includes(id)) unread.push(id);
        if (old && (row.score !== old[0] || row.max !== old[1])) changes.push({ id, old });
      }
    }
    if (previous && Object.keys(previous.scores).some(id => !Object.hasOwn(scores, id))) {
      // A teacher may remove work. Only accept a shorter list if it can still
      // account for the entire grade without any unexplained points.
      if (GradeMath.prepare(book) || book.groups.some(g => g.offset)) return null;
    }
    return {
      scores,
      unread,
      percent: book.percent,
      last: previous?.percent ?? null,
      changes,
      year: book.dates?.[0]?.slice(0, 4),
    };
  }

  async function connect(key, book, saved, isCurrent) {
    const empty = { unread: [], changes: [], last: null };
    if (!key) return empty;
    const year = book.dates?.[0]?.slice(0, 4);
    const previous = saved?.year === year ? saved : null;
    if (
      book.problem ||
      !book.groups.some(g => g.rows.length) ||
      book.groups.some(g => g.possible && !g.rows.length)
    )
      return empty;
    const snapshot = await observe(book, previous);
    if (!snapshot || !isCurrent()) return empty;
    await saveRecord(key, snapshot);
    return {
      ...snapshot,
      markRead: async id => {
        const current = (await readRecords(key))[key];
        if (current && current.year === year && isCurrent() && (await prefs()).remember) {
          current.unread = current.unread.filter(item => item !== id);
          await saveRecord(key, current);
        }
      },
    };
  }

  // Reuse one hash per course and one read. Colors work even when grade tracking is off.
  async function load(student, book, classes, enabled, isCurrent, school = '') {
    const keys = await Promise.all((book ? [book] : classes).map(c => keyFor(student, c)));
    const ids = keys.map(key => key && 'color:' + key);
    const dropKeys = await Promise.all((book?.groups || []).map(async g =>
      keys[0] && g.rules?.length ? 'drops:' + await hash([keys[0], g.name]) : null));
    const orderKey = !book && student ? 'order:' + await hash([student]) : null;
    const schoolKey = orderKey && 'gpa-school:' + orderKey;
    const gpaKeys = book ? [] : keys.map(key => key && 'gpa:' + key);
    const termStart = book?.dates?.[0] || student?.match(/\|(20\d\d)/)?.[1];
    const draftKey = book && keys[0] && termStart && 'drafts:' + keys[0] + ':' + termStart;
    const data = await readRecords([orderKey, schoolKey, draftKey, ...gpaKeys, ...ids, ...dropKeys, ...(enabled ? keys : [])].filter(Boolean));
    const colors = ids.map(key => ({ key, value: data[key] }));
    if (book) {
      const drops = dropKeys.map(key => ({
        useAeries: data[key] !== false,
        save: key && (on => on ? local.remove(key) : local.set({ [key]: false })),
      }));
      return { colors, drops, drafts: draftStore(draftKey, data[draftKey], isCurrent),
        track: await connect(enabled && keys[0], book, data[keys[0]], isCurrent) };
    }
    if (enabled) classes.forEach((c, i) => {
      const saved = data[keys[i]];
      if (!saved) return;
      if (saved.year && /\b20\d\d\b/.test(c.term) && !c.term.includes(saved.year)) return;
      c.count = saved.unread.length;
      c.last = saved.percent !== c.percent ? saved.percent : saved.last;
    });
    // Keep the original indices for links and colors. New classes follow the saved ones.
    const orderIds = await Promise.all(classes.map((c, i) => keys[i] || hash([c.name, c.term, c.period, c.teacher])));
    function sorted(ids = []) {
      const ranks = new Map(ids.map((key, i) => [key, i]));
      const rank = i => ranks.get(orderIds[i]) ?? ranks.size;
      return classes.map((_, i) => i).sort((a, b) => rank(a) - rank(b));
    }
    const order = sorted(data[orderKey]);
    function syncOrder(changes) {
      if (!changes[orderKey]) return;
      const next = sorted(changes[orderKey].newValue);
      if (next.every((id, i) => order[i] === id)) return;
      order.splice(0, order.length, ...next);
      return true;
    }
    const saveOrder = orderKey && (indices => indices
      ? local.set({ [orderKey]: indices.map(i => orderIds[i]) })
      : local.remove(orderKey));
    const gpaSchool = school || data[schoolKey]?.choice || '';
    const saveSchool = schoolKey && (choice => saveRecord(schoolKey, { choice }));
    classes.forEach((c, i) => {
      const picks = data[gpaKeys[i]];
      // Keep choices made before the calculator supported multiple schools.
      c.gpa = picks?.level ? { [school]: picks } : picks;
    });
    const saveGpa = i => gpaKeys[i] && saveRecord(gpaKeys[i], classes[i].gpa);
    return { colors, order, saveOrder, syncOrder, saveGpa, gpaSchool, saveSchool, detectedSchool: school };
  }
  return { defaults, prefs, savePrefs, observe, load, saveColor };
})();
