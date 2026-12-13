// After a receipt is issued: does its customer have an email in Morning? If not, a WhatsApp message to send instead.

import { db } from './supabase.ts';
import { getMorningClient, type MorningClient } from './morning.ts';
import { offerFor, type ReceiptOffer } from './messages.ts';
import { P_PHONE } from './data.ts';
import { receiptShortUrl } from './shortLink.ts';

/** Never throws: the receipt is already issued, so a problem here must not look like a failed payment. */
export async function receiptOffer(clientId: string, doc: { id?: string | null; number: string | null; url: string | null }): Promise<ReceiptOffer | null> {
  try {
    if (!doc.url) return null;
    doc = { ...doc, url: await receiptShortUrl(doc.id, doc.url) };
    let client: MorningClient | null = null;
    try {
      client = await getMorningClient(clientId);
    } catch (e) {
      console.log('[receipt offer] Morning client', clientId, e instanceof Error ? e.message : e);
    }
    const stored = { name: '', phone: '' };
    if (!client) {
      const { data } = await db().from('payer_name_aliases').select(`name,${P_PHONE}`).eq('morning_customer_id', clientId).maybeSingle();
      const row = data as Record<string, string | null> | null;
      stored.name = row?.name || '';
      stored.phone = row?.[P_PHONE] || '';
    }
    return offerFor(doc, client, stored);
  } catch (e) {
    console.log('[receipt offer]', e instanceof Error ? e.message : e);
    return null;
  }
}

/** The same for a Morning document id (new-child form: the offer shows on the page it redirects to). */
export async function receiptOfferFor(documentId: string): Promise<ReceiptOffer | null> {
  const { data, error } = await db().from('morning_log').select('payer_id,document_number,document_url')
    .eq('action', 'create_receipt').eq('ok', true).eq('document_id', documentId).limit(1).maybeSingle();
  if (error) console.log('[receipt offer] log row', documentId, error.message);
  if (!data?.payer_id) return null;
  return receiptOffer(data.payer_id, { id: documentId, number: data.document_number, url: data.document_url });
}
