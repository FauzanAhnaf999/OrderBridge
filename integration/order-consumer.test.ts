import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  OrderAcceptedConsumer,
  PermanentOrderEventConflict,
  PostgresOrderAcceptedStore,
  type AcceptedOrderEvent,
  type ConsumeResult,
  type OrderAcceptedStore,
} from "./order-consumer.js";

const event: AcceptedOrderEvent = {
  eventId: "mock-crm:evt-accepted-001",
  eventType: "order.accepted",
  schemaVersion: "1.0",
  source: "aegisrev-intake",
  occurredAt: "2026-12-04T10:00:00.000Z",
  correlationId: "corr-order-001",
  operationId: "22222222-2222-4222-8222-222222222222",
  data: { id: "11111111-1111-4111-8111-111111111111", accountId: "account-001", dealId: "deal-001", amountMinor: 125000, currency: "EUR" },
};

class MemoryConsumedEvents implements OrderAcceptedStore {
  readonly events = new Map<string, { fingerprint: string; orderId: string }>();
  calls = 0;
  async consume(input: AcceptedOrderEvent, payloadFingerprint: string): Promise<ConsumeResult> {
    this.calls += 1;
    const key = `${input.source}:${input.eventId}`;
    const previous = this.events.get(key);
    if (previous) return previous.fingerprint === payloadFingerprint
      ? { kind: "duplicate", orderId: previous.orderId }
      : { kind: "conflict", reason: "event_payload_changed" };
    this.events.set(key, { fingerprint: payloadFingerprint, orderId: "order-db-001" });
    return { kind: "created", orderId: "order-db-001" };
  }
}

test("accepted event is validated and stored once; duplicate delivery returns same order", async () => {
  const store = new MemoryConsumedEvents();
  const consumer = new OrderAcceptedConsumer(store);
  assert.deepEqual(await consumer.handle(event), { kind: "created", orderId: "order-db-001" });
  assert.deepEqual(await consumer.handle(event), { kind: "duplicate", orderId: "order-db-001" });
  assert.equal(store.calls, 2);
  assert.equal(store.events.size, 1);
});

test("changed content under the same event identity is a permanent conflict", async () => {
  const consumer = new OrderAcceptedConsumer(new MemoryConsumedEvents());
  await consumer.handle(event);
  await assert.rejects(
    () => consumer.handle({ ...event, data: { ...event.data, amountMinor: 999999 } }),
    (error) => error instanceof PermanentOrderEventConflict && error.reason === "event_payload_changed",
  );
});

test("unsupported schema, event type, amount and currency are rejected before store call", async () => {
  const store = new MemoryConsumedEvents();
  const consumer = new OrderAcceptedConsumer(store);
  for (const bad of [
    { ...event, schemaVersion: "2.0" },
    { ...event, eventType: "invoice.paid" },
    { ...event, source: "untrusted-producer" },
    { ...event, unsafe: "ignored-field" },
    { ...event, data: { ...event.data, amountMinor: 0 } },
    { ...event, data: { ...event.data, currency: "eur" } },
  ]) {
    await assert.rejects(() => consumer.handle(bad));
  }
  assert.equal(store.calls, 0);
});

