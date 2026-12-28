const { test } = require('node:test');
const assert = require('node:assert/strict');
const { index, normalize, search } = require('../navigation.js');

const pages = index(['Service Learning Organizations', 'Office Hours', 'Service Hours', 'Grades',
  'Gradebook Details', 'Gradebook', 'Student Forms'].map(title => ({ title, url: '/' + title })));
const find = query => search(pages, normalize(query)).map(item => item.title);

test('typos, alternate wording and both together work without a model', () => {
  for (const query of ['servce hours', 'sevrice hours', 'service houurs', 'volunteer hours',
    'COMMUNITY service', 'volunter hours', 'vólunteer–hours']) {
    assert.equal(find(query)[0], 'Service Hours', query);
  }
});

test('title beats prefix, then other matches, including for locally named pages', () => {
  assert.deepEqual(find('gradebook').slice(0, 2), ['Gradebook', 'Gradebook Details']);
  assert.equal(find('grades')[0], 'Grades');
  assert.equal(find('student f')[0], 'Student Forms');
  assert.equal(find('studnet forms')[0], 'Student Forms');
});

test('all terms must match and URLs are unique', () => {
  for (const query of ['', '   !!!', 'random hours', 'pizza delivery', 'zxqvktp']) assert.deepEqual(find(query), []);
  const menu = index([{ title: 'Service Hours', url: '/x' }, { title: 'Volunteer Hours', url: '/x' }]);
  assert.equal(menu.length, 1);
  assert.deepEqual(search(pages.filter(p => p.name !== 'service hours'), 'volunteer hours'), []);
});

test('prefer Hours when both portal names exist and preserve the real label when only Learning exists', () => {
  const labels = index([{ title: 'Service Learning', url: '/a' }, { title: 'Service Hours', url: '/b' }]);
  for (const query of ['servce hours', 'volunteer hours', 'volunter hours', 'community service']) {
    assert.equal(search(labels, query)[0].title, 'Service Hours');
    assert.equal(search(labels.slice(0, 1), query)[0].title, 'Service Learning');
  }
});
