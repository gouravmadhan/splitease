# SplitEase (PostgreSQL edition)

Personal expense splitting: React + TypeScript + Tailwind, Express on Vercel, **PostgreSQL**.
This is a separate copy of the MongoDB version. The frontend, the balance engine, Simplify Debts and every calculation are identical;
only the data layer (`server/db.ts`, `server/schema.ts`, SQL in the routes) differs.

## Run locally
1. `npm install`
2. `cp .env.example .env` and set `DATABASE_URL` (or `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`).
3. `npm run migrate` (optional: tables are also created automatically on first request; safe to run repeatedly)
4. `npm run seed` for a sample group, then `npm run dev` (web on :5173, API on :4000).

## Aiven notes
- Use the **Service URI** from the Aiven console, with the real password filled in. TLS is handled for you (the `sslmode` part of the URI is ignored on purpose, because node-postgres would otherwise reject Aiven's own CA).
- For full certificate verification, copy Aiven's **CA certificate** into `DATABASE_CA_CERT`.
- Aiven plans cap total connections. The app keeps at most 3 per serverless instance; if you ever hit the cap, use Aiven's connection pooling URI instead (same format, pooled port).
- Make sure the service allows connections from Vercel (Aiven "Allowed IP addresses": `0.0.0.0/0`, or Vercel's static IPs if you have them).

## Deploy to Vercel
1. Push to GitHub, Import Project in Vercel (framework: Vite).
2. Add env vars: `DATABASE_URL` (and optionally `DATABASE_CA_CERT`, `APP_PASSCODE`).
3. Deploy. `/api/*` is served by `api/index.ts`, everything else by the SPA.

## Data model
`groups`, `members`, `expenses` + `expense_shares` (one row per participant), `advances`, `settlements`, `settings`. Money is `bigint` paise.
Foreign keys and CHECK constraints enforce in the database that amounts are positive, a settlement/advance never has the same person on both sides,
and a member-paid expense always has a payer. Members who have history are archived, never deleted.

## Tests
- `npm test` runs everything against an in-memory PostgreSQL engine (no setup).
- `TEST_DATABASE_URL=postgres://user:pass@localhost:5432/testdb npm test` runs the same tests against a real PostgreSQL server (the schema in that database is wiped between tests, so use an empty one).

## Rules
- Balance = Share − net advance given − paid by them − settlements paid + settlements received. `+` pays, `−` receives.
- Advances are direct transfers (Given by -> Given to); older ones without a recipient are flagged until you assign one.
- All financial logic lives in `server/services` (pure functions, unit tested) and is the same code as the MongoDB version.
