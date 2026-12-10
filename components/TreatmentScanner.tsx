'use client';

import { useEffect, useRef, useState } from 'react';
import { commitTreatment, scanTreatment, type TreatmentResult } from '@/app/actions';
import type { PaymentMethod } from '@/lib/types';
import type { TreatmentCandidate } from '@/lib/treatments';
import { TREATMENT_LINE, treatmentQuantity, unitPriceFor } from '@/lib/treatments';
import { MethodIcon, METHOD_LABEL, Notice } from './ui';
import { DateField } from './DateField';
import { InvoiceLink } from './InvoiceLink';
import { ReceiptOfferCard } from './ReceiptOfferCard';

type Slot = 'payment' | 'contact';
type Img = { dataUrl: string; base64: string; mime: string };
const NEW = 'new';
const METHODS: PaymentMethod[] = ['bit', 'paybox', 'bank', 'cash', 'credit', 'other'];
const money = (n: number) => `${n.toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ₪`;
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

function readFile(file: File): Promise<Img> {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => {
      const dataUrl = r.result as string;
      const [head, base64] = dataUrl.split(',');
      res({ dataUrl, base64, mime: head.match(/data:([^;]+)/)?.[1] || 'image/png' });
    };
    r.readAsDataURL(file);
  });
}

export function TreatmentScanner() {
  const [imgs, setImgs] = useState<Record<Slot, Img | null>>({ payment: null, contact: null });
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'review' | 'saving' | 'done'>('idle');
  const [error, setError] = useState('');
  // review
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [itemPrice, setItemPrice] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('bit');
  const [reference, setReference] = useState('');
  const [candidates, setCandidates] = useState<TreatmentCandidate[]>([]);
  const [searchError, setSearchError] = useState('');
  const [choice, setChoice] = useState<string>('');
  const [addPhone, setAddPhone] = useState(true);
  const [result, setResult] = useState<Extract<TreatmentResult, { ok: true }> | null>(null);

  async function put(slot: Slot, file: File) {
    if (!file.type.startsWith('image/')) { setError('זה לא נראה כמו תמונה'); return; }
    const img = await readFile(file);
    setError('');
    setImgs((s) => ({ ...s, [slot]: img }));
  }

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      if (phase !== 'idle') return;
      const file = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'))?.getAsFile();
      if (!file) return;
      const slot: Slot | null = !imgs.payment ? 'payment' : !imgs.contact ? 'contact' : null;
      if (!slot) return;
      e.preventDefault();
      put(slot, file);
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  async function scan() {
    if (!imgs.payment) return;
    setPhase('scanning');
    setError('');
    const res = await scanTreatment(
      { base64: imgs.payment.base64, mime: imgs.payment.mime },
      imgs.contact ? { base64: imgs.contact.base64, mime: imgs.contact.mime } : null,
    );
    if (!res.ok) { setError(res.error); setPhase('idle'); return; }
    setName(res.name);
    setPhone(res.phone);
    setAmount(res.amount != null ? String(res.amount) : '');
    setQuantity(String(res.quantity));
    setItemPrice(res.itemPrice);
    setDate(res.date);
    setMethod(res.method);
    setReference(res.reference);
    setCandidates(res.candidates);
    setSearchError(res.searchError || '');
    // pick only a sure match: the contact's phone, or a single client with exactly this name
    const byPhone = res.candidates.find((c) => c.phoneMatch);
    const byName = res.candidates.filter((c) => norm(c.name) === norm(res.name));
    setChoice(byPhone?.id || (byName.length === 1 ? byName[0].id : res.candidates.length ? '' : NEW));
    setAddPhone(true);
    setPhase('review');
  }

  async function issue() {
    const picked = candidates.find((c) => c.id === choice) || null;
    setPhase('saving');
    setError('');
    const res = await commitTreatment({
      clientId: choice === NEW ? null : choice,
      name: picked ? picked.name : name,
      phone,
      addPhone: !!picked && !picked.phone && addPhone,
      amount: Number(amount) || 0,
      quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
      date,
      method,
      reference,
    });
    if (!res.ok) {
      setError(res.error);
      // the client was opened before the receipt failed: a retry uses it instead of opening another
      if (res.clientId && choice === NEW) {
        setCandidates((cs) => [{ id: res.clientId!, name, phone, email: '', phoneMatch: !!phone }, ...cs]);
        setChoice(res.clientId);
      }
      setPhase('review');
      return;
    }
    setResult(res);
    setPhase('done');
  }

  const reset = () => {
    setImgs({ payment: null, contact: null });
    setPhase('idle'); setError(''); setResult(null); setCandidates([]); setChoice('');
  };

  if (phase === 'done' && result) {
    return (
      <div className="flex flex-col gap-4 max-w-[760px]">
        <div className="card flex flex-col gap-3">
          <p role="status" className="m-0 text-ok font-semibold">
            הופקה חשבונית {result.number ? <InvoiceLink id={result.id}>{result.number}</InvoiceLink> : ''} · {Number(quantity) > 1 ? `${quantity} טיפולים · ` : ''}{money(Number(amount) || 0)}
          </p>
          {result.warning && <Notice tone="warn">{result.warning}</Notice>}
          {result.offer && <ReceiptOfferCard offer={result.offer} />}
          <button type="button" className="btn-secondary self-start" onClick={reset}>טיפול חדש</button>
        </div>
      </div>
    );
  }

  if (phase === 'scanning') {
    return (
      <div className="card flex flex-col items-center gap-3 max-w-[760px]">
        <div className="flex gap-3 flex-wrap justify-center">
          {imgs.payment && <img src={imgs.payment.dataUrl} alt="אישור התשלום" className="max-h-52 rounded-xl border border-line object-contain" />}
          {imgs.contact && <img src={imgs.contact.dataUrl} alt="איש הקשר" className="max-h-52 rounded-xl border border-line object-contain" />}
        </div>
        <div role="status" className="flex items-center gap-2 text-accent-dark"><span className="spinner" />אני קוראת את הצילומים ומחפשת ב-Morning…</div>
      </div>
    );
  }

  if (phase === 'review' || phase === 'saving') {
    const picked = candidates.find((c) => c.id === choice) || null;
    const amt = Number(amount) || 0;
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    const unit = unitPriceFor(amt, qty);
    const splits = Math.abs(unit * qty - amt) <= 0.005;
    const fit = treatmentQuantity(amt, itemPrice);
    const ready = !!choice && amt > 0 && splits && !!date && (choice !== NEW || !!name.trim());
    return (
      <div className="flex flex-wrap gap-5 items-start">
        <section className="card flex-[1_1_360px] min-w-0 flex flex-col gap-3" aria-labelledby="t-pay">
          <div className="flex items-center justify-between gap-2">
            <h2 id="t-pay" className="m-0 text-lg">התשלום</h2>
            <button type="button" className="btn-secondary" onClick={reset} disabled={phase === 'saving'}>צילום חדש</button>
          </div>
          <div className="flex gap-2 flex-wrap">
            {imgs.payment && <img src={imgs.payment.dataUrl} alt="אישור התשלום" className="max-h-40 rounded-xl border border-line object-contain" />}
            {imgs.contact && <img src={imgs.contact.dataUrl} alt="איש הקשר" className="max-h-40 rounded-xl border border-line object-contain" />}
          </div>
          <label className="flex items-center gap-2.5 text-sm"><span className="w-[72px] text-muted flex-none">שם</span><input value={name} onChange={(e) => setName(e.target.value)} className="input" /></label>
          <label className="flex items-center gap-2.5 text-sm"><span className="w-[72px] text-muted flex-none">טלפון</span><input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr" className="input text-right" /></label>
          <label className="flex items-center gap-2.5 text-sm"><span className="w-[72px] text-muted flex-none">סכום</span><input value={amount} onChange={(e) => { setAmount(e.target.value); setQuantity(String(treatmentQuantity(Number(e.target.value) || 0, itemPrice).quantity)); }} inputMode="decimal" className="input" /></label>
          <div className="flex flex-col gap-1">
            <label className="flex items-center gap-2.5 text-sm">
              <span className="w-[72px] text-muted flex-none">טיפולים</span>
              <input value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className="input !w-20" aria-label="מספר טיפולים" />
              <span className="text-muted">× {money(unit)}</span>
            </label>
            {!splits && <p role="alert" className="m-0 ms-[82px] text-xs text-bad">{money(amt)} לא מתחלק שווה ל-{qty} טיפולים</p>}
            {splits && amt > 0 && itemPrice && !fit.exact && <p className="m-0 ms-[82px] text-xs text-warn">הסכום לא מתחלק במחיר הטיפול ב-Morning ({money(itemPrice)}) — טיפול אחד בסכום ששולם</p>}
            {amt > 0 && itemPrice == null && <p className="m-0 ms-[82px] text-xs text-muted">לא הצלחתי לקרוא את מחיר הטיפול מ-Morning — בדקי את מספר הטיפולים</p>}
          </div>
          <label className="flex items-center gap-2.5 text-sm"><span className="w-[72px] text-muted flex-none">תאריך</span><DateField value={date} onChange={setDate} allowClear={false} className="flex-1" ariaLabel="תאריך" /></label>
          <div role="radiogroup" aria-label="אמצעי תשלום" className="flex items-start gap-2.5 text-sm">
            <span className="w-[72px] text-muted flex-none pt-3">אמצעי</span>
            <div className="flex flex-wrap gap-1.5">
              {METHODS.map((mt) => (
                <button key={mt} type="button" role="radio" aria-checked={method === mt} onClick={() => setMethod(mt)}
                  className={`inline-flex items-center gap-1.5 min-h-11 px-3 rounded-[10px] text-sm cursor-pointer ${method === mt ? 'border-2 border-accent bg-[#F7F8FF]' : 'border border-line-strong bg-white'}`}>
                  <MethodIcon method={mt} />{METHOD_LABEL[mt] || mt}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="card flex-[1_1_360px] min-w-0 flex flex-col gap-3" aria-labelledby="t-client">
          <h2 id="t-client" className="m-0 text-lg">לקוח/ה ב-Morning</h2>
          {searchError && <Notice tone="warn">החיפוש ב-Morning נכשל: {searchError}</Notice>}
          <div role="radiogroup" aria-labelledby="t-client" className="flex flex-col gap-1.5">
            {candidates.map((c) => (
              <label key={c.id} className={`flex items-center gap-2.5 min-h-11 px-3 py-2 rounded-[10px] text-sm cursor-pointer ${choice === c.id ? 'border-2 border-accent bg-[#F7F8FF]' : 'border border-line-strong bg-white'}`}>
                <input type="radio" name="t-client" checked={choice === c.id} onChange={() => setChoice(c.id)} />
                <span className="flex-1 min-w-0">
                  <b>{c.name || '—'}</b>
                  <span className="text-muted"> · {c.phone ? <span dir="ltr">{c.phone}</span> : 'אין טלפון'}{c.email ? ` · ${c.email}` : ''}</span>
                </span>
                {c.phoneMatch && <span className="chip bg-accent-soft text-accent-dark">אותו טלפון</span>}
              </label>
            ))}
            <label className={`flex items-center gap-2.5 min-h-11 px-3 py-2 rounded-[10px] text-sm cursor-pointer ${choice === NEW ? 'border-2 border-accent bg-[#F7F8FF]' : 'border border-line-strong bg-white'}`}>
              <input type="radio" name="t-client" checked={choice === NEW} onChange={() => setChoice(NEW)} />
              <span className="flex-1"><b>לקוח/ה חדש/ה</b><span className="text-muted"> · {name.trim() || 'חסר שם'}{phone ? <> · <span dir="ltr">{phone}</span></> : ''}</span></span>
            </label>
          </div>
          {!candidates.length && !searchError && <p className="m-0 text-sm text-muted">לא מצאתי ב-Morning לקוח/ה בשם הזה</p>}
          {picked && !picked.phone && phone.trim() && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={addPhone} onChange={(e) => setAddPhone(e.target.checked)} />
              להוסיף את הטלפון <span dir="ltr">{phone}</span> ללקוח/ה ב-Morning
            </label>
          )}

          <div className="border border-line rounded-[14px] p-4 flex flex-col gap-2 bg-[#FBFBFC] text-sm">
            <div className="flex justify-between gap-2 py-1.5 border-b border-[#EEEFF3]"><span>{TREATMENT_LINE}{qty > 1 ? ` · ${qty} × ${money(unit)}` : ''}</span><b>{money(amt)}</b></div>
            <div className="flex justify-between items-center text-muted"><span>אמצעי תשלום</span><span className="inline-flex items-center gap-1.5"><MethodIcon method={method} size={18} />{METHOD_LABEL[method] || method} · {date.split('-').reverse().join('/')}</span></div>
          </div>
          {error && <p role="alert" className="m-0 text-bad text-sm">{error}</p>}
          <button type="button" className="btn-primary !min-h-12" disabled={!ready || phase === 'saving'} onClick={issue}>
            {phase === 'saving' ? 'מפיקה…' : choice === NEW ? 'פתיחת לקוח/ה והפקת חשבונית' : 'הפקת חשבונית'}
          </button>
          {!choice && <p className="m-0 text-xs text-muted">בחרי לקוח/ה או &quot;לקוח/ה חדש/ה&quot;</p>}
        </section>
      </div>
    );
  }

  // idle: two slots
  return (
    <div className="flex flex-col gap-4 max-w-[860px]">
      <p className="m-0 text-sm text-muted">
        הדביקי (<kbd className="px-1.5 py-0.5 bg-page border border-line-strong rounded text-xs">Ctrl+V</kbd>) את אישור התשלום, ואם יש גם את כרטיס איש הקשר — ההדבקה ממלאת את המקום הפנוי הראשון
      </p>
      <div className="flex flex-wrap gap-4">
        <SlotBox title="אישור תשלום" hint="חובה" img={imgs.payment} onFile={(f) => put('payment', f)} onClear={() => setImgs((s) => ({ ...s, payment: null }))} />
        <SlotBox title="איש קשר" hint="לא חובה · לטלפון של הלקוח/ה" img={imgs.contact} onFile={(f) => put('contact', f)} onClear={() => setImgs((s) => ({ ...s, contact: null }))} />
      </div>
      {error && <p role="alert" className="m-0 text-bad text-sm">לא הצלחתי לקרוא: {error}</p>}
      <button type="button" className="btn-primary self-start !min-h-12" disabled={!imgs.payment} onClick={scan}>קריאה</button>
    </div>
  );
}

function SlotBox({ title, hint, img, onFile, onClear }: { title: string; hint: string; img: Img | null; onFile: (f: File) => void; onClear: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      className="card border-2 border-dashed !border-line-strong flex-[1_1_280px] min-w-0 flex flex-col items-center gap-2.5 text-center py-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
    >
      <p className="m-0 font-semibold">{title}</p>
      <p className="m-0 text-xs text-muted">{hint}</p>
      {img ? (
        <div className="relative">
          <img src={img.dataUrl} alt={title} className="max-h-48 rounded-xl border border-line object-contain" />
          <button type="button" onClick={onClear} aria-label={`הסרת ${title}`} title="אסיר ואפשר להדביק אחר"
            className="absolute top-1 left-1 w-8 h-8 rounded-full bg-white border border-line-strong cursor-pointer">✕</button>
        </div>
      ) : (
        <>
          <button type="button" className="btn-secondary" onClick={() => ref.current?.click()}>בחירת תמונה</button>
          <input ref={ref} type="file" accept="image/*" className="sr-only" aria-label={`בחירת ${title}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
        </>
      )}
    </div>
  );
}
