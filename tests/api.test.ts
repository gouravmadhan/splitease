import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import { closeDb, freshDb } from "./helpers/testDb";
import { q } from "../server/db";
import { invalidateAuthCache } from "../server/services/auth";

// Real SQL end to end: the actual Express app + the actual queries, on a clean database for every test.
let server: any, base = "";
beforeAll(async () => { await freshDb(); const { app } = await import("../server/app"); server = app.listen(0); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(async () => { server.close(); await closeDb(); });
beforeEach(async () => { await freshDb(); delete process.env.APP_PASSCODE; invalidateAuthCache(); });

async function call(method: string, path: string, body?: unknown, cookie?: string) {
  const r = await fetch(base + "/api" + path, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: r.headers.get("set-cookie")?.split(";")[0] };
}
const post = (p: string, b?: unknown) => call("POST", p, b ?? {}), get = (p: string) => call("GET", p);

async function trip() {
  const g = (await post("/groups", { name: "Goa", emoji: "🏖️" })).json._id as string;
  const M = (await post(`/groups/${g}/members`, { name: "Manya" })).json._id as string;
  const G = (await post(`/groups/${g}/members`, { name: "Gourav" })).json._id as string;
  return { g, M, G };
}
// Manya paid ₹6,100; her share is ₹5,096 and Gourav's ₹1,004
const bigExpense = (M: string, G: string) => ({ title: "Trip", amountPaise: 610000, category: "Travel", date: "2026-11-20", paidBy: "member", paidByMemberId: M, splitType: "custom", shares: [{ memberId: M, sharePaise: 509600 }, { memberId: G, sharePaise: 100400 }] });
const count = async (table: string) => Number((await q(`select count(*) as n from ${table}`)).rows[0].n);

describe("groups", () => {
  it("creates, lists with counts, reads, edits and rejects malformed ids", async () => {
    const { g } = await trip();
    const list = (await get("/groups")).json;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ _id: g, name: "Goa", memberCount: 2, advanceTotalPaise: 0 });
    expect((await get(`/groups/${g}`)).json.members).toHaveLength(2);
    expect((await call("PATCH", `/groups/${g}`, { name: "Goa 2026" })).json.name).toBe("Goa 2026");
    expect((await get("/groups/not-a-uuid")).status).toBe(404);
    expect((await get("/groups/00000000-0000-4000-8000-000000000000")).status).toBe(404);
    expect((await post("/groups", { name: "" })).status).toBe(400);
  });
  it("only one group is ever active", async () => {
    const a = (await post("/groups", { name: "A" })).json._id, b = (await post("/groups", { name: "B" })).json._id;
    await post(`/groups/${a}/default`); await post(`/groups/${b}/default`);
    const l = (await get("/groups")).json;
    expect(l.filter((x: any) => x.isDefault).map((x: any) => x._id)).toEqual([b]);
  });
  it("deleting a group removes everything inside it", async () => {
    const { g, M, G } = await trip();
    await post(`/groups/${g}/expenses`, bigExpense(M, G));
    await post(`/groups/${g}/advances`, { memberId: M, toMemberId: G, amountPaise: 100000 });
    await post(`/groups/${g}/settlements`, { fromMemberId: G, toMemberId: M, amountPaise: 50000 });
    expect((await call("DELETE", `/groups/${g}`)).status).toBe(200);
    for (const t of ["groups", "members", "expenses", "expense_shares", "advances", "settlements"]) expect(await count(t)).toBe(0);
  });
  it("sets and clears 'you are', only to a member of that group", async () => {
    const { g, M } = await trip(); const other = (await post("/groups", { name: "Other" })).json._id;
    expect((await call("PATCH", `/groups/${g}`, { meMemberId: M })).json.meMemberId).toBe(M);
    expect((await call("PATCH", `/groups/${other}`, { meMemberId: M })).status).toBe(400);
    expect((await call("PATCH", `/groups/${g}`, { meMemberId: null })).json.meMemberId).toBeNull();
  });
});

