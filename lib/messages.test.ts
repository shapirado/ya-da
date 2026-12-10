import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeReminder, DEFAULT_OPENING, offerFor, receiptMessage, waLink } from './messages.ts';

const doc = { number: '1592', url: 'https://www.greeninvoice.co.il/api/v1/documents/download?d=Km4%2BAq%2Fv' };
const client = { name: 'אור כהן', phone: '050-1111111', mobile: '052-2222222', emails: [] as string[], contactPerson: '' };
const fallback = { name: 'אור', phone: '053-3333333' };

test('receiptMessage has the number, the link and the note', () => {
  assert.equal(receiptMessage('1592', doc.url), `קיבלת חשבונית מס / קבלה 1592 מדליה הררי | סטודיו ידיים\n${doc.url}\nכדאי לדעת: המסמך זמין להורדה למשך שנה..`);
});

test('offerFor: any email, the payer\'s or the contact\'s, means no offer', () => {
  assert.equal(offerFor(doc, { ...client, emails: ['a@b.c'] }, fallback), null);
  assert.equal(offerFor(doc, { ...client, contactPerson: 'דנה', emails: ['', 'contact@b.c'] }, fallback), null);
  assert.notEqual(offerFor(doc, { ...client, emails: [' '] }, fallback), null);
});

test('offerFor: no link, no offer', () => {
  assert.equal(offerFor({ number: '1', url: null }, client, fallback), null);
});

test('offerFor phone: phone first, mobile only when there is no contact, and Morning over the stored one', () => {
  assert.equal(offerFor(doc, client, fallback)?.phone, '050-1111111');
  assert.equal(offerFor(doc, { ...client, phone: '' }, fallback)?.phone, '052-2222222');
  assert.equal(offerFor(doc, { ...client, phone: '', contactPerson: 'דנה' }, fallback)?.phone, '');
});

test('offerFor: Morning could not be read → offer with the stored details, flagged', () => {
  const o = offerFor(doc, null, fallback);
  assert.equal(o?.checked, false);
  assert.equal(o?.phone, '053-3333333');
  assert.equal(o?.name, 'אור');
});

test('waLink keeps the encoded characters of the receipt link', () => {
  const href = waLink('050-1111111', receiptMessage('1592', doc.url))!;
  assert.ok(href.startsWith('https://wa.me/972501111111?text='));
  assert.ok(new URL(href).searchParams.get('text')!.includes(doc.url));
});

const body = '• עמית - אוקטובר 330₪\n*סה״כ לתשלום: ₪330*';

test('composeReminder default opening', () => {
  assert.equal(composeReminder(DEFAULT_OPENING, 'אור כהן', body), `היי אור, 🙋‍♀️\n🌈תזכורת תשלום לחוג אומנות, סטודיו ידיים:\n\n${body}`);
});

test('composeReminder edited opening fills every {שם} and keeps the details', () => {
  assert.equal(composeReminder('שלום {שם}!\n{שם}, תזכורת:  \n', 'אור כהן', body), `שלום אור!\nאור, תזכורת:\n\n${body}`);
  assert.equal(composeReminder('שלום לכולם', 'אור', body), `שלום לכולם\n\n${body}`);
});

test('composeReminder empty opening leaves only the details', () => {
  assert.equal(composeReminder('  \n', 'אור', body), body);
});

test('composeReminder: camps only drop "חוג אומנות, " from the opening', () => {
  assert.equal(composeReminder(DEFAULT_OPENING, 'ספיר', body, true), `היי ספיר, 🙋‍♀️\n🌈תזכורת תשלום לסטודיו ידיים:\n\n${body}`);
  assert.equal(composeReminder(DEFAULT_OPENING, 'ספיר', body, false), `היי ספיר, 🙋‍♀️\n🌈תזכורת תשלום לחוג אומנות, סטודיו ידיים:\n\n${body}`);
  assert.equal(composeReminder('שלום {שם}', 'ספיר', body, true), `שלום ספיר\n\n${body}`); // an edited opening without it is left alone
});
