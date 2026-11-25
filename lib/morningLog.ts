// morning_log rows: built from a Morning write (lib/morning.ts) and read back as payments (lib/data.ts).

import type { LogPayment, MorningLogRow, PaymentLog } from './types.ts';

export type MorningAction = MorningLogRow['action'];

/** What the app knows about a write: where it came from and who it's about. */
export type WriteCtx = {
  source: string;
  payerId?: string | null;
  childId?: string | null;
  summary?: string | null;
  payment?: LogPayment | null;
};

const str = (v: unknown): string | null => (v == null || v === '' ? null : String(v));

/** The row for one write. `status` null = no response (network error). */
export function logRow(a: {
  action: MorningAction;
  method: 'POST' | 'PUT';
  path: string;
  request: unknown;
  status: number | null;
  body: unknown;
  rawText?: string;
  error?: string | null;
  ms: number;
  ctx?: WriteCtx;
}): Omit<MorningLogRow, 'id' | 'created_at'> {
  const body = a.body && typeof a.body === 'object' ? (a.body as Record<string, any>) : null;
  const ok = a.status != null && a.status >= 200 && a.status < 300 && !a.error;
  const receipt = a.action === 'create_receipt' && ok && body;
  const url = receipt ? body.url?.he || body.url?.origin || (typeof body.url === 'string' ? body.url : null) : null;
  return {
    action: a.action,
    method: a.method,
    path: a.path,
    ok,
    status: a.status,
    error: a.error || (!ok ? str(body?.errorMessage) ?? (a.status != null ? `HTTP ${a.status}` : null) : null),
    duration_ms: Math.round(a.ms),
    source: a.ctx?.source ?? null,
    payer_id: (a.action === 'create_client' && ok ? str(body?.id) : null) ?? a.ctx?.payerId ?? null,
    child_id: a.ctx?.childId ?? null,
    summary: a.ctx?.summary ?? null,
    payment: a.ctx?.payment ?? null,
    document_id: receipt ? str(body.id) : null,
    document_number: receipt ? str(body.number) : null,
    document_url: url,
    request: a.request ?? null,
    response: body ?? (a.rawText ? { raw: a.rawText } : null),
  };
}

/** A receipt row as the scanner's PaymentLog (duplicate checks, earlier payments of a charge). */
export function toPaymentLog(r: MorningLogRow): PaymentLog {
  const p = r.payment;
  return {
    id: String(r.id),
    created_at: r.created_at,
    paid_at: p?.paid_at ?? null,
    payer_id: r.payer_id,
    raw_name: p?.raw_name ?? null,
    amount: Number(p?.amount ?? 0),
    method: p?.method ?? null,
    note: p?.note ?? null,
    reference: p?.reference ?? null,
    morning_document_id: r.document_id,
    morning_document_number: r.document_number,
    morning_document_url: r.document_url,
    allocations: p?.allocations ?? [],
  };
}
