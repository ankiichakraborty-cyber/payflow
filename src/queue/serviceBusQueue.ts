import { ServiceBusClient, type ServiceBusReceiver, type ServiceBusSender } from "@azure/service-bus";
import type { PaymentEvent } from "../domain/types";
import type { MessageHandler, MessageQueue } from "./messageQueue";

/**
 * Azure Service Bus queue.
 * - messageId = provider event id, so Service Bus duplicate detection can drop repeats.
 * - If the handler throws, the message is abandoned and redelivered; after the queue's
 *   MaxDeliveryCount it moves to the dead-letter queue automatically.
 */
export class ServiceBusQueue implements MessageQueue {
  private client: ServiceBusClient;
  private sender: ServiceBusSender;
  private receiver?: ServiceBusReceiver;

  constructor(connectionString: string, private readonly queueName: string) {
    this.client = new ServiceBusClient(connectionString);
    this.sender = this.client.createSender(queueName);
  }

  async send(event: PaymentEvent): Promise<void> {
    await this.sender.sendMessages({
      messageId: event.eventId,
      body: event,
      contentType: "application/json",
      subject: event.type,
    });
  }

  async subscribe(handler: MessageHandler): Promise<void> {
    this.receiver = this.client.createReceiver(this.queueName);
    this.receiver.subscribe(
      {
        processMessage: async (message) => {
          await handler(message.body as PaymentEvent); // throwing here => abandon + retry
        },
        processError: async (args) => {
          console.error(`[servicebus] ${args.errorSource}:`, args.error.message);
        },
      },
      { autoCompleteMessages: true, maxConcurrentCalls: 5 },
    );
  }

  async close(): Promise<void> {
    await this.receiver?.close();
    await this.sender.close();
    await this.client.close();
  }
}
