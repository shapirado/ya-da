// Loads the whole working set once per request. The studio has tens of children
// and a few hundred monthly rows, so computing in memory is simple and fast.

import { db, fetchAll } from './supabase.ts';
import { cleanReminderDay } from './reminders.ts';
import { todayISO } from './dates.ts';
import { normName } from './matching.ts';
import type { Model } from './billing.ts';
import type { Activity, Alias, Child, ChildActivity, ClassGroup, MorningLogRow, Payer, PaymentLog, Settings } from './types.ts';
import { toPaymentLog } from './morningLog.ts';

// temp_parents has Hebrew column names (the Morning customer export).
export const P_PHONE = 'phone';
//export const P_PHONE_2 = 'טלפון';
export const P_EMAILS = 'email';
const PAYER_SELECT = `morning_customer_id,name,"${P_PHONE}","${P_EMAILS}"`;

type RawPayer = Record<string, string | null> & { morning_customer_id: string; name: string | null };

export function toPayer(r: RawPayer): Payer {
  const emails = (r[P_EMAILS] || '').split(/[,;\s]+/).filter(Boolean);
  return {
    morning_customer_id: r.morning_customer_id,
    name: r.name,
    phone: r[P_PHONE]  || null,
    email: emails[0] || null,
  };
}

export async function loadSettings(): Promise<Settings> {
  // '*': a column not added yet (reminder_day) must not break the prices
  const { data, error } = await db().from('settings').select('*').eq('id', 'default').maybeSingle();
  if (error) console.log('[settings]', error.message);
  const row = (data || {}) as Record<string, any>;
  return {
    default_full_price: row.default_full_price ?? null,
    default_discount_price: row.default_discount_price ?? null,
    reminder_day: cleanReminderDay(row.reminder_day),
  };
}

export async function loadModel(): Promise<Model> {
  const [groups, activities, children, links, rawPayers, settings] = await Promise.all([
    fetchAll<ClassGroup>('class_groups'),
    fetchAll<Activity>('activities', '*', (q) => q.order('start_date', { ascending: true })),
    fetchAll<Child>('children'),
    fetchAll<ChildActivity>('child_activity'),
    fetchAll<RawPayer>('payer_name_aliases', PAYER_SELECT),
    loadSettings(),
  ]);
  return { today: todayISO(), groups, activities, children, links, payers: rawPayers.map(toPayer), settings };
}

type AliasRow = { morning_customer_id: string; raw_name: string[] | string | null };
const aliasNames = (v: AliasRow['raw_name']): string[] => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean);

export async function loadAliases(): Promise<Alias[]> {
  const rows = await fetchAll<AliasRow>('payer_name_aliases', 'morning_customer_id,raw_name');
  return rows.flatMap((r) => aliasNames(r.raw_name).map((name) => ({ payer_id: r.morning_customer_id, raw_name: name })));
}

/** Adds a name to the payer's alias array (one row per Morning customer). Returns an error message, or null. */
export async function addAlias(payerId: string, name: string): Promise<string | null> {
  const alias = name.trim();
  if (!alias) return null;
  const cur = await db().from('payer_name_aliases').select('raw_name').eq('morning_customer_id', payerId).maybeSingle();
  if (cur.error) return cur.error.message;
  if (!cur.data) {
    return (await db().from('payer_name_aliases').insert({ morning_customer_id: payerId, raw_name: [alias] })).error?.message ?? null;
  }
  const names = aliasNames((cur.data as AliasRow).raw_name);
  if (names.some((n) => normName(n) === normName(alias))) return null;
  return (await db().from('payer_name_aliases').update({ raw_name: [...names, alias] }).eq('morning_customer_id', payerId)).error?.message ?? null;
}

/** Takes a name off the payer's alias array. Returns an error message, or null. */
export async function removeAlias(payerId: string, name: string): Promise<string | null> {
  const alias = name.trim();
  if (!alias) return null;
  const cur = await db().from('payer_name_aliases').select('raw_name').eq('morning_customer_id', payerId).maybeSingle();
  if (cur.error) return cur.error.message;
  if (!cur.data) return null;
  const names = aliasNames((cur.data as AliasRow).raw_name);
  const left = names.filter((n) => normName(n) !== normName(alias));
  if (left.length === names.length) return null;
  return (await db().from('payer_name_aliases').update({ raw_name: left }).eq('morning_customer_id', payerId)).error?.message ?? null;
}

/** Every receipt issued (morning_log, ok) as a payment — the scanner's duplicate check reads these. Empty when the table isn't there. */
export async function loadPaymentLog(): Promise<PaymentLog[]> {
  try {
    const rows = await fetchAll<MorningLogRow>('morning_log', '*', (q) => q.eq('action', 'create_receipt').eq('ok', true));
    return rows.map(toPaymentLog);
  } catch {
    return [];
  }
}

/** The latest receipts issued, newest first. */
export async function loadRecentPayments(limit = 8): Promise<PaymentLog[]> {
  const { data, error } = await db().from('morning_log').select('*').eq('action', 'create_receipt').eq('ok', true).order('created_at', { ascending: false }).limit(limit);
  if (error) return []; // table not created yet
  return ((data || []) as MorningLogRow[]).map(toPaymentLog);
}

/** The latest Morning writes of any kind, ok and failed, newest first (dashboard). */
export async function loadMorningLog(limit = 8): Promise<MorningLogRow[]> {
  const { data, error } = await db().from('morning_log').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) return []; // table not created yet
  return (data || []) as MorningLogRow[];
}

/** One family's reminders: confirmed sends (newest first, Israel dates) and an open-but-unanswered one. */
export type ReminderHistory = { sent: string[]; opened: string | null };

/**
 * reminder_log since `sinceISO`, by family. A row without status (made before confirmations) counts as sent.
 * error: the table can't be read (not created yet?) — shown on the page instead of pretending nothing was sent.
 */
export async function loadReminderLog(sinceISO: string): Promise<{ byPayer: Map<string, ReminderHistory>; error: string | null }> {
  const byPayer = new Map<string, ReminderHistory>();
  const { data, error } = await db().from('reminder_log').select('*').gte('sent_at', sinceISO).order('sent_at', { ascending: false });
  if (error) {
    console.log('[reminder_log]', error.message);
    return { byPayer, error: error.message };
  }
  for (const r of (data || []) as { payer_id: string; sent_at: string; status?: string | null }[]) {
    const first = !byPayer.has(r.payer_id);
    const h = byPayer.get(r.payer_id) || { sent: [], opened: null };
    const status = r.status || 'sent';
    // waiting for ✓ / ✗ only when the family's newest row is an 'opened' one
    if (first && status === 'opened') h.opened = r.sent_at;
    if (status === 'sent') h.sent.push(todayISO(new Date(r.sent_at)));
    byPayer.set(r.payer_id, h);
  }
  return { byPayer, error: null };
}
