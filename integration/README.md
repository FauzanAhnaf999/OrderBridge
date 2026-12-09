# Integration acceptance journey

This folder wires the order-to-cash workflow to synthetic business adapters and an in-memory workflow/audit store. It makes the end-to-end success, retry, duplicate invocation and ambiguous invoice scenarios repeatable without PostgreSQL or external SaaS.

From the OrderBridge repository root, run:

```powershell
npx tsx --test integration/acceptance.test.ts
```

The in-memory store and adapters are demo fixtures. They do not prove persistence across a process restart, provider behavior, or production audit immutability. Replace the store with a PostgreSQL implementation before making those claims.

## AegisRev `order.accepted` Pub/Sub push subscriber

`order-consumer.ts` is the PostgreSQL-backed adapter for a future Pub/Sub subscriber. It accepts only the `order.accepted` v1.0 envelope, validates the canonical order fields, and in one transaction records `(source, eventId)`, resolves the account, creates or reconciles the order, creates its initial workflow step and audit event, then links the consumed-event row to the order. Redelivery with the same fingerprint returns the same order; changed content under the same event identity is a permanent conflict. A distinct event for an already-known deal is accepted only when account, amount and currency match.

The HTTP push endpoint is `POST /internal/pubsub/order-accepted`. Run it locally with `npm run pubsub:dev`; configure PostgreSQL using `DATABASE_URL` or the `PGHOST`/`PGDATABASE`/`PGUSER`/`PGPASSWORD` variables. The process listens on `PORT` (default 8080) and `HOST` (default `0.0.0.0`).

The handler strictly validates the Pub/Sub push envelope and base64 JSON. It returns `204` only after `created` or `duplicate` commits. Invalid event/envelope returns `400`; a permanent identity conflict returns `409`; transient database or unexpected failures return `503`. Non-2xx responses cause Pub/Sub redelivery; a subscription dead-letter policy must cap delivery attempts and send exhausted messages to a review topic. Keep that DLQ visible to an operator. Dedupe uses the stable event's `source` and `eventId`, never the Pub/Sub message ID.

In GCP, the Cloud Run service must require authentication; the Pub/Sub push subscription supplies an OIDC token, and Cloud Run IAM validates it before the container receives the request. Grant `roles/run.invoker` only to the dedicated push identity. The handler itself assumes that Cloud Run boundary and must not be exposed through an unauthenticated public route. Local mode is for development only.

Apply `domain/migrations/001_orderbridge.sql` to a disposable PostgreSQL database before using `PostgresOrderAcceptedStore`. Run the isolated migration and integration suite with `./scripts/test-postgres.ps1` on Windows; the test starts a temporary local cluster and removes it after shutdown. The tests cover duplicate/concurrent deliveries, invalid envelopes/events, permanent conflicts, and transient store failures. Cloud IAM and live Pub/Sub delivery still require a GCP deployment check.

## AWS SQS long-poll consumer

OrderBridge also provides a pull-based SQS consumer for the AWS deployment path. The source queue is named `aegisrev-order-accepted`; configure its redrive policy to send messages that exceed the receive-attempt limit to `orderbridge-order-accepted-dlq`. The consumer reads the same canonical `order.accepted` JSON body as the Pub/Sub subscriber, applies the same schema checks and Postgres idempotency transaction, and calls `DeleteMessage` only after that transaction commits. Invalid JSON, invalid events, identity conflicts, database errors, and delete failures are left undeleted. SQS visibility expiry and the source queue's redrive policy control their retry and DLQ lifecycle.

Set `DATABASE_URL` (or `PGHOST`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD`), `AWS_REGION`, and `SQS_QUEUE_URL`, then run:

```sh
npm ci
npm run sqs:dev
```

Optional `SQS_WAIT_TIME_SECONDS` defaults to 20 (long polling) and accepts 1–20 seconds. `SQS_VISIBILITY_TIMEOUT_SECONDS` defaults to 60 and accepts 1–43,200 seconds; keep it longer than expected database transaction and processing time. The poller requests up to ten messages per receive and reports only sanitized event/outcome categories, never message bodies.

The AWS SDK client uses its default credential provider chain without configured access keys. In AWS, attach an ECS task role to the consuming service and grant only `sqs:ReceiveMessage` and `sqs:DeleteMessage` on the source queue; the queue redrive policy is configured on that queue and the DLQ is separately monitored. Do not pass `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY` to the task. For local testing, the SDK can use a developer profile; do not commit credentials. The production image defaults to the Pub/Sub HTTP subscriber; an ECS task definition must override its command to `node dist/integration/sqs-server.js`.

SQS delivery is at least once. If the database commits but message deletion fails, a later delivery resolves as a duplicate and is then deleted. Monitor source queue age/visibility counts and the DLQ in CloudWatch, and redrive only after the cause is understood. Fake-client tests verify post-commit deletion and that permanent/transient failures remain for the configured queue redrive policy. They do not verify AWS IAM, queue configuration or live SQS behavior.
