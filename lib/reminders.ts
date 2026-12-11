// Who is due for a WhatsApp reminder today, from the family's open charges and the last confirmed send.
//   class month M   → due from day `reminderDay` of M
//   camp            → due CAMP_DELAY days after its last day
//   after a confirmed send → due again FOLLOW_UP days later while anything is still owed
// A new reason (a trigger after the last send) makes the family due at once.

import { fmtDate, monthName } from './dates.ts';

export const CAMP_DELAY = 3;
export const FOLLOW_UP = 7;
export const DEFAULT_REMINDER_DAY = 5;

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 1–28, so every month has the day; anything else → the default. */
export function cleanReminderDay(v: unknown): number {
  const n = Math.floor(Number(v));
  return n >= 1 && n <= 28 ? n : DEFAULT_REMINDER_DAY;
}

export type Trigger = { date: string; reason: string };

/** The date each open charge makes its family due, with the reason shown on the row. */
export function chargeTrigger(c: { isClass: boolean; month: string | null; endDate?: string | null; shortLabel: string }, reminderDay: number): Trigger | null {
  if (c.isClass) {
    if (!c.month) return null;
    const day = cleanReminderDay(reminderDay);
    return { date: `${c.month.slice(0, 8)}${String(day).padStart(2, '0')}`, reason: `חוג ${monthName(c.month)} · מה-${day} לחודש` };
  }
  const end = c.endDate || c.month;
  if (!end) return null;
  return { date: addDays(end, CAMP_DELAY), reason: `${c.shortLabel} הסתיימה ב-${fmtDate(end)}` };
}

export type DueState = {
  state: 'due' | 'sent' | 'waiting';
  reason: string; // why it's due, or what it waits for
  nextDate: string | null; // when a 'sent' / 'waiting' family becomes due
};

/**
 * triggers: one per open charge. lastSent: the last confirmed reminder's date (YYYY-MM-DD, Israel), or null.
 */
export function reminderDue(triggers: Trigger[], lastSent: string | null, today: string): DueState {
  const sorted = [...triggers].sort((a, b) => a.date.localeCompare(b.date));
  const past = sorted.filter((t) => t.date <= today);
  const future = sorted.filter((t) => t.date > today);
  if (!past.length) return { state: 'waiting', reason: future[0]?.reason || '', nextDate: future[0]?.date ?? null };
  const latest = past[past.length - 1];
  if (!lastSent || lastSent < latest.date) return { state: 'due', reason: latest.reason, nextDate: null };
  const follow = addDays(lastSent, FOLLOW_UP);
  if (today >= follow) return { state: 'due', reason: `תזכורת חוזרת · נשלחה ב-${fmtDate(lastSent)}`, nextDate: null };
  const next = [follow, future[0]?.date].filter((d): d is string => !!d).sort()[0];
  return { state: 'sent', reason: `נשלחה ב-${fmtDate(lastSent)}`, nextDate: next };
}
