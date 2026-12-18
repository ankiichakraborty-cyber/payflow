import { randomUUID } from "node:crypto";
import type { PaymentOrder, PaymentStatus, WebhookEventRecord } from "../domain/types";
import type { NewPaymentOrder, PaymentRepository } from "./paymentRepository";

/** Used by tests and for running the API locally without a database. */
export class InMemoryPaymentRepository implements PaymentRepository {
  private orders = new Map<string, PaymentOrder>();
  private events = new Map<string, WebhookEventRecord>();

  async createOrder(input: NewPaymentOrder): Promise<PaymentOrder> {
    const now = new Date();
    const order: PaymentOrder = { id: randomUUID(), status: "CREATED", createdAt: now, updatedAt: now, ...input };
    this.orders.set(order.id, order);
    return order;
  }

  async getOrder(id: string): Promise<PaymentOrder | null> {
    return this.orders.get(id) ?? null;
  }

  async listOrdersByCreator(createdBy: string, limit: number): Promise<PaymentOrder[]> {
    return [...this.orders.values()]
      .filter((o) => o.createdBy === createdBy)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async updateStatus(id: string, status: PaymentStatus): Promise<void> {
    const order = this.orders.get(id);
    if (order) this.orders.set(id, { ...order, status, updatedAt: new Date() });
  }

  async recordWebhookEvent(event: Omit<WebhookEventRecord, "status" | "receivedAt">): Promise<boolean> {
    if (this.events.has(event.eventId)) return false;
    this.events.set(event.eventId, { ...event, status: "RECEIVED", receivedAt: new Date() });
    return true;
  }

  async markEventProcessed(eventId: string): Promise<void> {
    const e = this.events.get(eventId);
    if (e) this.events.set(eventId, { ...e, status: "PROCESSED", processedAt: new Date() });
  }

  async markEventFailed(eventId: string, error: string): Promise<void> {
    const e = this.events.get(eventId);
    if (e) this.events.set(eventId, { ...e, status: "FAILED", error });
  }

  async getWebhookEvent(eventId: string): Promise<WebhookEventRecord | null> {
    return this.events.get(eventId) ?? null;
  }
}
