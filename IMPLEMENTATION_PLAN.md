# OrderBridge — Order-to-Cash Workflow Service

## Implementation status (2026-12-09)

The milestones below capture the intended design and acceptance gates. Implemented and locally verified: the order-to-cash state machine and recovery paths, PostgreSQL workflow persistence, idempotent Pub/Sub push and AWS SQS polling consumers, transactional event deduplication, container build configuration, and unit/PostgreSQL integration coverage. Provider effects remain synthetic. A consumed accepted order is persisted but is not automatically dispatched into the workflow yet; live cloud delivery and hosted CI are also unverified.

## Product purpose

OrderBridge coordinates the operational hand-off after a B2B deal is marked won. Sales Operations needs to know that the accepted commercial terms reached the delivery workflow; Finance Operations needs one invoice request; and an on-call operator needs to recover a partial failure without repeating completed work. The first runnable scenario uses a fictional cloud-services subscription and synthetic CRM, provisioning, and accounting adapters.

This service owns the lifecycle of an accepted order and its step outcomes. It does not own CRM deal negotiation, tax policy, payment collection, or entitlement policy. `COMPLETED` means provisioning and invoice creation succeeded in the configured adapters; it does not mean the customer paid.

## Users and when they use it

- **Sales Operations** checks whether a won deal has been accepted and whether delivery has started.
- **Finance Operations** checks whether an invoice was created and investigates an uncertain provider response before requesting another action.
- **Service operator** inspects a failed step, sees completed work and its correlation ID, then requests an eligible retry with a reason.
- **Integration engineer** adds or changes an adapter while preserving canonical entities, idempotency and observable failure behavior.

The practical use case is a deal that has been accepted once, provisioned successfully, then encountered a timeout while requesting an invoice. OrderBridge must discover whether the accounting provider created the invoice, continue if it can prove the outcome, and pause for a human if the outcome remains unknown. It must never create a second logical invoice merely to make the workflow appear green.

## Domain ownership and boundaries

