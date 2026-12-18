import { createApp } from "./app";
import { buildQueue, buildRepository, buildVerifier } from "./bootstrap";
import { config } from "./config";
import { createPaymentEventProcessor } from "./services/paymentEventProcessor";

async function main() {
  const repo = await buildRepository(config);
  const queue = buildQueue(config);

  // With the in-memory queue there is no separate worker process, so process events in-process.
  if (config.QUEUE_DRIVER === "memory") {
    await queue.subscribe(createPaymentEventProcessor(repo));
  }

  const app = createApp({ repo, queue, verifyToken: buildVerifier(config), webhookSecret: config.WEBHOOK_SECRET });
  const server = app.listen(config.PORT, () => console.log(`PayFlow API listening on :${config.PORT}`));

  const shutdown = async () => {
    server.close();
    await queue.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});