describe("members", () => {
  it("an initial advance needs a recipient, and a rejected one leaves no member behind", async () => {
    const { g, M } = await trip();
    const bad = await post(`/groups/${g}/members`, { name: "Aman", advancePaise: 100000 });
    expect(bad.status).toBe(400); expect(bad.json.error).toBe("Choose who received the advance.");
    expect(await count("members")).toBe(2);
    const ok = await post(`/groups/${g}/members`, { name: "Aman", advancePaise: 100000, advanceToMemberId: M });
    expect(ok.status).toBe(201); expect(await count("advances")).toBe(1);
  });
  it("members with history are archived, unused ones are deleted", async () => {
    const { g, M, G } = await trip();
    await post(`/groups/${g}/expenses`, bigExpense(M, G));
    const spare = (await post(`/groups/${g}/members`, { name: "Spare" })).json._id;
    expect((await call("DELETE", `/members/${M}`)).json).toEqual({ archived: true });
    expect((await call("DELETE", `/members/${spare}`)).json).toEqual({ archived: false });
    expect(await count("members")).toBe(2);
    expect((await get(`/groups/${g}`)).json.members.map((m: any) => m.name)).toEqual(["Gourav"]); // archived Manya is hidden, her history stays
    expect((await get(`/groups/${g}/balances`)).json.rows.find((r: any) => r.name === "Manya")).toBeTruthy(); // ...and still has a balance
  });
});

describe("expenses", () => {
  it("splits ₹1,000.01 three ways exactly and stores one share per participant", async () => {
    const { g, M, G } = await trip(); const S = (await post(`/groups/${g}/members`, { name: "Sumit" })).json._id;
    const r = await post(`/groups/${g}/expenses`, { title: "Dinner", amountPaise: 100001, category: "Food", date: "2026-11-21", paidBy: "member", paidByMemberId: M, participantIds: [M, G, S] });
    expect(r.status).toBe(201);
    const shares = (await get(`/expenses/${r.json._id}`)).json.shares;
    expect(shares).toHaveLength(3);
    expect(shares.reduce((t: number, s: any) => t + s.sharePaise, 0)).toBe(100001);
    expect(shares.map((s: any) => s.sharePaise).sort()).toEqual([33333, 33334, 33334]);
  });
  it("edits in place: same id, shares replaced, nothing duplicated", async () => {
    const { g, M, G } = await trip();
    const id = (await post(`/groups/${g}/expenses`, { title: "Lunch", amountPaise: 90000, category: "Food", date: "2026-11-21", paidBy: "member", paidByMemberId: M, participantIds: [M, G] })).json._id;
    const r = await call("PATCH", `/expenses/${id}`, { title: "Lunch + tip", amountPaise: 100000, category: "Food", date: "2026-11-22", paidBy: "member", paidByMemberId: G, participantIds: [G] });
    expect(r.json).toMatchObject({ _id: id, title: "Lunch + tip", amountPaise: 100000, paidByMemberId: G });
    expect(r.json.shares).toEqual([{ memberId: G, sharePaise: 100000 }]);
    expect(await count("expenses")).toBe(1); expect(await count("expense_shares")).toBe(1);
  });
  it("deleting an expense removes its shares", async () => {
    const { g, M, G } = await trip();
    const id = (await post(`/groups/${g}/expenses`, bigExpense(M, G))).json._id;
    await call("DELETE", `/expenses/${id}`);
    expect(await count("expenses")).toBe(0); expect(await count("expense_shares")).toBe(0);
  });
  it("validates payer, participants, custom share totals and amounts", async () => {
    const { g, M, G } = await trip();
    const base = { title: "x", amountPaise: 1000, category: "Other", date: "2026-11-21", paidBy: "member", paidByMemberId: M, participantIds: [M, G] };
    expect((await post(`/groups/${g}/expenses`, { ...base, paidByMemberId: undefined })).json.error).toBe("Choose who paid");
    expect((await post(`/groups/${g}/expenses`, { ...base, participantIds: [] })).json.error).toBe("At least one participant is required");
    expect((await post(`/groups/${g}/expenses`, { ...base, participantIds: ["00000000-0000-4000-8000-000000000000"] })).json.error).toBe("Participants must be members of this group");
    expect((await post(`/groups/${g}/expenses`, { ...base, splitType: "custom", shares: [{ memberId: M, sharePaise: 300 }] })).json.error).toBe("Shares must add up to the expense amount");
    expect((await post(`/groups/${g}/expenses`, { ...base, amountPaise: 0 })).status).toBe(400);
    expect(await count("expenses")).toBe(0);
  });
  it("a double-submitted expense (same idempotency key) is stored once", async () => {
    const { g, M, G } = await trip();
    const body = { ...bigExpense(M, G), idempotencyKey: "abc-123" };
    expect((await post(`/groups/${g}/expenses`, body)).status).toBe(201);
    const again = await post(`/groups/${g}/expenses`, body);
    expect(again.status).toBe(409); expect(await count("expenses")).toBe(1); expect(await count("expense_shares")).toBe(2); // the failed attempt rolled back fully
  });
});

