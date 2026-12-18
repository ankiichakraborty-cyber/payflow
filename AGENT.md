# AGENT.md — instructions for AI coding agents (Claude, Cursor, Copilot)

Read this file before generating or changing code in this repository.

## Project
PayFlow is a payments webhook service: a TypeScript + Node.js (Express) REST API backed by
SQL Server / Azure SQL, secured with OAuth 2.0 / OIDC, with webhook events processed
asynchronously through a queue (Azure Service Bus in production, in-memory locally).

## Architecture rules
- `src/routes/*` — HTTP only: parse, validate (zod), call a repository/service, return JSON. No SQL here.
- `src/services/*` — business logic (e.g. the payment state machine). No Express types here.
- `src/repositories/*` — all data access. Every new method goes on the `PaymentRepository`
  interface AND both implementations (SQL + in-memory).
- `src/queue/*` — queue implementations behind the `MessageQueue` interface.
- Dependencies are injected through `createApp()`; never import config or a DB pool inside a route.

## Security rules (non-negotiable)
- SQL: parameterised queries only (`.input(...)`). Never build SQL with string concatenation or template literals containing user input.
- Validate every request body, query and path param with zod before use.
- Webhooks: verify the HMAC signature on the RAW body with `isValidSignature` before parsing JSON.
- Webhooks must be idempotent: record the provider event id first; never process an event twice.
- Money is integer minor units (`amountMinor`), never floating-point.
- Protected routes use `requireAuth(verify, "<scope>")`. Users may only see their own orders; return 404, not 403, for other users' resources.
- Never log tokens, secrets, signatures or full card/customer data. Never commit `.env`.
- Error responses go through `errorHandler`; never send stack traces to clients.

## Code style
- TypeScript strict mode; no `any` except at the DB row-mapping boundary.
- Small, pure functions; descriptive names; comments explain *why*, not *what*.
- Use `async/await`; always pass errors to `next(err)` in route handlers.

## Tests (required with every change)
- Framework: Vitest + Supertest. Put tests in `tests/`.
- Use `buildTestApp()` from `tests/helpers.ts` (in-memory repo + queue + local RSA key as the OIDC issuer).
- Cover the happy path, validation failure, auth failure (401/403) and at least one edge case.
- Run `npm run lint && npm test` and make sure both pass before proposing a change.

## Review checklist for AI-generated code
Before accepting agent output, the human reviewer checks:
1. Does it follow the layer rules above?
2. Any unvalidated input, string-built SQL, or missing auth check?
3. Are retries / duplicate deliveries handled safely?
4. Do tests assert behaviour (status codes, DB state), not just "no error"?
5. Any secrets, tokens or personal data in logs?

## Git workflow
- Branch from `main`: `feature/<short-name>` or `fix/<short-name>`.
- Small pull requests with a clear description; CI must be green before merge.
