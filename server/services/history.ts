import { q } from "../db.js";
import { doc, docs } from "../rows.js";

export const dayRange = (from?: string, to?: string) => {
  const r: Record<string, Date> = {};
  if (from) r.$gte = new Date(`${from}T00:00:00+05:30`);
  if (to) r.$lte = new Date(`${to}T23:59:59.999+05:30`);
  return Object.keys(r).length ? r : undefined;
};

type F = { category?: string; groupId?: string; memberId?: string; type?: string; from?: string; to?: string; limit?: number };
/** WHERE clause for one table from the History filters (alias-aware so expenses can be joined to their shares). */
function where(f: F, alias: string, withCategory: boolean) {
  const cond: string[] = ["1 = 1"], p: unknown[] = [];
  const add = (sql: string, v: unknown) => { p.push(v); cond.push(sql.replace("?", `$${p.length}`)); };
  if (f.groupId) add(`${alias}.group_id = ?`, f.groupId);
  const r = dayRange(f.from, f.to);
  if (r?.$gte) add(`${alias}.date >= ?`, r.$gte);
  if (r?.$lte) add(`${alias}.date <= ?`, r.$lte);
  if (withCategory && f.category) add(`${alias}.category = ?`, f.category);
  return { sql: cond.join(" and "), p };
}

export async function buildHistory(f: F) {
  const want = (t: string) => (!f.type || f.type === t) && (!f.category || t === "expense"); // a category only applies to expenses
  const none = Promise.resolve({ rows: [] as any[] });
  const ew = where(f, "e", true), aw = where(f, "a", false), sw = where(f, "s", false);
  const [groupRows, memberRows, exRows, shareRows, adRows, stRows] = await Promise.all([
    q("select id, name from groups"),
    f.groupId ? q("select id, name from members where group_id = $1", [f.groupId]) : q("select id, name from members"),
    want("expense") ? q(`select e.* from expenses e where ${ew.sql}`, ew.p) : none,
    want("expense") ? q(`select es.expense_id, es.member_id, es.share_paise from expense_shares es join expenses e on e.id = es.expense_id where ${ew.sql}`, ew.p) : none,
    want("advance") ? q(`select a.* from advances a where ${aw.sql}`, aw.p) : none,
    want("settlement") ? q(`select s.* from settlements s where ${sw.sql}`, sw.p) : none,
  ]);
  const sharesBy = new Map<string, { memberId: string; sharePaise: number }[]>();
  for (const r of shareRows.rows) { const l = sharesBy.get(r.expense_id) ?? []; l.push({ memberId: r.member_id, sharePaise: r.share_paise }); sharesBy.set(r.expense_id, l); }
  const groups = docs(groupRows.rows), members = docs(memberRows.rows);
  const ex = exRows.rows.map((r) => ({ ...doc(r), shares: sharesBy.get(r.id) ?? [] })), ad = docs(adRows.rows), st = docs(stRows.rows);
  const gn = new Map(groups.map((g) => [String(g._id), g.name])), mn = new Map(members.map((m) => [String(m._id), m.name]));
  const n = (id: unknown) => mn.get(String(id)) ?? "Former member";
  const items = [
    ...ex.map((e) => ({ id: String(e._id), type: "expense", groupId: String(e.groupId), date: e.date, title: e.title, amountPaise: e.amountPaise,
      detail: e.paidBy === "pool" ? "Paid from advance pool" : `Paid by ${n(e.paidByMemberId)}`, memberIds: [e.paidByMemberId, ...e.shares.map((s: any) => s.memberId)].filter(Boolean).map(String) })),
    ...ad.map((a) => ({ id: String(a._id), type: "advance", groupId: String(a.groupId), date: a.date, title: a.toMemberId ? `${n(a.memberId)} → ${n(a.toMemberId)}` : `Advance from ${n(a.memberId)} (no recipient)`, amountPaise: a.amountPaise, detail: a.note ?? "", memberIds: [String(a.memberId), ...(a.toMemberId ? [String(a.toMemberId)] : [])] })),
    ...st.map((s) => ({ id: String(s._id), type: "settlement", groupId: String(s.groupId), date: s.date, title: `${n(s.fromMemberId)} paid ${n(s.toMemberId)}`, amountPaise: s.amountPaise, detail: s.note ?? "", memberIds: [String(s.fromMemberId), String(s.toMemberId)] })),
  ].filter((i) => !f.memberId || i.memberIds.includes(f.memberId))
   .map(({ memberIds, ...i }) => ({ ...i, groupName: gn.get(i.groupId) ?? "" }))
   .sort((a, b) => +new Date(b.date) - +new Date(a.date));
  return items.slice(0, f.limit ?? 300);
}
