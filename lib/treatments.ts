// טיפולים: shiatsu treatments, billed in Morning only (no table, no children or activities).

/** The Morning catalogue item "טיפול שיאצו". */
export const TREATMENT_ITEM_ID = '9955bd11-f3b6-4904-b2a6-9fcbf225103e';
export const TREATMENT_LINE = 'טיפול שיאצו';

/** "שירה מטופלת" → "שירה": the phone contact's tag isn't part of the name. */
export function cleanContactName(name: string | null | undefined): string {
  return (name || '').replace(/(^|\s)[-–(]*מטופל(ת)?[)]*(?=\s|$)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–,]+|[\s\-–,]+$/g, '');
}

/** Israeli phone, digits only, local form: "+972 50-444-4040" → "0504444040". '' when none. */
export function phoneDigits(p: string | null | undefined): string {
  const d = (p || '').replace(/\D/g, '');
  if (!d) return '';
  return d.startsWith('972') ? '0' + d.slice(3) : d;
}

/** Display form: "0504444040" → "050-4444040" (other lengths left as digits). */
export function normPhone(p: string | null | undefined): string {
  const d = phoneDigits(p);
  return /^05\d{8}$/.test(d) ? `${d.slice(0, 3)}-${d.slice(3)}` : d;
}

export type TreatmentCandidate = { id: string; name: string; phone: string; email: string; phoneMatch: boolean };

/** Search hits from several searches: once each, the ones with the contact's phone first. */
export function rankClients(hits: { id: string; name: string; phone: string; email: string }[], phone: string | null | undefined): TreatmentCandidate[] {
  const want = phoneDigits(phone);
  const seen = new Set<string>();
  const out: TreatmentCandidate[] = [];
  for (const h of hits) {
    if (!h.id || seen.has(h.id)) continue;
    seen.add(h.id);
    out.push({ ...h, phoneMatch: !!want && phoneDigits(h.phone) === want });
  }
  return out.sort((a, b) => Number(b.phoneMatch) - Number(a.phoneMatch));
}

/**
 * How many treatments a payment covers, from the item's price in Morning: ₪700 at ₪350 → 2.
 * exact false = the amount doesn't divide evenly (or no price): one treatment at the amount paid.
 */
export function treatmentQuantity(amount: number | null, unitPrice: number | null): { quantity: number; exact: boolean } {
  if (!amount || amount <= 0 || !unitPrice || unitPrice <= 0) return { quantity: 1, exact: false };
  const q = amount / unitPrice;
  const n = Math.round(q);
  return n >= 1 && Math.abs(q - n) < 1e-6 ? { quantity: n, exact: true } : { quantity: 1, exact: false };
}

/** The invoice line's unit price: the amount split evenly over the quantity, to the agora. */
export function unitPriceFor(amount: number, quantity: number): number {
  const q = quantity >= 1 ? Math.floor(quantity) : 1;
  return Math.round((amount / q) * 100) / 100;
}
