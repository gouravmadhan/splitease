import { Router } from "express";
import { z } from "zod";
import { Group, Member, Expense, Settlement } from "../models/index.js";
import { computeBalances, suggestSettlements } from "../services/balance.js";
import { simplifyDebts } from "../services/simplify.js";
import { checkParties, SETTLE_MSG } from "../services/parties.js";
import { buildLedger } from "../services/ledgerBuild.js";
import { loadLedger } from "../services/ledger.js";
import { buildHistory, dayRange } from "../services/history.js";
import { wrap, HttpError } from "./util.js";

export const finance = Router();

finance.get("/groups/:gid/balances", wrap(async (req, res) => {
  const { ledger, settlements, advances } = await loadLedger(req.params.gid);
  const c = computeBalances(ledger);
  const legacy = advances.filter((a: any) => !a.toMemberId);
  const name = new Map(ledger.members.map((m) => [m.id, m.name]));
  const label = (s: { fromMemberId: string; toMemberId: string; amountPaise: number }) => ({ ...s, fromName: name.get(s.fromMemberId), toName: name.get(s.toMemberId) });
  const standard = suggestSettlements(c.rows).map(label);
  const simplified = simplifyDebts(c.rows, c.poolRemainingPaise).payments.map(label);
  res.json({
    ...c,
    legacyAdvances: { count: legacy.length, totalPaise: legacy.reduce((t: number, a: any) => t + a.amountPaise, 0) },
    suggestions: standard,
    simplified,
    plan: {
      totalToSettlePaise: c.rows.reduce((t, r) => t + Math.max(0, r.balancePaise), 0), // total payable
      settledPaise: settlements.reduce((t: number, x: any) => t + x.amountPaise, 0),
      standardCount: standard.length, simplifiedCount: simplified.length,
    },
    settlements: settlements.map((s: any) => ({ _id: String(s._id), fromName: name.get(String(s.fromMemberId)), toName: name.get(String(s.toMemberId)), amountPaise: s.amountPaise, date: s.date, note: s.note })),
  });
}));

const settleBody = z.object({
  fromMemberId: z.string({ required_error: "Choose who paid" }).min(1, "Choose who paid"),
  toMemberId: z.string({ required_error: "Choose who received" }).min(1, "Choose who received"),
  amountPaise: z.number({ required_error: "Enter the amount" }).int().positive("Amount must be greater than zero"),
  date: z.coerce.date().optional(), note: z.string().max(200).optional(), idempotencyKey: z.string().max(80).optional(),
});
const settleUpdate = settleBody.partial();

/** Is this payment more than what is currently owed? Judged WITHOUT the settlement being edited, so an edit is compared fairly. */
async function overSettlement(groupId: string, from: string, to: string, amount: number, excludeId?: string) {
  const { members, expenses, advances, settlements } = await loadLedger(groupId);
  const rows = computeBalances(buildLedger(members, expenses, advances, settlements.filter((s: any) => String(s._id) !== excludeId))).rows;
  const bal = new Map(rows.map((r) => [r.memberId, r.balancePaise]));
  return amount > Math.max(0, bal.get(from) ?? 0) || amount > Math.max(0, -(bal.get(to) ?? 0))
    ? "This is more than what is currently owed. Balances may flip sign." : undefined;
}

finance.post("/groups/:gid/settlements", wrap(async (req, res) => {
  const b = settleBody.parse(req.body);
  await checkParties(req.params.gid, b.fromMemberId, b.toMemberId, SETTLE_MSG);
  const warning = await overSettlement(req.params.gid, b.fromMemberId, b.toMemberId, b.amountPaise);
  res.status(201).json({ settlement: await Settlement.create({ ...b, groupId: req.params.gid }), warning });
}));

// One settlement, with names, so any screen can open it for editing.
finance.get("/settlements/:id", wrap(async (req, res) => {
  const s: any = await Settlement.findById(req.params.id).lean();
  if (!s) throw new HttpError(404, "Settlement not found");
  const mems = await Member.find({ groupId: s.groupId }).lean() as any[];
  const name = new Map(mems.map((m) => [String(m._id), m.name as string]));
  res.json({ ...s, fromName: name.get(String(s.fromMemberId)) ?? "Former member", toName: name.get(String(s.toMemberId)) ?? "Former member" });
}));

