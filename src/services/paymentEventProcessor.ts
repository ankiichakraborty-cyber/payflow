import type { PaymentEvent, PaymentStatus } from "../domain/types";
import type { PaymentRepository } from "../repositories/paymentRepository";

const TARGET_STATUS: Record<PaymentEvent["type"], PaymentStatus> = {
  "payment.authorized": "AUTHORIZED",
  "payment.captured": "CAPTURED",
  "payment.failed": "FAILED",
  "refund.processed": "REFUNDED",
};

/** Allowed state transitions. Anything else is ignored, so out-of-order events can't move a payment backwards. */
const ALLOWED: Record<PaymentStatus, PaymentStatus[]> = {
  CREATED: ["AUTHORIZED", "CAPTURED", "FAILED"],
  AUTHORIZED: ["CAPTURED", "FAILED"],
  CAPTURED: ["REFUNDED"],
  FAILED: [],
  REFUNDED: [],
};

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return ALLOWED[from].includes(to);
}

/** Background job: applies one payment event to the payment order. */
export function createPaymentEventProcessor(repo: PaymentRepository) {
  return async function processPaymentEvent(event: PaymentEvent): Promise<void> {
    try {
      const order = await repo.getOrder(event.paymentId);
      if (!order) throw new Error(`Payment ${event.paymentId} not found`);

      const next = TARGET_STATUS[event.type];
      if (canTransition(order.status, next)) {
        await repo.updateStatus(order.id, next);
      } else {
        console.warn(`[worker] ignoring ${event.type} for ${order.id}: ${order.status} -> ${next} not allowed`);
      }
      await repo.markEventProcessed(event.eventId);
    } catch (err) {
      await repo.markEventFailed(event.eventId, err instanceof Error ? err.message : String(err));
      throw err; // rethrow so the queue retries / dead-letters
    }
  };
}
