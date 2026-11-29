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

/** One personal message per family: the opening with the payer's name, a blank line, then the details. */
export function composeReminder(opening: string, payerName: string | null | undefined, body: string): string {
  const head = opening.split('{שם}').join(firstName(payerName)).trim();
  return head ? `${head}\n\n${body}` : body;
}

/** Israeli phone → wa.me link (opens WhatsApp Web or the app). */
export function waLink(phone: string | null | undefined, text: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const intl = digits.startsWith('972') ? digits : '972' + digits.replace(/^0/, '');
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}
