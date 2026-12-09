import { SQSClient, ReceiveMessageCommand, DeleteMessageCommand } from "@aws-sdk/client-sqs";
import { Pool } from "pg";
import { OrderAcceptedConsumer, PostgresOrderAcceptedStore } from "./order-consumer.js";
import { readSqsRuntimeConfig, runSqsConsumer, type SqsQueueClient } from "./sqs-consumer.js";

const config = readSqsRuntimeConfig();
const pool = new Pool(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {
  host: process.env.PGHOST,
  port: process.env.PGPORT ? Number(process.env.PGPORT) : undefined,
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  max: Number(process.env.PGPOOL_MAX ?? 10),
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});
const client = new SQSClient({ region: config.region }); // Uses AWS SDK's default credential chain; ECS task role in deployment.
const queue: SqsQueueClient = {
  receiveMessage: (input, options) => client.send(new ReceiveMessageCommand(input), options),
  deleteMessage: (input, options) => client.send(new DeleteMessageCommand(input), options),
  destroy: () => client.destroy(),
};
const consumer = new OrderAcceptedConsumer(new PostgresOrderAcceptedStore(pool));
const controller = new AbortController();
let shutdownPromise: Promise<void> | undefined;

function log(event: Record<string, unknown>): void {
  console.log(JSON.stringify({ service: "orderbridge-sqs-consumer", timestamp: new Date().toISOString(), ...event }));
}

const running = (async () => {
  await pool.query("SELECT 1");
  log({ event: "sqs.consumer.ready", region: config.region, waitTimeSeconds: config.waitTimeSeconds, visibilityTimeout: config.visibilityTimeout });
  await runSqsConsumer({
    client: queue,
    queueUrl: config.queueUrl,
    consumer,
    signal: controller.signal,
    waitTimeSeconds: config.waitTimeSeconds,
    visibilityTimeout: config.visibilityTimeout,
    onEvent: log,
  });
})();

function shutdown(): Promise<void> {
  if (!shutdownPromise) {
    controller.abort();
    shutdownPromise = running.catch(() => undefined).then(async () => {
      client.destroy();
      await pool.end();
      log({ event: "sqs.consumer.stopped" });
    });
  }
  return shutdownPromise;
}

process.once("SIGINT", () => { void shutdown(); });
process.once("SIGTERM", () => { void shutdown(); });

try {
  await running;
} catch {
  log({ event: "sqs.consumer.startup_failed" });
  await shutdown();
  process.exitCode = 1;
}
