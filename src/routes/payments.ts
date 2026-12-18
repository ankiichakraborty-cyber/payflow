import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../http/errors";
import type { PaymentRepository } from "../repositories/paymentRepository";
import { requireAuth, type TokenVerifier } from "../security/auth";

const createPaymentSchema = z.object({
  merchantReference: z.string().trim().min(1).max(100),
  amountMinor: z.number().int().positive().max(100_000_000), // e.g. paise; cap at 10 lakh INR
  currency: z.string().length(3).regex(/^[A-Z]{3}$/, "Use an ISO 4217 code such as INR"),
  customerEmail: z.string().email().max(254),
});

const listQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });

export function paymentRoutes(repo: PaymentRepository, verify: TokenVerifier): Router {
  const router = Router();

  router.post("/", requireAuth(verify, "payments.write"), async (req, res, next) => {
    try {
      const body = createPaymentSchema.parse(req.body);
      const order = await repo.createOrder({ ...body, createdBy: req.user!.sub });
      res.status(201).location(`/api/payments/${order.id}`).json(order);
    } catch (err) {
      next(err);
    }
  });

  router.get("/", requireAuth(verify, "payments.read"), async (req, res, next) => {
    try {
      const { limit } = listQuerySchema.parse(req.query);
      res.json(await repo.listOrdersByCreator(req.user!.sub, limit));
    } catch (err) {
      next(err);
    }
  });

  router.get("/:id", requireAuth(verify, "payments.read"), async (req, res, next) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const order = await repo.getOrder(id);
      // Return 404 (not 403) for other users' orders so ids can't be probed.
      if (!order || order.createdBy !== req.user!.sub) throw new HttpError(404, "Payment not found");
      res.json(order);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
