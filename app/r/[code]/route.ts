// Public short receipt link: /r/<code> → the Morning document's download URL (fresh each time).
// Listed as public in proxy.ts — no sign-in; it reveals nothing but the one receipt.

import { db } from '@/lib/supabase';
import { fetchDocument } from '@/lib/morning';
import { CODE_PATTERN } from '@/lib/shortCode';

export const dynamic = 'force-dynamic';

function page(text: string, status: number) {
  const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>סטודיו ידיים</title></head>`
    + `<body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:90vh;margin:0;padding:24px;text-align:center;color:#26242C">`
    + `<div><p style="font-size:18px;margin:0 0 8px">${text}</p><p style="color:#77737F;margin:0">סטודיו ידיים</p></div></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!CODE_PATTERN.test(code)) return page('הקישור לא נמצא', 404);
  try {
    const { data, error } = await db().from('receipt_links').select('document_id').eq('code', code).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data?.document_id) return page('הקישור לא נמצא', 404);
    const doc = await fetchDocument(data.document_id);
    if (!doc.url) throw new Error(`Morning returned no url (ok=${doc.ok})`);
    return new Response(null, { status: 302, headers: { location: doc.url, 'cache-control': 'no-store' } });
  } catch (e) {
    console.log('[short link] open', code, e instanceof Error ? e.message : e);
    return page('לא הצלחתי לפתוח את הקבלה, נסו שוב מאוחר יותר', 502);
  }
}
