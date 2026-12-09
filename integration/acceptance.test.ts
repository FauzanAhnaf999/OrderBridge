import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OrderToCashWorkflow } from "../workflow/order-to-cash.js";
import { DemoBusinessAdapters, MemoryWorkflowStore } from "./demo-support.js";

const order = { id: "order-001", accountId: "account-001", amountMinor: 125000, currency: "EUR", correlationId: "corr-001" };

describe("order-to-cash acceptance journey", () => {
  it("completes the order and returns the same invoice on repeated delivery", async () => {
    const store = new MemoryWorkflowStore(); const adapters = new DemoBusinessAdapters();
    const workflow = new OrderToCashWorkflow(store, adapters);
    const completed = await workflow.run(order);
    const repeated = await workflow.run(order);
    assert.equal(completed.status, "COMPLETED");
    assert.equal(repeated.status, "COMPLETED");
    assert.equal(adapters.calls.filter((call) => call.startsWith("invoice:")).length, 1);
    assert.equal(adapters.invoices.size, 1);
    assert.deepEqual(store.audit.map((entry) => entry.toStatus), ["RECEIVED", "VALIDATED", "PROVISIONED", "INVOICED", "COMPLETED"]);
    assert.ok(store.audit.every((entry) => entry.actor && entry.correlationId && entry.occurredAt));
  });

  it("keeps provisioning when accounting fails and resumes only the invoice step", async () => {
    const store = new MemoryWorkflowStore("operator-17"); const adapters = new DemoBusinessAdapters();
    adapters.failNextInvoice = true;
    const workflow = new OrderToCashWorkflow(store, adapters);
    const failed = await workflow.run(order);
    assert.equal(failed.status, "NEEDS_ATTENTION");
    assert.equal(failed.failedStep, "invoice");
    assert.equal(failed.completed.provision?.reference, "entitlement-demo-001");
    const provisionCalls = adapters.calls.filter((call) => call.startsWith("provision:")).length;
    const retried = await workflow.run(order, { retry: true });
    assert.equal(retried.status, "COMPLETED");
    assert.equal(retried.retryCount, 1);
    assert.equal(adapters.calls.filter((call) => call.startsWith("provision:")).length, provisionCalls);
    assert.equal(adapters.invoices.size, 1);
    assert.ok(store.audit.some((entry) => entry.toStatus === "NEEDS_ATTENTION" && entry.reason === "dependency_error"));
    assert.ok(store.audit.some((entry) => entry.actor === "operator-17" && entry.fromStatus === "NEEDS_ATTENTION"));
  });

  it("stops for human review when an invoice outcome is unknown", async () => {
    const store = new MemoryWorkflowStore(); const adapters = new DemoBusinessAdapters();
    adapters.invoiceLookup = "unknown";
    const result = await new OrderToCashWorkflow(store, adapters).run(order);
    assert.equal(result.status, "NEEDS_ATTENTION");
    assert.equal(result.errorCategory, "invoice_outcome_unknown");
    assert.equal(adapters.calls.some((call) => call.startsWith("invoice:")), false);
    assert.equal(adapters.invoices.size, 0);
  });
});
