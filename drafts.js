// A draft contains just the edits. Never restore a copy of an old gradebook.
const GradeDrafts = (() => {
  const limit = 3;
  const key = row => row.id ? 'id:' + row.id : JSON.stringify([row.name, row.due || '']);
  const score = row => ({ score: row.score, max: row.max, excluded: !!row.excluded });
  const addedRow = row => ({ added: true, name: row.name, ...score(row) });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const changed = (row, base) => !base || row.score !== base.score || row.max !== base.max ||
    !!row.excluded !== !!base.excluded;

  function capture(book, draft) {
    const edits = [];
    draft.groups.forEach((g, i) => {
      const base = book.groups[i];
      if (g.added) {
        edits.push({ category: { added: true, name: g.name, weight: g.weight, earned: 0, possible: 0,
          rows: g.rows.map(addedRow) } });
        return;
      }
      const group = g.name;
      g.rows.forEach((row, j) => {
        if (row.added) return edits.push({ group, add: addedRow(row) });
        if (changed(row, base.rows[j])) edits.push({ group, key: key(row), name: row.name,
          before: score(base.rows[j]), after: score(row), factor: row.factor ?? 1 });
      });
      for (const field of ['weight', 'offset']) {
        if (!same(g[field], base[field]))
          edits.push({ group, field, before: base[field], after: structuredClone(g[field]) });
      }
      if (g.rule?.count !== base.rule?.count)
        edits.push({ group, written: g.rule.written.count, before: g.rule.aeriesCount });
    });
    return edits;
  }

  function restore(book, edits) {
    const draft = structuredClone(book);
    const skipped = [], changed = [];
    const groups = new Map(), rows = new Map();
    // Duplicate names or IDs have no safe match. Index once, even for a large set of edits.
    for (const g of draft.groups) {
      groups.set(g.name, groups.has(g.name) ? null : g);
      const index = new Map();
      for (const r of g.rows) {
        const id = key(r);
        index.set(id, index.has(id) ? null : r);
      }
      rows.set(g, index);
    }
    for (const edit of edits) {
      if (edit.category) {
        draft.groups.push(structuredClone(edit.category));
        continue;
      }
      const group = groups.get(edit.group);
      if (!group) skipped.push(edit.name || edit.group);
      else if (edit.add) group.rows.push(structuredClone(edit.add));
      else if (edit.field) {
        if (same(group[edit.field], edit.before)) group[edit.field] = structuredClone(edit.after);
        else skipped.push(edit.group + (edit.field === 'weight' ? ' weight' : ' totals'));
      } else if (edit.written != null) {
        if (group.rule?.aeriesCount === edit.before && group.rule.written.count === edit.written)
          group.rule.count = edit.written;
        else skipped.push(edit.group + ' drop rules');
      } else {
        const row = rows.get(group).get(edit.key);
        // Never guess if an assignment disappeared, became ambiguous or changed scale.
        if (!row || row.max !== edit.before.max || !!row.excluded !== edit.before.excluded ||
            (row.factor ?? 1) !== edit.factor) {
          skipped.push(edit.name);
          continue;
        }
        if (row.score !== edit.before.score && row.score !== edit.after.score)
          changed.push({ name: row.name, actual: score(row), saved: edit.after });
        Object.assign(row, edit.after);
      }
    }
    return { draft, skipped, changed };
  }

  return { limit, capture, restore, changed };
})();
if (typeof module !== 'undefined') module.exports = GradeDrafts;
