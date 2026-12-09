import type { IncomingMessage, ServerResponse } from "node:http";
import {
  InvalidAcceptedOrderEvent,
  OrderAcceptedConsumer,
  PermanentOrderEventConflict,
} from "./order-consumer.js";

export const pubSubPushPath = "/internal/pubsub/order-accepted";
export const maxPubSubPushBytes = 1024 * 1024;

type PubSubEnvelope = {
  message: { data: string; messageId: string; attributes?: Record<string, string> };
  subscription: string;
};

export class InvalidPubSubEnvelope extends Error {
  constructor(readonly reason: string) { super("invalid_pubsub_push_envelope"); }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parsePubSubPushEnvelope(input: unknown): PubSubEnvelope {
  if (!isRecord(input) || !isRecord(input.message)) throw new InvalidPubSubEnvelope("message_object_required");
  const allowedTopLevel = new Set(["message", "subscription", "deliveryAttempt"]);
  if (Object.keys(input).some((key) => !allowedTopLevel.has(key))) throw new InvalidPubSubEnvelope("unknown_envelope_field");
  const message = input.message;
  const allowedMessageFields = new Set(["data", "messageId", "publishTime", "attributes", "orderingKey"]);
  if (Object.keys(message).some((key) => !allowedMessageFields.has(key))) throw new InvalidPubSubEnvelope("unknown_message_field");
  if (typeof message.data !== "string" || message.data.length === 0 || message.data.length > maxPubSubPushBytes * 2) {
    throw new InvalidPubSubEnvelope("message_data_invalid");
  }
  // Buffer.from(base64) silently accepts malformed characters, so validate its
  // canonical alphabet/padding before decoding and round-trip it afterwards.
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(message.data)) {
    throw new InvalidPubSubEnvelope("message_data_base64_invalid");
  }
  const decoded = Buffer.from(message.data, "base64");
  if (decoded.length > maxPubSubPushBytes || decoded.toString("base64") !== message.data) {
    throw new InvalidPubSubEnvelope("message_data_too_large_or_noncanonical");
  }
  if (typeof message.messageId !== "string" || message.messageId.length > 256) {
    throw new InvalidPubSubEnvelope("message_id_invalid");
  }
  if (typeof input.subscription !== "string" || input.subscription.length > 512) {
    throw new InvalidPubSubEnvelope("subscription_invalid");
  }
  if (input.deliveryAttempt !== undefined && (!Number.isInteger(input.deliveryAttempt) || Number(input.deliveryAttempt) < 1)) {
    throw new InvalidPubSubEnvelope("delivery_attempt_invalid");
  }
  if (message.attributes !== undefined && (!isRecord(message.attributes)
    || Object.entries(message.attributes).some(([key, value]) => key.length > 256 || typeof value !== "string" || value.length > 1024))) {
    throw new InvalidPubSubEnvelope("attributes_invalid");
  }
  let data: unknown;
  try { data = JSON.parse(decoded.toString("utf8")); }
  catch { throw new InvalidPubSubEnvelope("message_json_invalid"); }
  return { message: { data: JSON.stringify(data), messageId: message.messageId,
    ...(message.attributes ? { attributes: message.attributes as Record<string, string> } : {}) }, subscription: input.subscription };
}

export type PushResult = { status: number; outcome: string };

/** Returns 2xx only after the consumer transaction has committed successfully. */
export async function processPubSubPush(input: unknown, consumer: OrderAcceptedConsumer): Promise<PushResult> {
  let envelope: PubSubEnvelope;
  try { envelope = parsePubSubPushEnvelope(input); }
  catch (error) {
    if (error instanceof InvalidPubSubEnvelope) return { status: 400, outcome: error.reason };
    throw error;
  }
  try {
    const result = await consumer.handle(JSON.parse(envelope.message.data));
    return { status: 204, outcome: result.kind };
  } catch (error) {
    if (error instanceof InvalidAcceptedOrderEvent) return { status: 400, outcome: error.reason };
    if (error instanceof PermanentOrderEventConflict) return { status: 409, outcome: error.reason };
    // Database/network errors remain retryable. Pub/Sub treats non-2xx as nack
    // and applies the subscription's configured retry/DLQ policy.
    return { status: 503, outcome: "consumer_temporarily_unavailable" };
  }
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > maxPubSubPushBytes * 2) throw Object.assign(new Error("body_too_large"), { status: 413 });
    chunks.push(bytes);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
  catch { throw Object.assign(new Error("invalid_json"), { status: 400 }); }
}

export function createPubSubPushHttpHandler(consumer: OrderAcceptedConsumer) {
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    if (request.method !== "POST" || new URL(request.url ?? "/", "http://localhost").pathname !== pubSubPushPath) {
      response.writeHead(404).end();
      return;
    }
    let input: unknown;
    try { input = await readBody(request); }
    catch (error) {
      const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 400;
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ error: status === 413 ? "payload_too_large" : "invalid_json" }));
      return;
    }
    const result = await processPubSubPush(input, consumer);
    response.writeHead(result.status, { "content-type": "application/json", "cache-control": "no-store" })
      .end(JSON.stringify({ outcome: result.outcome }));
  };
}
