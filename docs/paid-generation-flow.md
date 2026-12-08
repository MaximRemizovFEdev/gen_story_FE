# Paid Generation Draft Flow

Original backend contract source: `../gen_story_BE/docs/swagger.yaml`, checked on 2026-09-26.
Package integration follows the supplied contract in `PLAN-generation-packages.md` (2026-11-09).

## Endpoints

- `GET /api/payments/generation/status`
  - Session-scoped balance: `{ paid, availableGenerations, reservedGenerations, balanceVersion, packageSize, canPurchase }`.
  - Optional `purchaseId`/`paidAt` are never required for spending credits, including administrator grants.
  - Balance, current and draft/status reads use `cache: "no-store"`; server must also disable caching. Reads have no side effects.
- `POST /api/generation-drafts/{draftId}/start`
  - Returns `202 { operationId, draftId, generationStatus, storyId? }` without paymentStatus.
  - Used only for available credits. Existing draft/status supplies the full operation for normal polling.
- `POST /api/generation-drafts`
  - JSON questionnaire, or multipart `formData` plus `childPhoto`.
  - Returns `201 { draftId, expiresAt }`.
  - The backend derives ownership from the authenticated session.
- `POST /api/payments/generation/create`
  - JSON body: `{ "draftId": "..." }`.
  - Returns `201 { purchaseId, providerPaymentId, confirmationUrl }`.
  - The frontend opens `confirmationUrl` in the current tab.
- `GET /api/generation-drafts/{draftId}/status`
  - Explicit, owner-scoped operation lookup.
  - A foreign or missing operation returns `404`; the frontend must not replace it with discovery.
- `GET /api/payments/generation/current`
  - Read-only discovery for reload/sign-in without browser-held state.
  - Returns `{ operation: null }` when no eligible operation exists.
  - Never creates drafts, payments, generation, or retries failures.
- `GET /api/generate-flow/{storyId}/status`
  - Existing stage polling after an operation exposes a nonterminal `storyId`.
- `GET /api/books`
  - Existing authenticated library refresh.

## Operation Statuses

`paymentStatus` values:
`not_created`, `pending`, `paid`, `reserved`, `consumed`, `canceled`, `failed`, `generation_failed`.

`generationStatus` values:
`not_started`, `queued`, `running`, `success`, `error`.

Frontend states:

- `checking_payment`: no payment yet or provider confirmation is pending.
- `payment_confirmed`: payment is paid but generation has not started.
- `generating`: generation is queued/running or a nonterminal `storyId` exists.
- `ready`: payment is consumed, generation is successful, and `storyId` is present.
- `error`: canceled/failed payment, generation failure, malformed status, or unavailable explicit operation.

## Recovery Rules

- Return URLs may contain `draftId`, `draft_id`, `operationId`, or `operation_id`; these are read identifiers only.
- Explicit return identifiers use `/generation-drafts/{draftId}/status` and preserve `404`.
- Plain returns, reloads, and later sign-ins use `/payments/generation/current`.
- Discovery selection is backend-defined: paid/reserved first, then active pending payments, then terminal operations; newest wins within a priority group.
- Consumed and generation-failed operations remain discoverable after draft/photo cleanup.
- Payment-create uncertainty is reconciled by read-only status calls. The frontend does not automatically repeat payment creation.
- `PAYMENT_RETURN_URL` is a backend deployment setting pointing at the frontend `/payment-return` route.

## New checkout after a finished or unpaid purchase

