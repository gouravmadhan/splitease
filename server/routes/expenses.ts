import { Router } from "express";
import { z } from "zod";
import { q, tx, type Queryable } from "../db.js";
import { doc, docs } from "../rows.js";
import { equalSplit } from "../services/split.js";
import { wrap, HttpError, isUuid, validateId } from "./util.js";

export const expenses = Router();
expenses.param("id", validateId);
expenses.param("gid", validateId);
const body = z.object({
  title: z.string().trim().min(1, "Title is required").max(100),
  amountPaise: z.number().int().positive("Amount must be greater than zero"),
  category: z.string().max(30).default("Other"),
  date: z.coerce.date(),
  paidBy: z.enum(["member", "pool"]),
  paidByMemberId: z.string().optional(),
  participantIds: z.array(z.string()).default([]),
  splitType: z.enum(["equal", "custom"]).default("equal"), // percent: add later, the shares table already supports it
  shares: z.array(z.object({ memberId: z.string(), sharePaise: z.number().int().min(0) })).optional(),
  description: z.string().max(300).optional(),
  idempotencyKey: z.string().max(80).optional(),
});

async function build(groupId: string, raw: unknown) {
  const b = body.parse(raw);
  const active = new Set((await q("select id from members where group_id = $1 and is_active = true", [groupId])).rows.map((m) => m.id as string));
  if (b.paidBy === "member" && !(b.paidByMemberId && active.has(b.paidByMemberId))) throw new HttpError(400, "Choose who paid");
  const ids = b.splitType === "custom" ? (b.shares ?? []).map((s) => s.memberId) : b.participantIds;
  if (ids.some((id) => !active.has(id))) throw new HttpError(400, "Participants must be members of this group");
  const shares = b.splitType === "custom" ? b.shares ?? [] : equalSplit(b.amountPaise, [...new Set(b.participantIds)]);
  if (!shares.length) throw new HttpError(400, "At least one participant is required");
  if (shares.reduce((t, s) => t + s.sharePaise, 0) !== b.amountPaise) throw new HttpError(400, "Shares must add up to the expense amount");
  return { groupId, title: b.title, amountPaise: b.amountPaise, category: b.category, date: b.date, paidBy: b.paidBy,
    paidByMemberId: b.paidBy === "member" ? b.paidByMemberId! : null, splitType: b.splitType, shares, description: b.description ?? null, idempotencyKey: b.idempotencyKey ?? null };
}
type Built = Awaited<ReturnType<typeof build>>;

const writeShares = async (c: Queryable, expenseId: string, shares: Built["shares"]) => {
  for (const s of shares) await c.query("insert into expense_shares (expense_id, member_id, share_paise) values ($1, $2, $3)", [expenseId, s.memberId, s.sharePaise]);
};
async function loadExpense(id: string) {
  const [e, s] = await Promise.all([q("select * from expenses where id = $1", [id]), q("select member_id, share_paise from expense_shares where expense_id = $1", [id])]);
  return e.rows[0] ? { ...doc(e.rows[0]), shares: s.rows.map((r) => ({ memberId: r.member_id, sharePaise: r.share_paise })) } : null;
}

expenses.get("/groups/:gid/expenses", wrap(async (req, res) => {
  const [e, sh, m] = await Promise.all([
    q("select * from expenses where group_id = $1 order by date desc, created_at desc", [req.params.gid]),
    q("select es.expense_id, es.member_id, es.share_paise from expense_shares es join expenses e on e.id = es.expense_id where e.group_id = $1", [req.params.gid]),
    q("select id, name from members where group_id = $1", [req.params.gid]),
  ]);
  const mn = new Map(m.rows.map((r) => [r.id, r.name as string]));
  const shares = new Map<string, { memberId: string; sharePaise: number }[]>();
  for (const r of sh.rows) { const l = shares.get(r.expense_id) ?? []; l.push({ memberId: r.member_id, sharePaise: r.share_paise }); shares.set(r.expense_id, l); }
  res.json(e.rows.map((r) => { const s = shares.get(r.id) ?? [];
    return { ...doc(r), shares: s, paidByName: r.paid_by === "pool" ? "Advance pool" : mn.get(r.paid_by_member_id) ?? "Former member", participantCount: s.length }; }));
}));
expenses.get("/expenses/:id", wrap(async (req, res) => {
  const e = await loadExpense(req.params.id);
  if (!e) throw new HttpError(404, "Expense not found");
  res.json(e);
}));
expenses.post("/groups/:gid/expenses", wrap(async (req, res) => {
  const d = await build(req.params.gid, req.body);
  const row = await tx(async (c) => {
    const r = (await c.query("insert into expenses (group_id, title, amount_paise, category, date, paid_by, paid_by_member_id, split_type, description, idempotency_key) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *",
      [d.groupId, d.title, d.amountPaise, d.category, d.date, d.paidBy, d.paidByMemberId, d.splitType, d.description, d.idempotencyKey])).rows[0];
    await writeShares(c, r.id, d.shares);
    return r;
  });
  res.status(201).json({ ...doc(row), shares: d.shares });
}));
// Edit in place: same row, shares replaced inside one transaction so a failure can never leave half an expense.
expenses.patch("/expenses/:id", wrap(async (req, res) => {
  const cur = (await q("select group_id from expenses where id = $1", [req.params.id])).rows[0];
  if (!cur) throw new HttpError(404, "Expense not found");
  const d = await build(cur.group_id, req.body);
  await tx(async (c) => {
    await c.query("update expenses set title=$1, amount_paise=$2, category=$3, date=$4, paid_by=$5, paid_by_member_id=$6, split_type=$7, description=$8, updated_at=now() where id=$9",
      [d.title, d.amountPaise, d.category, d.date, d.paidBy, d.paidByMemberId, d.splitType, d.description, req.params.id]);
    await c.query("delete from expense_shares where expense_id = $1", [req.params.id]);
    await writeShares(c, req.params.id, d.shares);
  });
  res.json(await loadExpense(req.params.id));
}));
expenses.delete("/expenses/:id", wrap(async (req, res) => { await q("delete from expenses where id = $1", [req.params.id]); res.json({ ok: true }); }));
