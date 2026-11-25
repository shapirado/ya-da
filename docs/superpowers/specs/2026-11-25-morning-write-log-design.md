# Morning write log — short design

## Context
Nothing durable records what the app sends to Morning. The `[morning debug]` console lines vanish with the server.

The code also writes a `payment_log` table that doesn't exist. Its three inserts fail silently (errors aren't checked), so:
- the dashboard's "תשלומים אחרונים" is always empty;
- the scanner's duplicate warnings (same reference, same amount on the same date, earlier payments of a charge) never match anything.

Purposes (user):
- **Debugging failures:** what was sent to Morning and what came back.
- **The dashboard section:** show all Morning actions from the log.
- **Replacing payment_log:** the log becomes the single record of receipts, so the duplicate checks work.

**Goals**
- One row per Morning **write** (create client, update client, create receipt), successful or failed, including network errors and no response. Each row holds the request, the status, the response, the error, the duration and the app context.
- Receipt rows also keep the payment details the scanner needs.

**Non-goals**
- Reads: searches, GET client, document fetch.
- A full log page; the dashboard shows the latest rows.

**Anti-goals**
- Logging never blocks or fails a payment or save.
- The auth token is never stored.

## Approaches
- **A: one wrapper in lib/morning.ts that all writes go through.** It covers every write, including future ones, and reads never pass through it.
- B: log at each call site. 8 sites to keep in step, and any write someone forgets goes unlogged.
- C: log every fetch. Includes reads; the child page's receipt searches would flood it.

**Picked: A, plus app context** (source, payer, child, and payment details for receipts) passed by the callers. The log also replaces `payment_log`, and the dashboard shows all actions.

## Design
**Table** (the user creates it in Supabase):
```sql
create table public.morning_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  action text not null,        -- create_client | update_client | create_receipt
  method text not null,        -- POST | PUT
  path text not null,          -- /clients, /clients/{id}, /documents
  ok boolean not null,
  status int,                  -- HTTP status; null when no response
  error text,                  -- Morning's errorMessage or the network error
  duration_ms int,
  source text,                 -- new_child | child_page | scanner | scanner_new | scanner_second_parent
  payer_id uuid,               -- Morning client the action is about (new id for create_client)
  child_id uuid,
  summary text,                -- short Hebrew line for the dashboard, e.g. "טלפון ואימייל" / "גילי (גור)"
  payment jsonb,               -- receipts only: { paid_at, raw_name, amount, method, note, reference, allocations }
  document_id text, document_number text, document_url text,   -- receipts, from Morning's response
  request jsonb,               -- body sent (no headers/token)
  response jsonb               -- Morning's body ({raw} if not JSON)
);
```

**lib/morning.ts**
- `type WriteCtx = { source; payerId?; childId?; summary?; payment? }`.
- Private `write<T>(action, method, path, payload, ctx?)`:
  - Fetches with the bearer token, times the call and parses the body.
  - In `finally`, inserts one `morning_log` row via `db()` from `lib/supabase.ts`. For receipts it fills `document_id/number/url` from the response. For `create_client` it sets `payer_id` to the new id.
  - The insert is wrapped in try/catch: on failure it logs `console.log('[morning log] not saved:', …)` and carries on.
  - It throws the same errors `call()`/`rest()` throw today.
- `createMorningClient`, `updateMorningClient` and `createReceipt` take an optional `ctx` and go through `write`.
- `call()` stays for searches; `rest()` keeps GET only. The write `[morning debug]` console lines go away.

**app/actions.ts**
- Pass `ctx` at the write call sites: new-child form, child page saves (payer 1 details, contact add/remove, new payer 2), scanner (new customer, receipt, new customer's receipt, second parent).
- Receipts get a `payment` built from data that's already there (date, rawName, amount, method, note, reference, allocations).
- Remove the three `payment_log` inserts (~293, ~1170, ~1277).

**lib/data.ts**
- `loadPaymentLog()` reads `morning_log` where `action='create_receipt' and ok`. It maps each row to the existing `PaymentLog` shape (`paid_at`, `payer_id`, `raw_name`, `amount`, `method`, `note`, `reference`, `allocations` from `payment`; the document fields from their columns). The scanner's duplicate code stays unchanged.
- `loadRecentPayments` becomes `loadMorningLog(limit)` and returns the latest rows of any action, successes and failures.
- Each loader returns `[]` if the table is missing, as today.
- New `MorningLogRow` type in `lib/types.ts`.

**Dashboard (app/(app)/page.tsx)**
- The "תשלומים אחרונים" section becomes "פעולות ב-Morning", showing the last 8 rows. Each line shows:
  - the date and time
  - the action: קבלה / לקוח/ה חדש/ה / עדכון לקוח/ה
  - the payer name, from `payer_id` via `mp.payers`, else the `summary`
  - the amount (receipts only)
  - the result: a green "קבלה N" link, or ✓ for client actions; failures get a red "נכשל" chip with the error in its title
- Same table/list split for desktop and phone as today; the "לכל התשלומים" link stays.
- The "קבלות אחרונות" KPI counts the successful receipt rows among those loaded.

**My calls:**
- Responses are stored in full.
- No retention for now.
- Personal details stay in the payloads (the user's own DB, needed for debugging).
- `payment_log` isn't referenced anymore, and there's no table to drop.

## Files
- `lib/morning.ts`
- `app/actions.ts`
- `lib/data.ts`
- `lib/types.ts`
- `app/(app)/page.tsx`
- After approval, this doc is copied to `docs/superpowers/specs/2026-11-25-morning-write-log-design.md`.

## Verification
- `npx tsc --noEmit`, `npm test`, `npx next build`.
- User runs it:
  1. Create the table.
  2. Issue a receipt from the scanner, and change a phone on a child page.
  3. Check the dashboard shows both lines (receipt with its link, client update with ✓), and that `morning_log` has the request/response.
  4. Scan the same screenshot again; the scanner should now warn it's a duplicate.
  5. Force a failure (e.g. an invalid email on a payer); the dashboard should show a red "נכשל" line with Morning's error.
- With the table missing, payments still go through (only a `[morning log] not saved` console line) and the dashboard shows its empty state.
