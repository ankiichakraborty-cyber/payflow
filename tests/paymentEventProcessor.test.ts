import { describe, expect, it } from "vitest";
import { canTransition } from "../src/services/paymentEventProcessor";
import { isValidSignature, signPayload } from "../src/security/webhookSignature";

describe("payment state machine", () => {
  it.each([
    ["CREATED", "AUTHORIZED", true],
    ["AUTHORIZED", "CAPTURED", true],
    ["CAPTURED", "REFUNDED", true],
    ["CAPTURED", "AUTHORIZED", false],
    ["FAILED", "CAPTURED", false],
    ["REFUNDED", "CAPTURED", false],
  ] as const)("%s -> %s allowed: %s", (from, to, expected) => {
    expect(canTransition(from, to)).toBe(expected);
  });
});

describe("webhook signature", () => {
  const body = Buffer.from('{"hello":"world"}');

  it("accepts the correct signature", () => {
    expect(isValidSignature(body, signPayload(body, "s3cret"), "s3cret")).toBe(true);
  });

  it("rejects a signature made with a different secret", () => {
    expect(isValidSignature(body, signPayload(body, "other"), "s3cret")).toBe(false);
  });

  it("rejects malformed signatures without throwing", () => {
    expect(isValidSignature(body, "not-hex", "s3cret")).toBe(false);
    expect(isValidSignature(body, undefined, "s3cret")).toBe(false);
  });
});
