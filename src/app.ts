import express from "express";
import helmet from "helmet";
import { errorHandler } from "./http/errors";
import type { MessageQueue } from "./queue/messageQueue";
import type { PaymentRepository } from "./repositories/paymentRepository";
import { paymentRoutes } from "./routes/payments";
import { webhookRoutes } from "./routes/webhooks";
import type { TokenVerifier } from "./security/auth";

export interface AppDeps {
  repo: PaymentRepository;
  queue: MessageQueue;
  verifyToken: TokenVerifier;
  webhookSecret: string;
}

/** App factory: dependencies are injected, so tests can swap in fakes. */
export function createApp({ repo, queue, verifyToken, webhookSecret }: AppDeps) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());

  // Webhooks are mounted BEFORE express.json() because signature checks need the raw body.
  app.use("/webhooks", webhookRoutes(repo, queue, webhookSecret));

  app.use(express.json({ limit: "50kb" }));
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/payments", paymentRoutes(repo, verifyToken));

  app.use((_req, res) => res.status(404).json({ error: "Not found" }));
  app.use(errorHandler);
  return app;
}
