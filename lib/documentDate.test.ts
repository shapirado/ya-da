import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentDate } from './morning.ts';

test('documentDate: a bank transfer is invoiced today, other methods on the payment date', () => {
  assert.equal(documentDate('bank', '2026-12-01', '2026-12-11'), '2026-12-11');
  assert.equal(documentDate('bit', '2026-12-01', '2026-12-11'), '2026-12-01');
  assert.equal(documentDate('paybox', '', '2026-12-11'), '2026-12-11');
});
