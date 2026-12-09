import { InvalidAcceptedOrderEvent, PermanentOrderEventConflict, type OrderAcceptedConsumer, type ConsumeResult } from "./order-consumer.js";

export type SqsMessage = { Body?: string; ReceiptHandle?: string };
export type SqsReceiveInput = {
  QueueUrl: string;
  MaxNumberOfMessages: number;
  WaitTimeSeconds: number;
  VisibilityTimeout: number;
};
export type SqsDeleteInput = { QueueUrl: string; ReceiptHandle: string };

export interface SqsQueueClient {
  receiveMessage(input: SqsReceiveInput, options?: { abortSignal?: AbortSignal }): Promise<{ Messages?: SqsMessage[] }>;
  deleteMessage(input: SqsDeleteInput, options?: { abortSignal?: AbortSignal }): Promise<unknown>;
  destroy?(): void;
}

export type SqsRuntimeConfig = {
  queueUrl: string;
  region: string;
  waitTimeSeconds: number;
  visibilityTimeout: number;
};

export function readSqsRuntimeConfig(env: NodeJS.ProcessEnv = process.env): SqsRuntimeConfig {
  if (env.AWS_ACCESS_KEY_ID || env.AWS_SECRET_ACCESS_KEY || env.AWS_SESSION_TOKEN) {
    throw new Error("Do not configure static AWS credential environment variables; use the AWS SDK role provider in AWS or AWS_PROFILE locally.");
  }
  const queueUrl = env.SQS_QUEUE_URL?.trim();
  if (!queueUrl) throw new Error("SQS_QUEUE_URL is required.");
  let parsed: URL;
  try { parsed = new URL(queueUrl); }
  catch { throw new Error("SQS_QUEUE_URL must be an HTTPS URL."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("SQS_QUEUE_URL must be an HTTPS queue URL without credentials, query, or fragment.");
  }
  const region = env.AWS_REGION?.trim() || env.AWS_DEFAULT_REGION?.trim();
  if (!region || !/^[a-z]{2}(-[a-z0-9]+)+-\d+$/.test(region)) throw new Error("AWS_REGION or AWS_DEFAULT_REGION must name an AWS region.");
  const number = (name: string, value: string | undefined, fallback: number, min: number, max: number): number => {
    if (value === undefined || value === "") return fallback;
    if (!/^\d+$/.test(value)) throw new Error(`${name} must be an integer from ${min} to ${max}.`);
    const parsedValue = Number(value);
    if (!Number.isSafeInteger(parsedValue) || parsedValue < min || parsedValue > max) {
      throw new Error(`${name} must be an integer from ${min} to ${max}.`);
    }
    return parsedValue;
  };
  return {
    queueUrl,
    region,
    waitTimeSeconds: number("SQS_WAIT_TIME_SECONDS", env.SQS_WAIT_TIME_SECONDS, 20, 1, 20),
    visibilityTimeout: number("SQS_VISIBILITY_TIMEOUT_SECONDS", env.SQS_VISIBILITY_TIMEOUT_SECONDS, 60, 1, 43200),
  };
}

export type SqsConsumerEvent =
  | { event: "sqs.message.deleted"; outcome: ConsumeResult["kind"] }
  | { event: "sqs.message.retained"; reason: "invalid_json" | "invalid_event" | "permanent_conflict" | "transient_failure" | "delete_failed" | "missing_body_or_receipt" }
  | { event: "sqs.poll.failed" };

export type SqsConsumerOptions = {
  client: SqsQueueClient;
  queueUrl: string;
  consumer: OrderAcceptedConsumer;
  signal: AbortSignal;
  waitTimeSeconds?: number;
  visibilityTimeout?: number;
  onEvent?: (event: SqsConsumerEvent) => void;
  retryDelay?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
};

function emit(options: SqsConsumerOptions, event: SqsConsumerEvent): void {
  try { options.onEvent?.(event); } catch { /* Diagnostics must not change message disposition. */ }
}

async function pause(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  await new Promise<void>((resolve) => {
    const finish = () => { clearTimeout(timer); signal.removeEventListener("abort", finish); resolve(); };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener("abort", finish, { once: true });
  });
}

/**
 * SQS standard queues provide at-least-once delivery. Delete is deliberately
 * issued only after the OrderAcceptedStore transaction has committed. Invalid,
 * conflicting, and transiently failing messages remain for visibility retry and
 * the queue's configured redrive policy to move exhausted deliveries to its DLQ.
 */
export async function runSqsConsumer(options: SqsConsumerOptions): Promise<void> {
  let consecutivePollFailures = 0;
  const waitTimeSeconds = options.waitTimeSeconds ?? 20;
  const visibilityTimeout = options.visibilityTimeout ?? 60;
  if (!Number.isInteger(waitTimeSeconds) || waitTimeSeconds < 1 || waitTimeSeconds > 20) throw new Error("invalid_sqs_wait_time");
  if (!Number.isInteger(visibilityTimeout) || visibilityTimeout < 1 || visibilityTimeout > 43200) throw new Error("invalid_sqs_visibility_timeout");

  while (!options.signal.aborted) {
    let messages: SqsMessage[];
    try {
      const response = await options.client.receiveMessage({
        QueueUrl: options.queueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: waitTimeSeconds,
        VisibilityTimeout: visibilityTimeout,
      }, { abortSignal: options.signal });
      messages = response.Messages ?? [];
      consecutivePollFailures = 0;
    } catch {
      if (options.signal.aborted) break;
      consecutivePollFailures = Math.min(consecutivePollFailures + 1, 6);
      emit(options, { event: "sqs.poll.failed" });
      await (options.retryDelay ?? pause)(Math.min(1000 * 2 ** (consecutivePollFailures - 1), 30000), options.signal);
      continue;
    }

    for (const message of messages) {
      if (options.signal.aborted) break;
      if (!message.Body || !message.ReceiptHandle) {
        emit(options, { event: "sqs.message.retained", reason: "missing_body_or_receipt" });
        continue;
      }
      let event: unknown;
      try { event = JSON.parse(message.Body) as unknown; }
      catch {
        emit(options, { event: "sqs.message.retained", reason: "invalid_json" });
        continue;
      }

      let result: ConsumeResult;
      try { result = await options.consumer.handle(event); }
      catch (error) {
        const reason = error instanceof InvalidAcceptedOrderEvent ? "invalid_event"
          : error instanceof PermanentOrderEventConflict ? "permanent_conflict"
            : "transient_failure";
        emit(options, { event: "sqs.message.retained", reason });
        continue;
      }

      try {
        // handle() resolves only after PostgresOrderAcceptedStore commits.
        await options.client.deleteMessage({ QueueUrl: options.queueUrl, ReceiptHandle: message.ReceiptHandle }, { abortSignal: options.signal });
        emit(options, { event: "sqs.message.deleted", outcome: result.kind });
      } catch {
        // A failed delete can cause redelivery; the stable event identity makes it safe.
        emit(options, { event: "sqs.message.retained", reason: "delete_failed" });
      }
    }
  }
}
