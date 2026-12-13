import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODE_PATTERN, newCode } from './shortCode.ts';

test('newCode: 6 characters without look-alikes, valid for the route', () => {
  for (let i = 0; i < 200; i++) {
    const c = newCode();
    assert.equal(c.length, 6);
    assert.match(c, /^[a-km-zA-HJ-NP-Z2-9]+$/);
    assert.match(c, CODE_PATTERN);
  }
});

test('newCode: different values on repeat calls', () => {
  const codes = new Set(Array.from({ length: 500 }, () => newCode()));
  assert.ok(codes.size > 495);
});
