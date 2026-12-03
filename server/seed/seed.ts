import "dotenv/config";
import { connectDB, getPool, q, tx } from "../db.js";
import { equalSplit } from "../services/split.js";

await connectDB();
if ((await q("select 1 from groups where name = $1", ["Goa Trip (sample)"])).rows[0]) { console.log("Sample data already exists."); process.exit(0); }
await tx(async (c) => {
  const g = (await c.query("insert into groups (name, emoji, description) values ('Goa Trip (sample)', '🏖️', 'Sample data') returning id")).rows[0].id;
  const m: Record<string, string> = {};
  for (const n of ["Gourav", "Rahul", "Aman"]) m[n] = (await c.query("insert into members (group_id, name) values ($1, $2) returning id", [g, n])).rows[0].id;
  await c.query("update groups set me_member_id = $1 where id = $2", [m.Gourav, g]);
  await c.query("insert into advances (group_id, member_id, to_member_id, amount_paise, note) values ($1,$2,$3,200000,'Advance to Gourav'), ($1,$4,$3,100000,'Advance to Gourav')", [g, m.Rahul, m.Gourav, m.Aman]);
  const all = Object.values(m);
  const add = async (title: string, amount: number, category: string, payer: string, daysAgo: number) => {
    const id = (await c.query("insert into expenses (group_id, title, amount_paise, category, date, paid_by, paid_by_member_id) values ($1,$2,$3,$4, now() - ($5 || ' days')::interval, 'member', $6) returning id", [g, title, amount, category, String(daysAgo), payer])).rows[0].id;
    for (const s of equalSplit(amount, all)) await c.query("insert into expense_shares (expense_id, member_id, share_paise) values ($1,$2,$3)", [id, s.memberId, s.sharePaise]);
  };
  await add("Hotel", 300000, "Stay", m.Gourav, 6); await add("Dinner at Baga", 90000, "Food", m.Rahul, 4); await add("Scooter fuel", 150000, "Fuel", m.Gourav, 2);
  await c.query("insert into settlements (group_id, from_member_id, to_member_id, amount_paise, note) values ($1,$2,$3,30000,'Sample payment')", [g, m.Aman, m.Gourav]);
});
console.log("Seeded Goa Trip (sample)."); await getPool().end();
