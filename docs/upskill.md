# Analytics & Reporting Dashboard Upskill Lab

This guide turns the reporting dashboard into a training lab for saved reports, filter validation, aggregation, exports, scheduled emails, permissions, and query performance.

## Fast Track

| Goal | Command | Status |
| --- | --- | --- |
| Install | `npm install` from repo root | Inferred, not run |
| Run API | `npm run dev -w @learning/analytics-reporting-dashboard-server` | Inferred, not run |
| Run UI | `npm run dev -w @learning/analytics-reporting-dashboard-client` | Inferred, not run |
| Seed | `npm run seed -w @learning/analytics-reporting-dashboard-server` | Inferred, not run |

First files to open:

1. [schema.prisma](../server/prisma/schema.prisma) - saved reports, runs, schedules.
2. [index.ts](../server/src/index.ts) - report creation, query endpoint, export jobs.
3. [App.tsx](../client/src/App.tsx) - dashboard cards and chart view.

## Key Flows

### Flow: Query Saved Report

| Step | Owner | File | What happens | Risk |
| --- | --- | --- | --- | --- |
| Validate filters | API | [index.ts](../server/src/index.ts) | Requires `from` and `to` | Query range abuse |
| Execute metric | Service | [index.ts](../server/src/index.ts) | Returns grouped rows | Placeholder aggregation |
| Render chart | UI | [App.tsx](../client/src/App.tsx) | Displays bars and summaries | Needs loading/error states |

### Flow: Export Report

| Step | Owner | File | What happens | Risk |
| --- | --- | --- | --- | --- |
| Accept export | API | [index.ts](../server/src/index.ts) | Creates queued run | Should be async job |
| Track run | Schema | [schema.prisma](../server/prisma/schema.prisma) | Stores status/output URL | Cleanup and retention needed |
| Notify user | Future worker | N/A | Email or download ready event | Delivery retries |

## Stack Mastery

**Saved report definitions:** Report definitions should be validated data, not arbitrary SQL from users.

**Long-running exports:** CSV/PDF exports belong in queued jobs because they may scan large datasets.

**Permissions:** Reports can expose sensitive business metrics. Ownership and visibility matter.

**Materialized views:** Fast dashboards often read from pre-aggregated tables or materialized views, refreshed on a schedule.

## Pattern Cards

### Pattern: Report Definition as Data

**Problem:** Users need saved analytics without arbitrary query access.
**Real example:** `Report.definition` in [schema.prisma](../server/prisma/schema.prisma).
**Failure modes:** storing raw SQL, no metric allowlist.

### Pattern: Export Job

**Problem:** PDF/CSV export may be slow.
**Real example:** `/api/reports/:reportId/export` in [index.ts](../server/src/index.ts).
**Failure modes:** request timeout, duplicated exports, memory spikes.

### Pattern: Scheduled Delivery

**Problem:** Reports need recurring email.
**Real example:** `Schedule` in [schema.prisma](../server/prisma/schema.prisma).
**Failure modes:** no timezone, duplicate emails, stale recipients.

## Code Reading Gym

1. Annotate [index.ts](../server/src/index.ts): where filters should be constrained.
2. Annotate [schema.prisma](../server/prisma/schema.prisma): relationship between report, schedule, and run.
3. Annotate [App.tsx](../client/src/App.tsx): which UI states are missing for real analytics.

Fake-code contrast:

```ts
// Illustrative fake code: not from this repo.
await db.query(req.body.sql);
```

Better shape: validate a saved report definition against allowed metrics, dimensions, filters, and permissions.

## Quality Engineering

Testing recipes:

- User cannot run private report owned by another user.
- Date range over max window is rejected.
- Export creates one run with queued status.
- Failed export can be retried.
- Scheduled reports respect recipient permissions.

Debug scenarios:

1. Dashboard is slow: inspect aggregation strategy and indexes.
2. Export missing rows: inspect filters used by query and export.
3. Unauthorized data visible: inspect report visibility and row-level permissions.

Security checklist:

- Never accept arbitrary SQL from the browser.
- Limit date ranges and export sizes.
- Enforce report permissions on query and export.
- Escape CSV cells that start with formula characters.

## Contribution Practice

Good first tickets: add report detail view, add export history, add filter controls.

Mid-level tickets: add queued export worker, add scheduled emails, add report sharing.

Senior projects: design materialized aggregate refresh, design row-level analytics permissions, design report query planner.

## Interview Prep From This App

System design: Design Looker-lite. Mid-level focus: saved reports, exports, permissions, async jobs, performance.

Code review: Block arbitrary query execution and unbounded exports.

## Risk Register

| Risk | Evidence | Impact | Confidence | Suggested fix |
| --- | --- | --- | --- | --- |
| Query endpoint returns static data | [index.ts](../server/src/index.ts) | Not production analytics | High | Add metric service |
| Exports not processed by worker | [index.ts](../server/src/index.ts) | Timeouts | High | Queue export jobs |
| No report permissions | [schema.prisma](../server/prisma/schema.prisma) | Data exposure | Medium | Owner/visibility middleware |

## Verification Notes

Created on 2026-07-05. No installs, builds, database migrations, exports, emails, or tests were run.
