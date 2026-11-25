# Morning Write Log Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Log every Morning write to a new `morning_log` table. The log replaces the non-existent `payment_log` (duplicate checks) and feeds the dashboard's "פעולות ב-Morning" section.

**Architecture:**
- Pure row building and mapping live in `lib/morningLog.ts`, which is unit-tested.
- A private `write()` wrapper in `lib/morning.ts` performs each write and inserts the row, best-effort.
- Callers in `app/actions.ts` pass a context.
- `lib/data.ts` reads the log for the scanner and the dashboard.

**Tech Stack:** Next.js 16 server actions, Supabase (`db()` from `lib/supabase.ts`), TypeScript, `node --test --experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-11-25-morning-write-log-design.md`

## Global Constraints
- Table name `morning_log`. Columns exactly as in the spec's SQL.
- `action` ∈ `create_client | update_client | create_receipt`.
- `source` ∈ `new_child | child_page | scanner | scanner_new | scanner_second_parent`.
- Logging never throws to the caller. A failed insert only prints `console.log('[morning log] not saved:', msg)`.
- No headers or token in `request`.
- Files under `lib/` import siblings with a `.ts` extension (node test runner). UI copy is Hebrew, RTL, feminine first person; use existing tokens (`ok`, `bad`, `muted`, `chip`, `th`, `td`).
- Don't touch the Gemini prompt. The user runs anything that touches the DB or Morning live.

## Review Focus
- **Morning returns non-JSON or an empty body on error:** the row is still written, with `response: {raw}`, `ok:false`, and the status. → Task 1 test `logRow keeps raw text`.
- **Network failure (fetch throws):** the row has `status:null`, `ok:false` and `error` set, and the original error is rethrown. → Task 1 test `logRow from thrown error`.
- **Table missing:** the payment still succeeds; loaders return `[]`. → Task 2: `write` catches insert errors; Task 3: loaders catch.
- **Old or partial `payment` JSON** (missing `allocations`/`reference`): `toPaymentLog` yields `null`s or `[]`, not a crash. → Task 1 test `toPaymentLog tolerates missing payment`.
- **Receipt URL shapes** (`url.he`, `url.origin`, or a string): `document_url` is filled in each case. → Task 1 test `logRow receipt url shapes`.

---

### Task 1: Pure log helpers

**Files:**
- Create: `lib/morningLog.ts`
- Modify: `lib/types.ts` (add `MorningLogRow`)
- Test: `lib/billing.test.ts` (append; the test glob only runs `lib/*.test.ts`, so a new `lib/morningLog.test.ts` also works; prefer the new file)

**Interfaces:**
- Produces:
  - `type MorningAction = 'create_client' | 'update_client' | 'create_receipt'`
  - `type WriteCtx = { source: string; payerId?: string | null; childId?: string | null; summary?: string | null; payment?: LogPayment | null }`
  - `type LogPayment = { paid_at: string | null; raw_name: string | null; amount: number; method: string; note: string | null; reference: string | null; allocations: { child_activity_id: number; amount: number }[] }`
  - `type MorningLogRow` (lib/types.ts): every column of the SQL, with `id: number`, `created_at: string`, and the jsonb columns as `unknown` except `payment: LogPayment | null`.
  - `logRow(a: { action: MorningAction; method: 'POST' | 'PUT'; path: string; request: unknown; status: number | null; body: unknown; rawText?: string; error?: string | null; ms: number; ctx?: WriteCtx }): Omit<MorningLogRow, 'id' | 'created_at'>`
    - `ok` = status in 200–299 and no error.
    - `response` = body, or `{ raw: rawText }` when the body isn't an object.
    - For `create_receipt`, `document_id/number/url` come from the body; the url is `url.he || url.origin || url (string)`.
    - For `create_client`, `payer_id = body.id ?? ctx.payerId`.
    - `error` = given error, or `body.errorMessage` when not ok.
  - `toPaymentLog(r: MorningLogRow): PaymentLog`
    - Maps `payment.*` and the document columns into the existing `PaymentLog` type.
    - `id: String(r.id)`, `allocations: payment?.allocations ?? []`, missing fields → `null`, `amount: payment?.amount ?? 0`.

- [ ] **Step 1: Write failing tests** in `lib/morningLog.test.ts`:
  - `logRow ok receipt`: status 201, body `{id:'d1', number:5, url:{he:'h'}}` → `ok===true`, `document_id==='d1'`, `document_number==='5'`, `document_url==='h'`, `error===null`.
  - `logRow receipt url shapes`: `{url:{origin:'o'}}` → `'o'`; `{url:'s'}` → `'s'`.
  - `logRow failed`: status 400, body `{errorMessage:'bad email'}` → `ok===false`, `error==='bad email'`.
  - `logRow keeps raw text`: body `null`, rawText `'<html>'`, status 502 → `response` deep-equals `{raw:'<html>'}`.
  - `logRow from thrown error`: status `null`, error `'fetch failed'` → `ok===false`, `status===null`.
  - `logRow create_client payer`: body `{id:'c9'}` → `payer_id==='c9'`.
  - `toPaymentLog maps payment`: a row with `payment:{amount:300, reference:'R1', allocations:[{child_activity_id:7, amount:300}], …}` → `amount===300`, `reference==='R1'`, `allocations.length===1`, `morning_document_number` taken from the column.
  - `toPaymentLog tolerates missing payment`: `payment:null` → `amount===0`, `allocations` deep-equals `[]`, `reference===null`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `lib/morningLog.ts` (no imports beyond `./types.ts`) and `MorningLogRow` in `lib/types.ts`.
