export type PaymentStatus = "CREATED" | "AUTHORIZED" | "CAPTURED" | "FAILED" | "REFUNDED";

export interface PaymentOrder {
  id: string;
  merchantReference: string;
  amountMinor: number; // amount in paise / cents to avoid floating-point errors
  currency: string;
  status: PaymentStatus;
  customerEmail: string;
  createdBy: string; // OIDC subject of the caller
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentEvent {
  eventId: string; // provider's event id, used for idempotency
  type: "payment.authorized" | "payment.captured" | "payment.failed" | "refund.processed";
  paymentId: string;
  occurredAt: string;
}

export interface WebhookEventRecord {
  eventId: string;
  type: string;
  paymentId: string;
  status: "RECEIVED" | "PROCESSED" | "FAILED";
  receivedAt: Date;
  processedAt?: Date;
  error?: string;
}
