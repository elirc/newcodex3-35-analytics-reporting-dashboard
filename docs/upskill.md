# Analytics & Reporting Dashboard Upskill Lab

This guide turns the reporting dashboard into a training lab for saved report definitions, filter validation, aggregation, export jobs, scheduled delivery, and report permissions. The whole backend is [server/src/index.ts](../server/src/index.ts), 48 lines long. This guide traces all of it, then teaches the real patterns through exercises you can run with plain Node.

How to read it:

- **Code beats prose.** Line numbers refer to the committed files.
- **Verified versus inferred.** HTTP behaviour quoted below comes from running the server (see [Verification Notes](#verification-notes)). Install and dev commands are inferred from `package.json` and were not run.

## 1. What Is Actually Here

| Capability | In running code? | Where |
| --- | --- | --- |
| List saved reports | Yes, all of them, to anyone | [index.ts:18](../server/src/index.ts) |
| Create a report | Yes; `definition` is any JSON object | [index.ts:20-25](../server/src/index.ts) |
| Run a report query | **Returns three hardcoded rows** whatever the report or filters | [index.ts:27-37](../server/src/index.ts) |
| Filter validation | `from` and `to` must be strings, any strings | index.ts:28 |
| Request an export | Creates a `QUEUED` run record | [index.ts:39-44](../server/src/index.ts) |
| Process an export | **Nothing.** Runs stay `QUEUED` forever | none |
| List export runs | Yes, all of them | index.ts:46 |
| Get one run | **No route** (`/api/runs/run-1` returns 404) | none |
| Report visibility and permissions | **No.** `visibility` is in the schema only | [schema.prisma:22](../server/prisma/schema.prisma) |
| Schedules and email delivery | **No.** Model only | [schema.prisma:40-47](../server/prisma/schema.prisma) |
| CSV generation or formula escaping | **No.** No file is ever produced | none |
| UI calling the API | **No.** Hardcoded numbers | [App.tsx](../client/src/App.tsx) |

The old risk register's first line ("query endpoint returns static data") was accurate, and it is the heart of this lab. The code shows the *request shape* of analytics. You write the analytics.

## 2. Fast Track

| Goal | Command | Status |
| --- | --- | --- |
| Install | `npm install` from the parent monorepo root | Inferred, not run |
| Run API | `npm run dev -w @learning/analytics-reporting-dashboard-server` (port 4035 or `$PORT`) | Inferred |
| Run UI | `npm run dev -w @learning/analytics-reporting-dashboard-client` | Inferred |
| Seed | `npm run seed -w @learning/analytics-reporting-dashboard-server` | Inferred. [seed.ts](../server/prisma/seed.ts) only exports a constant |

Both `tsconfig.json` files extend `../../../tsconfig.base.json`, which exists only in the parent `newcodex3` monorepo. The server's `package.json` lists an unused `@learning/shared`.

## 3. Complete Backend Trace

### 3.1 Boot and state (lines 1-15)

`helmet`, open `cors`, and `express.json` load as in every app in this family, and there is no error middleware. There are two seed reports, both owned by `user-1`, with definitions `{ metric, groupBy }`. `runs` is `unknown[]`.

### 3.2 `GET /api/reports` (line 18)

This returns every report. With `ownerId` on each report and `visibility` in the schema, the intent is clearly per-user filtering, but nothing filters.

### 3.3 `POST /api/reports` (lines 20-25)

```ts
const input = z.object({ name: z.string().min(3), definition: z.record(z.unknown()) }).parse(req.body);
const report = { id: `rep-${reports.length + 1}`, ownerId: "user-1", ...input };
```

- `definition` is `z.record(z.unknown())`: any JSON **object**. Arrays are rejected (`[1,2]` returned a 500 `ZodError`, verified), but `{"sql":"DROP TABLE users;"}` was stored as `rep-3` (verified).
- That stored SQL is harmless **today** only because nothing executes definitions. The "Report Definition as Data" pattern needs two halves: definitions are data, *and* the data is checked against an allow-list. The second half is missing (E4).
- `ownerId` is hardcoded and set **before** `...input`. Because zod strips unknown keys, a client sending `"ownerId":"user-9"` or `"visibility":"public"` has them dropped. The stored report still says `user-1` with no visibility (verified).

### 3.4 `POST /api/reports/:reportId/query` (lines 27-37)

```ts
const filters = z.object({ from: z.string(), to: z.string(), segment: z.string().optional() }).parse(req.body);
res.json({ filters, rows: [ { label: "Jan", value: 124000 }, ... ] });
```

The request shape is right; the rest is placeholder:

- `req.params.reportId` is **never read**. Querying `rep-404` returned 200 with data (verified).
- `from`/`to` are any strings. `"banana"`/`"yesterday"` returned 200, and so did `to` earlier than `from` (2026 to 1990, verified).
- No maximum range. In a real backend, an unbounded range is how a single request scans a whole fact table.
- Omitting `to` throws, which gives a 500 HTML `ZodError` (verified).
- The rows are constants. They sum to 423,700, which is exactly the "Revenue $423.7k" tile hardcoded in [App.tsx:15](../client/src/App.tsx). The client's chart uses the same numbers divided by 1000 and draws each bar at `value / 2` percent width (62%, 69%, 80.5%).

### 3.5 `POST /api/reports/:reportId/export` (lines 39-44)

```ts
const input = z.object({ format: z.enum(["csv", "pdf"]), filters: z.record(z.unknown()) }).parse(req.body);
const run = { id: `run-${runs.length + 1}`, reportId: req.params.reportId, status: "QUEUED", ...input, createdAt: ... };
res.status(202).json(run);
```

- `202 Accepted` is the correct status for "work queued, not done". This is the best HTTP detail in the file.
- `format` is an enum (`"xlsx"` returned a 500 `ZodError`, verified).
- `filters` here is a **different, looser schema** than the query route's filters (any object versus `{from, to, segment}`). An export can therefore run with filters the query endpoint would reject, which is exactly how "the export has different rows from the chart" bugs start (debugging scenario 2).
- The report ID is not checked. An export for `rep-404` was queued (verified).
- No `requestedBy` (required in the schema at line 36), no `Location` header, and no `GET /api/runs/:id` to poll.
- Two identical requests create two runs. There is no idempotency key.

### 3.6 `GET /api/runs` (line 46)

This returns all runs for all reports and users.

## 4. Concept Chapters

### 4.1 Definitions as data, and allow-lists

The safe way to let users save analytics is a small, closed vocabulary:

```ts
// Sketch: the vocabulary is data the server owns.
const METRICS = { revenue: (rows) => sum(rows, "amount"), orders: (rows) => rows.length };
const GROUPS  = { month: (r) => r.date.slice(0, 7), channel: (r) => r.channel };
```

A definition is valid only if `definition.metric in METRICS` and `definition.groupBy in GROUPS`. The user picks from menus and never writes SQL. The E4 reference solution implements this. It reproduces the hardcoded Jan/Feb/Mar values from a tiny raw dataset, and it throws for `{ sql: ... }`.

### 4.2 Filter validation is more than "is a string"

| Rule | Why | Enforced here? |
| --- | --- | --- |
| Strict `YYYY-MM-DD` format | Prevents ambiguous parsing (`"03/04/2026"`) | No |
| Real calendar date | `new Date("2026-02-30")` silently becomes March 2 | No |
| `from <= to` | Empty or negative windows | No |
| Maximum window (for example 366 days) | Bounds cost | No (the .NET twin has it) |
| Same schema for query and export | Chart and file must match | No (two different schemas) |

The "real calendar date" row has a subtle check: parse the string, then confirm that `toISOString().slice(0, 10)` round-trips to the input. The E3 reference solution uses it.

### 4.3 Synchronous queries versus asynchronous exports

| | Query (line 27) | Export (line 39) |
| --- | --- | --- |
| Status | 200 with data | 202 with a run record |
| Expected latency | interactive (well under a second) | seconds to minutes |
| Where work happens | request thread | a worker reading `QUEUED` runs |
| What the client does next | renders | polls `GET /api/runs/:id` or waits for an email |

The `ExportStatus` enum (`QUEUED -> RUNNING -> COMPLETE | FAILED`, schema.prisma:10-15) is a small state machine. The worker must claim a run atomically (move `QUEUED` to `RUNNING` only if it is still `QUEUED`) so that two workers do not both process it.

### 4.4 CSV injection

A cell starting with `=`, `+`, `-`, or `@` is treated as a formula by spreadsheet apps. If a report label comes from user data (a customer name like `=HYPERLINK(...)`), opening the export can trigger it. The usual defence prefixes such **string** cells with `'` and quotes cells containing `,`, `"`, or newlines. Do not prefix real numbers such as `-5`, or you corrupt them. The E5 reference solution does exactly this. There is no CSV writer in this repo yet, so the risk is latent.

### 4.5 Performance shape

Every query today is O(1) because it returns constants. Real dashboards over millions of rows read pre-aggregated tables or materialized views (for example "revenue by day by channel") that a scheduled job refreshes. The trade-off is freshness against speed, and each report definition should say which it needs.

### 4.6 Schema versus runtime drift

| Concept | schema.prisma | index.ts |
| --- | --- | --- |
| `Report.visibility` (default `"private"`) | yes | absent; all reports are public |
| `createdAt`/`updatedAt` on reports | yes | absent |
| `ReportRun.requestedBy` | required | absent |
| `ReportRun.outputUrl` | optional | absent; no output exists |
| `ReportRun.filters` | `Json` | stored |
| `Schedule(cron, recipients[], enabled)` | yes | absent |

## 5. Feature Traces

### Flow: Query a Saved Report

| Step | Owner | File:line | What happens | Risk |
| --- | --- | --- | --- | --- |
| Validate filters | zod | index.ts:28 | Strings present | No format, order, or range checks |
| Load report | none | n/a | `reportId` ignored | Nonexistent reports "work" |
| Execute metric | handler | index.ts:31-35 | Constant rows | Not analytics yet |
| Render | UI | App.tsx:20 | Hardcoded bars | UI does not call the API |

### Flow: Export a Report

| Step | Owner | File:line | What happens | Risk |
| --- | --- | --- | --- | --- |
| Validate | zod | index.ts:40 | `csv`/`pdf` + any object | Filters diverge from query |
| Record run | memory | index.ts:41-42 | `QUEUED` with timestamp | No requester; no idempotency |
| Respond | handler | index.ts:43 | 202 + run | No Location, no poll route |
| Process | none | n/a | Nothing | Stays queued forever |

## 6. Pattern Cards

### Pattern: Report Definition as Data

**Problem:** Users need saved analytics without arbitrary query access.
**In this repo:** `definition` stored as an object (index.ts:21) and `Report.definition Json` in the schema.
**Failure modes seen here:** no allow-list, so `{ sql: ... }` is accepted and stored.

### Pattern: Export Job

**Problem:** CSV/PDF export may be slow.
**In this repo:** `202` plus a `QUEUED` run (index.ts:39-44).
**Failure modes:** no worker; duplicate runs from double clicks; no way to poll one run.

### Pattern: Scheduled Delivery

**Problem:** Reports need recurring email.
**In this repo:** `Schedule` model only.
**Failure modes to design against:** a cron expression without a timezone, duplicate sends after a worker restart, and recipients who have since lost access to the report.

## 7. Exercise Ladder

Each exercise has a **Goal** and a **Check**. Exercises marked *(plain node)* need only Node 22. The reference solutions for E3, E4, E5, and E13 passed with `node --test` (5 tests). The rest need the monorepo install.

**E1. Reconcile the UI with the API** *(read-only)*
Goal: show that the client's tile and bars come from the same three numbers as the API's rows.
Check: 124000 + 138500 + 161200 = 423700 matches "$423.7k", and the bar widths are 62%, 69%, and 80.5%.

**E2. Look up the report**
Goal: in both the query and export routes, find the report by `reportId` and return 404 if it is missing.
Check: querying or exporting `rep-404` returns 404, and no run is created.

**E3. Validate the date window** *(plain node)*
Goal: write `checkRange({from, to}, maxDays = 366)` that returns an error string or `null`.
Check: `banana/yesterday` gives a format error, `2026-03-01 -> 1990-01-01` gives "to before from", `2026-02-30` is an invalid date, `2025-01-01 -> 2026-01-03` (367 days) is too large, and `2026-01-01 -> 2026-03-31` returns `null`. Then wire it into **both** routes so query and export share one filter schema.

**E4. Allow-listed definitions and a real aggregation** *(plain node)*
Goal: implement `run(definition, rows)` with `METRICS` and `GROUPS` maps (section 4.1) over a small in-memory dataset.
Check: with four raw orders (Jan 100,000 + 24,000; Feb 138,500; Mar 161,200), `run({metric:"revenue", groupBy:"month"})` returns `[{label:"2026-01",value:124000},{label:"2026-02",value:138500},{label:"2026-03",value:161200}]`, and `run({sql:"DROP TABLE users;"})` throws. Then validate definitions at create time with a zod schema built from the map keys.

**E5. CSV writer with formula escaping** *(plain node)*
Goal: write `toCsv(rows)` that prefixes string cells starting with `= + - @` (and tab or carriage return) with `'` and quotes cells containing commas, quotes, or newlines.
Check: a label `=HYPERLINK("x")` becomes `"'=HYPERLINK(""x"")"`, `a,b` becomes `"a,b"`, and the number `-5` stays `-5`.

**E6. Visibility and ownership**
Goal: add `visibility` (`private | team | public`) to reports and a fake `x-user-id` header; filter `GET /api/reports` and enforce access on query and export.
Check: user-2 cannot see or query user-1's private report (404). A `team` report is visible to a teammate.

**E7. Poll a run**
Goal: add `GET /api/runs/:id` and return `Location: /api/runs/<id>` from the export route.
Check: the `Location` from a 202 resolves to 200 with the run. An unknown ID returns 404.

**E8. A worker loop**
Goal: a `setInterval` worker claims one `QUEUED` run (switching it to `RUNNING` only if it is still `QUEUED`), runs E4 + E5, stores the CSV in memory, and marks the run `COMPLETE` with an `outputUrl`, or `FAILED` on error.
Check: two workers ticking at the same time never process the same run. A failing definition ends `FAILED`, not stuck in `RUNNING`.

**E9. Idempotent export requests**
Goal: accept an `Idempotency-Key` header and return the existing run for a repeated key.
Check: two identical requests with the same key create one run, and both responses carry the same `id`.

**E10. Schedules (design)**
Goal: model `Schedule` in memory with a cron string **and an IANA timezone**, and write `nextRunAt(schedule, now)` for a daily `HH:MM` schedule only.
Check: "09:00 America/New_York" gives different UTC instants in January and July (because of daylight saving). Write down how you would avoid sending twice if the worker restarts at 09:00:30.

**E11. Wire the dashboard**
Goal: make [App.tsx](../client/src/App.tsx) call the query endpoint and render rows, with loading and error states.
Check: an invalid range shows the server's 400 message (after you add a JSON error handler), not a blank chart.

**E12. JSON errors everywhere**
Goal: add a final error middleware that returns `400 { errors }` for `ZodError`, `400` for malformed JSON, and `500 { error: "internal" }` otherwise, plus a JSON 404 for unknown routes.
Check: re-run the probe table in section 7a. Every row that was `500 text/html` becomes `400 application/json`, and `/api/runs/run-1` (before E7) becomes a JSON 404.

**E13. Pre-aggregate on write** *(plain node)*
Goal: keep a `Map` keyed by `month|channel` holding a running revenue total. Update it whenever an order is appended, and answer `revenue by month` from the map instead of scanning rows.
Check: after appending the four E4 orders, the map-based answer deep-equals `run({metric:"revenue",groupBy:"month"}, rows)`. Then append a fifth order and check that both still agree. Write one sentence on what happens to the map if an order is later refunded or deleted. This is the maintenance cost of a materialized aggregate.

## 7a. Reproduce the Probes

From the monorepo, after `npm install`, start the API and send these requests (for example with `curl -X POST -H "content-type: application/json" -d '<body>' http://localhost:4035<path>`). This table records what the verification run observed, so you can diff your results against it after each exercise.

| # | Request | Body | Observed |
| --- | --- | --- | --- |
| 1 | `POST /api/reports/rep-404/query` | `{"from":"banana","to":"yesterday"}` | 200, three constant rows |
| 2 | `POST /api/reports/rep-1/query` | `{"from":"2026-03-01","to":"1990-01-01","segment":"vip"}` | 200, same rows, filters echoed |
| 3 | `POST /api/reports/rep-1/query` | `{"from":"2026-01-01"}` | 500 HTML, `ZodError` (`to` required) |
| 4 | `POST /api/reports` | `{"name":"Raw","definition":{"sql":"DROP TABLE users;"},"ownerId":"user-9","visibility":"public"}` | 201, `rep-3`, `ownerId` still `user-1`, no `visibility` |
| 5 | `POST /api/reports` | `{"name":"Arr","definition":[1,2]}` | 500 HTML, expected object received array |
| 6 | `POST /api/reports/rep-404/export` | `{"format":"csv","filters":{}}` | 202, `run-1` for a report that does not exist |
| 7 | `POST /api/reports/rep-1/export` | `{"format":"xlsx","filters":{}}` | 500 HTML, invalid enum value |
| 8 | `GET /api/runs/run-1` | none | 404 HTML `Cannot GET` |

After E2, E3, E4, E7, and E12, the target column is: 1 = 404, 2 = 400, 3 = 400, 4 = 400 (unknown metric), 5 = 400, 6 = 404, 7 = 400, 8 = 200.

## 8. Senior Review Findings

| ID | Finding | Evidence | Impact | Fix |
| --- | --- | --- | --- | --- |
| F1 | Query returns constant rows; `reportId` unused | index.ts:27-37; `rep-404` returned 200 | Not analytics; misleading demos | E2, E4 |
| F2 | No permission model; all reports and runs world-readable | index.ts:18, 46 | Business-metric exposure | E6 |
| F3 | Filters accept any strings, inverted ranges, unbounded windows | index.ts:28; `banana` and `2026 -> 1990` returned 200 | Cost blowups once real | E3 |
| F4 | Definitions not allow-listed | index.ts:21; `{sql: ...}` stored | Becomes injection when executed | E4 |
| F5 | Export filters use a different schema from query filters | index.ts:28 versus 40 | Export does not match the chart | Shared schema |
| F6 | Exports never processed; no poll route | no worker; `/api/runs/run-1` returned 404 | Clients wait forever | E7, E8 |
| F7 | Export for a nonexistent report is accepted | `rep-404` export returned 202 | Junk runs | E2 |
| F8 | Validation errors become 500 HTML | no error middleware | Client bugs look like outages | JSON error handler |

Strengths to keep: `202` for queued work, zod key stripping that blocks `ownerId` spoofing (verified), an `ExportStatus` enum shaped as a proper state machine, and `definition` stored as structured data rather than SQL text.

## 9. Cross-Stack Comparison (TypeScript vs the `-net` twin)

| Concern | TypeScript (this repo) | .NET twin `Program.cs` |
| --- | --- | --- |
| Date types | strings | `DateOnly` (format-checked by binding) |
| Max range | none | 366 days, `BadRequest` |
| `to < from` | allowed | allowed (a negative span passes the `> 366` check) |
| Visibility | not stored | stored from the request; not enforced |
| Export filters | stored on the run | accepted, then **discarded** (`ReportRun` has no filters field) |
| Export response | 202, no Location | `Results.Accepted("/api/runs/{id}")`, but that route does not exist |
| Report ID checked | no | no |
| Definition type | `Record<string, unknown>` | `object` (deserialized as a JSON element, *verify*) |
| Health route | yes | no |

## 10. Debugging Scenarios

1. **"Every report shows the same numbers."** That is F1. The rows are literals at index.ts:31-35.
2. **"The exported file does not match the chart."** Compare the two filter schemas (index.ts:28 versus 40). Exports accept filters that the query endpoint would reject (F5).
3. **"My export has been queued for an hour."** No worker exists (F6). After E8, look for runs stuck in `RUNNING`: a worker crashed mid-job, so add a timeout that resets or fails them.
4. **"A user saw another team's revenue."** No visibility checks exist (F2). After E6, test query **and** export, because permission bugs often hide in the second route.
5. **"Opening the CSV launched something in Excel."** Formula injection (section 4.4). Check that string cells starting with `= + - @` are prefixed.
6. **"Query returns 500."** A missing `to` or `from`. Read the `ZodError` in the HTML body, then add a JSON error handler.

## 11. Contribution Practice

Good first tickets: E2, E7, a JSON error handler, a shared filter schema (F5), and `GET /api/reports/:id`.

Mid-level tickets: E3 + E4 (real validated aggregation), E5 + E8 (CSV worker), E6 (visibility), E9 (idempotency).

Senior projects: materialized aggregates with refresh scheduling, row-level permissions inside reports (a sales rep sees only their own region's rows), and a query planner that picks a pre-aggregated table when one matches.

## 12. Interview Prep From This App

- **System design:** "Design Looker-lite." Cover the definition vocabulary, permissions on query and export, the async export lifecycle, scheduling with timezones, and pre-aggregation.
- **Code review:** given lines 27-44, list five things to block before production (F1, F3, F4, F5, F2).
- **Concept:** why 202 and not 200 for exports, and how the client learns the job finished.
- **Security:** explain CSV injection and why you should not escape negative numbers.

## 13. Risk Register

| Risk | Evidence | Impact | Confidence | Suggested fix |
| --- | --- | --- | --- | --- |
| Query endpoint returns static data | index.ts:31-35, probe | Not production analytics | High (run) | E4 |
| Exports not processed | no worker | Timeouts, stuck runs | High (read) | E8 |
| No report permissions | index.ts:18, 46; schema `visibility` unused | Data exposure | High (run) | E6 |
| Unbounded or invalid ranges | index.ts:28, probe | Expensive queries | High (run) | E3 |
| Future CSV injection | no escaping helper | Client-side compromise | Medium (latent) | E5 |

## Verification Notes

Refined on 2026-10-06 against the committed code.

What was run:

- `server/src/index.ts` was copied to a scratch folder, its imports were pointed at already-installed Express 4.22, zod 3.25, and cors 2.8, and helmet was replaced by a pass-through stub (security headers were **not** verified). The copy was run with `node --experimental-strip-types` (Node 22.16) and probed with `fetch`: `rep-404` query (200), invalid and inverted dates (200), missing `to` (500), the SQL-shaped definition (201, owner still `user-1`), array definition (500), `rep-404` export (202), `xlsx` (500), and `/api/runs/run-1` (404).
- The E3, E4, E5, and E13 reference solutions, plus the E1 arithmetic, passed with `node --test` (5 tests).

Not run: `npm install`, `tsc`, Prisma, Vite, the React client, and the .NET twin.