- [ ] **Step 4:** Run `npm test`. Expected: all pass (8 old + 8 new).
- [ ] **Step 5:** Commit: `git add lib/morningLog.ts lib/morningLog.test.ts lib/types.ts && git commit -m "Morning log: row builder and payment mapping"`

### Task 2: `write()` wrapper and call sites

**Files:**
- Modify: `lib/morning.ts` (`createMorningClient`, `updateMorningClient`, `createReceipt`, `rest`)
- Modify: `app/actions.ts`: write call sites (~240, ~282, ~377, ~393, ~411, ~433, ~1067, ~1158, ~1239, ~1256). Remove the `payment_log` inserts (~293, ~1170, ~1277).

**Interfaces:**
- Consumes: `logRow`, `WriteCtx`, `MorningAction` from Task 1.
- Produces:
  - `createMorningClient(input, ctx?: WriteCtx)`
  - `updateMorningClient(id, patch, ctx?: WriteCtx)`
  - `createReceipt(input, ctx?: WriteCtx)`
  - Return types are unchanged.

- [ ] **Step 1:** In `lib/morning.ts`, add private `async function write<T>(action: MorningAction, method: 'POST' | 'PUT', path: string, payload: unknown, ctx?: WriteCtx): Promise<T>`:
  - Fetch with a bearer token from `token()`, reading the body as text and then `JSON.parse` in try.
  - In `finally`, `await db().from('morning_log').insert(logRow(...))` inside try/catch. Log `[morning log] not saved:` with the insert error message or the thrown message.
  - Errors thrown match today's: `Morning ${path}: ${errorMessage || status}`. Network errors are rethrown as-is.
  - Import `db` from `./supabase.ts`.
- [ ] **Step 2:** Route the three writers through `write`. `rest()` becomes GET-only: drop the `'PUT'` method and the payload debug line. Remove the write `[morning debug]` console lines from `call()`; it now only carries searches.
- [ ] **Step 3:** In `app/actions.ts`, pass ctx at each write.
  - **New-child form:** `{source:'new_child', summary: name}`.
  - **Child page:**
    - payer details: `{source:'child_page', childId:id, payerId:pid, summary:'טלפון ואימייל'}`
    - contact removed: `summary:'הסרת איש/אשת קשר'`
    - contact set: `summary:\`איש/אשת קשר: ${name2}\``
    - new payer 2: `summary: clientName`
  - **Scanner:**
    - new customer: `{source:'scanner_new', summary: payerName}`
    - second parent client: `{source:'scanner_second_parent', payerId: input.payerId, summary: name}`
  - **Receipts:** `{source: 'scanner' | 'scanner_new', payerId: receiptClient, payment: {paid_at: input.date||null, raw_name, amount, method, note, reference, allocations}}`. The two other receipt sites use their own equivalents.
  - Delete the three `payment_log` inserts.
- [ ] **Step 4:** Run `npx tsc --noEmit`, then `npm test`. Expected: no errors; all tests pass.
- [ ] **Step 5:** Commit: `git commit -am "Morning log: log every write, replace payment_log inserts"`

### Task 3: Readers and dashboard

**Files:**
- Modify: `lib/data.ts` (`loadPaymentLog`; replace `loadRecentPayments` with `loadMorningLog`)
- Modify: `app/(app)/page.tsx`: the recent section (~209-244), the KPI (~128) and the loader call (~13)

**Interfaces:**
- Consumes: `toPaymentLog`, `MorningLogRow` from Task 1.
- Produces:
  - `loadPaymentLog(): Promise<PaymentLog[]>`: `morning_log` rows where `action='create_receipt'` and `ok=true`, mapped with `toPaymentLog`. Use `fetchAll<MorningLogRow>('morning_log', '*', (q) => q.eq('action', 'create_receipt').eq('ok', true))` from `lib/supabase.ts`.
  - `loadMorningLog(limit = 8): Promise<MorningLogRow[]>`: newest first.
  - Both return `[]` on error.

- [ ] **Step 1:** Implement both loaders. Grep for and remove all `loadRecentPayments` uses.
- [ ] **Step 2:** Dashboard section, retitled "פעולות ב-Morning". Each row shows:
  - `fmtDateTime(created_at)`
  - the action label: `{create_receipt:'קבלה', create_client:'לקוח/ה חדש/ה', update_client:'עדכון לקוח/ה'}`
  - the name: `mp.payers.get(payer_id)?.name || summary || '—'`
  - for receipts, `fmtMoney(payment.amount)` plus `<Method>`; otherwise `summary` when it differs from the name
  - the result:
    - ok receipt: green chip link "קבלה {document_number}"
    - ok other: green chip "✓"
    - failure: chip `bg-bad-soft text-bad` "נכשל" with `title={error}`
  - Keep the phone `<ul>` / desktop `<table>` split. Empty state: "עוד לא היו פעולות ב-Morning". The KPI "קבלות אחרונות" counts ok receipt rows.
- [ ] **Step 3:** Run `npx tsc --noEmit`, `npm test`, `npx next build`. Expected: all clean.
- [ ] **Step 4:** Commit: `git commit -am "Dashboard: Morning actions from morning_log; scanner reads receipts from it"`

### Task 4: Hand-off to the user (live checks)
- [ ] Give the user the spec's `create table public.morning_log …` SQL to run in Supabase.
- [ ] The user runs the spec's verification steps 2–5 and the missing-table check. Report back: no pushing until the user asks.
