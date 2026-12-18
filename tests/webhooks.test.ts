import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, sign, webhookBody } from "./helpers";

describe("Payment webhooks + background processing", () => {
  let ctx: Awaited<ReturnType<typeof buildTestApp>>;
  let paymentId: string;

  beforeEach(async () => {
    ctx = await buildTestApp();
    const order = await ctx.repo.createOrder({
      merchantReference: "ORD-1",
      amountMinor: 1000,
      currency: "INR",
      customerEmail: "a@b.com",
      createdBy: "user-1",
    });
    paymentId = order.id;
  });

  const post = (body: string, signature = sign(body)) =>
    request(ctx.app).post("/webhooks/payments").set("Content-Type", "application/json").set("x-payflow-signature", signature).send(body);

  it("rejects a missing or wrong signature", async () => {
    const body = webhookBody("evt_1", "payment.captured", paymentId);
    await post(body, "").expect(401);
    await post(body, "a".repeat(64)).expect(401);
  });

  it("rejects a body that was tampered with after signing", async () => {
    const original = webhookBody("evt_1", "payment.captured", paymentId);
    const tampered = original.replace(paymentId, "someone-else");
    await post(tampered, sign(original)).expect(401);
  });

  it("rejects unknown event types", async () => {
    await post(webhookBody("evt_1", "payment.teleported", paymentId)).expect(400);
  });

  it("accepts, enqueues and processes a valid event in the background", async () => {
    await post(webhookBody("evt_1", "payment.captured", paymentId)).expect(202);
    await ctx.queue.drain();
    expect((await ctx.repo.getOrder(paymentId))!.status).toBe("CAPTURED");
    expect((await ctx.repo.getWebhookEvent("evt_1"))!.status).toBe("PROCESSED");
  });

  it("is idempotent: a redelivered event is acknowledged but not processed twice", async () => {
    const body = webhookBody("evt_1", "payment.captured", paymentId);
    await post(body).expect(202);
    await ctx.queue.drain();
    const res = await post(body).expect(200);
    expect(res.body.duplicate).toBe(true);
  });

  it("ignores out-of-order events that would move a payment backwards", async () => {
    await post(webhookBody("evt_1", "payment.captured", paymentId)).expect(202);
    await post(webhookBody("evt_2", "payment.authorized", paymentId)).expect(202);
    await ctx.queue.drain();
    expect((await ctx.repo.getOrder(paymentId))!.status).toBe("CAPTURED");
  });

  it("retries then dead-letters events for unknown payments", async () => {
    await post(webhookBody("evt_9", "payment.captured", "00000000-0000-0000-0000-000000000000")).expect(202);
    await ctx.queue.drain();
    expect(ctx.queue.deadLetters).toHaveLength(1);
    expect((await ctx.repo.getWebhookEvent("evt_9"))!.status).toBe("FAILED");
  });
});
