import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toInvoiceView } from './invoice.ts';

// document 1592, as Morning's own panel shows it
const base = {
  id: 'd1', number: 1592, type: 320, status: 1, documentDate: '2026-12-01', creationDate: 1796108760,
  amount: 577, vat: 88.02, vatRate: 0.18,
  client: { id: 'c1', name: 'לקוחה לדוגמה (ילדה)', phone: '050-0000000' },
  payment: [{ type: 4, date: '2026-12-01', price: 577 }],
  url: { he: 'https://x/he' },
};
const lines = (a: number, b: number) => [
  { description: 'חוג, אוקטובר 2026', quantity: 1, price: a },
  { description: 'חוג, נובמבר 2026', quantity: 1, price: b },
];

test('toInvoiceView: 1592 with line prices before VAT', () => {
  const v = toInvoiceView({ ...base, income: lines(209.32, 279.66) });
  assert.equal(v.typeLabel, 'חשבונית מס / קבלה');
  assert.equal(v.statusLabel, 'מסמך סגור');
  assert.equal(v.number, '1592');
  assert.equal(v.date, '2026-12-01');
  assert.equal(v.createdAt, new Date(1796108760 * 1000).toISOString());
  assert.deepEqual(v.lines.map((l) => l.price), [209.32, 279.66]);
  assert.equal(v.net, 488.98);
  assert.equal(v.vat, 88.02);
  assert.equal(v.vatPercent, 18);
  assert.equal(v.total, 577);
  assert.equal(v.clientName, base.client.name);
  assert.equal(v.clientPhone, '050-0000000');
  assert.deepEqual(v.payments, [{ label: 'העברה בנקאית', detail: '', date: '2026-12-01', price: 577 }]);
  assert.equal(v.url, 'https://x/he');
});

test('toInvoiceView: 1592 with line prices including VAT', () => {
  const v = toInvoiceView({ ...base, income: lines(247, 330) });
  assert.deepEqual(v.lines.map((l) => l.price), [209.32, 279.66]);
});

test('toInvoiceView: line prices that match neither sum are shown as returned', () => {
  assert.deepEqual(toInvoiceView({ ...base, income: lines(100, 100) }).lines.map((l) => l.price), [100, 100]);
});

test('toInvoiceView: VAT worked out from the rate, given as a fraction or a percent', () => {
  for (const vatRate of [0.18, 18]) {
    const v = toInvoiceView({ ...base, vat: undefined, vatRate, income: [] });
    assert.equal(v.vat, 88.02);
    assert.equal(v.net, 488.98);
    assert.equal(v.vatPercent, 18);
  }
});

test('toInvoiceView: the rate worked out from the VAT', () => {
  assert.equal(toInvoiceView({ ...base, vatRate: undefined }).vatPercent, 18);
});

test('toInvoiceView: no VAT information → no net/VAT rows, lines untouched', () => {
  const v = toInvoiceView({ ...base, vat: undefined, vatRate: undefined, income: lines(247, 330) });
  assert.equal(v.net, null);
  assert.equal(v.vat, null);
  assert.deepEqual(v.lines.map((l) => l.price), [247, 330]);
});

test('toInvoiceView: missing parts and unknown codes', () => {
  const v = toInvoiceView({ id: 'x', type: 9999, status: 77, payment: [{ type: 99, price: 5 }] });
  assert.equal(v.typeLabel, 'מסמך');
  assert.equal(v.statusLabel, '');
  assert.equal(v.total, null);
  assert.deepEqual(v.lines, []);
  assert.equal(v.clientName, '');
  assert.equal(v.payments[0].label, '');
  assert.equal(v.createdAt, null);
  assert.equal(v.url, null);
  assert.doesNotThrow(() => toInvoiceView(null));
});

test('toInvoiceView: payment apps, and a creation date without a time', () => {
  const v = toInvoiceView({ ...base, creationDate: '2026-12-01', payment: [{ type: 10, appType: 1, price: 1 }, { type: 10, appType: 3, price: 1 }] });
  assert.deepEqual(v.payments.map((p) => p.detail), ['ביט', 'פייבוקס']);
  assert.equal(v.createdAt, null);
});
