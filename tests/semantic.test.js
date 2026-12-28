const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const semanticIndex = require('../semantic.js');
const { descriptions, index, search } = require('../navigation.js');

const file = readFileSync(join(__dirname, '../model/potion.bin'));
const weights = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const rank = semanticIndex(weights, descriptions);
const names = [...descriptions.keys()];
const pages = index(names.map(name => ({ title: name, url: '/' + name })));

test('real quantized vectors retrieve pages without any spelling match', () => {
  for (const [query, expected] of [
    ['vaccines', 'immunizations'], ['telephone', 'contacts'], ['doctor', 'medical'],
    ['donate time', 'service hours'], ['clubs', 'activities and awards'],
    ['university application', 'college entrance requirements'],
  ]) {
    assert.deepEqual(search(pages, query), [], query);
    assert.equal(rank(query, names)[0], expected, query);
  }
});

test('service hours description supports meaning, including when other pages are present', () => {
  for (const query of ['volunteer hours', 'community service']) {
    assert.equal(rank(query, names)[0], 'service hours');
    assert.ok(!rank(query, ['grades', 'attendance', 'custom page']).includes('service hours'));
  }
});

test('semantic cutoff rejects unrelated queries', () => {
  for (const q of ['purple elephant', 'random hours', 'ice cream', 'pizza delivery', 'zxqvktp', 'space shuttle'])
    assert.deepEqual(rank(q, names), [], q);
});

test('cache reuses a page across queries, invalid assets fail closed', () => {
  let reads = 0;
  const cached = semanticIndex(weights, {
    has: name => descriptions.has(name),
    get(name) { reads++; return descriptions.get(name); },
  });
  cached('vaccines', ['immunizations']);
  cached('vaccine', ['immunizations', 'contacts']);
  assert.equal(reads, 2);
  assert.throws(() => semanticIndex(weights.slice(0, -1), descriptions), /Incomplete/);
});
