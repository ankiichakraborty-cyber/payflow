import { buildQueue, buildRepository } from "./bootstrap";
import { config } from "./config";
import { createPaymentEventProcessor } from "./services/paymentEventProcessor";

/** Background worker: consumes payment events from Azure Service Bus and updates payment orders. */
async function main() {
  if (config.QUEUE_DRIVER !== "servicebus") {
    console.log("QUEUE_DRIVER=memory: events are processed inside the API process; worker not needed.");
    return;
  }
  const repo = await buildRepository(config);
  const queue = buildQueue(config);
  await queue.subscribe(createPaymentEventProcessor(repo));
  console.log(`Worker listening on queue "${config.SERVICEBUS_QUEUE_NAME}"`);

  const shutdown = async () => {
    await queue.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("Worker failed:", err);
  process.exit(1);
});
