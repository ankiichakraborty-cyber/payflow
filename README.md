# PayFlow

![CI](https://github.com/ankiichakraborty-cyber/payflow/actions/workflows/ci.yml/badge.svg)

A small backend service for payment orders and payment webhooks, written in TypeScript on Node.js.

I built this to get hands-on with the parts of backend work I hadn't done properly before in my MERN projects:
SQL Server instead of MongoDB, OAuth tokens instead of homemade login, webhooks that can arrive twice or out of order,
and moving slow work onto a queue. I also wanted to practise working *with* AI coding agents in a disciplined way,
so the repo has an [`AGENT.md`](AGENT.md) with the rules the agents had to follow.

## What it does

- `POST /api/payments` creates a payment order, `GET /api/payments` and `GET /api/payments/:id` read them back
- every `/api` route needs an OAuth 2.0 / OIDC access token (e.g. from Microsoft Entra ID or Auth0), with `payments.read` / `payments.write` scopes
- you can only see your own orders. Asking for someone else's returns 404, so you can't even tell it exists
- `POST /webhooks/payments` takes events from the payment provider (Razorpay-style HMAC signature)
- the webhook stores the event id, puts the event on a queue and replies straight away; a worker updates the order afterwards
- the same event sent twice is only processed once
- money is stored as an integer in paise, not a decimal

## Two things worth knowing

The webhook signature has to be checked against the **raw bytes** the provider sent. If you parse the JSON first
and stringify it again, you don't get exactly the same string, so the check fails. That's why the webhook router
is mounted before `express.json()` in `app.ts`.

The other one is ordering. A provider can send `payment.captured` and then a late `payment.authorized`.
If you just apply events in the order they arrive, the payment goes backwards. So there's a small state machine
in `services/paymentEventProcessor.ts` that only allows forward moves.

## How it fits together

```
client ── bearer token ──► /api/payments ───────────────► SQL Server / Azure SQL
                                                              ▲
provider ── signed webhook ──► /webhooks/payments             │
                                   │ check signature           │
                                   │ save event id             │
                                   ▼                           │
                           Azure Service Bus ──► worker ───────┘
                           (retries, dead-letter)
```

Locally there's an in-memory queue so you don't need an Azure account to run it.

## Running it

```bash
npm install
cp .env.example .env
docker compose up -d     # SQL Server in Docker
npm run migrate
npm run dev
```

Tests don't need a database or Azure:

```bash
npm test
```

To send a test webhook:

```bash
BODY='{"id":"evt_1","type":"payment.captured","data":{"paymentId":"<order-id>"},"createdAt":"2026-12-18T10:00:00Z"}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" | cut -d' ' -f2)
curl -X POST localhost:3000/webhooks/payments \
  -H "Content-Type: application/json" -H "x-payflow-signature: $SIG" -d "$BODY"
```

## How I used AI on this

I used Claude and Cursor to write a lot of the first drafts, especially the tests and the SQL repository.
`AGENT.md` is what I gave them: where code goes, security rules, and what every change needs tests for.
The checklist at the bottom of that file is what the output gets reviewed against before it's kept:
no string-built SQL, signature checked before parsing, and tests that assert real status codes and database state
rather than just "no error".

## Not done yet / known gaps

- [ ] no rate limiting on the webhook endpoint
- [ ] no refund endpoint on my side, only the `refund.processed` webhook
- [ ] the worker logs to the console; structured logging (pino) would be better
- [ ] haven't deployed it to Azure yet. The deploy job in the workflow is switched off until `AZURE_WEBAPP_NAME` is set
- [ ] the integration tests use the in-memory repo; I'd like one test run against real SQL Server in CI

## Folder layout

```
src/
  app.ts            builds the Express app (dependencies passed in, which makes testing easy)
  server.ts         API process
  worker.ts         queue consumer
  routes/           payments + webhooks
  services/         payment state machine
  repositories/     SQL Server version + in-memory version
  queue/            Service Bus + in-memory
  security/         token checks, webhook signatures
  db/               pool, schema.sql, migrate
tests/
```
