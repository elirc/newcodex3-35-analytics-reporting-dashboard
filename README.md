# 35. Analytics & Reporting Dashboard

A JS/React/TypeScript/Node learning app about saved reports, filters and date ranges, chart queries, CSV/PDF export jobs, scheduled email reports, and report permissions.

This repo is one app from the `newcodex3` learning monorepo (`apps/35-analytics-reporting-dashboard`). Its sibling `newcodex3-35-analytics-reporting-dashboard-net` implements the same API in ASP.NET Core.

## What is inside

| Path | What it is | Status |
| --- | --- | --- |
| `server/src/index.ts` | The whole Express API in 48 lines: list and create reports, query a report, queue an export, list runs | Runs. In-memory. **The query returns three hardcoded rows** |
| `server/prisma/schema.prisma` | `Report` (with `visibility`), `ReportRun` (with an `ExportStatus` state machine), `Schedule` (cron + recipients) | Design only |
| `server/prisma/seed.ts` | A constant listing demo report names | Writes nothing |
| `client/src/App.tsx` | Dashboard mock: three tiles and a bar chart | Hardcoded; does not call the API |
| `docs/upskill.md` | Code trace, concept chapters, and an exercise ladder that builds validated filters, allow-listed aggregation, a CSV writer with formula escaping, and an export worker | Start here |

Not implemented: real aggregation, export processing, a route to fetch one run, report visibility checks, schedules and email, and CSV generation.

## Running it

The app needs the parent monorepo (the `tsconfig.json` files extend `../../../tsconfig.base.json`). Inferred and not run:

```bash
npm install
npm run dev -w @learning/analytics-reporting-dashboard-server   # API on port 4035
npm run dev -w @learning/analytics-reporting-dashboard-client   # Vite UI
```

## Known behaviour worth knowing first

These were verified by running the server:

- Querying any report ID, even one that does not exist, with any `from`/`to` strings returns the same three rows.
- A report whose definition is `{"sql": "DROP TABLE users;"}` is accepted and stored. Nothing executes it, but nothing allow-lists definitions either.
- Exports return `202 Accepted` and stay `QUEUED` forever.

See [docs/upskill.md](docs/upskill.md).
