import { generateKeyPair, SignJWT } from "jose";
import { createApp } from "../src/app";
import { InMemoryQueue } from "../src/queue/inMemoryQueue";
import { InMemoryPaymentRepository } from "../src/repositories/inMemoryPaymentRepository";
import { createTokenVerifier } from "../src/security/auth";
import { signPayload } from "../src/security/webhookSignature";
import { createPaymentEventProcessor } from "../src/services/paymentEventProcessor";

export const ISSUER = "https://issuer.test/";
export const AUDIENCE = "api://payflow";
export const WEBHOOK_SECRET = "test-webhook-secret";

/** Builds the real app with in-memory fakes and a locally generated RSA key standing in for the OIDC provider. */
export async function buildTestApp() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const repo = new InMemoryPaymentRepository();
  const queue = new InMemoryQueue(3);
  await queue.subscribe(createPaymentEventProcessor(repo));

  const app = createApp({
    repo,
    queue,
    verifyToken: createTokenVerifier({ issuer: ISSUER, audience: AUDIENCE, key: publicKey }),
    webhookSecret: WEBHOOK_SECRET,
  });

  const token = (sub = "user-1", scope = "payments.read payments.write", overrides: { issuer?: string; audience?: string; exp?: string } = {}) =>
    new SignJWT({ scp: scope })
      .setProtectedHeader({ alg: "RS256" })
      .setSubject(sub)
      .setIssuer(overrides.issuer ?? ISSUER)
      .setAudience(overrides.audience ?? AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(overrides.exp ?? "5m")
      .sign(privateKey);

  return { app, repo, queue, token };
}

export function webhookBody(id: string, type: string, paymentId: string) {
  return JSON.stringify({ id, type, data: { paymentId }, createdAt: new Date().toISOString() });
}

export const sign = (body: string) => signPayload(body, WEBHOOK_SECRET);