OrderBridge consumes the canonical accepted-order event defined by [AegisRev-Intake](https://github.com/FauzanAhnaf999/AegisRev-Intake). Provider payloads stay inside their adapters. This service owns `Order`, `Subscription`, `Invoice` request state, workflow state, and the operational audit of transitions. It references `Account` by canonical ID and source references; it does not become the master for account names or CRM configuration.

The existing initial schema in [`domain/schema.sql`](domain/schema.sql) is the starting point for `Account`, `Order`, `Subscription`, `Invoice`, and `AuditEvent`. Before applying it, implement migrations and verify its constraints against the workflow transitions. In particular, persist the immutable commercial-terms snapshot on the accepted order, use integer minor currency units, and enforce a unique source deal and one logical subscription/invoice per order. Provider references and status are stored separately from the original accepted terms.

## Normal and exception flow

1. Receive a canonical order and correlation ID from the Pillar 1 outbox; record or resolve the operation idempotently.
2. Validate the captured commercial snapshot and transition `RECEIVED → VALIDATED`.
3. Request provisioning with a stable per-order operation key; persist the entitlement reference before the next side effect.
4. Request invoice creation with its stable key. If the request times out, query the accounting adapter by that key before any retry.
5. Enqueue notification after successful invoice creation. Notification trouble is visible but cannot silently undo provisioning or an invoice.
6. Show state, completed steps, safe error category, audit events and correlation ID in the operator surface. An authorized operator requests a retry with a reason; the workflow rechecks current eligibility and resumes at the failed step.

Known failure before an effect enters `NEEDS_ATTENTION`; a proven completed effect is saved and skipped on resume. An unknown result is represented explicitly and must be reconciled or escalated. Do not automatically revoke a provisioned entitlement because accounting is temporarily unavailable. Corrections to accepted commercial terms create a new versioned operator action and audit record; they do not rewrite the source event.

## Implementation milestones

### 0. Resolve business rules and interfaces

Confirm who owns an invoice exception, what source deal uniquely identifies an order, which currencies and product types the demo supports, the invoice lookup guarantees, and the retry/retention limits. Map the Pillar 1 event fields to the canonical order and define the output contract for status, audit and operator retry. Use synthetic EUR examples until a domain owner supplies other rules.

**Exit criteria:** a versioned mapping document and example order state diagram answer each question or label an explicit demo assumption; no tax or payment behavior is implied.

### 1. Complete a durable vertical slice

Replace the in-memory workflow store with PostgreSQL persistence and migrations. Store the order state, step results, stable operation keys, retry count and audit event transactionally. Consume the Pillar 1 outbox event idempotently. Keep provisioning/accounting adapters synthetic at this stage so the failure paths are deterministic and repeatable.

**Exit criteria:** a clean local setup processes a valid event to one entitlement and one invoice; duplicate event delivery returns the same operation; concurrent workers do not create duplicate logical effects; killing and restarting the worker after a committed step resumes without repeating that step.

### 2. Make exception handling safe for operators

Implement status and incident queries, an eligibility-checked retry command, operator identity and reason capture, bounded retry scheduling, and reconciliation for unknown accounting outcomes. Add structured logs and propagate the correlation ID from ingestion through every step. Provide failure-injection controls in the local demo.

**Exit criteria:** a reviewer can inject a pre-effect failure and an after-effect timeout, observe the difference, resolve the unknown invoice by key, and retry a known failure without duplicate provisioning/invoicing. Every transition and retry includes actor/system identity, UTC time, reason/category and correlation ID. Secrets and raw provider payloads do not appear in ordinary logs.

### 3. Exercise contract and operational behavior

Run integration scenarios against disposable PostgreSQL and the local mock adapters. Verify allowed state transitions, duplicate delivery, transaction rollback, outbox redelivery, restart recovery, rate-limit handling and ambiguous external outcomes. Document a runbook with what to inspect and what an operator must not retry blindly.

**Exit criteria:** each supported transition and recovery scenario is reproducible from documented commands; CI runs the same checks; the runbook explains escalation when lookup cannot determine an invoice outcome.

### 4. Evaluate production-shaped orchestration and providers

Only after durable local behavior is correct, compare the database-backed state machine with Temporal using workflow duration, retry visibility, operational complexity, local reproducibility and recovery requirements. Integrate a real provider sandbox only when credentials, rate limits, signature/idempotency semantics and data handling are documented. Use an adapter contract so provider swaps do not change the canonical model.

**Exit criteria:** an ADR records the orchestration choice and measured trade-offs; a sandbox journey is labelled as sandbox evidence; retry budgets, timeout policy, retention and alert thresholds are explicit. Cloud deployment is a later deployable environment, not a prerequisite for claiming the local service works.

## Architecture choices and trade-offs

Start with the existing TypeScript workflow and PostgreSQL domain schema because this is one bounded, inspectable business process and TypeScript already matches the service boundary in Pillar 1. Use a durable database-backed state machine for the first deployed-shaped milestone: it makes transaction boundaries and recovery easy to demonstrate. Temporal becomes useful if workflows become long-lived, need timers/signals, or have many independently retried steps; adopt it only after a comparison shows simpler operations or safer recovery.

Use the transactional outbox from Pillar 1 for delivery into this workflow. Assume at-least-once messages, deduplicate by event ID, and make every downstream effect idempotent. Do not claim exactly-once external execution. Keep the `WorkflowStore` interface only if it enables a real Postgres implementation and meaningful test seam; avoid a generic orchestration framework.

## Audit, security and operations

- Validate transitions in the service layer and save the state change plus its audit event in one transaction.
- Give the runtime database role only the privileges required for normal operation; append-only application permissions do not protect against a database administrator.
- Keep raw payloads, access tokens, bank/payment data and unnecessary personal data out of diagnostics. Store a safe diagnostic reference instead.
- Bind retry to an authenticated operator, current incident eligibility, explicit reason and unique retry request ID. The UI or AI suggestion cannot authorize itself.
- Bound adapter timeouts and retries, honor provider rate limits, use stable idempotency keys, and reconcile unknown outcomes before creating another effect.
- Emit structured state-change logs and useful counters. Add alert thresholds only when a service objective and operator response are defined.

## Dependencies on the other services

- **Pillar 1:** canonical event, provider webhook acceptance, idempotency and transactional outbox. Agree event versioning, delivery semantics and identifiers before wiring the consumer.
- **Pillar 3:** incident classification and MCP inspection may read OrderBridge status; any retry still passes through this service's authenticated, audited command boundary.
- **Pillar 4:** local operator console, CI and correlation-focused logs consume the status/audit contracts. The static console is illustrative until wired to the actual API.

## How this maps to engineering roles

The implementation demonstrates production-oriented TypeScript service design, event-driven integration, PostgreSQL modeling, idempotency, failure recovery, operator-owned workflows, auditability and spec/acceptance-driven delivery. These directly match DoiT's Applied Software Engineer expectations around domain services, cross-system workflows, safe replay, observability, stakeholder clarification and end-to-end ownership. The same evidence is useful for European roles in business systems engineering, integration engineering, internal platform engineering, revenue operations software and backend workflow services.

The project can demonstrate those engineering decisions; it does not replace a job's required years of professional experience. Keep claims tied to runnable code, actual CI runs and documented local limitations.

## README requirements for the standalone app

The eventual app README should begin with the user problem and the first use case, state who uses the service and what `COMPLETED` means, then provide architecture and event-flow diagrams, a clean local quick start, synthetic demo credentials/data policy, failure-injection and recovery walkthroughs, API/status links, database migration steps, test/CI commands, security boundaries, limitations and next decisions. Label mock providers and local observability clearly; link to live evidence only after it exists.