- Each photo-step visit checks current operation and balance read-only. Pending/failed balance checks block submission; retry preserves inputs/photo. Submission reads balance again before creating the draft.
- Positive `availableGenerations` permits a new draft followed by start, without checkout or redirect. `paid` and payment metadata do not grant or deny this branch.
- An accepted balance-funded start opens the existing `/payment-return?draftId=...` waiting screen, using the same result and recovery handlers as checkout.
- At zero, checkout requires `canPurchase: true`, no reserved generations, and either no operation, a finished purchase (`consumed`, `generation_failed`, `canceled`, `failed`), or exactly `pending/not_started`. Unknown states block this purchase branch. Button and submission use the same predicate.
- Zero with an unfinished reservation displays the existing operation, without offering another purchase. A new user-initiated attempt creates a new draft. Discovery never starts or retries generation.
- Payment confirmation grants five generations and the backend starts the original draft (four available, one reserved). Frontend never calls start after checkout. Historical payment links retain their original quantity of one; the client does not assume every entitlement contains five credits.
- Balance-funded `queued/running` map to `reserved`, `success` to `consumed`, and `error` to `generation_failed`. Existing status enums and result handlers are retained.
- Balance is refreshed on accepted start, observed funding and terminal results. Refresh errors do not hide accepted generation or ready books. The backend returns a failed reservation exactly once; the client never adjusts the count locally.
- While the questionnaire is retained in this session, “Повторить создание” explicitly sends it as a new draft after failure. It never restarts the failed draft. After reload, fill a new questionnaire; the existing “Обновить статус” remains read-only.
- `payment_success` is emitted only on explicit `paid` status; balance reservations/consumption do not represent a new payment. Checkout start and generation success retain their separate goals.
- A listed ready book takes precedence over the same completed flow placeholder, including repeated photo-step discovery. A missing book can be reloaded with “Обновить библиотеку”; reconciliation does not block a permitted checkout.
- This supersedes the null-only permission rule recorded in archived change `2026-10-03-recheck-generation-on-photo-step`. That archive documents historical behavior. Persistent history of multiple failed stories remains outside this frontend fix.

## Polling and replacement checkout

- Operation status reads use one sequential automatic polling chain per selected draftId. The first automatic read starts on tracking; subsequent reads wait 3000 ms after the previous request settles. Fresh response objects and pending-to-paid transitions do not reset the timer. Slow requests never overlap within that chain.
- Explicit recovery and photo-step checks supersede the previous tracking generation and resume one chain for the selected operation. Terminal results, story allocation, logout and disposal stop operation polling; story progress retains its 10-second interval.
- Accepting a new submission cancels the previous poll before creating a fresh draft and payment. Late old responses cannot restore the old operation. Duplicate clicks while submission is in progress do not create another checkout.
- Draft-creation failure keeps the form/photo and does not automatically resume discovery or old polling. After a new draft is accepted, uncertain payment creation and read-only retries target only that new draftId, including 404 and transient failures; they never fall back to the old checkout or repeat POST automatically. While this attempt remains tracked, permission rechecks use its explicit status rather than discovery of a previous payment.
- Detaching local tracking does not cancel the old provider payment. Its URL may remain payable. On reload, normal server discovery may return that old pending operation; pending/not_started still permits a new attempt.

## Races and payment availability

- Start 402 and checkout 409 reconcile balance/current using reads, displaying the winning operation. These rejected attempts do not trigger another write or automatic payment. Explicit status lookup 404 still never falls back to discovery; discovery after a rejected write is a separate race reconciliation.
- Uncertain start/checkout responses recover only the accepted draftId; POST is never repeated automatically. Repeated start on the same draft remains backend-idempotent; repeated checkout for the same draft retains its link and price.
- Checkout 503 means new payments are unavailable. Available credits remain usable; no shared payment feature flag disables start.
- Displayed `service.price` is the whole package price, with no multiplication by five. It remains deployment configuration and must match the backend/admin price; the balance API is not a price API.

## Coordinated release

1. Make the new endpoints available on a compatible backend. Deploy this frontend before enabling packages; missing balance endpoints are errors, never an assumed zero balance. Account for already-open old client tabs, which will receive checkout 409 with positive credit.
2. Back up backend SQLite and data; stop new checkout/start and account for in-flight operations. Run `npm.cmd run prisma:migrate` and `npm.cmd run prisma:generate` in the backend repository.
3. Before accepting requests, verify idempotent historical entitlement conversion, queued recovery and returning interrupted running reservations without repeated model calls. Verify ready books against explicit book/success and current sources.
4. Jointly test old/new checkout, manual grants, reload/sign-in, cleanup, refunds, retry, two concurrent starts on the final credit (one accepted, one 402), and duplicate webhooks with no duplicate credit.
5. Enable packages only after compatibility and smoke checks. After package credits are spent, use a forward fix or reconcile ledger movements; do not run the old backend binary against that balance.

Backend migration, payment webhooks, ledger/refund invariants and production release checks require the backend environment and are not validated by frontend unit tests.