describe("advances (direct transfers)", () => {
  it("validates giver, receiver, amount and group membership", async () => {
    const { g, M, G } = await trip(); const other = (await post("/groups", { name: "Other" })).json._id; const X = (await post(`/groups/${other}/members`, { name: "X" })).json._id;
    const ok = { memberId: M, toMemberId: G, amountPaise: 100000 };
    expect((await post(`/groups/${g}/advances`, ok)).status).toBe(201);
    expect((await post(`/groups/${g}/advances`, { ...ok, toMemberId: undefined })).json.error).toBe("Choose who received the advance");
    expect((await post(`/groups/${g}/advances`, { ...ok, toMemberId: M })).json.error).toMatch(/different people/);
    expect((await post(`/groups/${g}/advances`, { ...ok, amountPaise: 0 })).status).toBe(400);
    expect((await post(`/groups/${g}/advances`, { ...ok, toMemberId: X })).json.error).toMatch(/members of this group/);
    expect((await post(`/groups/${g}/advances`, { ...ok, toMemberId: "nope" })).status).toBe(400);
    expect(await count("advances")).toBe(1);
  });
  it("a legacy advance (no recipient) is flagged, keeps its old meaning, and can be assigned in place", async () => {
    const { g, M, G } = await trip();
    const id = (await q("insert into advances (group_id, member_id, amount_paise) values ($1, $2, 100000) returning id", [g, M])).rows[0].id;
    const list = (await get(`/groups/${g}/advances`)).json;
    expect(list[0]).toMatchObject({ legacy: true, givenByName: "Manya", givenToName: null });
    const b = (await get(`/groups/${g}/balances`)).json;
    expect(b.legacyAdvances).toEqual({ count: 1, totalPaise: 100000 }); expect(b.poolRemainingPaise).toBe(100000);
    expect((await call("PATCH", `/advances/${id}`, { amountPaise: 80000 })).status).toBe(200);   // amount edit without a recipient is allowed
    expect((await call("PATCH", `/advances/${id}`, { toMemberId: M })).status).toBe(400);        // but never giver = receiver
    expect((await call("PATCH", `/advances/${id}`, { toMemberId: G })).json).toMatchObject({ _id: id, toMemberId: G });
    const after = (await get(`/groups/${g}/balances`)).json;
    expect(after.legacyAdvances.count).toBe(0); expect(after.poolRemainingPaise).toBe(0);
    expect(await count("advances")).toBe(1);
  });
  it("history shows 'Manya → Gourav' for both people", async () => {
    const { g, M, G } = await trip();
    await post(`/groups/${g}/advances`, { memberId: M, toMemberId: G, amountPaise: 100000 });
    expect((await get(`/groups/${g}/advances?memberId=${G}`)).json[0]).toMatchObject({ givenByName: "Manya", givenToName: "Gourav", legacy: false });
    expect((await get(`/history?groupId=${g}&memberId=${G}`)).json[0].title).toBe("Manya → Gourav");
  });
});

