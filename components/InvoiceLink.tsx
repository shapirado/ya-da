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
  if (!v.url) return null;
  const text = receiptMessage(v.number, v.url, v.typeLabel);
  const href = waLink(phone, text);
  const pill = 'inline-flex items-center gap-2 min-h-11 px-5 rounded-full border border-mrng-accent text-mrng-accent font-medium text-sm no-underline bg-transparent cursor-pointer hover:bg-mrng-soft';
  return (
    <span className="flex items-center gap-2">
      <CopyText text={() => Promise.resolve(text)} className={pill} />
      {href
        ? <a href={href} target="_blank" rel="noopener" title={`אפתח את WhatsApp עם הודעה מוכנה ל${v.clientName}`} className={pill}><WhatsAppIcon />שליחה בוואטסאפ</a>
        : <span className="text-sm text-muted">אין טלפון</span>}
    </span>
  );
}

/**
 * Copies text that may still be loading. The clipboard write starts inside the click (ClipboardItem with a promise),
 * so the browser allows it even when the text arrives from the server a moment later.
 */
function CopyText({ text, className, iconOnly, label = 'העתקה' }: { text: () => Promise<string>; className: string; iconOnly?: boolean; label?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  async function copy() {
    setState('busy');
    const p = text();
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': p.then((t) => new Blob([t], { type: 'text/plain' })) })]);
      } else {
        await navigator.clipboard.writeText(await p);
      }
      setState('done');
      setTimeout(() => setState('idle'), 1800);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה לא ידועה');
      setState('error');
    }
  }
  const title = state === 'error' ? `לא הצלחתי להעתיק: ${error}` : 'אעתיק את ההודעה עם הקישור לקבלה';
  return (
    <button type="button" onClick={copy} disabled={state === 'busy'} aria-label={iconOnly ? label : undefined} title={title} className={`${className} disabled:opacity-60`}>
      {state === 'busy' ? <span className="spinner" /> : state === 'done' ? <CheckIcon /> : <CopyIcon />}
      {!iconOnly && (state === 'done' ? 'הועתק' : state === 'error' ? 'לא הועתק' : label)}
    </button>
  );
}

function CopyIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>;
}
function CheckIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
}

/**
 * A receipt row's actions: WhatsApp and copy. Both load the document first (loadInvoice also creates its short link
 * when there is none yet); the result is kept, so the second click is instant.
 */
export function ReceiptWaButton({ id, name }: { id: string | null | undefined; name: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const [error, setError] = useState('');
  const cache = useRef<Promise<{ text: string; phone: string }> | null>(null);
  if (!id) return null;

  function load() {
    cache.current ??= loadInvoice(id!).then((res) => {
      if (!res.ok) throw new Error(res.error);
      if (!res.invoice.url) throw new Error('ל-Morning אין קישור להורדת המסמך');
      return { text: receiptMessage(res.invoice.number, res.invoice.url, res.invoice.typeLabel), phone: res.phone };
    });
    cache.current.catch(() => { cache.current = null; }); // a failure is retried on the next click
    return cache.current;
  }

  async function send() {
    // open the tab inside the click, before the await, so the browser doesn't block it as a popup
    const tab = window.open('', '_blank');
    setState('busy');
    try {
      const { text, phone } = await load();
      const href = waLink(phone, text);
      if (!href) throw new Error('אין טלפון ב-Morning — אפשר להעתיק את ההודעה');
      if (!tab) throw new Error('הדפדפן חסם את פתיחת WhatsApp בחלון חדש');
      tab.location.href = href;
      setState('idle');
    } catch (e) {
      tab?.close();
      setError(e instanceof Error ? e.message : 'שגיאה לא ידועה');
      setState('error');
    }
  }

  const btn = 'w-10 h-10 flex-none rounded-xl border-0 cursor-pointer flex items-center justify-center';
  return (
    <span className="inline-flex items-center gap-1.5">
      <button type="button" onClick={send} disabled={state === 'busy'} aria-label={`שליחת הקבלה שוב ל${name} בוואטסאפ`}
        title={state === 'error' ? `לא הצלחתי: ${error}` : `שליחת הקבלה שוב ל${name} בוואטסאפ`} className={`${btn} bg-ok-soft text-wa disabled:opacity-60`}>
        {state === 'busy' ? <span className="spinner" /> : <WhatsAppIcon size={18} />}
      </button>
      <CopyText text={() => load().then((r) => r.text)} iconOnly label={`העתקת ההודעה עם הקבלה של ${name}`} className={`${btn} bg-[#EEEFF3] text-ink`} />
      {state === 'error' && <span role="alert" className="text-xs text-bad max-w-[160px]" title={error}>{error.startsWith('אין טלפון') ? 'אין טלפון' : 'לא הצלחתי'}</span>}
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
