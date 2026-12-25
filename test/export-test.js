const { describe, it } = require('node:test');
const assert = require('node:assert');
const ret = require('..');
const { reconstruct, types } = ret;

describe('Exports', () => {
  it('Exposes tokenizer and named helpers', () => {
    assert.strictEqual(typeof ret, 'function');
    assert.strictEqual(ret.types, types);
    assert.strictEqual(ret.reconstruct, reconstruct);
  });
});
