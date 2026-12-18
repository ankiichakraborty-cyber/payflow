import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "./helpers";

const validOrder = { merchantReference: "ORD-1001", amountMinor: 49900, currency: "INR", customerEmail: "buyer@example.com" };

describe("Payments API", () => {
  let ctx: Awaited<ReturnType<typeof buildTestApp>>;
  beforeEach(async () => {
    ctx = await buildTestApp();
  });

  it("health check is public", async () => {
    await request(ctx.app).get("/health").expect(200, { status: "ok" });
  });

  it("rejects requests without a token", async () => {
    await request(ctx.app).post("/api/payments").send(validOrder).expect(401);
  });

  it("rejects tokens for the wrong audience", async () => {
    const bad = await ctx.token("user-1", "payments.write", { audience: "api://someone-else" });
    await request(ctx.app).post("/api/payments").set("Authorization", `Bearer ${bad}`).send(validOrder).expect(401);
  });

  it("rejects expired tokens", async () => {
    const expired = await ctx.token("user-1", "payments.write", { exp: "1s ago" });
    await request(ctx.app).post("/api/payments").set("Authorization", `Bearer ${expired}`).send(validOrder).expect(401);
  });

  it("returns 403 when the scope is missing", async () => {
    const readOnly = await ctx.token("user-1", "payments.read");
    await request(ctx.app).post("/api/payments").set("Authorization", `Bearer ${readOnly}`).send(validOrder).expect(403);
  });

  it("creates a payment order", async () => {
    const res = await request(ctx.app)
      .post("/api/payments")
      .set("Authorization", `Bearer ${await ctx.token()}`)
      .send(validOrder)
      .expect(201);
    expect(res.body).toMatchObject({ ...validOrder, status: "CREATED", createdBy: "user-1" });
    expect(res.headers.location).toBe(`/api/payments/${res.body.id}`);
  });

  it("validates input", async () => {
    const res = await request(ctx.app)
      .post("/api/payments")
      .set("Authorization", `Bearer ${await ctx.token()}`)
      .send({ ...validOrder, amountMinor: -5, currency: "rupees" })
      .expect(400);
    expect(res.body.error).toBe("Validation failed");
    expect(res.body.details.map((d: { path: string }) => d.path)).toEqual(expect.arrayContaining(["amountMinor", "currency"]));
  });

  it("only lets the owner read an order", async () => {
    const created = await request(ctx.app)
      .post("/api/payments")
      .set("Authorization", `Bearer ${await ctx.token("alice")}`)
      .send(validOrder);
    await request(ctx.app).get(`/api/payments/${created.body.id}`).set("Authorization", `Bearer ${await ctx.token("alice")}`).expect(200);
    await request(ctx.app).get(`/api/payments/${created.body.id}`).set("Authorization", `Bearer ${await ctx.token("bob")}`).expect(404);
  });

  it("lists only the caller's orders", async () => {
    const alice = await ctx.token("alice");
    await request(ctx.app).post("/api/payments").set("Authorization", `Bearer ${alice}`).send(validOrder);
    await request(ctx.app).post("/api/payments").set("Authorization", `Bearer ${await ctx.token("bob")}`).send({ ...validOrder, merchantReference: "ORD-2" });
    const res = await request(ctx.app).get("/api/payments").set("Authorization", `Bearer ${alice}`).expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].createdBy).toBe("alice");
  });
});
