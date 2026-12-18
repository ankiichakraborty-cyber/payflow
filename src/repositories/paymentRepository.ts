import type { PaymentOrder, PaymentStatus, WebhookEventRecord } from "../domain/types";

export interface NewPaymentOrder {
  merchantReference: string;
  amountMinor: number;
  currency: string;
  customerEmail: string;
  createdBy: string;
}

/**
 * Data-access contract. The API and the worker depend on this interface,
 * not on SQL Server directly, so tests can use the in-memory version.
 */
export interface PaymentRepository {
  createOrder(input: NewPaymentOrder): Promise<PaymentOrder>;
  getOrder(id: string): Promise<PaymentOrder | null>;
  listOrdersByCreator(createdBy: string, limit: number): Promise<PaymentOrder[]>;
  updateStatus(id: string, status: PaymentStatus): Promise<void>;

  /** Stores a webhook event. Returns false if the event id was already seen (idempotency). */
  recordWebhookEvent(event: Omit<WebhookEventRecord, "status" | "receivedAt">): Promise<boolean>;
  markEventProcessed(eventId: string): Promise<void>;
  markEventFailed(eventId: string, error: string): Promise<void>;
  getWebhookEvent(eventId: string): Promise<WebhookEventRecord | null>;
}
