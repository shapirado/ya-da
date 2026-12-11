import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, chargeTrigger, cleanReminderDay, reminderDue } from './reminders.ts';

const cls = (month: string) => ({ isClass: true, month, shortLabel: 'ראשון 16:00' });
const camp = (start: string, end: string | null) => ({ isClass: false, month: start, endDate: end, shortLabel: 'קייטנת חנוכה' });
const trig = (c: Parameters<typeof chargeTrigger>[0], day = 5) => chargeTrigger(c, day)!;

test('addDays crosses months and years', () => {
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('class month: waiting on the 1st–4th, due from the 5th', () => {
  const t = [trig(cls('2026-12-01'))];
  assert.equal(reminderDue(t, null, '2026-12-04').state, 'waiting');
  assert.equal(reminderDue(t, null, '2026-12-04').nextDate, '2026-12-05');
  const d = reminderDue(t, null, '2026-12-05');
  assert.equal(d.state, 'due');
  assert.equal(d.reason, 'חוג דצמבר · מה-5 לחודש');
});

test('a different reminder day', () => {
  const t = [trig(cls('2026-12-01'), 7)];
  assert.equal(reminderDue(t, null, '2026-12-06').state, 'waiting');
  assert.equal(reminderDue(t, null, '2026-12-07').state, 'due');
  assert.equal(cleanReminderDay(31), 5);
  assert.equal(cleanReminderDay('7'), 7);
});

test('camp: due 3 days after its last day', () => {
  const t = [trig(camp('2026-12-14', '2026-12-18'))];
  assert.equal(reminderDue(t, null, '2026-12-20').state, 'waiting');
  const d = reminderDue(t, null, '2026-12-21');
  assert.equal(d.state, 'due');
  assert.equal(d.reason, 'קייטנת חנוכה הסתיימה ב-18/12/2026');
});

test('follow-up: sent 6 days ago → sent; 7 days → due again', () => {
  const t = [trig(cls('2026-12-01'))];
  const s = reminderDue(t, '2026-12-05', '2026-12-11');
  assert.equal(s.state, 'sent');
  assert.equal(s.nextDate, '2026-12-12');
  const d = reminderDue(t, '2026-12-05', '2026-12-12');
  assert.equal(d.state, 'due');
  assert.equal(d.reason, 'תזכורת חוזרת · נשלחה ב-05/12/2026');
});

test('a new month after a recent send is due at once', () => {
  const t = [trig(cls('2026-11-01')), trig(cls('2026-12-01'))];
  assert.equal(reminderDue(t, '2026-12-01', '2026-12-04').state, 'sent');
  assert.equal(reminderDue(t, '2026-12-01', '2026-12-04').nextDate, '2026-12-05');
  assert.equal(reminderDue(t, '2026-12-01', '2026-12-05').state, 'due');
});

test('no triggers → waiting with no date', () => {
  assert.deepEqual(reminderDue([], null, '2026-12-05'), { state: 'waiting', reason: '', nextDate: null });
});
