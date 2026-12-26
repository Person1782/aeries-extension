// Device-local comparisons only. Keep the latest observation, not grade history.
// No student names, emails, course titles or assignment text go into storage.
const GradeTracking = (() => {
  const defaults = {
    theme: 'light',
    zeros: false,
    original: false,
    remember: true,
    developer: false,
  };
  const local = globalThis.chrome?.storage?.local;
  const prefix = 'aeries:';
  const prefs = async () => ({ ...defaults, ...(await local?.get('preferences'))?.preferences });
  const savePrefs = preferences => local?.set({ preferences });
  async function clear() {
    if (!local) return;
    const keys = Object.keys(await local.get(null)).filter(key => key.startsWith(prefix));
    await local.remove(keys);
  }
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

  async function connect(student, book, enabled, isCurrent) {
    const empty = { unread: [], changes: [], last: null };
    if (!local || !enabled) return empty;
    const key = await keyFor(student, book);
    if (!key) return empty;
    const saved = (await local.get(key))[key];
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
    await local.set({ [key]: snapshot });
    return {
      ...snapshot,
      markRead: async id => {
        const current = (await local.get(key))[key];
        if (current && current.year === year && isCurrent() && (await prefs()).remember) {
          current.unread = current.unread.filter(item => item !== id);
          await local.set({ [key]: current });
        }
      },
    };
  }

  async function decorate(student, classes, enabled) {
    if (!local || !enabled || !student) return;
    const keys = await Promise.all(classes.map(c => keyFor(student, c)));
    const snapshots = await local.get(keys.filter(Boolean));
    classes.forEach((c, i) => {
      const saved = snapshots[keys[i]];
      if (!saved) return;
      if (saved.year && /\b20\d\d\b/.test(c.term) && !c.term.includes(saved.year)) return;
      c.count = saved.unread.length;
      c.last = saved.percent !== c.percent ? saved.percent : saved.last;
    });
  }
  return { defaults, prefs, savePrefs, clear, observe, connect, decorate };
})();
