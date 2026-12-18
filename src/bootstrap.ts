import type { Config } from "./config";
import { createPool } from "./db/pool";
import { InMemoryQueue } from "./queue/inMemoryQueue";
import type { MessageQueue } from "./queue/messageQueue";
import { ServiceBusQueue } from "./queue/serviceBusQueue";
import type { PaymentRepository } from "./repositories/paymentRepository";
import { SqlPaymentRepository } from "./repositories/sqlPaymentRepository";
import { createRemoteVerifier, type TokenVerifier } from "./security/auth";

export async function buildRepository(config: Config): Promise<PaymentRepository> {
  return new SqlPaymentRepository(await createPool(config));
}

export function buildQueue(config: Config): MessageQueue {
  if (config.QUEUE_DRIVER === "servicebus") {
    if (!config.SERVICEBUS_CONNECTION_STRING) throw new Error("SERVICEBUS_CONNECTION_STRING is required");
    return new ServiceBusQueue(config.SERVICEBUS_CONNECTION_STRING, config.SERVICEBUS_QUEUE_NAME);
  }
  return new InMemoryQueue();
}

export function buildVerifier(config: Config): TokenVerifier {
  const { OIDC_ISSUER, OIDC_AUDIENCE, OIDC_JWKS_URI } = config;
  if (!OIDC_ISSUER || !OIDC_AUDIENCE || !OIDC_JWKS_URI) {
    throw new Error("OIDC_ISSUER, OIDC_AUDIENCE and OIDC_JWKS_URI are required");
  }
  return createRemoteVerifier(OIDC_ISSUER, OIDC_AUDIENCE, OIDC_JWKS_URI);
}
