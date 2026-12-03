import express from "express";
import cors from "cors";
import { connectDB, q } from "./db.js";
import { ZodError } from "zod";
import { groups } from "./routes/groups.js";
import { members } from "./routes/members.js";
import { expenses } from "./routes/expenses.js";
import { finance } from "./routes/finance.js";
import { memberSummary } from "./routes/memberSummary.js";
import { authGuard } from "./services/auth.js";
import { auth } from "./routes/auth.js";
import { HttpError, wrap } from "./routes/util.js";

export const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.use("/api", async (_req, res, next) => {
  try { await connectDB(); next(); } catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

app.use("/api", authGuard);
app.use("/api", auth);

app.get("/api/health", wrap(async (_req, res) => {
  await q("select 1");
  res.json({ ok: true, db: "connected" });
}));


app.use("/api", groups, members, expenses, finance, memberSummary);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof ZodError) return res.status(400).json({ error: err.issues[0]?.message ?? "Invalid input" });
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, code: err.code });
  // PostgreSQL error codes -> friendly responses
  const pgCode = (err as any).code as string | undefined;
  if (pgCode === "22P02") return res.status(404).json({ error: "Not found" });                        // malformed id
  if (pgCode === "23505") return res.status(409).json({ error: "This was already saved.", code: "DUPLICATE" }); // unique (duplicate submit)
  if (pgCode === "23503") return res.status(409).json({ error: "That record is still in use." });    // foreign key
  if (pgCode === "23514") return res.status(400).json({ error: "That value is not allowed." });      // check constraint
  res.status(400).json({ error: err.message });
});
