# PayFlow — Secure Payments Webhook Service

![CI](https://github.com/ankiichakraborty-cyber/payflow/actions/workflows/ci.yml/badge.svg)

A backend service that creates payment orders and processes payment-provider webhooks
**reliably and securely**, built with an **agentic, AI-assisted workflow** (see [`AGENT.md`](AGENT.md)).

**Stack:** Node.js · TypeScript · Express · SQL Server / Azure SQL · OAuth 2.0 / OIDC (JWT) ·
Azure Service Bus · Vitest + Supertest · Docker · GitHub Actions · Azure App Service

## Architecture

```
 Client app ──(OAuth 2.0 bearer token)──► REST API  /api/payments ──► SQL Server / Azure SQL
                                              ▲                              ▲
 Payment provider ──(signed webhook)──► /webhooks/payments                   │
                                              │ 1. verify HMAC signature     │
                                              │ 2. validate + store event id │
                                              │ 3. enqueue, return 202 fast  │
                                              ▼                              │
                                     Azure Service Bus queue ──► Worker ─────┘
                                       (retries + dead-letter)    applies payment state machine
```

## Features

| Area | What it does |
|---|---|
| REST API design | `POST/GET /api/payments`, `GET /api/payments/:id` with `Location` headers, consistent JSON errors |
| Data model | `PaymentOrders` and `WebhookEvents` tables with constraints and indexes ([`schema.sql`](src/db/schema.sql)) |
| OAuth 2.0 / OIDC | JWT access tokens verified against the provider's JWKS: signature, issuer, audience, expiry and scopes (`payments.read`, `payments.write`) |
| Authorisation | Users only see their own orders (404 for others, so ids can't be probed) |
| Webhook security | HMAC-SHA256 signature on the raw body, constant-time comparison, payload validation, size limit |
| Idempotency | Provider event id stored as primary key: duplicate deliveries are acknowledged, not reprocessed |
| Message-driven processing | Webhook enqueues and returns 202; a background worker processes events |
| Reliability | Retries and dead-lettering; state machine ignores out-of-order events (a captured payment can't go back to authorised) |
| Security hygiene | Parameterised SQL only, zod validation everywhere, Helmet headers, no stack traces to clients, integer money |
| Testing | 25 unit + integration tests, including auth failures, tampered webhooks, duplicates and dead-letters |
| CI/CD | GitHub Actions: type-check → test → build → Docker image → deploy to Azure App Service on `main` |

## Run it locally

```bash
npm install
cp .env.example .env          # fill in values
docker compose up -d          # local SQL Server
npm run migrate               # create tables
npm run dev                   # API on http://localhost:3000
npm test                      # run the test suite (no database needed)
```

With `QUEUE_DRIVER=memory`, webhook events are processed inside the API process.
For Azure Service Bus set `QUEUE_DRIVER=servicebus` and run `npm run dev:worker` as a second process.

### Try a webhook

```bash
BODY='{"id":"evt_1","type":"payment.captured","data":{"paymentId":"<order-id>"},"createdAt":"2026-12-18T10:00:00Z"}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" | cut -d' ' -f2)
curl -X POST localhost:3000/webhooks/payments -H "Content-Type: application/json" -H "x-payflow-signature: $SIG" -d "$BODY"
```

## Deploying to Azure

1. Create an **Azure SQL Database**, an **Azure Service Bus** namespace with a `payment-events` queue
   (enable duplicate detection), and an **App Service** (Node 22).
2. Register the API in **Microsoft Entra ID**, expose scopes `payments.read` and `payments.write`,
   and set the `OIDC_*` app settings.
3. In the GitHub repo, add variable `AZURE_WEBAPP_NAME` and secret `AZURE_WEBAPP_PUBLISH_PROFILE`.
   Every push to `main` then deploys automatically after tests pass.

## Project structure

```
src/
  app.ts                 Express app factory (dependency injection)
  server.ts / worker.ts  API process / background worker process
  routes/                HTTP layer (payments, webhooks)
  services/              Business logic (payment state machine)
  repositories/          Data access: SQL Server + in-memory implementations
  queue/                 Azure Service Bus + in-memory queue
  security/              OIDC token verification, webhook signatures
  db/                    Connection pool, schema, migration
tests/                   Vitest + Supertest
AGENT.md                 Rules and review checklist for AI coding agents
```

## How AI agents were used

Code and tests were generated with AI coding agents following [`AGENT.md`](AGENT.md), then reviewed
against its security checklist (parameterised SQL, validation, auth, idempotency, no secrets in logs)
before merging.
