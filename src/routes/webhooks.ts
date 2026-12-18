import express, { Router } from "express";
import { z } from "zod";
import { HttpError } from "../http/errors";
import type { MessageQueue } from "../queue/messageQueue";
import type { PaymentRepository } from "../repositories/paymentRepository";
import { isValidSignature } from "../security/webhookSignature";

const eventSchema = z.object({
  id: z.string().min(1).max(100),
  type: z.enum(["payment.authorized", "payment.captured", "payment.failed", "refund.processed"]),
  data: z.object({ paymentId: z.string().min(1).max(100) }),
  createdAt: z.string().datetime(),
});

/**
 * POST /webhooks/payments
 * 1. Verify HMAC signature on the raw body.
 * 2. Validate the payload.
 * 3. Record the event id (idempotency: duplicates return 200 without reprocessing).
 * 4. Enqueue for the background worker and respond fast (providers time out slow endpoints).
 */
export function webhookRoutes(repo: PaymentRepository, queue: MessageQueue, secret: string): Router {
  const router = Router();

  router.post("/payments", express.raw({ type: "application/json", limit: "100kb" }), async (req, res, next) => {
    try {
      const raw = req.body as Buffer;
      if (!Buffer.isBuffer(raw) || !isValidSignature(raw, req.header("x-payflow-signature"), secret)) {
        throw new HttpError(401, "Invalid signature");
      }

      let json: unknown;
      try {
        json = JSON.parse(raw.toString("utf8"));
      } catch {
        throw new HttpError(400, "Body is not valid JSON");
      }
      const event = eventSchema.parse(json);

      const message = { eventId: event.id, type: event.type, paymentId: event.data.paymentId, occurredAt: event.createdAt };
      const isNew = await repo.recordWebhookEvent({ eventId: event.id, type: event.type, paymentId: event.data.paymentId });
      if (!isNew) {
        // Already processed: acknowledge without doing it again.
        const existing = await repo.getWebhookEvent(event.id);
        if (existing?.status === "PROCESSED") return res.status(200).json({ received: true, duplicate: true });
        // Seen before but never finished (e.g. enqueue failed last time): safe to retry,
        // because the processor only applies allowed state transitions.
      }

      await queue.send(message);
      return res.status(202).json({ received: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
