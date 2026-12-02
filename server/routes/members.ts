import { Router } from "express";
import { Group, Member, Expense, Advance, Settlement } from "../models/index.js";
import { memberBody, advanceCreate, advanceUpdate } from "../validators.js";
import { wrap, HttpError } from "./util.js";
import { checkParties } from "../services/parties.js";

export const members = Router();

members.post("/groups/:gid/members", wrap(async (req, res) => {
  const { advancePaise, advanceToMemberId, idempotencyKey, ...data } = memberBody.parse(req.body);
  if (!(await Group.exists({ _id: req.params.gid }))) throw new HttpError(404, "Group not found");
  if (advancePaise) { // validate first so a rejected advance never leaves a half-created member behind
    if (!advanceToMemberId) throw new HttpError(400, "Choose who received the advance.");
    if (!(await Member.exists({ _id: advanceToMemberId, groupId: req.params.gid }))) throw new HttpError(400, "The advance recipient must be a member of this group.");
  }
  const member = await Member.create({ ...data, groupId: req.params.gid });
  if (advancePaise) await Advance.create({ groupId: req.params.gid, memberId: member._id, toMemberId: advanceToMemberId, amountPaise: advancePaise, note: "Initial advance", idempotencyKey });
  res.status(201).json(member);
}));

members.patch("/members/:id", wrap(async (req, res) => {
  const { name, contact, notes } = memberBody.partial().parse(req.body);
  const m = await Member.findByIdAndUpdate(req.params.id, { name, contact, notes }, { new: true, runValidators: true });
  if (!m) throw new HttpError(404, "Member not found");
  res.json(m);
}));

// Members with any history are archived (history and balances stay intact); unused ones are deleted.
members.delete("/members/:id", wrap(async (req, res) => {
  const id = req.params.id;
  const used = (await Promise.all([
    Expense.exists({ $or: [{ paidByMemberId: id }, { "shares.memberId": id }] }),
    Advance.exists({ $or: [{ memberId: id }, { toMemberId: id }] }),
    Settlement.exists({ $or: [{ fromMemberId: id }, { toMemberId: id }] }),
  ])).some(Boolean);
  if (used) await Member.findByIdAndUpdate(id, { isActive: false });
  else await Member.findByIdAndDelete(id);
  res.json({ archived: used });
}));

// History for the group, or only the advances a member gave or received. Names are included; legacy records are flagged.
members.get("/groups/:gid/advances", wrap(async (req, res) => {
  const q: Record<string, unknown> = { groupId: req.params.gid };
  const memberId = req.query.memberId as string | undefined;
  if (memberId) q.$or = [{ memberId }, { toMemberId: memberId }];
  const [list, mems] = await Promise.all([Advance.find(q).sort({ date: -1, createdAt: -1 }).lean(), Member.find({ groupId: req.params.gid }).lean()]) as any[][];
  const name = new Map(mems.map((m) => [String(m._id), m.name as string]));
  res.json(list.map((a) => ({ ...a, givenByName: name.get(String(a.memberId)) ?? "Former member", givenToName: a.toMemberId ? name.get(String(a.toMemberId)) ?? "Former member" : null, legacy: !a.toMemberId })));
}));

async function createAdvance(groupId: string, body: unknown) {
  const b = advanceCreate.parse(body);
  await checkParties(groupId, b.memberId, b.toMemberId);
  return Advance.create({ groupId, memberId: b.memberId, toMemberId: b.toMemberId, amountPaise: b.amountPaise, date: b.date, note: b.note, idempotencyKey: b.idempotencyKey });
}
members.post("/groups/:gid/advances", wrap(async (req, res) => { res.status(201).json(await createAdvance(req.params.gid, req.body)); }));
// Older endpoint kept: the member in the URL is the giver.
members.post("/members/:id/advances", wrap(async (req, res) => {
  const m: any = await Member.findById(req.params.id);
  if (!m) throw new HttpError(404, "Member not found");
  res.status(201).json(await createAdvance(String(m.groupId), { ...req.body, memberId: req.params.id }));
}));

// Editing changes the existing ledger entry (never adds a second one). It is also how a legacy record gets its recipient.
members.patch("/advances/:id", wrap(async (req, res) => {
  const b = advanceUpdate.parse(req.body);
  const doc: any = await Advance.findById(req.params.id);
  if (!doc) throw new HttpError(404, "Advance not found");
  const from = b.memberId ?? String(doc.memberId);
  const to = b.toMemberId ?? (doc.toMemberId ? String(doc.toMemberId) : undefined);
  if (to) await checkParties(String(doc.groupId), from, to); // a legacy record may still have only its amount/date/note edited
  const { idempotencyKey: _ignored, ...changes } = b;
  doc.set(changes);
  res.json(await doc.save());
}));

members.delete("/advances/:id", wrap(async (req, res) => {
  await Advance.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));
