import assert from "node:assert/strict";
import test from "node:test";
import { OrderAcceptedConsumer, type AcceptedOrderEvent, type OrderAcceptedStore, type ConsumeResult } from "./order-consumer.js";
import { readSqsRuntimeConfig, runSqsConsumer, type SqsDeleteInput, type SqsMessage, type SqsQueueClient, type SqsReceiveInput, type SqsConsumerEvent } from "./sqs-consumer.js";

const event: AcceptedOrderEvent = {
  eventId: "mock-crm:sqs-event-001",
  eventType: "order.accepted",
  schemaVersion: "1.0",
  source: "aegisrev-intake",
  occurredAt: "2026-12-04T10:00:00.000Z",
  correlationId: "corr-sqs-001",
  operationId: "22222222-2222-4222-8222-222222222222",
  data: { id: "11111111-1111-4111-8111-111111111111", accountId: "account-001", dealId: "deal-001", amountMinor: 125000, currency: "EUR" },
};

class FakeSqsClient implements SqsQueueClient {
  readonly calls: string[] = [];
  readonly deleted: string[] = [];
  private receives = 0;

  constructor(private readonly messages: SqsMessage[], private readonly controller: AbortController, private readonly order: string[] = []) {}

  async receiveMessage(input: SqsReceiveInput): Promise<{ Messages?: SqsMessage[] }> {
    this.calls.push(`receive:${input.WaitTimeSeconds}:${input.VisibilityTimeout}`);
    this.order.push(`receive:${input.WaitTimeSeconds}:${input.VisibilityTimeout}`);
    this.receives += 1;
    if (this.receives === 1) return { Messages: this.messages };
    this.controller.abort();
    return { Messages: [] };
  }

  async deleteMessage(input: SqsDeleteInput): Promise<void> {
    this.calls.push("delete");
    this.order.push("delete");
    this.deleted.push(input.ReceiptHandle);
  }
}

function createConsumer(store: OrderAcceptedStore, calls: string[] = []): OrderAcceptedConsumer {
  return new OrderAcceptedConsumer({
    consume: async (incoming, fingerprint): Promise<ConsumeResult> => {
      calls.push("commit-start");
      const result = await store.consume(incoming, fingerprint);
      calls.push("commit-done");
      return result;
    },
  });
}

test("SQS runtime config requires HTTPS queue URL and region and defaults to long polling", () => {
  assert.deepEqual(readSqsRuntimeConfig({ SQS_QUEUE_URL: "https://sqs.ap-southeast-2.amazonaws.com/123/aegisrev-order-accepted", AWS_REGION: "ap-southeast-2" } as NodeJS.ProcessEnv), {
    queueUrl: "https://sqs.ap-southeast-2.amazonaws.com/123/aegisrev-order-accepted",
    region: "ap-southeast-2", waitTimeSeconds: 20, visibilityTimeout: 60,
  });
  assert.throws(() => readSqsRuntimeConfig({ SQS_QUEUE_URL: "http://localhost:4566/queue", AWS_REGION: "ap-southeast-2" } as NodeJS.ProcessEnv), /HTTPS/);
  assert.throws(() => readSqsRuntimeConfig({ SQS_QUEUE_URL: "https://sqs.example.test/queue" } as NodeJS.ProcessEnv), /AWS_REGION/);
  assert.throws(() => readSqsRuntimeConfig({ SQS_QUEUE_URL: "https://sqs.example.test/queue", AWS_REGION: "ap-southeast-2", SQS_WAIT_TIME_SECONDS: "21" } as NodeJS.ProcessEnv), /SQS_WAIT_TIME_SECONDS/);
  assert.throws(() => readSqsRuntimeConfig({ SQS_QUEUE_URL: "https://sqs.example.test/queue", AWS_REGION: "ap-southeast-2", AWS_ACCESS_KEY_ID: "never-use-static-keys" } as NodeJS.ProcessEnv), /Do not configure static AWS credential/);
});

test("success deletes the SQS message only after the store transaction resolves", async () => {
  const controller = new AbortController();
  const trace: string[] = [];
  const client = new FakeSqsClient([{ Body: JSON.stringify(event), ReceiptHandle: "receipt-success" }], controller, trace);
  const consumer = createConsumer({ consume: async () => { trace.push("transaction-committed"); return { kind: "created", orderId: event.data.id }; } }, trace);
  const observed: SqsConsumerEvent[] = [];
  await runSqsConsumer({ client, queueUrl: "https://sqs.example.test/queue", consumer, signal: controller.signal, onEvent: (entry) => observed.push(entry) });
  assert.deepEqual(client.deleted, ["receipt-success"]);
  assert.deepEqual(client.calls, ["receive:20:60", "delete", "receive:20:60"]);
  assert.ok(trace.indexOf("transaction-committed") < trace.indexOf("delete"));
  assert.deepEqual(observed, [{ event: "sqs.message.deleted", outcome: "created" }]);
});

test("invalid JSON, permanent conflicts and transient DB errors are retained for queue redrive", async () => {
  const controller = new AbortController();
  const client = new FakeSqsClient([
    { Body: "{bad-json", ReceiptHandle: "receipt-invalid-json" },
    { Body: JSON.stringify(event), ReceiptHandle: "receipt-conflict" },
    { Body: JSON.stringify({ ...event, eventId: "mock-crm:transient" }), ReceiptHandle: "receipt-transient" },
  ], controller);
  const consumer = createConsumer({ consume: async (incoming) => {
    if (incoming.eventId.endsWith("sqs-event-001")) return { kind: "conflict", reason: "event_payload_changed" };
    throw new Error("database unavailable");
  } });
  const observed: SqsConsumerEvent[] = [];
  await runSqsConsumer({ client, queueUrl: "https://sqs.example.test/queue", consumer, signal: controller.signal, onEvent: (entry) => observed.push(entry) });
  assert.deepEqual(client.deleted, []);
  assert.deepEqual(observed, [
    { event: "sqs.message.retained", reason: "invalid_json" },
    { event: "sqs.message.retained", reason: "permanent_conflict" },
    { event: "sqs.message.retained", reason: "transient_failure" },
  ]);
});

test("missing receipt handles and failed deletes never claim a message was acknowledged", async () => {
  const controller = new AbortController();
  class DeleteFailureClient extends FakeSqsClient {
    override async deleteMessage(_input: SqsDeleteInput): Promise<void> { throw new Error("SQS unavailable"); }
  }
  const client = new DeleteFailureClient([
    { Body: JSON.stringify(event) },
    { Body: JSON.stringify(event), ReceiptHandle: "receipt-delete-fails" },
  ], controller);
  const consumer = createConsumer({ consume: async () => ({ kind: "duplicate", orderId: event.data.id }) });
  const observed: SqsConsumerEvent[] = [];
  await runSqsConsumer({ client, queueUrl: "https://sqs.example.test/queue", consumer, signal: controller.signal, onEvent: (entry) => observed.push(entry) });
  assert.deepEqual(observed, [
    { event: "sqs.message.retained", reason: "missing_body_or_receipt" },
    { event: "sqs.message.retained", reason: "delete_failed" },
  ]);
});
