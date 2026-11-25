import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logRow, toPaymentLog } from './morningLog.ts';
import type { MorningLogRow } from './types.ts';

const base = { method: 'POST' as const, path: '/documents', request: { a: 1 }, ms: 12 };

test('logRow ok receipt', () => {
  const r = logRow({ ...base, action: 'create_receipt', status: 201, body: { id: 'd1', number: 5, url: { he: 'h' } } });
  assert.equal(r.ok, true);
  assert.equal(r.document_id, 'd1');
  assert.equal(r.document_number, '5');
  assert.equal(r.document_url, 'h');
  assert.equal(r.error, null);
});

test('logRow receipt url shapes', () => {
  assert.equal(logRow({ ...base, action: 'create_receipt', status: 201, body: { id: 'd', url: { origin: 'o' } } }).document_url, 'o');
  assert.equal(logRow({ ...base, action: 'create_receipt', status: 201, body: { id: 'd', url: 's' } }).document_url, 's');
});

test('logRow failed', () => {
  const r = logRow({ ...base, action: 'update_client', method: 'PUT', path: '/clients/x', status: 400, body: { errorMessage: 'bad email' } });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'bad email');
});

test('logRow keeps raw text', () => {
  const r = logRow({ ...base, action: 'create_receipt', status: 502, body: null, rawText: '<html>' });
  assert.deepEqual(r.response, { raw: '<html>' });
  assert.equal(r.ok, false);
});

test('logRow from thrown error', () => {
  const r = logRow({ ...base, action: 'create_client', path: '/clients', status: null, body: null, error: 'fetch failed' });
  assert.equal(r.ok, false);
  assert.equal(r.status, null);
  assert.equal(r.error, 'fetch failed');
});

test('logRow create_client payer', () => {
  const r = logRow({ ...base, action: 'create_client', path: '/clients', status: 200, body: { id: 'c9' }, ctx: { source: 'new_child', summary: 'x' } });
  assert.equal(r.payer_id, 'c9');
  assert.equal(r.source, 'new_child');
  assert.equal(r.document_id, null);
});

const row = (payment: MorningLogRow['payment']): MorningLogRow => ({
  id: 3, created_at: '2026-11-25T10:00:00Z', action: 'create_receipt', method: 'POST', path: '/documents', ok: true, status: 201,
  error: null, duration_ms: 5, source: 'scanner', payer_id: 'p1', child_id: null, summary: null, payment,
  document_id: 'd1', document_number: '77', document_url: 'u', request: null, response: null,
});

test('toPaymentLog maps payment', () => {
  const p = toPaymentLog(row({ paid_at: '2026-11-24', raw_name: 'גילי', amount: 300, method: 'bit', note: null, reference: 'R1', allocations: [{ child_activity_id: 7, amount: 300 }] }));
  assert.equal(p.amount, 300);
  assert.equal(p.reference, 'R1');
  assert.equal(p.allocations?.length, 1);
  assert.equal(p.morning_document_number, '77');
  assert.equal(p.paid_at, '2026-11-24');
  assert.equal(p.payer_id, 'p1');
  assert.equal(p.id, '3');
});

test('toPaymentLog tolerates missing payment', () => {
  const p = toPaymentLog(row(null));
  assert.equal(p.amount, 0);
  assert.deepEqual(p.allocations, []);
  assert.equal(p.reference, null);
});
