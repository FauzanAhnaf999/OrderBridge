import { createServer } from "node:http";
import { Pool } from "pg";
import { createPubSubPushHttpHandler } from "./pubsub-handler.js";
import { OrderAcceptedConsumer, PostgresOrderAcceptedStore } from "./order-consumer.js";

const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? (process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1");
const databaseUrl = process.env.DATABASE_URL;
const pool = new Pool(databaseUrl ? { connectionString: databaseUrl } : {
  host: process.env.PGHOST,
  port: process.env.PGPORT ? Number(process.env.PGPORT) : undefined,
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  max: Number(process.env.PGPOOL_MAX ?? 10),
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});
const consumer = new OrderAcceptedConsumer(new PostgresOrderAcceptedStore(pool));
const handler = createPubSubPushHttpHandler(consumer);
const server = createServer((request, response) => {
  void handler(request, response).catch(() => {
    // Do not acknowledge an event when the handler fails unexpectedly.
    if (!response.headersSent) response.writeHead(503, { "retry-after": "2" });
    response.end(JSON.stringify({ outcome: "consumer_temporarily_unavailable" }));
  });
});

server.listen(port, host, () => {
  console.log(JSON.stringify({ event: "orderbridge.pubsub_push_ready", host, port }));
});

async function shutdown(): Promise<void> {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await pool.end();
}
process.once("SIGINT", () => { void shutdown(); });
process.once("SIGTERM", () => { void shutdown(); });
