import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  DB_SERVER: z.string().default("localhost"),
  DB_PORT: z.coerce.number().default(1433),
  DB_NAME: z.string().default("payflow"),
  DB_USER: z.string().default("sa"),
  DB_PASSWORD: z.string().default(""),
  DB_ENCRYPT: z.string().default("true").transform((v) => v === "true"),
  DB_TRUST_SERVER_CERT: z.string().default("false").transform((v) => v === "true"),

  QUEUE_DRIVER: z.enum(["memory", "servicebus"]).default("memory"),
  SERVICEBUS_CONNECTION_STRING: z.string().optional(),
  SERVICEBUS_QUEUE_NAME: z.string().default("payment-events"),

  OIDC_ISSUER: z.string().optional(),
  OIDC_AUDIENCE: z.string().optional(),
  OIDC_JWKS_URI: z.string().optional(),

  WEBHOOK_SECRET: z.string().min(1, "WEBHOOK_SECRET is required").default("dev-secret"),
});

export type Config = z.infer<typeof envSchema>;

export const config: Config = envSchema.parse(process.env);
