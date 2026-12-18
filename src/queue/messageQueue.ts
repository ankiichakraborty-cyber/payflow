import type { PaymentEvent } from "../domain/types";

export type MessageHandler = (event: PaymentEvent) => Promise<void>;

/**
 * Queue contract. The webhook endpoint only *enqueues* events and returns 200 quickly;
 * a background worker consumes and processes them.
 */
export interface MessageQueue {
  send(event: PaymentEvent): Promise<void>;
  subscribe(handler: MessageHandler): Promise<void>;
  close(): Promise<void>;
}
