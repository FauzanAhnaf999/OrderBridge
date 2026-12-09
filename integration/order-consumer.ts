import { createHash } from "node:crypto";

export type AcceptedOrderEvent = {
  eventId: string;
  eventType: "order.accepted";
  schemaVersion: "1.0";
  source: string;
  occurredAt: string;
  correlationId: string;
  operationId: string;
  data: {
    id: string;
    accountId: string;
    dealId: string;
    amountMinor: number;
    currency: string;
  };
};

export type ConsumeResult =
  | { kind: "created"; orderId: string }
  | { kind: "duplicate"; orderId: string }
  | { kind: "conflict"; reason: "event_payload_changed" | "deal_payload_changed" };

export class InvalidAcceptedOrderEvent extends Error {
  constructor(readonly reason: string) { super("invalid_order_accepted_event"); }
}

export class PermanentOrderEventConflict extends Error {
  constructor(readonly reason: string) { super("permanent_order_event_conflict"); }
}

export function parseAcceptedOrderEvent(input: unknown): AcceptedOrderEvent {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new InvalidAcceptedOrderEvent("object_required");
  const value = input as Record<string, unknown>;
  const allowedEnvelope = new Set(["eventId", "eventType", "schemaVersion", "source", "occurredAt", "correlationId", "operationId", "data"]);
  if (Object.keys(value).some((key) => !allowedEnvelope.has(key))) throw new InvalidAcceptedOrderEvent("unknown_envelope_field");
  const data = value.data && typeof value.data === "object" && !Array.isArray(value.data)
    ? value.data as Record<string, unknown> : undefined;
  const requiredString = (key: string, max = 200): string => {
    const item = value[key];
    if (typeof item !== "string" || item.trim().length === 0 || item.length > max) throw new InvalidAcceptedOrderEvent(`${key}_invalid`);
    return item;
  };
  if (value.eventType !== "order.accepted") throw new InvalidAcceptedOrderEvent("event_type_unsupported");
  if (value.schemaVersion !== "1.0") throw new InvalidAcceptedOrderEvent("schema_version_unsupported");
  const eventId = requiredString("eventId");
  const source = requiredString("source", 80);
  if (source !== "aegisrev-intake") throw new InvalidAcceptedOrderEvent("source_unsupported");
  const occurredAt = requiredString("occurredAt", 40);
  const correlationId = requiredString("correlationId");
  const operationId = requiredString("operationId", 80);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(operationId)) {
    throw new InvalidAcceptedOrderEvent("operationId_must_be_uuid");
  }
  if (!Number.isFinite(Date.parse(occurredAt))) throw new InvalidAcceptedOrderEvent("occurredAt_invalid");
  if (!data) throw new InvalidAcceptedOrderEvent("data_object_required");
  const allowedData = new Set(["id", "accountId", "dealId", "amountMinor", "currency"]);
  if (Object.keys(data).some((key) => !allowedData.has(key))) throw new InvalidAcceptedOrderEvent("unknown_data_field");
  const dataString = (key: string, max = 200): string => {
    const item = data[key];
    if (typeof item !== "string" || !item.trim() || item.length > max) throw new InvalidAcceptedOrderEvent(`data_${key}_invalid`);
    return item;
  };
  const amountMinor = data.amountMinor;
  if (typeof amountMinor !== "number" || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new InvalidAcceptedOrderEvent("data_amountMinor_invalid");
  const currency = dataString("currency", 3);
  if (!/^[A-Z]{3}$/.test(currency)) throw new InvalidAcceptedOrderEvent("data_currency_invalid");
  const orderId = dataString("id", 80);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    throw new InvalidAcceptedOrderEvent("data_id_must_be_uuid");
  }
  return {
    eventId, eventType: "order.accepted", schemaVersion: "1.0", source,
    occurredAt, correlationId, operationId,
    data: {
      id: orderId, accountId: dataString("accountId"),
      dealId: dataString("dealId"), amountMinor, currency,
    },
  };
}