describe("the spec example, through the API: balances, settlements and edits", () => {
  it("Manya is owed ₹2,004 and the plan is one payment of ₹2,004", async () => {
    const { g, M, G } = await trip();
    await post(`/groups/${g}/expenses`, bigExpense(M, G));
    await post(`/groups/${g}/advances`, { memberId: M, toMemberId: G, amountPaise: 100000 });
    const b = (await get(`/groups/${g}/balances`)).json;
    const bal = (n: string) => b.rows.find((r: any) => r.name === n).balancePaise;
    expect(bal("Manya")).toBe(-200400); expect(bal("Gourav")).toBe(200400);
    expect(b.rows.reduce((t: number, r: any) => t + r.balancePaise, 0)).toBe(0);
    expect(b.poolRemainingPaise).toBe(0);
    expect(b.simplified).toEqual([expect.objectContaining({ fromName: "Gourav", toName: "Manya", amountPaise: 200400 })]);
    const ms = (await get(`/groups/${g}/member-summary`)).json.members.find((m: any) => m.name === "Manya");
    expect(ms).toMatchObject({ paidPaise: 610000, sharePaise: 509600, advanceGivenPaise: 100000, advancePaise: 100000, netPaise: -200400 });
  });
  it("create, edit in place (₹1,000 -> ₹1,500), edit again, delete: always one row, balances follow", async () => {
    const { g, M, G } = await trip();
    await post(`/groups/${g}/expenses`, bigExpense(M, G));
    await post(`/groups/${g}/advances`, { memberId: M, toMemberId: G, amountPaise: 100000 });
    const net = async () => (await get(`/groups/${g}/balances`)).json.rows.find((r: any) => r.name === "Gourav").balancePaise;
    const s = (await post(`/groups/${g}/settlements`, { fromMemberId: G, toMemberId: M, amountPaise: 100000, note: "UPI" })).json;
    expect(await net()).toBe(100400);
    expect((await call("PATCH", `/settlements/${s.settlement._id}`, { amountPaise: 150000 })).json.settlement._id).toBe(s.settlement._id);
    expect(await net()).toBe(50400);                           // the extra ₹500 shows up
    await call("PATCH", `/settlements/${s.settlement._id}`, { amountPaise: 120000, note: "fixed" });
    expect(await net()).toBe(80400); expect(await count("settlements")).toBe(1);
    expect((await get(`/settlements/${s.settlement._id}`)).json).toMatchObject({ fromName: "Gourav", toName: "Manya", amountPaise: 120000, note: "fixed" });
    await call("DELETE", `/settlements/${s.settlement._id}`);
    expect(await net()).toBe(200400); expect(await count("settlements")).toBe(0);
  });
  it("editing payer/receiver/date, overpay warning measured without the edited payment, and validation", async () => {
    const { g, M, G } = await trip();
    await post(`/groups/${g}/expenses`, bigExpense(M, G));             // Gourav owes Manya ₹1,004
    const id = (await post(`/groups/${g}/settlements`, { fromMemberId: G, toMemberId: M, amountPaise: 50000 })).json.settlement._id;
    expect((await call("PATCH", `/settlements/${id}`, { amountPaise: 100400 })).json.warning).toBeUndefined();
    expect((await call("PATCH", `/settlements/${id}`, { amountPaise: 200000 })).json.warning).toMatch(/more than what is currently owed/);
    const moved = (await call("PATCH", `/settlements/${id}`, { fromMemberId: M, toMemberId: G, date: "2026-11-28" })).json.settlement;
    expect(moved).toMatchObject({ fromMemberId: M, toMemberId: G }); expect(moved.date.slice(0, 10)).toBe("2026-11-28");
    expect((await call("PATCH", `/settlements/${id}`, { toMemberId: M })).json.error).toBe("Payer and receiver must differ");
    expect((await call("PATCH", `/settlements/${id}`, { amountPaise: 0 })).status).toBe(400);
    expect((await call("PATCH", "/settlements/00000000-0000-4000-8000-000000000000", { amountPaise: 5 })).status).toBe(404);
  });
});

describe("history, dashboard, analytics", () => {
  it("all three transaction types appear, with filters, and ids that open the right editor", async () => {
    const { g, M, G } = await trip();
    await post(`/groups/${g}/expenses`, bigExpense(M, G));
    await post(`/groups/${g}/advances`, { memberId: M, toMemberId: G, amountPaise: 100000 });
    await post(`/groups/${g}/settlements`, { fromMemberId: G, toMemberId: M, amountPaise: 50000 });
    const all = (await get(`/history?groupId=${g}`)).json;
    expect(all.map((r: any) => r.type).sort()).toEqual(["advance", "expense", "settlement"]);
    expect(all.every((r: any) => r.groupId === g && r.groupName === "Goa" && r.id)).toBe(true);
    expect((await get(`/history?groupId=${g}&type=settlement`)).json).toHaveLength(1);
    expect((await get(`/history?groupId=${g}&category=Travel`)).json.map((r: any) => r.type)).toEqual(["expense"]); // a category only applies to expenses
    expect((await get(`/history?groupId=${g}&from=2026-11-21`)).json.map((r: any) => r.type)).not.toContain("expense"); // expense dated 20 Nov
  });
  it("dashboard totals respect the group filter and 'You are'", async () => {
    const { g, M, G } = await trip(); const other = (await post("/groups", { name: "Other" })).json._id;
    await call("PATCH", `/groups/${g}`, { meMemberId: G });
    await post(`/groups/${g}/expenses`, bigExpense(M, G));
    const mine = (await get(`/dashboard?groupId=${g}`)).json, none = (await get(`/dashboard?groupId=${other}`)).json, all = (await get("/dashboard")).json;
    expect(mine).toMatchObject({ groupCount: 1, memberCount: 2, totalExpensesPaise: 610000, hasMe: true, owePaise: 100400, owedPaise: 0 });
    expect(none).toMatchObject({ totalExpensesPaise: 0, hasMe: false });
    expect(all).toMatchObject({ groupCount: 2, totalExpensesPaise: 610000 });
    expect(mine.suggestions).toEqual([expect.objectContaining({ fromName: "Gourav", toName: "Manya", amountPaise: 100400 })]);
  });
  it("analytics group by member, category and day, with filters", async () => {
    const { g, M, G } = await trip();
    await post(`/groups/${g}/expenses`, bigExpense(M, G));
    await post(`/groups/${g}/expenses`, { title: "Petrol", amountPaise: 20000, category: "Fuel", date: "2026-11-22", paidBy: "member", paidByMemberId: G, participantIds: [M, G] });
    const a = (await get(`/analytics?groupId=${g}`)).json;
    expect(a.totalPaise).toBe(630000);
    expect(a.byCategory).toEqual([{ name: "Travel", valuePaise: 610000 }, { name: "Fuel", valuePaise: 20000 }]);
    expect(a.paidByMember).toEqual([{ name: "Manya", valuePaise: 610000 }, { name: "Gourav", valuePaise: 20000 }]);
    expect(a.overTime.map((d: any) => d.name)).toEqual(["2026-11-20", "2026-11-22"]);
    expect((await get(`/analytics?groupId=${g}&category=Fuel`)).json.totalPaise).toBe(20000);
    expect((await get(`/analytics?groupId=${g}&from=2026-11-21`)).json.totalPaise).toBe(20000);
  });
});

