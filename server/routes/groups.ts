import { Router } from "express";
import { q, tx } from "../db.js";
import { doc, docs, setClause } from "../rows.js";
import { groupBody } from "../validators.js";
import { wrap, HttpError, isUuid, validateId } from "./util.js";

export const groups = Router();
groups.param("id", validateId);

groups.get("/groups", wrap(async (_req, res) => {
  const [g, mc, ac] = await Promise.all([
    q("select * from groups where archived = false order by created_at desc"),
    q("select group_id, count(*) as n from members where is_active = true group by group_id"),
    q("select group_id, sum(amount_paise) as t from advances group by group_id"),
  ]);
  const m = new Map(mc.rows.map((r) => [r.group_id, Number(r.n)])), a = new Map(ac.rows.map((r) => [r.group_id, Number(r.t)]));
  res.json(g.rows.map((r) => ({ ...doc(r), memberCount: m.get(r.id) ?? 0, advanceTotalPaise: a.get(r.id) ?? 0 })));
}));

groups.post("/groups", wrap(async (req, res) => {
  const b = groupBody.parse(req.body);
  const r = await q("insert into groups (name, description, emoji) values ($1, $2, $3) returning *", [b.name, b.description ?? null, b.emoji ?? null]);
  res.status(201).json(doc(r.rows[0]));
}));

groups.get("/groups/:id", wrap(async (req, res) => {
  const g = await q("select * from groups where id = $1", [req.params.id]);
  if (!g.rows[0]) throw new HttpError(404, "Group not found");
  const [m, a] = await Promise.all([
    q("select * from members where group_id = $1 and is_active = true order by created_at asc", [req.params.id]),
    q("select member_id, to_member_id, amount_paise from advances where group_id = $1", [req.params.id]),
  ]);
  const given = new Map<string, number>(), received = new Map<string, number>();
  for (const r of a.rows) {
    given.set(r.member_id, (given.get(r.member_id) ?? 0) + r.amount_paise);
    if (r.to_member_id) received.set(r.to_member_id, (received.get(r.to_member_id) ?? 0) + r.amount_paise);
  }
  res.json({ group: doc(g.rows[0]), members: m.rows.map((r) => {
    const gv = given.get(r.id) ?? 0, rc = received.get(r.id) ?? 0;
    return { ...doc(r), advanceGivenPaise: gv, advanceReceivedPaise: rc, advanceTotalPaise: gv - rc }; // total = NET advance given
  }) });
}));

groups.patch("/groups/:id", wrap(async (req, res) => {
  const b = groupBody.partial().parse(req.body);
  if (b.meMemberId) {
    if (!isUuid(b.meMemberId) || !(await q("select 1 from members where id = $1 and group_id = $2", [b.meMemberId, req.params.id])).rows[0])
      throw new HttpError(400, "That member is not in this group.");
  }
  const { parts, params } = setClause(b, { name: "name", description: "description", emoji: "emoji", meMemberId: "me_member_id" });
  if (!parts.length) { const g = await q("select * from groups where id = $1", [req.params.id]); if (!g.rows[0]) throw new HttpError(404, "Group not found"); return res.json(doc(g.rows[0])); }
  const r = await q(`update groups set ${parts.join(", ")}, updated_at = now() where id = $${params.length + 1} returning *`, [...params, req.params.id]);
  if (!r.rows[0]) throw new HttpError(404, "Group not found");
  res.json(doc(r.rows[0]));
}));

// Delete children before parents, in ONE transaction. Real PostgreSQL rejects a single cascading delete here
// (members would go before the expenses that reference them), and the strict foreign keys are what protect the data.
groups.delete("/groups/:id", wrap(async (req, res) => {
  await tx(async (c) => {
    for (const t of ["settlements", "advances", "expenses", "members"]) await c.query(`delete from ${t} where group_id = $1`, [req.params.id]); // expense_shares go with their expense
    await c.query("delete from groups where id = $1", [req.params.id]);
  });
  res.json({ ok: true });
}));

// Only one group is ever the active (default) group.
groups.post("/groups/:id/default", wrap(async (req, res) => {
  if (!(await q("select 1 from groups where id = $1", [req.params.id])).rows[0]) throw new HttpError(404, "Group not found");
  await tx(async (c) => {
    await c.query("update groups set is_default = false where is_default = true");
    await c.query("update groups set is_default = true where id = $1", [req.params.id]);
  });
  res.json({ ok: true });
}));