// Edit in place: the SAME record (same _id) is updated, never deleted and recreated. Balances are derived, so they follow instantly.
finance.patch("/settlements/:id", wrap(async (req, res) => {
  const b = settleUpdate.parse(req.body);
  const doc: any = await Settlement.findById(req.params.id);
  if (!doc) throw new HttpError(404, "Settlement not found");
  const from = b.fromMemberId ?? String(doc.fromMemberId), to = b.toMemberId ?? String(doc.toMemberId);
  const amount = b.amountPaise ?? doc.amountPaise;
  await checkParties(String(doc.groupId), from, to, SETTLE_MSG);
  const warning = await overSettlement(String(doc.groupId), from, to, amount, String(doc._id));
  const { idempotencyKey: _ignored, ...changes } = b;
  doc.set(changes);
  res.json({ settlement: await doc.save(), warning });
}));

finance.delete("/settlements/:id", wrap(async (req, res) => { await Settlement.findByIdAndDelete(req.params.id); res.json({ ok: true }); }));

finance.get("/history", wrap(async (req, res) => res.json(await buildHistory(req.query as any))));

finance.get("/dashboard", wrap(async (req, res) => {
  const gid = (req.query.groupId as string) || undefined; // omit for "All groups"
  const groups = await Group.find(gid ? { _id: gid, archived: false } : { archived: false }).lean() as any[];
  let totalExpensesPaise = 0, paidPaise = 0, owePaise = 0, owedPaise = 0, memberCount = 0, hasMe = false;
  const suggestions: any[] = [];
  for (const g of groups) {
    const { ledger } = await loadLedger(String(g._id));
    const c = computeBalances(ledger);
    totalExpensesPaise += c.totalExpensesPaise;
    memberCount += ledger.members.filter((m) => m.isActive !== false).length;
    const nm = new Map(ledger.members.map((m) => [m.id, m.name]));
    for (const s of simplifyDebts(c.rows, c.poolRemainingPaise).payments) suggestions.push({ groupId: String(g._id), groupName: g.name, fromName: nm.get(s.fromMemberId), toName: nm.get(s.toMemberId), amountPaise: s.amountPaise });
    const me = g.meMemberId && c.rows.find((r) => r.memberId === String(g.meMemberId));
    if (!me) continue;
    hasMe = true; paidPaise += me.paidPaise + me.advancePaise;
    if (me.balancePaise > 0) owePaise += me.balancePaise; else owedPaise -= me.balancePaise;
  }
  res.json({ groupCount: groups.length, memberCount, totalExpensesPaise, paidPaise, owePaise, owedPaise, netPaise: owePaise - owedPaise, hasMe,
    suggestions: suggestions.slice(0, 8), recent: await buildHistory({ groupId: gid, limit: 8 }) });
}));

finance.get("/analytics", wrap(async (req, res) => {
  const { groupId, from, to, category } = req.query as Record<string, string | undefined>;
  const q: Record<string, unknown> = {};
  if (groupId) q.groupId = groupId;
  if (category) q.category = category;
  const range = dayRange(from, to); if (range) q.date = range;
  const [exps, mems, grps] = await Promise.all([Expense.find(q).lean(), Member.find(groupId ? { groupId } : {}).lean(), Group.find().lean()]) as any[][];
  const gn = new Map(grps.map((g) => [String(g._id), g.name]));
  const mn = new Map(mems.map((m) => [String(m._id), groupId ? m.name : `${m.name} (${gn.get(String(m.groupId))})`]));
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  const share = new Map<string, number>(), paid = new Map<string, number>(), cat = new Map<string, number>(), day = new Map<string, number>(), grp = new Map<string, number>();
  for (const e of exps) {
    e.shares.forEach((s: any) => add(share, mn.get(String(s.memberId)) ?? "Former member", s.sharePaise));
    if (e.paidBy === "member") add(paid, mn.get(String(e.paidByMemberId)) ?? "Former member", e.amountPaise);
    add(cat, e.category, e.amountPaise);
    add(day, new Date(e.date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), e.amountPaise);
    add(grp, gn.get(String(e.groupId)) ?? "Group", e.amountPaise);
  }
  const arr = (m: Map<string, number>, sort = true) => { const a = [...m].map(([name, valuePaise]) => ({ name, valuePaise })); return sort ? a.sort((x, y) => y.valuePaise - x.valuePaise) : a.sort((x, y) => x.name.localeCompare(y.name)); };
  res.json({ byMember: arr(share), paidByMember: arr(paid), byCategory: arr(cat), overTime: arr(day, false), byGroup: arr(grp), totalPaise: exps.reduce((s, e) => s + e.amountPaise, 0) });
}));
