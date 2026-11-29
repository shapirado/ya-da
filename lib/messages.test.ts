import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeReminder, DEFAULT_OPENING } from './messages.ts';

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
