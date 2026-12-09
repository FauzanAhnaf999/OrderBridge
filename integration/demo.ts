import { OrderBridgeMockAdapters } from "../adapters/orderbridge-adapters.js";
import { MemoryWorkflowStore } from "./demo-support.js";
import { OrderToCashWorkflow, stableOperationKey, type OrderInput } from "../workflow/order-to-cash.js";

const scenarioArg = process.argv.find((arg) => arg.startsWith("--scenario="));
const scenario = scenarioArg?.slice("--scenario=".length) ?? "success";
const supported = new Set(["success", "accounting-failure", "recover", "ambiguous-reconciled", "ambiguous-unknown"]);
if (!supported.has(scenario)) {
  console.error(`Unknown scenario: ${scenario}. Choose ${[...supported].join(", ")}.`);
  process.exitCode = 2;
} else {
  const order: OrderInput = {
    id: "ord_demo_1001",
    accountId: "acct_demo_1001",
    amountMinor: 125000,
    currency: "EUR",
    correlationId: "corr_demo_1001",
  };
  const store = new MemoryWorkflowStore("demo-system");
  const adapters = new OrderBridgeMockAdapters();
  const invoiceKey = stableOperationKey(order.id, "invoice");

  if (scenario === "accounting-failure" || scenario === "recover") {
    adapters.accounting.injectFailure("before-effect", invoiceKey);
  }
  if (scenario === "ambiguous-reconciled" || scenario === "ambiguous-unknown") {
    adapters.accounting.injectFailure("after-effect", invoiceKey);
  }
  if (scenario === "ambiguous-unknown") adapters.accounting.injectUnknownLookup(invoiceKey);

  const workflow = new OrderToCashWorkflow(store, adapters);
  const first = await workflow.run(order);
  const output: Record<string, unknown> = { scenario, initial: first };

  if (scenario === "recover" || scenario === "ambiguous-reconciled" || scenario === "ambiguous-unknown") {
    if (scenario === "ambiguous-unknown") adapters.accounting.injectUnknownLookup(invoiceKey);
    output.retry = await workflow.run(order, { retry: true });
  }
  output.audit = store.audit;
  console.log(JSON.stringify(output, null, 2));
}