const databaseUrl = process.env.DATABASE_URL;
test("PostgreSQL consumer deduplicates concurrent Pub/Sub redelivery transactionally", { skip: !databaseUrl }, async () => {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const consumer = new OrderAcceptedConsumer(new PostgresOrderAcceptedStore(pool));
    const delivery = { ...event, eventId: `mock-crm:${randomUUID()}`, data: { ...event.data, id: randomUUID(), dealId: `deal-${randomUUID()}` } };
    const results = await Promise.all([consumer.handle(delivery), consumer.handle(delivery)]);
    assert.deepEqual(results.map((result) => result.kind).sort(), ["created", "duplicate"]);
    const orderIds = results.map((result) => {
      if (result.kind === "conflict") throw new Error("unexpected conflict result");
      return result.orderId;
    });
    assert.equal(orderIds[0], orderIds[1]);

    const counts = await pool.query<{ consumed: string; orders: string; workflow: string; audit: string }>(
      `SELECT
         (SELECT count(*) FROM consumed_events WHERE source = $1 AND event_id = $2)::text AS consumed,
         (SELECT count(*) FROM orders WHERE source_system = $1 AND source_event_id = $2)::text AS orders,
         (SELECT count(*) FROM workflow_steps WHERE order_id = $3)::text AS workflow,
         (SELECT count(*) FROM audit_events WHERE entity_id = $3 AND action = 'order.accepted')::text AS audit`,
      [delivery.source, delivery.eventId, orderIds[0]],
    );
    assert.deepEqual(counts.rows[0], { consumed: "1", orders: "1", workflow: "1", audit: "1" });

    await assert.rejects(
      () => consumer.handle({ ...delivery, data: { ...delivery.data, amountMinor: delivery.data.amountMinor + 1 } }),
      PermanentOrderEventConflict,
    );
    const afterConflict = await pool.query<{ orders: string }>(
      `SELECT count(*)::text AS orders FROM orders WHERE source_system = $1 AND source_event_id = $2`,
      [delivery.source, delivery.eventId],
    );
    assert.equal(afterConflict.rows[0].orders, "1");
  } finally {
    await pool.end();
  }
});

test("PostgreSQL consumer resolves one canonical account for concurrent deals without orphan rows", { skip: !databaseUrl }, async () => {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: databaseUrl });
  const accountId = `account-${randomUUID()}`;
  const deliveries: AcceptedOrderEvent[] = [0, 1].map((index) => ({
    ...event,
    eventId: `mock-crm:${randomUUID()}`,
    data: { ...event.data, id: randomUUID(), accountId, dealId: `deal-${index}-${randomUUID()}` },
  }));
  try {
    const consumer = new OrderAcceptedConsumer(new PostgresOrderAcceptedStore(pool));
    const results = await Promise.all(deliveries.map((delivery) => consumer.handle(delivery)));
    assert.ok(results.every((result) => result.kind === "created"));
    const accounts = await pool.query<{ account_count: string; reference_count: string; distinct_accounts: string }>(
      `SELECT
         (SELECT count(*) FROM accounts a JOIN account_external_refs r ON r.account_id = a.id WHERE r.source = $1 AND r.external_id = $2)::text AS account_count,
         (SELECT count(*) FROM account_external_refs WHERE source = $1 AND external_id = $2)::text AS reference_count,
         (SELECT count(DISTINCT account_id) FROM account_external_refs WHERE source = $1 AND external_id = $2)::text AS distinct_accounts`,
      [event.source, accountId],
    );
    assert.deepEqual(accounts.rows[0], { account_count: "1", reference_count: "1", distinct_accounts: "1" });

    const orderIds = results.map((result) => result.kind === "created" ? result.orderId : "");
    const account = await pool.query<{ account_id: string }>(
      "SELECT account_id FROM account_external_refs WHERE source = $1 AND external_id = $2",
      [event.source, accountId],
    );
    await pool.query("DELETE FROM audit_events WHERE entity_id = ANY($1::uuid[])", [orderIds]);
    await pool.query("DELETE FROM workflow_steps WHERE order_id = ANY($1::uuid[])", [orderIds]);
    await pool.query("DELETE FROM consumed_events WHERE order_id = ANY($1::uuid[])", [orderIds]);
    await pool.query("DELETE FROM orders WHERE id = ANY($1::uuid[])", [orderIds]);
    await pool.query("DELETE FROM account_external_refs WHERE source = $1 AND external_id = $2", [event.source, accountId]);
    await pool.query("DELETE FROM accounts WHERE id = ANY($1::uuid[])", [account.rows.map((row) => row.account_id)]);
  } finally {
    await pool.end();
  }
});
