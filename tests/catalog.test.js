const { test } = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../catalog.js');

test('2026–27 snapshot includes the district directory and all nine UC lists', () => {
  assert.equal(catalog.year, '2026-27');
  assert.equal(catalog.district.length, 344);
  assert.equal(new Set(catalog.district.map(r => r[1]).filter(Boolean)).size, 329);
  const counts = {};
  for (const school of Object.keys(catalog.schools)) {
    const rows = catalog.uc.filter(r => r[0].split(' ').includes(school));
    counts[school] = [rows.length, rows.filter(r => r[2]).length];
  }
  assert.deepEqual(counts, {
    AHS: [198, 36], IHS: [169, 25], KHS: [169, 23], MSJHS: [150, 33], WHS: [173, 27],
    RHS: [73, 0], Vista: [77, 0], COIL: [96, 19], FACE: [34, 0],
  });
});
