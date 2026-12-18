import type { PaymentEvent } from "../domain/types";
import type { MessageHandler, MessageQueue } from "./messageQueue";

/**
 * In-process queue for local development and tests.
 * Retries a failed message up to maxDeliveries, then moves it to a dead-letter list,
 * mirroring Azure Service Bus behaviour.
 */
export class InMemoryQueue implements MessageQueue {
  private handler?: MessageHandler;
  private pending: Promise<void>[] = [];
  readonly deadLetters: { event: PaymentEvent; error: string }[] = [];

  constructor(private readonly maxDeliveries = 3) {}

  async send(event: PaymentEvent): Promise<void> {
    if (!this.handler) throw new Error("No subscriber registered");
    this.pending.push(this.deliver(event));
  }

  async subscribe(handler: MessageHandler): Promise<void> {
    this.handler = handler;
  }

  /** Test helper: wait until every enqueued message has been handled. */
  async drain(): Promise<void> {
    while (this.pending.length) {
      const batch = this.pending.splice(0);
      await Promise.all(batch);
    }
  }

  async close(): Promise<void> {
    await this.drain();
  }

  private async deliver(event: PaymentEvent): Promise<void> {
    let lastError = "";
    for (let attempt = 1; attempt <= this.maxDeliveries; attempt++) {
      try {
        await this.handler!(event);
        return;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }
    this.deadLetters.push({ event, error: lastError });
  }
}
