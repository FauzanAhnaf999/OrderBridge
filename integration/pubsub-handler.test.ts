import assert from "node:assert/strict";
import test from "node:test";
import { OrderAcceptedConsumer, type AcceptedOrderEvent, type ConsumeResult, type OrderAcceptedStore } from "./order-consumer.js";
import { parsePubSubPushEnvelope, processPubSubPush } from "./pubsub-handler.js";

const event: AcceptedOrderEvent = {
  eventId: "aegisrev-intake:evt-push-001",
  eventType: "order.accepted",
  schemaVersion: "1.0",
  source: "aegisrev-intake",
  occurredAt: "2026-12-05T08:00:00.000Z",
  correlationId: "corr-push-001",
  operationId: "22222222-2222-4222-8222-222222222222",
  data: { id: "11111111-1111-4111-8111-111111111111", accountId: "account-001", dealId: "deal-001", amountMinor: 125000, currency: "EUR" },
};

function envelope(value: unknown = event): unknown {
  return { message: { data: Buffer.from(JSON.stringify(value)).toString("base64"), messageId: "message-001", attributes: { eventId: event.eventId } }, subscription: "projects/demo/subscriptions/orderbridge" };
}

class FakeStore implements OrderAcceptedStore {
  calls = 0;
  result: ConsumeResult = { kind: "created", orderId: event.data.id };
  error?: Error;
  async consume(): Promise<ConsumeResult> { this.calls += 1; if (this.error) throw this.error; return this.result; }
}

test("valid created and duplicate deliveries are acknowledged only after consumer resolves", async () => {
  const store = new FakeStore();
  const consumer = new OrderAcceptedConsumer(store);
  assert.deepEqual(await processPubSubPush(envelope(), consumer), { status: 204, outcome: "created" });
  store.result = { kind: "duplicate", orderId: event.data.id };
  assert.deepEqual(await processPubSubPush(envelope(), consumer), { status: 204, outcome: "duplicate" });
  assert.equal(store.calls, 2);
});

test("malformed push envelope and invalid event are rejected without invoking the store", async () => {
  const store = new FakeStore();
  const consumer = new OrderAcceptedConsumer(store);
  assert.deepEqual(await processPubSubPush({ message: { data: "%%%", messageId: "x" }, subscription: "sub" }, consumer),
    { status: 400, outcome: "message_data_base64_invalid" });
  assert.deepEqual(await processPubSubPush(envelope({ ...event, schemaVersion: "9.0" }), consumer),
    { status: 400, outcome: "schema_version_unsupported" });
  assert.equal(store.calls, 0);
});

test("permanent conflicts are nacked for subscription DLQ policy", async () => {
  const store = new FakeStore();
  store.result = { kind: "conflict", reason: "event_payload_changed" };
  const result = await processPubSubPush(envelope(), new OrderAcceptedConsumer(store));
  assert.deepEqual(result, { status: 409, outcome: "event_payload_changed" });
});

test("transient database errors return retryable non-success", async () => {
  const store = new FakeStore();
  store.error = new Error("database secret must not be exposed");
  const result = await processPubSubPush(envelope(), new OrderAcceptedConsumer(store));
  assert.deepEqual(result, { status: 503, outcome: "consumer_temporarily_unavailable" });
  assert.equal(JSON.stringify(result).includes("secret"), false);
});

test("envelope parser rejects unknown top-level properties and malformed metadata", () => {
  const valid = envelope() as Record<string, unknown>;
  assert.throws(() => parsePubSubPushEnvelope({ ...valid, unexpected: true }));
});
