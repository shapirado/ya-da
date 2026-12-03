import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanContactName, normPhone, phoneDigits, rankClients } from './treatments.ts';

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
