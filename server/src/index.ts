import cors from "cors";
import express from "express";
import helmet from "helmet";
import { z } from "zod";

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());

const reports = [
  { id: "rep-1", name: "Revenue by month", ownerId: "user-1", definition: { metric: "revenue", groupBy: "month" } },
  { id: "rep-2", name: "Signup conversion", ownerId: "user-1", definition: { metric: "conversion", groupBy: "channel" } }
];
const runs: unknown[] = [];

app.get("/health", (_req, res) => res.json({ ok: true, service: "analytics-reporting-dashboard" }));
app.get("/api/reports", (_req, res) => res.json(reports));

app.post("/api/reports", (req, res) => {
  const input = z.object({ name: z.string().min(3), definition: z.record(z.unknown()) }).parse(req.body);
  const report = { id: `rep-${reports.length + 1}`, ownerId: "user-1", ...input };
  reports.push(report);
  res.status(201).json(report);
});

app.post("/api/reports/:reportId/query", (req, res) => {
  const filters = z.object({ from: z.string(), to: z.string(), segment: z.string().optional() }).parse(req.body);
  res.json({
    filters,
    rows: [
      { label: "Jan", value: 124000 },
      { label: "Feb", value: 138500 },
      { label: "Mar", value: 161200 }
    ]
  });
});

app.post("/api/reports/:reportId/export", (req, res) => {
  const input = z.object({ format: z.enum(["csv", "pdf"]), filters: z.record(z.unknown()) }).parse(req.body);
  const run = { id: `run-${runs.length + 1}`, reportId: req.params.reportId, status: "QUEUED", ...input, createdAt: new Date().toISOString() };
  runs.push(run);
  res.status(202).json(run);
});

app.get("/api/runs", (_req, res) => res.json(runs));

app.listen(process.env.PORT ?? 4035, () => console.log("Analytics Reporting API listening"));
