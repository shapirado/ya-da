// A Morning document (GET /documents/{id}) as the invoice panel shows it. Anything missing is left out, never guessed.

export type InvoiceView = {
  id: string;
  number: string | null;
  typeLabel: string;
  statusLabel: string; // '' = unknown
  date: string | null; // YYYY-MM-DD
  createdAt: string | null; // ISO timestamp; null when Morning gives no time
  clientId: string | null;
  clientName: string;
  clientPhone: string;
  lines: { sku: string; quantity: number; description: string; price: number }[]; // before VAT
  net: number | null;
  vat: number | null;
  vatPercent: number | null;
  total: number | null;
  payments: { label: string; detail: string; date: string | null; price: number }[];
  url: string | null; // the PDF, only for the message to the customer
};

const TYPE: Record<string, string> = { 305: 'חשבונית מס', 320: 'חשבונית מס / קבלה', 330: 'חשבונית זיכוי', 400: 'קבלה' };
const STATUS: Record<string, string> = { 0: 'מסמך פתוח', 1: 'מסמך סגור', 2: 'מסמך סגור', 3: 'מסמך מבטל', 4: 'מסמך מבוטל' };
const PAYMENT: Record<string, string> = { 1: 'מזומן', 2: 'צ׳ק', 3: 'כרטיס אשראי', 4: 'העברה בנקאית', 5: 'פייפאל', 10: 'אפליקציית תשלום', 11: 'אחר' };
const APP: Record<string, string> = { 1: 'ביט', 3: 'פייבוקס' };

const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const day = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

/** Unix seconds or milliseconds, or an ISO string that has a time. */
function timestamp(v: unknown): string | null {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
  const d = typeof n === 'number' ? new Date(n < 1e11 ? n * 1000 : n) : typeof n === 'string' ? new Date(n) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

export function toInvoiceView(raw: any): InvoiceView {
  const d = raw && typeof raw === 'object' ? raw : {};
  const total = num(d.amount);
  let rate = num(d.vatRate);
  if (rate != null && rate >= 1) rate /= 100;
  let vat = num(d.vat);
  if (vat == null && rate != null && total != null) vat = r2(total - total / (1 + rate));
  const net = total != null && vat != null ? r2(total - vat) : null;
  if (rate == null && vat != null && net) rate = vat / net;

  // line prices come with or without VAT: whichever sum they add up to says which
  const rows = list(d.income).map((l) => {
    const quantity = num(l.quantity) ?? 1;
    return { sku: String(l.catalogNum || l.sku || ''), quantity, description: String(l.description || ''), price: (num(l.price) ?? 0) * quantity };
  });
  const sum = rows.reduce((t, l) => t + l.price, 0);
  const near = (n: number) => Math.abs(sum - n) < 0.05;
  const withVat = net != null && total != null && rate != null && !near(net) && near(total);

  return {
    id: String(d.id || ''),
    number: d.number != null ? String(d.number) : null,
    typeLabel: TYPE[d.type] || 'מסמך',
    statusLabel: STATUS[d.status] || '',
    date: day(d.documentDate) || day(d.date),
    createdAt: timestamp(d.creationDate),
    clientId: d.client?.id ? String(d.client.id) : null,
    clientName: String(d.client?.name || ''),
    clientPhone: String(d.client?.phone || d.client?.mobile || ''),
    lines: rows.map((l) => ({ ...l, price: r2(withVat ? l.price / (1 + rate!) : l.price) })),
    net,
    vat,
    vatPercent: rate != null ? Math.round(rate * 1000) / 10 : null,
    total,
    payments: list(d.payment).map((p) => ({
      label: PAYMENT[p.type] || '',
      detail: String(p.type) === '10' ? APP[p.appType] || '' : '',
      date: day(p.date),
      price: r2(num(p.price) ?? 0),
    })),
    url: d.url?.he || d.url?.origin || (typeof d.url === 'string' ? d.url : null),
  };
}
