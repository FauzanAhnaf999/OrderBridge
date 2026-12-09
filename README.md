# OrderBridge — Order-to-Cash Workflow Service

OrderBridge helps Sales Operations and Finance Operations move an accepted B2B deal through provisioning and invoice creation while preserving a clear recovery path when a downstream system fails. The default local scenario runner uses synthetic provider adapters and an in-memory workflow store. A separate Pub/Sub push consumer and PostgreSQL workflow repository exercise durable event acceptance and recovery boundaries locally; neither connects to a real CRM, cloud accountancy service, or production environment.

## Use case

A fictional customer signs a EUR subscription. Sales Ops expects the order to enter delivery once, and Finance Ops expects one invoice request. If an accounting call fails or times out, an operator needs to see whether provisioning already succeeded and whether an invoice may already exist. OrderBridge records step outcomes, uses stable operation keys, and reconciles ambiguous results before requesting another invoice. `COMPLETED` means the configured mock adapters returned successful provisioning and invoice results; it does not mean payment was collected.

## Users

- **Sales Operations** checks that an accepted order has entered delivery and sees its current state.
- **Finance Operations** investigates an invoice failure or uncertain response before a retry.
- **Service operators** review the failed step, correlation ID, safe error category and workflow history before requesting recovery.
- **Integration engineers** add provider adapters behind the canonical order contract.

## Run the local demo

Requires Node.js 22 or newer. From this folder, install the app's development dependencies and run a scenario:

```sh
npm ci
npm run demo -- --scenario=success
```

The demo prints a synthetic order result and its workflow history. Use these scenarios to inspect recovery behavior:

```sh
npm run demo -- --scenario=accounting-failure
npm run demo -- --scenario=recover
npm run demo -- --scenario=ambiguous-reconciled
npm run demo -- --scenario=ambiguous-unknown
```

`accounting-failure` stops in `NEEDS_ATTENTION` before invoice creation. `recover` injects the same failure and then demonstrates a retry that resumes at accounting. `ambiguous-reconciled` simulates an invoice created by the mock provider whose response was lost; the workflow finds it by operation key and completes without creating a second invoice. `ambiguous-unknown` pauses because the provider lookup cannot establish the outcome. Each command starts with fresh in-memory state, so the retry demonstration is performed within one process. It does not demonstrate recovery across a process restart.

## Architecture

```mermaid
flowchart LR
  E[Accepted canonical order] --> W[OrderBridge workflow]
  W --> S[(Workflow store)]
  W --> P[Mock provisioning adapter]
  W --> A[Mock accounting adapter]
  P --> W
  A --> W
  W --> H[Status and audit result]
```

The Pub/Sub push handler and AWS SQS long-poll consumer accept the same versioned `order.accepted` contract and transactionally persist event deduplication, canonical account/order state, its initial workflow step and audit event to PostgreSQL. Pub/Sub responds only after commit; the SQS worker deletes only after commit. Redelivery returns the already accepted order. The AegisRev publisher and OrderBridge subscriber can be deployed separately through GCP or AWS infrastructure, but no cloud deployment has been verified. The subscriber persists the accepted order; dispatch from that record into the order-to-cash state machine is still a separate boundary. The default scenario runner accepts a synthetic order fixture and uses an in-memory store. `PostgresWorkflowStore` persists state transitions and audit history for local integration tests; provider adapters remain synthetic. See [the SQS setup and IAM boundary](integration/README.md#aws-sqs-long-poll-consumer).

## Recovery rules

- Every external side effect uses a stable operation key so the mock provider can return the same logical result on replay.
- The workflow records that a step started before calling an adapter, then reconciles by key after a crash or ambiguous result.
- An unknown provider lookup remains `NEEDS_ATTENTION`; the service does not issue a second invoice blindly.
- Retry is an internal workflow operation. A real API must authenticate the operator, check current eligibility, require a reason, and record an audit event before invoking it. The static operations console is not connected to this service.

## Project structure

- `domain/migrations/` — PostgreSQL migration for durable order, step, invoice and audit state.
- `domain/REPOSITORY_CONTRACT.md` — transaction and persistence requirements for a future PostgreSQL store.
- `workflow/` — order-to-cash state machine and step recovery rules.
- `adapters/` — synthetic provider behavior and failure injection.
- `integration/` — local demo runner and in-memory store support.
- `workflow/postgres-store.ts` — PostgreSQL workflow repository with per-order advisory locking and transactional state/audit saves.

## Development commands

```sh
npm run typecheck
npm test
```

The commands check TypeScript and run workflow scenarios. For the PostgreSQL migration, event-consumer and persistence integration tests, run the isolated test script on Windows with PostgreSQL 18 binaries installed:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-postgres.ps1
```

It creates and removes a temporary local cluster and applies the migration to a disposable database. Alternatively, to exercise the suite against a disposable PostgreSQL 15+ database you control:

    $env:DATABASE_URL = "postgres://postgres:postgres@localhost:5432/orderbridge"
    psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f domain/migrations/001_orderbridge.sql
    npm test

The PostgreSQL integration cases persist an unknown invoice outcome, open a fresh store instance to simulate a worker restart, verify audit rows and per-step attempt counts, check that concurrent work for one order is serialized while separate orders can proceed, and exercise duplicate Pub/Sub delivery plus concurrent account linking. The default `npm test` skips database-only cases unless `DATABASE_URL` is set. Do not point this migration test at a database containing data you need.

The same test command includes fake-SQS cases for long-poll settings, post-commit deletion, retained invalid/permanent/transient messages, and delete failures. These do not call AWS or need credentials.

The PostgreSQL store is a persistence boundary, but the default demo runner still selects `MemoryWorkflowStore`. To exercise database persistence, set `DATABASE_URL` and run the isolated PostgreSQL script. External provisioning/accounting adapters remain in-memory mocks, so their effects cannot be recovered after a real process restart. See [the Pub/Sub and SQS integration guide](integration/README.md) for subscriber runtimes and acknowledgement behavior.

## Boundaries

All example accounts, order IDs, invoices and entitlements are synthetic. The PostgreSQL workflow store persists local workflow state and audit transitions, while mock adapter effects reset on restart. There is no live provider connector, durable external-effect reconciliation, Temporal worker, production authentication, cross-process tracing or cloud deployment yet. Audit entries in the memory demo are illustrative; database audit writes are transactional but still require deployment permissions and retention controls.

## Operational questions before a real connector

Confirm who owns an invoice exception, which currencies and tax rules apply, how long provider lookups remain reliable, what retry budget is safe, and when an entitlement can be revoked. Preserve an unknown invoice outcome for reconciliation rather than guessing that a timeout means no invoice was created.
