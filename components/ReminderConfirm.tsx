'use client';

import { useState, useTransition } from 'react';
import { confirmReminder } from '@/app/actions';
import { fmtDateTime } from '@/lib/dates';

/** "נשלח?" after WhatsApp was opened or the message copied. Only ✓ counts as a sent reminder. */
export function ReminderConfirm({ payerId, openedAt }: { payerId: string; openedAt: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  const answer = (sent: boolean) => start(async () => { const r = await confirmReminder(payerId, sent); setErr(r.ok ? '' : r.error); });
  return (
    <div role="group" aria-label="האם התזכורת נשלחה" className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-warn-soft text-sm">
      <span className="font-semibold">נשלח?</span>
      <span className="text-xs text-muted">נפתח {fmtDateTime(openedAt)}</span>
      <span className="flex-1" />
      <button type="button" disabled={pending} onClick={() => answer(true)} title="התזכורת נשלחה — אספור ממנה את השבוע"
        className="min-h-10 px-3 rounded-[10px] border-0 bg-ok text-white font-semibold cursor-pointer">✓ נשלח</button>
      <button type="button" disabled={pending} onClick={() => answer(false)} title="לא נשלח — המשפחה נשארת ברשימה"
        className="min-h-10 px-3 rounded-[10px] border border-line-strong bg-white cursor-pointer">✗ לא</button>
      {err && <span role="alert" className="w-full text-xs text-bad">לא שמרתי: {err}</span>}
    </div>
  );
}
