const assert = require('node:assert/strict');
const test = require('node:test');
const {TAB_ITEMS} = require('./tabs');

test('main navigation exposes six unique tabs in the intended order', () => {
  assert.deepEqual(TAB_ITEMS.map(([key]) => key), [
    'home',
    'train',
    'fuel',
    'activity',
    'progress',
    'profile',
  ]);
  assert.equal(new Set(TAB_ITEMS.map(([, , label]) => label)).size, TAB_ITEMS.length);
});
