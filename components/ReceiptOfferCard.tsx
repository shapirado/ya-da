'use client';

import { waLink, type ReceiptOffer } from '@/lib/messages';
import { CopyButton } from './WaButton';
import { WhatsAppIcon } from './ui';

/** Offers to send a receipt by WhatsApp (its customer has no email in Morning). Nothing is sent by itself. */
export function ReceiptOfferCard({ offer }: { offer: ReceiptOffer }) {
  const href = waLink(offer.phone, offer.message);
  return (
    <section aria-label="שליחת הקבלה בוואטסאפ" className="w-full min-w-0 rounded-[14px] p-3.5 bg-[#ECE5DA] flex flex-col gap-2.5">
      <b className="text-sm text-[#2B2722]">
        {offer.checked
          ? `ל${offer.name || 'לקוח/ה'} אין אימייל ב-Morning — לשלוח את הקבלה בוואטסאפ?`
          : `לא הצלחתי לבדוק ב-Morning אם ל${offer.name || 'לקוח/ה'} יש אימייל — אפשר לשלוח את הקבלה בוואטסאפ`}
      </b>
      <div className="self-start max-w-full bg-[#D9FDD3] rounded-[10px] px-3 py-2.5 text-sm leading-relaxed whitespace-pre-line break-all max-h-52 overflow-y-auto">{offer.message}</div>
      <div className="flex gap-2 flex-wrap items-center">
        {href
          ? <a href={href} target="_blank" rel="noopener" className="btn-wa no-underline" title="אפתח את WhatsApp עם ההודעה המוכנה"><WhatsAppIcon />שליחה בוואטסאפ</a>
          : <span className="text-sm text-muted">אין טלפון</span>}
        <CopyButton text={offer.message} />
        {href && <span className="text-[13px] text-[#4A453C]" dir="ltr">{offer.phone}</span>}
      </div>
    </section>
  );
}
