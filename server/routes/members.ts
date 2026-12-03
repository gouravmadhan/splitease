import { Router } from "express";
import { q, tx } from "../db.js";
import { doc, docs, setClause } from "../rows.js";
import { memberBody, advanceCreate, advanceUpdate } from "../validators.js";
import { wrap, HttpError, isUuid, validateId } from "./util.js";
import { checkParties } from "../services/parties.js";

export const members = Router();
members.param("id", validateId);
members.param("gid", validateId);

members.post("/groups/:gid/members", wrap(async (req, res) => {
  const { advancePaise, advanceToMemberId, idempotencyKey, ...data } = memberBody.parse(req.body);
  if (!(await q("select 1 from groups where id = $1", [req.params.gid])).rows[0]) throw new HttpError(404, "Group not found");
  if (advancePaise) { // validate first so a rejected advance never leaves a half-created member behind
    if (!advanceToMemberId) throw new HttpError(400, "Choose who received the advance.");
    if (!isUuid(advanceToMemberId) || !(await q("select 1 from members where id = $1 and group_id = $2", [advanceToMemberId, req.params.gid])).rows[0])
      throw new HttpError(400, "The advance recipient must be a member of this group.");
  }
  const member = await tx(async (c) => {
    const m = (await c.query("insert into members (group_id, name, contact, notes) values ($1, $2, $3, $4) returning *", [req.params.gid, data.name, data.contact ?? null, data.notes ?? null])).rows[0];
    if (advancePaise) await c.query("insert into advances (group_id, member_id, to_member_id, amount_paise, note, idempotency_key) values ($1, $2, $3, $4, 'Initial advance', $5)", [req.params.gid, m.id, advanceToMemberId, advancePaise, idempotencyKey ?? null]);
    return m;
  });
  res.status(201).json(doc(member));
}));

members.patch("/members/:id", wrap(async (req, res) => {
  const b = memberBody.partial().parse(req.body);
  const { parts, params } = setClause(b, { name: "name", contact: "contact", notes: "notes" });
  const r = parts.length
    ? await q(`update members set ${parts.join(", ")}, updated_at = now() where id = $${params.length + 1} returning *`, [...params, req.params.id])
    : await q("select * from members where id = $1", [req.params.id]);
  if (!r.rows[0]) throw new HttpError(404, "Member not found");
  res.json(doc(r.rows[0]));
}));

// Members with any history are archived (history and balances stay intact); unused ones are deleted.
members.delete("/members/:id", wrap(async (req, res) => {
  const id = req.params.id;
  const used = (await q(
    `select (select count(*) from expenses where paid_by_member_id = $1)
          + (select count(*) from expense_shares where member_id = $1)
          + (select count(*) from advances where member_id = $1 or to_member_id = $1)
          + (select count(*) from settlements where from_member_id = $1 or to_member_id = $1) as n`, [id])).rows[0].n > 0;
  if (used) await q("update members set is_active = false, updated_at = now() where id = $1", [id]);
  else await tx(async (c) => { await c.query("update groups set me_member_id = null where me_member_id = $1", [id]); await c.query("delete from members where id = $1", [id]); });
  res.json({ archived: used });
}));

// History for the group, or only the advances a member gave or received. Names are included; legacy records are flagged.
members.get("/groups/:gid/advances", wrap(async (req, res) => {
  const memberId = req.query.memberId as string | undefined;
  if (memberId && !isUuid(memberId)) return res.json([]);
  const [list, mems] = await Promise.all([
    memberId
      ? q("select * from advances where group_id = $1 and (member_id = $2 or to_member_id = $2) order by date desc, created_at desc", [req.params.gid, memberId])
      : q("select * from advances where group_id = $1 order by date desc, created_at desc", [req.params.gid]),
    q("select id, name from members where group_id = $1", [req.params.gid]),
  ]);
  const name = new Map(mems.rows.map((m) => [m.id, m.name as string]));
  res.json(list.rows.map((a) => ({ ...doc(a), givenByName: name.get(a.member_id) ?? "Former member", givenToName: a.to_member_id ? name.get(a.to_member_id) ?? "Former member" : null, legacy: !a.to_member_id })));
}));

async function createAdvance(groupId: string, body: unknown) {
  const b = advanceCreate.parse(body);
  await checkParties(groupId, b.memberId, b.toMemberId);
  const r = await q("insert into advances (group_id, member_id, to_member_id, amount_paise, date, note, idempotency_key) values ($1, $2, $3, $4, coalesce($5, now()), $6, $7) returning *",
    [groupId, b.memberId, b.toMemberId, b.amountPaise, b.date ?? null, b.note ?? null, b.idempotencyKey ?? null]);
  return doc(r.rows[0]);
}
members.post("/groups/:gid/advances", wrap(async (req, res) => { res.status(201).json(await createAdvance(req.params.gid, req.body)); }));
// Older endpoint kept: the member in the URL is the giver.
members.post("/members/:id/advances", wrap(async (req, res) => {
  const m = (await q("select group_id from members where id = $1", [req.params.id])).rows[0];
  if (!m) throw new HttpError(404, "Member not found");
  res.status(201).json(await createAdvance(m.group_id, { ...req.body, memberId: req.params.id }));
}));

// Editing changes the existing ledger entry (never adds a second one). It is also how a legacy record gets its recipient.
members.patch("/advances/:id", wrap(async (req, res) => {
  const b = advanceUpdate.parse(req.body);
  const cur = (await q("select * from advances where id = $1", [req.params.id])).rows[0];
  if (!cur) throw new HttpError(404, "Advance not found");
  const from = b.memberId ?? cur.member_id, to = b.toMemberId ?? cur.to_member_id ?? undefined;
  if (to) await checkParties(cur.group_id, from, to); // a legacy record may still have only its amount/date/note edited
  const { parts, params } = setClause(b, { memberId: "member_id", toMemberId: "to_member_id", amountPaise: "amount_paise", date: "date", note: "note" });
  if (!parts.length) return res.json(doc(cur));
  const r = await q(`update advances set ${parts.join(", ")}, updated_at = now() where id = $${params.length + 1} returning *`, [...params, req.params.id]);
  res.json(doc(r.rows[0]));
}));

members.delete("/advances/:id", wrap(async (req, res) => {
  await q("delete from advances where id = $1", [req.params.id]);
  res.json({ ok: true });
}));
