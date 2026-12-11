'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { composeReminder, DEFAULT_OPENING, waLink } from '@/lib/messages';
import { CopyButton, WaButton } from './WaButton';
import { markReminderOpened } from '@/app/actions';

// The reminder's opening, as edited on this page. Kept for this browser tab only (sessionStorage), never saved.
const KEY = 'reminder-opening';
const Ctx = createContext<{ opening: string; setOpening: (v: string) => void }>({ opening: DEFAULT_OPENING, setOpening: () => {} });

export function ReminderOpening({ children }: { children: React.ReactNode }) {
  const [opening, set] = useState(DEFAULT_OPENING);
  useEffect(() => {
    try {
      const v = sessionStorage.getItem(KEY);
      if (v != null) set(v);
    } catch { /* storage blocked: the edit lasts until the page is left */ }
  }, []);
  const setOpening = (v: string) => {
    set(v);
    try {
      if (v === DEFAULT_OPENING) sessionStorage.removeItem(KEY);
      else sessionStorage.setItem(KEY, v);
    } catch { /* as above */ }
  };
  return <Ctx.Provider value={{ opening, setOpening }}>{children}</Ctx.Provider>;
}

/** Edits the opening of all the messages; the charges, the total and the closing lines stay as they are. */
export function OpeningEditor() {
  const { opening, setOpening } = useContext(Ctx);
  const [open, setOpen] = useState(false);
  const changed = opening !== DEFAULT_OPENING;
  return (
    <section aria-label="נוסח הפתיחה" className="card flex flex-col gap-3 !py-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="btn-secondary" title="אפשר לשנות את פתיחת ההודעה לכל המשפחות">
          {open ? 'סגירת העריכה' : 'עריכת פתיחת ההודעה'}
        </button>
        {changed && <span className="chip bg-accent-soft text-accent-dark">נוסח ערוך</span>}
        <span className="flex-1" />
        {changed && <button type="button" onClick={() => setOpening(DEFAULT_OPENING)} className="min-h-11 px-2 text-sm text-accent-dark bg-transparent border-0 cursor-pointer underline">חזרה לנוסח המקורי</button>}
      </div>
      {open && (
        <label className="label">פתיחת ההודעה
          <textarea value={opening} onChange={(e) => setOpening(e.target.value)} rows={4} dir="rtl" className="input !h-auto py-2.5 leading-relaxed" />
          <span className="text-xs text-muted font-normal">במקום {'{שם}'} אכתוב את השם הפרטי של כל הורה. החיובים, הסכום והסיום נשארים כמו שהם. השינוי חל על כל ההודעות ולא נשמר אחרי סגירת הלשונית.</span>
        </label>
      )}
    </section>
  );
}

type Msg = { name: string | null | undefined; body: string; campOnly?: boolean };

export function ReminderText({ name, body, campOnly }: Msg) {
  return <>{composeReminder(useContext(Ctx).opening, name, body, campOnly)}</>;
}

export function ReminderCopy({ name, body, campOnly, payerId, total }: Msg & { payerId: string; total: number }) {
  const message = composeReminder(useContext(Ctx).opening, name, body, campOnly);
  return <CopyButton text={message} onCopied={() => markReminderOpened(payerId, total, message)} />;
}

/** A row's quick WhatsApp button: the family's payer, or the first second payer with a phone when the payer has none.
 *  Choosing between two parents happens in the message panel (ReminderSender). */
export function ReminderWaParents({ payer, others, ...rest }: Omit<Msg, 'name'> & { payer: { name: string | null; phone: string | null } | undefined; others: { name: string | null; phone: string | null }[]; payerId: string; total: number; label: string; title?: string; className?: string }) {
  const p = [payer, ...others].find((x) => x?.phone) || payer;
  return <ReminderWa {...rest} name={p?.name} phone={p?.phone} />;
}

export function ReminderWa({ name, body, campOnly, phone, ...rest }: Msg & { phone: string | null | undefined; payerId: string; total: number; label?: string; title?: string; className?: string }) {
  const message = composeReminder(useContext(Ctx).opening, name, body, campOnly);
  return <WaButton {...rest} message={message} href={waLink(phone, message)} />;
}

type Parent = { name: string | null; phone: string | null };

/**
 * The message with its send and copy buttons. With two parents who have a phone, a switch picks the parent:
 * it changes the greeting, the WhatsApp number and the copied text. One parent (or none) → no switch.
 */
export function ReminderSender({ payer, others, body, campOnly, payerId, total, bubbleClass }: Omit<Msg, 'name'> & {
  payer: Parent | undefined; others: Parent[]; payerId: string; total: number; bubbleClass: string;
}) {
  const { opening } = useContext(Ctx);
  const withPhone = [payer, ...others].filter((p): p is Parent => !!p?.phone);
  const [i, setI] = useState(0);
  const p = withPhone[Math.min(i, withPhone.length - 1)] || payer;
  const message = composeReminder(opening, p?.name, body, campOnly);
  const first = (n: string | null | undefined) => (n || '').trim().split(/\s+/)[0];
  return (
    <div className="self-start max-w-[94%] flex flex-col gap-3">
      {withPhone.length > 1 && (
        <div role="radiogroup" aria-label="למי לשלוח" className="self-start inline-flex p-1 rounded-xl bg-white/70 border border-[#D8CFC2]">
          {withPhone.map((x, k) => (
            <button key={x.phone!} type="button" role="radio" aria-checked={k === i} onClick={() => setI(k)} title={`${x.name || ''} · ${x.phone}`}
              className={`min-h-9 px-3.5 rounded-[9px] border-0 cursor-pointer text-sm font-medium ${k === i ? 'bg-ink text-white' : 'bg-transparent text-ink'}`}>
              {first(x.name) || x.phone}
            </button>
          ))}
        </div>
      )}
      <div className={`bg-[#D9FDD3] whitespace-pre-line leading-relaxed ${bubbleClass}`}>{message}</div>
      <div className="flex gap-2">
        <WaButton href={waLink(p?.phone, message)} payerId={payerId} total={total} message={message}
          label={first(p?.name) ? `לשלוח ל${first(p?.name)}` : 'פתיחה ב-WhatsApp'} className="btn-wa flex-1 justify-center"
          title={`אפתח את WhatsApp עם ההודעה ל${p?.name || ''}${p?.phone ? ` (${p.phone})` : ''}`} />
        <CopyButton text={message} onCopied={() => markReminderOpened(payerId, total, message)} />
      </div>
    </div>
  );
}
