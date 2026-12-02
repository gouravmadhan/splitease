import { Router } from "express";
import { Group, Member, Expense, Advance, Settlement } from "../models/index.js";
import { groupBody } from "../validators.js";
import { wrap, HttpError } from "./util.js";

export const groups = Router();

const sumBy = (rows: { _id: unknown; t: number }[]) => new Map(rows.map((r) => [String(r._id), r.t]));

groups.get("/groups", wrap(async (_req, res) => {
  const list = await Group.find({ archived: false }).sort({ createdAt: -1 }).lean();
  const ids = list.map((g: any) => g._id);
  const [mc, ac] = await Promise.all([
    Member.aggregate([{ $match: { groupId: { $in: ids }, isActive: true } }, { $group: { _id: "$groupId", t: { $sum: 1 } } }]),
    Advance.aggregate([{ $match: { groupId: { $in: ids } } }, { $group: { _id: "$groupId", t: { $sum: "$amountPaise" } } }]),
  ]);
  const m = sumBy(mc), a = sumBy(ac);
  res.json(list.map((g: any) => ({ ...g, memberCount: m.get(String(g._id)) ?? 0, advanceTotalPaise: a.get(String(g._id)) ?? 0 })));
}));

groups.post("/groups", wrap(async (req, res) => {
  res.status(201).json(await Group.create(groupBody.parse(req.body)));
}));

groups.get("/groups/:id", wrap(async (req, res) => {
  const group = await Group.findById(req.params.id).lean();
  if (!group) throw new HttpError(404, "Group not found");
  const [members, advances] = await Promise.all([
    Member.find({ groupId: req.params.id, isActive: true }).sort({ createdAt: 1 }).lean(),
    Advance.find({ groupId: req.params.id }).lean(),
  ]) as any[][];
  const given = new Map<string, number>(), received = new Map<string, number>();
  for (const a of advances) {
    given.set(String(a.memberId), (given.get(String(a.memberId)) ?? 0) + a.amountPaise);
    if (a.toMemberId) received.set(String(a.toMemberId), (received.get(String(a.toMemberId)) ?? 0) + a.amountPaise);
  }
  res.json({ group, members: members.map((m) => {
    const g = given.get(String(m._id)) ?? 0, r = received.get(String(m._id)) ?? 0;
    return { ...m, advanceGivenPaise: g, advanceReceivedPaise: r, advanceTotalPaise: g - r }; // total = NET advance given
  }) });
}));

groups.patch("/groups/:id", wrap(async (req, res) => {
  const g = await Group.findByIdAndUpdate(req.params.id, groupBody.partial().parse(req.body), { new: true, runValidators: true });
  if (!g) throw new HttpError(404, "Group not found");
  res.json(g);
}));

groups.delete("/groups/:id", wrap(async (req, res) => {
  const id = req.params.id;
  await Promise.all([Expense, Advance, Settlement, Member].map((M: any) => M.deleteMany({ groupId: id })));
  await Group.findByIdAndDelete(id);
  res.json({ ok: true });
}));

// Only one group is ever the active (default) group.
groups.post("/groups/:id/default", wrap(async (req, res) => {
  if (!(await Group.exists({ _id: req.params.id }))) throw new HttpError(404, "Group not found");
  await Group.updateMany({ isDefault: true }, { isDefault: false });
  await Group.findByIdAndUpdate(req.params.id, { isDefault: true });
  res.json({ ok: true });
}));
