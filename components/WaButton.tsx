'use client';

import { useState, useTransition } from 'react';
import { markReminderOpened } from '@/app/actions';
import { WhatsAppIcon } from './ui';

/**
 * Opens WhatsApp with the prepared text. That isn't a send yet: the family's row then asks "נשלח?" (ReminderConfirm).
 */
export function WaButton({ href, payerId, total, message, label = 'פתיחה בוואטסאפ', title, className = 'btn-wa' }: {
  href: string | null; payerId: string; total: number; message: string; label?: string; title?: string; className?: string;
}) {
  const [, start] = useTransition();
  const [err, setErr] = useState('');
  if (!href) return <span className="text-sm text-muted" title="אין למשלם/ת מספר טלפון ב-Morning">אין טלפון</span>;
  return (
    <span className="contents">
      <a
        href={href}
        target="_blank"
        rel="noopener"
        title={title || 'אפתח את WhatsApp עם ההודעה המוכנה'}
        className={`${className} no-underline`}
        onClick={() => start(async () => { const r = await markReminderOpened(payerId, total, message); setErr(r.ok ? '' : r.error); })}
      >
        <WhatsAppIcon />{label}
      </a>
      {err && <span role="alert" className="text-xs text-bad" title={err}>לא שמרתי שהתזכורת נפתחה</span>}
    </span>
  );
}

/** Copies the text. onCopied: the reminders page records it as opened (it may be sent from elsewhere). */
export function CopyButton({ text, onCopied }: { text: string; onCopied?: () => Promise<{ ok: boolean; error?: string }> }) {
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  return (
    <span className="contents">
      <button
        type="button"
        className="btn-secondary"
        title="אעתיק את ההודעה ללוח"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
          if (onCopied) { const r = await onCopied(); setErr(r.ok ? '' : r.error || 'שגיאה'); }
        }}
      >
        {done ? 'העתקתי ✓' : 'העתקה'}
      </button>
      {err && <span role="alert" className="text-xs text-bad" title={err}>לא שמרתי שההודעה הועתקה</span>}
    </span>
  );
}
