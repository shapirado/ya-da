import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanContactName, normPhone, phoneDigits, rankClients, treatmentQuantity, unitPriceFor } from './treatments.ts';

test('cleanContactName: drops the מטופל/ת tag', () => {
  assert.equal(cleanContactName('שירה מטופלת'), 'שירה');
  assert.equal(cleanContactName('דן כהן מטופל'), 'דן כהן');
  assert.equal(cleanContactName('מטופלת - רות'), 'רות');
  assert.equal(cleanContactName('נועה (מטופלת)'), 'נועה');
  assert.equal(cleanContactName('מטופלתי'), 'מטופלתי'); // only the whole word
  assert.equal(cleanContactName(null), '');
});

test('phone: +972 and local forms', () => {
  assert.equal(phoneDigits('+972 50-444-4040'), '0504444040');
  assert.equal(normPhone('+972 50-444-4040'), '050-4444040');
  assert.equal(normPhone('050-4444040'), '050-4444040');
  assert.equal(normPhone('03-1234567'), '031234567');
  assert.equal(normPhone(''), '');
});

test('rankClients: once each, phone matches first', () => {
  const hits = [
    { id: 'a', name: 'שירה לוי', phone: '052-1111111', email: '' },
    { id: 'b', name: 'שירה כהן', phone: '+972504444040', email: '' },
    { id: 'a', name: 'שירה לוי', phone: '052-1111111', email: '' },
  ];
  const r = rankClients(hits, '050-4444040');
  assert.deepEqual(r.map((c) => [c.id, c.phoneMatch]), [['b', true], ['a', false]]);
  assert.deepEqual(rankClients(hits, '').map((c) => c.phoneMatch), [false, false]);
});

test('treatmentQuantity: whole multiples of the item price', () => {
  assert.deepEqual(treatmentQuantity(700, 350), { quantity: 2, exact: true });
  assert.deepEqual(treatmentQuantity(350, 350), { quantity: 1, exact: true });
  assert.deepEqual(treatmentQuantity(1050, 350), { quantity: 3, exact: true });
});

test('treatmentQuantity: anything else is one treatment at the amount paid', () => {
  assert.deepEqual(treatmentQuantity(500, 350), { quantity: 1, exact: false });
  assert.deepEqual(treatmentQuantity(200, 350), { quantity: 1, exact: false });
  assert.deepEqual(treatmentQuantity(700, null), { quantity: 1, exact: false });
  assert.deepEqual(treatmentQuantity(null, 350), { quantity: 1, exact: false });
});

test('unitPriceFor: the amount over the quantity', () => {
  assert.equal(unitPriceFor(700, 2), 350);
  assert.equal(unitPriceFor(500, 1), 500);
  assert.equal(unitPriceFor(100, 3), 33.33);
  assert.equal(unitPriceFor(100, 0), 100);
});
