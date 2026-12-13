// Short receipt links (/r/<code>) instead of Morning's ~250-character download URL. Server only.

import { db } from './supabase.ts';
import { newCode } from './shortCode.ts';

/** The production app, so a link is the same whether it was made in dev or production (override: SHORT_LINK_BASE). */
const DEFAULT_BASE = 'https://ya-da.vercel.app';

async function origin(): Promise<string> {
  return (process.env.SHORT_LINK_BASE || DEFAULT_BASE).replace(/\/+$/, '');
}

/**
 * The short link for a Morning document: reuses its code or creates one.
 * Never throws: on any problem (e.g. the receipt_links table is missing) it returns the long Morning URL.
 */
export async function receiptShortUrl(documentId: string | null | undefined, longUrl: string): Promise<string> {
  if (!documentId) return longUrl;
  try {
    const base = await origin();
    const found = await db().from('receipt_links').select('code').eq('document_id', documentId).maybeSingle();
    if (found.error) throw new Error(found.error.message);
    if (found.data?.code) return `${base}/r/${found.data.code}`;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newCode();
      const ins = await db().from('receipt_links').insert({ code, document_id: documentId });
      if (!ins.error) return `${base}/r/${code}`;
      if (ins.error.code !== '23505') throw new Error(ins.error.message);
      // unique violation: the code was taken, or another request just linked this document
      const again = await db().from('receipt_links').select('code').eq('document_id', documentId).maybeSingle();
      if (again.data?.code) return `${base}/r/${again.data.code}`;
    }
    throw new Error('no free code after 5 tries');
  } catch (e) {
    console.log('[short link]', documentId, e instanceof Error ? e.message : e);
    return longUrl;
  }
}
