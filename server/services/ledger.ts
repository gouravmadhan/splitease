import { q } from "../db.js";
import { doc, docs } from "../rows.js";
import { buildLedger } from "./ledgerBuild.js";

/** Same return shape as the Mongo version, so every pure service (balances, simplify, member summary) works unchanged. */
export async function loadLedger(groupId: string) {
  const [m, e, sh, a, s] = await Promise.all([
    q("select * from members where group_id = $1", [groupId]),
    q("select * from expenses where group_id = $1 order by date desc, created_at desc", [groupId]),
    q("select es.expense_id, es.member_id, es.share_paise from expense_shares es join expenses e on e.id = es.expense_id where e.group_id = $1", [groupId]),
    q("select * from advances where group_id = $1", [groupId]),
    q("select * from settlements where group_id = $1 order by date desc, created_at desc", [groupId]),
  ]);
  const shares = new Map<string, { memberId: string; sharePaise: number }[]>();
  for (const r of sh.rows) { const l = shares.get(r.expense_id) ?? []; l.push({ memberId: r.member_id, sharePaise: r.share_paise }); shares.set(r.expense_id, l); }
  const members = docs(m.rows), expenses = e.rows.map((r) => ({ ...doc(r), shares: shares.get(r.id) ?? [] })), advances = docs(a.rows), settlements = docs(s.rows);
  return { ledger: buildLedger(members, expenses, advances, settlements), members, expenses, advances, settlements };
}
