'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { checkItemsShape } = require('../lib/save');

const mk = (n) => Array.from({ length: n }, (_, i) => ({ prompt: 'q' + i }));

test('an activity holds up to 500 items', () => {
  assert.strictEqual(checkItemsShape(mk(120)), null);
  assert.strictEqual(checkItemsShape(mk(121)), null);
  assert.strictEqual(checkItemsShape(mk(500)), null);
  assert.strictEqual(checkItemsShape(mk(501)), 'an activity holds at most 500 questions');
  assert.ok(checkItemsShape([]));
});
