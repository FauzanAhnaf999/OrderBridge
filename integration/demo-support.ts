import type { OrderInput, OrderToCashAdapters, StepResult, WorkflowRecord, WorkflowStore } from "../workflow/order-to-cash.js";

export type AuditEntry = {
  orderId: string;
  correlationId: string;
  actor: string;
  action: string;
  fromStatus: WorkflowRecord["status"] | null;
  toStatus: WorkflowRecord["status"];
  reason?: string;
  occurredAt: string;
};

/** In-memory store for repeatable local scenarios; it is lost when the process exits. */
export class MemoryWorkflowStore implements WorkflowStore {
  readonly records = new Map<string, WorkflowRecord>();
  readonly audit: AuditEntry[] = [];
  private readonly leases = new Map<string, Promise<void>>();

  constructor(private readonly actor = "demo-operator") {}

  async getOrCreate(order: OrderInput): Promise<WorkflowRecord> {
    const existing = this.records.get(order.id);
    if (existing) return structuredClone(existing);
    const created: WorkflowRecord = { orderId: order.id, correlationId: order.correlationId, status: "RECEIVED", completed: {}, retryCount: 0 };
    this.records.set(order.id, structuredClone(created));
    this.append(created, null);
    return created;
  }

  async save(record: WorkflowRecord): Promise<void> {
    const old = this.records.get(record.orderId);
    if (old?.status !== record.status) this.append(record, old?.status ?? null);
    this.records.set(record.orderId, structuredClone(record));
  }

  async withOrderLease<T>(orderId: string, work: () => Promise<T>): Promise<T> {
    const previous = this.leases.get(orderId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => { release = resolve; });
    this.leases.set(orderId, current);
    await previous;
    try {
      return await work();
    } finally {
      release();
      if (this.leases.get(orderId) === current) this.leases.delete(orderId);
    }
  }

  private append(record: WorkflowRecord, fromStatus: WorkflowRecord["status"] | null): void {
    this.audit.push({ orderId: record.orderId, correlationId: record.correlationId, actor: this.actor,
      action: fromStatus ? "workflow.status_changed" : "workflow.created", fromStatus, toStatus: record.status,
      reason: record.status === "NEEDS_ATTENTION" ? record.errorCategory : undefined, occurredAt: new Date().toISOString() });
  }
}

/** Legacy deterministic adapter retained for focused state-machine examples. */
export class DemoBusinessAdapters implements OrderToCashAdapters {
  readonly calls: string[] = [];
  readonly provisions = new Map<string, StepResult>();
  readonly invoices = new Map<string, StepResult>();
  failNextInvoice = false;
  invoiceLookup: "found" | "absent" | "unknown" = "absent";

  async validate(_order: OrderInput, key: string): Promise<StepResult> { this.calls.push(`validate:${key}`); return { reference: "validated" }; }
  async provision(_order: OrderInput, key: string): Promise<StepResult> {
    this.calls.push(`provision:${key}`);
    const result = { reference: "entitlement-demo-001" };
    this.provisions.set(key, result);
    return result;
  }
  async findProvision(key: string): Promise<{ outcome: "found"; result: StepResult } | { outcome: "absent" } | { outcome: "unknown" }> {
    this.calls.push(`findProvision:${key}`);
    const found = this.provisions.get(key);
    return found ? { outcome: "found", result: found } : { outcome: "absent" };
  }
  async findInvoice(key: string): Promise<{ outcome: "found"; result: StepResult } | { outcome: "absent" } | { outcome: "unknown" }> {
    this.calls.push(`findInvoice:${key}`);
    const found = this.invoices.get(key);
    if (found) return { outcome: "found", result: found };
    return this.invoiceLookup === "unknown" ? { outcome: "unknown" } : { outcome: "absent" };
  }
  async invoice(_order: OrderInput, key: string): Promise<StepResult> {
    this.calls.push(`invoice:${key}`);
    if (this.failNextInvoice) { this.failNextInvoice = false; throw new Error("simulated accounting outage"); }
    const result = { reference: "invoice-demo-001" };
    this.invoices.set(key, result);
    return result;
  }
  async notify(_order: OrderInput, key: string): Promise<StepResult> { this.calls.push(`notify:${key}`); return { reference: "notification-demo-001" }; }
}
