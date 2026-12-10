import type { FamilyDebt } from './billing.ts';
import { fmtMoney } from './billing.ts';
import { monthName } from './dates.ts';

export function firstName(full: string | null | undefined): string {
  return (full || '').trim().split(/\s+/)[0] || '';
}

/** The reminder's opening; {שם} is the payer's first name. Editable on the reminders page (not saved). */
export const DEFAULT_OPENING = 'היי {שם}, 🙋‍♀️\n🌈תזכורת תשלום לחוג אומנות, סטודיו ידיים:';

/** The part that isn't edited: every open charge, the total and how to pay. */
export function reminderBody(d: FamilyDebt): string {
  // "עמית - אוקטובר 330₪" for a class month, "עמית - קייטנת חנוכה 450₪" for a camp
  const amount = (n: number) => `${fmtMoney(n).replace('₪', '')}₪`;
  const lines = d.charges.map((c) => `• ${c.childFirst} - ${c.isClass ? monthName(c.month) : c.shortLabel} ${amount(c.due)}`);
  const pay = `אפשר לשלם בפייבוקס או בהעברה בנקאית לדליה .`;
  return [
    ...lines,
    `*סה״כ לתשלום: ${fmtMoney(d.total)}*`,
    `${pay} \n תודה🙂`,
  ].join('\n');
}

/** Said only of classes: dropped from the opening when every open charge is a camp. */
export const CLASS_PHRASE = 'חוג אומנות, ';

/**
 * One personal message per family: the opening with the payer's name, a blank line, then the details.
 * campOnly: the family owes for camps only, so "לחוג אומנות, סטודיו ידיים" reads "לסטודיו ידיים".
 */
export function composeReminder(opening: string, payerName: string | null | undefined, body: string, campOnly = false): string {
  const text = campOnly ? opening.split(CLASS_PHRASE).join('') : opening;
  const head = text.split('{שם}').join(firstName(payerName)).trim();
  return head ? `${head}\n\n${body}` : body;
}

const STUDIO_SENDER = 'דליה הררי | סטודיו ידיים';

/** The text Morning itself sends by WhatsApp, with the document's download link. */
export function receiptMessage(number: string | null, url: string, typeLabel = 'חשבונית מס / קבלה'): string {
  return [
    `קיבלת ${typeLabel} ${number ? `${number} ` : ''}מ${STUDIO_SENDER}`,
    url,
    'כדאי לדעת: המסמך זמין להורדה למשך שנה..',
  ].join('\n');
}

/** A receipt to send by WhatsApp, because its customer has no email in Morning. */
export type ReceiptOffer = {
  name: string;
  phone: string; // '' = none: the message can only be copied
  message: string;
  checked: boolean; // false = Morning couldn't be read, so the email is unknown
};

/** The payer's own phone is `phone`; `mobile` belongs to the contact when there is one. */
export function payerPhone(c: { phone: string; mobile: string; contactPerson: string }): string {
  return c.phone || (c.contactPerson ? '' : c.mobile);
}

/**
 * The offer for a receipt just issued, or null when none is needed. Any email on the customer (the payer's or the
 * contact's) counts.
 * client null = Morning couldn't be read: offered anyway, with the details stored here.
 */
export function offerFor(
  doc: { number: string | null; url: string | null },
  client: { name: string; phone: string; mobile: string; emails: string[]; contactPerson: string } | null,
  stored: { name: string; phone: string },
): ReceiptOffer | null {
  if (!doc.url) return null;
  if (client?.emails.some((e) => e.trim())) return null;
  return {
    name: client?.name || stored.name,
    phone: client ? payerPhone(client) : stored.phone,
    message: receiptMessage(doc.number, doc.url),
    checked: !!client,
  };
}

/** Israeli phone → wa.me link (opens WhatsApp Web or the app). */
export function waLink(phone: string | null | undefined, text: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const intl = digits.startsWith('972') ? digits : '972' + digits.replace(/^0/, '');
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}