describe("the database itself refuses bad data (constraints)", () => {
  it("rejects non-positive amounts, same giver/receiver and a member-paid expense without a payer", async () => {
    const { g, M } = await trip();
    const bad = async (sql: string, p: unknown[]) => { await expect(q(sql, p)).rejects.toThrow(); };
    await bad("insert into advances (group_id, member_id, amount_paise) values ($1,$2,0)", [g, M]);
    await bad("insert into advances (group_id, member_id, to_member_id, amount_paise) values ($1,$2,$2,100)", [g, M]);
    await bad("insert into settlements (group_id, from_member_id, to_member_id, amount_paise) values ($1,$2,$2,100)", [g, M]);
    await bad("insert into expenses (group_id, title, amount_paise, date, paid_by) values ($1,'x',100,now(),'member')", [g]);
    await bad("insert into expenses (group_id, title, amount_paise, date, paid_by) values ($1,'x',100,now(),'someone')", [g]);
  });
});

describe("passcode protection stored in Postgres", () => {
  it("off by default: nothing is ever blocked", async () => {
    expect((await get("/auth/status")).json).toEqual({ required: false, authenticated: true, managedBy: null });
    expect((await get("/groups")).status).toBe(200);
  });
  it("lifecycle: add -> protected -> login -> change -> remove, with only a hash stored", async () => {
    const PASS = "s3cret-passcode";
    const set = await call("PUT", "/auth/passcode", { passcode: PASS });
    expect(set.status).toBe(200); expect(set.cookie).toContain("se_session=");
    const row = (await q("select * from settings where key = 'auth'")).rows[0];
    expect(JSON.stringify(row)).not.toContain(PASS); expect(row.passcode_hash).toMatch(/^[0-9a-f]+:[0-9a-f]+$/);
    expect((await get("/groups")).status).toBe(401);
    expect((await call("GET", "/groups", undefined, set.cookie)).status).toBe(200);
    expect((await post("/auth/login", { passcode: "nope" })).json.code).toBe("BAD_PASSCODE");
    const login = await post("/auth/login", { passcode: PASS }); expect(login.status).toBe(200);
    expect((await call("PUT", "/auth/passcode", { passcode: "brand-new-1", current: "wrong" }, login.cookie)).status).toBe(403);
    expect((await call("PUT", "/auth/passcode", { passcode: "brand-new-1", current: PASS }, login.cookie)).status).toBe(200);
    expect((await call("GET", "/groups", undefined, login.cookie)).status).toBe(401);          // old sessions are signed out
    const again = await post("/auth/login", { passcode: "brand-new-1" });
    expect((await call("DELETE", "/auth/passcode", { current: "brand-new-1" }, again.cookie)).status).toBe(200);
    expect(Number((await q("select count(*) as n from settings")).rows[0].n)).toBe(0);
    expect((await get("/groups")).status).toBe(200);
  });
  it("APP_PASSCODE from the environment wins and cannot be changed from the app", async () => {
    process.env.APP_PASSCODE = "env-pass"; invalidateAuthCache();
    expect((await get("/groups")).status).toBe(401);
    const ok = await post("/auth/login", { passcode: "env-pass" });
    expect((await call("GET", "/groups", undefined, ok.cookie)).status).toBe(200);
    expect((await call("PUT", "/auth/passcode", { passcode: "other-pass" }, ok.cookie)).status).toBe(409);
  });
});
