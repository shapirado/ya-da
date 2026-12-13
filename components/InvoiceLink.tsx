'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { loadInvoice, type InvoiceResult } from '@/app/actions';
import { fmtDate, fmtDateTime } from '@/lib/dates';
import type { InvoiceView } from '@/lib/invoice';
import { receiptMessage, waLink } from '@/lib/messages';
import { WhatsAppIcon } from './ui';

const LINK = 'p-0 border-0 bg-transparent cursor-pointer text-accent-dark underline';

/** A receipt number that opens the invoice in a side panel (Morning's layout). It never opens the PDF. */
export function InvoiceLink({ id, className = LINK, children }: { id: string | null | undefined; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!id) return <span className={className === LINK ? undefined : className}>{children}</span>;
  return (
    <>
      <button type="button" data-invoice aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className={`cursor-pointer ${className}`}>{children}</button>
      {open && createPortal(<InvoicePanel id={id} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function InvoicePanel({ id, onClose }: { id: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [res, setRes] = useState<InvoiceResult | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, []);

  useEffect(() => {
    let live = true; // a reply for a closed panel is ignored
    loadInvoice(id)
      .then((r) => { if (live) setRes(r); })
      .catch(() => { if (live) setRes({ ok: false, error: 'לא הצלחתי לטעון את החשבונית — כדאי לבדוק את החיבור לאינטרנט' }); });
    return () => { live = false; };
  }, [id, attempt]);

  return (
    // React events pass through a portal to the opener's parents: keep clicks in here
    <dialog ref={ref} onClose={onClose} aria-label={res?.ok ? `${res.invoice.typeLabel} ${res.invoice.number || ''}` : 'חשבונית'}
      onClick={(e) => { e.stopPropagation(); if (e.target === ref.current) ref.current?.close(); }}
      className="mrng-panel fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-full max-w-[640px] p-0 border-0 bg-white text-mrng backdrop:bg-[rgba(23,22,28,0.45)] overflow-y-auto">
      <div dir="rtl" className="min-h-full px-5 md:px-11 py-5">
        <InvoiceBody res={res} onClose={() => ref.current?.close()} onRetry={() => { setRes(null); setAttempt((n) => n + 1); }} />
      </div>
    </dialog>
  );
}

const money = (n: number) => `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}₪`;
const RULE = 'border-0 border-t border-[#D3DCDE] m-0';

export function InvoiceBody({ res, onClose, onRetry }: { res: InvoiceResult | null; onClose: () => void; onRetry: () => void }) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onClose} aria-label="סגירה" className="w-11 h-11 -ms-3 border-0 bg-transparent cursor-pointer text-[#5F7C82] flex items-center justify-center">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M4 4l16 16M20 4L4 20" /></svg>
        </button>
        {res?.ok && <Whatsapp v={res.invoice} phone={res.phone} />}
      </div>
      {!res && <div role="status" className="flex items-center gap-2 py-10 text-sm"><span className="spinner" />טוענת את החשבונית…</div>}
      {res && !res.ok && (
        <div role="alert" className="flex flex-col items-start gap-3 py-8 text-sm">
          <span className="text-bad">{res.error}</span>
          <button type="button" onClick={onRetry} className="btn-secondary">ניסיון נוסף</button>
        </div>
      )}
      {res?.ok && <Invoice v={res.invoice} />}
    </>
  );
}

function Whatsapp({ v, phone }: { v: InvoiceView; phone: string }) {
  const href = v.url ? waLink(phone, receiptMessage(v.number, v.url, v.typeLabel)) : null;
  if (!href) return <span className="text-sm text-muted">{v.url ? 'אין טלפון' : ''}</span>;
  return (
    <a href={href} target="_blank" rel="noopener" title={`אפתח את WhatsApp עם הודעה מוכנה ל${v.clientName}`}
      className="inline-flex items-center gap-2 min-h-11 px-5 rounded-full border border-mrng-accent text-mrng-accent font-medium text-sm no-underline hover:bg-mrng-soft">
      <WhatsAppIcon />שליחה בוואטסאפ
    </a>
  );
}

/**
 * Resends a receipt by WhatsApp from a list row: loads the document (loadInvoice also creates its short link when
 * there is none yet) and opens WhatsApp with Morning's message. No phone → the message is copied instead.
 */
export function ReceiptWaButton({ id, name }: { id: string | null | undefined; name: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'copied' | 'error'>('idle');
  const [error, setError] = useState('');
  if (!id) return null;

  async function send() {
    // open the tab inside the click, before the await, so the browser doesn't block it as a popup
    const tab = window.open('', '_blank');
    setState('busy');
    try {
      const res = await loadInvoice(id!);
      if (!res.ok) throw new Error(res.error);
      const v = res.invoice;
      if (!v.url) throw new Error('ל-Morning אין קישור להורדת המסמך');
      const text = receiptMessage(v.number, v.url, v.typeLabel);
      const href = waLink(res.phone, text);
      if (href && tab) {
        tab.location.href = href;
        setState('idle');
        return;
      }
      tab?.close();
      if (href) throw new Error('הדפדפן חסם את פתיחת WhatsApp בחלון חדש');
      await navigator.clipboard.writeText(text);
      setState('copied');
      setTimeout(() => setState('idle'), 4000);
    } catch (e) {
      tab?.close();
      setError(e instanceof Error ? e.message : 'שגיאה לא ידועה');
      setState('error');
    }
  }

  const label = state === 'copied' ? 'אין טלפון ב-Morning — ההודעה הועתקה' : state === 'error' ? `לא הצלחתי: ${error}` : `שליחת הקבלה שוב ל${name} בוואטסאפ`;
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" onClick={send} disabled={state === 'busy'} aria-label={label} title={label}
        className="w-10 h-10 flex-none rounded-xl border-0 cursor-pointer bg-ok-soft text-wa flex items-center justify-center disabled:opacity-60">
        {state === 'busy' ? <span className="spinner" /> : <WhatsAppIcon size={18} />}
      </button>
      {state === 'copied' && <span role="status" className="text-xs text-muted">הועתק · אין טלפון</span>}
      {state === 'error' && <span role="alert" className="text-xs text-bad max-w-[180px]" title={error}>לא הצלחתי לשלוח</span>}
    </span>
  );
}

function Invoice({ v }: { v: InvoiceView }) {
  return (
    <div className="flex flex-col gap-6 pt-5">
      <div className="flex flex-col items-start gap-2">
        <h2 className="m-0 text-2xl md:text-[28px] font-semibold">{v.typeLabel} {v.number}</h2>
        {v.statusLabel && <span className="rounded bg-mrng-soft px-2 py-0.5 text-[13px]">{v.statusLabel}</span>}
        <span className="text-[13px] mt-3">
          {v.date && <>תאריך המסמך {fmtDate(v.date)}</>}
          {v.date && v.createdAt && <span className="mx-2">/</span>}
          {v.createdAt && <>הופק ב-{fmtDateTime(v.createdAt)}</>}
        </span>
      </div>
      <hr className={`${RULE} -mx-5 md:-mx-11`} />
      <div className="grid grid-cols-[1fr_auto] md:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5 min-w-0">
          <span className="text-sm text-[#4F6B71]">פרטי הלקוח</span>
          <b className="text-lg md:text-xl font-semibold">{v.clientName || '—'}</b>
          {v.clientPhone && <span className="text-[15px]">טל׳ <span dir="ltr">{v.clientPhone}</span></span>}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-[#4F6B71]">סכום מסמך</span>
          <b className="text-lg md:text-xl font-semibold">{v.total != null ? money(v.total) : '—'}</b>
        </div>
      </div>
      <hr className={`${RULE} -mx-5 md:-mx-11`} />

      <table className="w-full border-collapse text-[15px]">
        <thead><tr className="text-sm">
          <Th className="w-14">מק״ט</Th><Th className="w-14">כמות</Th><Th>פירוט</Th><Th className="text-left">מחיר</Th>
        </tr></thead>
        <tbody>
          {v.lines.map((l, i) => (
            <tr key={i}><Td>{l.sku}</Td><Td>{l.quantity}</Td><Td>{l.description}</Td><Td className="text-left whitespace-nowrap">{money(l.price)}</Td></tr>
          ))}
        </tbody>
      </table>
      <hr className={RULE} />
      <div className="w-full max-w-[230px] ms-auto flex flex-col gap-1.5">
        {v.net != null && <Row label="סה״כ" value={v.net} className="font-semibold" />}
        {v.vat != null && <Row label={`מע״מ${v.vatPercent != null ? ` ${v.vatPercent}%` : ''}`} value={v.vat} />}
        {v.total != null && <Row label="סה״כ לתשלום" value={v.total} className="font-semibold bg-[#EEF0F5] rounded-md py-2 mt-1.5" />}
      </div>

      {v.payments.length > 0 && (
        <div className="flex flex-col gap-3 pt-4">
          <h3 className="m-0 text-xl font-semibold">פרטי התשלומים</h3>
          <table className="w-full border-collapse text-[15px]">
            <thead><tr className="text-sm"><Th>אמצעי תשלום</Th><Th>פירוט</Th><Th>תאריך</Th><Th className="text-left">מחיר</Th></tr></thead>
            <tbody>
              {v.payments.map((p, i) => (
                <tr key={i}><Td>{p.label}</Td><Td>{p.detail}</Td><Td>{p.date ? fmtDate(p.date) : ''}</Td><Td className="text-left whitespace-nowrap">{money(p.price)}</Td></tr>
              ))}
            </tbody>
          </table>
          <div className="w-full max-w-[230px] ms-auto">
            <Row label="סה״כ לתשלום" value={v.payments.reduce((t, p) => t + p.price, 0)} className="font-semibold bg-[#EEF0F5] rounded-md py-2" />
          </div>
        </div>
      )}
    </div>
  );
}

function Th({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  return <th className={`font-semibold py-1.5 pe-2 last:pe-0 ${className.includes('text-left') ? '' : 'text-right'} ${className}`}>{children}</th>;
}
function Td({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  return <td className={`py-1 pe-2 last:pe-0 align-top ${className}`}>{children}</td>;
}
function Row({ label, value, className = '' }: { label: string; value: number; className?: string }) {
  return <div className={`flex justify-between gap-3 px-3 ${className}`}><span>{label}</span><span>{money(value)}</span></div>;
}