function fingerprint(event: AcceptedOrderEvent): string {
  const canonical = JSON.stringify({
    eventId: event.eventId, eventType: event.eventType, schemaVersion: event.schemaVersion,
    source: event.source, occurredAt: event.occurredAt, correlationId: event.correlationId,
    operationId: event.operationId, data: event.data,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export interface OrderAcceptedStore {
  consume(event: AcceptedOrderEvent, payloadFingerprint: string): Promise<ConsumeResult>;
}

/** The Pub/Sub handler must ack only created/duplicate. A conflict is permanent
 * and should go to the configured DLQ or manual review, never be silently acked. */
export class OrderAcceptedConsumer {
  constructor(private readonly store: OrderAcceptedStore) {}

  async handle(input: unknown): Promise<ConsumeResult> {
    const event = parseAcceptedOrderEvent(input);
    const result = await this.store.consume(event, fingerprint(event));
    if (result.kind === "conflict") throw new PermanentOrderEventConflict(result.reason);
    return result;
  }
}

export class PostgresOrderAcceptedStore implements OrderAcceptedStore {
  constructor(private readonly pool: {
    connect(): Promise<{
      query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
      release(): void;
    }>;
  }) {}

  async consume(event: AcceptedOrderEvent, payloadFingerprint: string): Promise<ConsumeResult> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query<{ event_id: string }>(
        `INSERT INTO consumed_events(source, event_id, payload_fingerprint)
         VALUES ($1, $2, $3)
         ON CONFLICT (source, event_id) DO NOTHING
         RETURNING event_id`,
        [event.source, event.eventId, payloadFingerprint],
      );
      if (inserted.rowCount !== 1) {
        const existing = await client.query<{ payload_fingerprint: string; order_id: string | null }>(
          `SELECT payload_fingerprint, order_id FROM consumed_events
           WHERE source = $1 AND event_id = $2 FOR UPDATE`,
          [event.source, event.eventId],
        );
        const row = existing.rows[0];
        if (!row) throw new Error("consumed_event_disappeared");
        await client.query("COMMIT");
        if (row.payload_fingerprint !== payloadFingerprint) return { kind: "conflict", reason: "event_payload_changed" };
        if (!row.order_id) throw new Error("consumed_event_missing_order");
        return { kind: "duplicate", orderId: row.order_id };
      }

      // Serialize canonical-account creation by external identity. This avoids
      // orphan account rows when two distinct deals for one new account arrive
      // concurrently, while keeping the lock short and transaction-scoped.
      const accountLockKey = `orderbridge:account-ref:${JSON.stringify([event.source, event.data.accountId])}`;
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [accountLockKey]);
      let linkedAccount = await client.query<{ account_id: string }>(
        "SELECT account_id FROM account_external_refs WHERE source = $1 AND external_id = $2",
        [event.source, event.data.accountId],
      );
      if (linkedAccount.rowCount !== 1) {
        const newAccount = await client.query<{ id: string }>("INSERT INTO accounts DEFAULT VALUES RETURNING id");
        linkedAccount = await client.query<{ account_id: string }>(
          `INSERT INTO account_external_refs(source, external_id, account_id)
           VALUES ($1, $2, $3)
           RETURNING account_id`,
          [event.source, event.data.accountId, newAccount.rows[0].id],
        );
      }

      const orderKey = `${event.source}:${event.eventId}`;
      let order = await client.query<{ id: string }>(
        `INSERT INTO orders(id, workflow_order_key, account_id, source_system, source_deal_id,
                            source_event_id, amount_minor, currency, terms_snapshot, correlation_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
         ON CONFLICT (source_system, source_deal_id) DO NOTHING
         RETURNING id`,
        [event.data.id, orderKey, linkedAccount.rows[0].account_id, event.source, event.data.dealId,
          event.eventId, event.data.amountMinor, event.data.currency,
          JSON.stringify({ amountMinor: event.data.amountMinor, currency: event.data.currency }), event.correlationId],
      );
      let result: ConsumeResult;
      if (order.rowCount === 0) {
        const existingOrder = await client.query<{ id: string; account_id: string; amount_minor: string; currency: string }>(
          `SELECT id, account_id, amount_minor, currency FROM orders
           WHERE source_system = $1 AND source_deal_id = $2 FOR UPDATE`,
          [event.source, event.data.dealId],
        );
        const row = existingOrder.rows[0];
        if (!row || row.account_id !== linkedAccount.rows[0].account_id
          || BigInt(row.amount_minor) !== BigInt(event.data.amountMinor) || row.currency.trim() !== event.data.currency) {
          await client.query("ROLLBACK");
          return { kind: "conflict", reason: "deal_payload_changed" };
        }
        order = { rows: [{ id: row.id }], rowCount: 1 };
        result = { kind: "duplicate", orderId: row.id };
      } else {
        result = { kind: "created", orderId: order.rows[0].id };
        await client.query(
          `INSERT INTO workflow_steps(order_id, step, operation_key, status, attempt_count, started_at)
           VALUES ($1, 'validate', $2, 'STARTED', 1, now())`,
          [result.orderId, `${orderKey}:validate`],
        );
        await client.query(
          `INSERT INTO audit_events(entity_type, entity_id, action, actor, reason, correlation_id, details)
           VALUES ('ORDER', $1, 'order.accepted', 'aegisrev-intake', 'accepted_event', $2, $3::jsonb)`,
          [result.orderId, event.correlationId, JSON.stringify({ source: event.source, eventId: event.eventId, operationId: event.operationId })],
        );
      }
      await client.query(
        `UPDATE consumed_events SET order_id = $3 WHERE source = $1 AND event_id = $2`,
        [event.source, event.eventId, result.orderId],
      );
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
