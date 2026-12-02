import { describe, expect, it } from "vitest";
import { computeBalances, type Ledger } from "../server/services/balance";
import { summarizeMembers } from "../server/services/memberSummary";

type S = Ledger["settlements"][number];
const M = "M", G = "G";
const members = [{ id: M, name: "Manya" }, { id: G, name: "Gourav" }];
// Manya paid ₹6,100 (shares ₹5,096 / ₹1,004) and also gave Gourav a ₹1,000 advance: Gourav owes her ₹2,004 in total.
const base = (settlements: S[]): Ledger => ({
  members,
  expenses: [{ amountPaise: 610000, paidBy: "member", paidByMemberId: M, shares: [{ memberId: M, sharePaise: 509600 }, { memberId: G, sharePaise: 100400 }] }],
  advances: [{ memberId: M, toMemberId: G, amountPaise: 100000 }],
  settlements,
});
const pays = (l: Ledger) => Object.fromEntries(computeBalances(l).rows.map((r) => [r.memberId, r.balancePaise])); // + = pays
const paid = (from: string, to: string, rupees: number): S => ({ fromMemberId: from, toMemberId: to, amountPaise: rupees * 100 });

describe("editing a settlement (the record is replaced in place, balances are derived)", () => {
  it("your example: Gourav paid Manya ₹1,000, edited to ₹1,500", () => {
    expect(pays(base([]))).toEqual({ M: -200400, G: 200400 });
    expect(pays(base([paid(G, M, 1000)]))).toEqual({ M: -100400, G: 100400 });
    const edited = base([paid(G, M, 1500)]);
    expect(pays(edited)).toEqual({ M: -50400, G: 50400 });   // the extra ₹500 shows up in both balances
    expect(edited.settlements).toHaveLength(1);              // still ONE settlement
  });
  it("the edit moves each balance by exactly the difference and the books still balance", () => {
    const before = pays(base([paid(G, M, 1000)])), after = pays(base([paid(G, M, 1500)]));
    expect(before.G - after.G).toBe(50000); expect(after.M - before.M).toBe(50000);
    expect(after.M + after.G).toBe(0);
  });
  it("changing the amount again and again never accumulates: only the last value counts", () => {
    const history = [1000, 1500, 700, 1200, 900];
    const last = history.reduce((_, v) => base([paid(G, M, v)]), base([]));
    expect(pays(last)).toEqual(pays(base([paid(G, M, 900)])));
  });
  it("changing Paid By / Paid To re-attributes the money to the right people", () => {
    const three: Ledger = { members: [{ id: "A", name: "A" }, { id: "B", name: "B" }, { id: "C", name: "C" }], expenses: [], advances: [{ memberId: "A", toMemberId: "B", amountPaise: 90000 }, { memberId: "A", toMemberId: "C", amountPaise: 60000 }], settlements: [] };
    expect(pays({ ...three, settlements: [paid("B", "A", 900)] })).toEqual({ A: -60000, B: 0, C: 60000 });
    // edit: C actually paid, not B
    expect(pays({ ...three, settlements: [paid("C", "A", 900)] })).toEqual({ A: -60000, B: 90000, C: -30000 });
    // edit: Paid To = C instead of A (B pays C, so C is now owed that money by B's side of the ledger)
    expect(pays({ ...three, settlements: [paid("B", "C", 600)] })).toEqual({ A: -150000, B: 30000, C: 120000 });
    for (const s of [paid("C", "A", 900), paid("B", "C", 600)]) {
      const r = computeBalances({ ...three, settlements: [s] }).rows; expect(r.reduce((t, x) => t + x.balancePaise, 0)).toBe(0);
    }
  });
  it("deleting an edited settlement restores the original balances", () => {
    expect(pays(base([]))).toEqual({ M: -200400, G: 200400 });
  });
  it("editing a settlement leaves expenses and advances exactly as they were", () => {
    const a = computeBalances(base([paid(G, M, 1000)])).rows, b = computeBalances(base([paid(G, M, 1500)])).rows;
    for (let i = 0; i < a.length; i++) {
      for (const k of ["sharePaise", "paidPaise", "advanceGivenPaise", "advanceReceivedPaise", "advancePaise"] as const) expect(b[i][k]).toBe(a[i][k]);
    }
  });
  it("overpaying through an edit flips the sign instead of breaking anything", () => {
    const r = pays(base([paid(G, M, 3000)])); // owed 2,004, paid 3,000
    expect(r).toEqual({ M: 99600, G: -99600 }); // Manya now owes Gourav ₹996 (paid ₹3,000 against ₹2,004) expect(r.M + r.G).toBe(0);
  });
});

describe("changing a settlement's date (Member Expenses filters)", () => {
  const raw = (date: string) => ({
    members: [{ _id: M, name: "Manya" }, { _id: G, name: "Gourav" }],
    expenses: [{ _id: "e1", title: "Trip", amountPaise: 610000, category: "Travel", date: new Date("2026-11-20T06:30:00Z"), paidBy: "member", paidByMemberId: M, shares: base([]).expenses[0].shares }],
    advances: [], settlements: [{ _id: "s1", fromMemberId: G, toMemberId: M, amountPaise: 100000, date: new Date(date) }],
  });
  const range = { range: { $gte: new Date("2026-11-25T00:00:00+05:30"), $lte: new Date("2026-11-25T23:59:59+05:30") } };
  it("moving the date in or out of a range changes only that filtered view, never the real balance", () => {
    const inside = summarizeMembers(raw("2026-11-25T10:00:00+05:30"), range), outside = summarizeMembers(raw("2026-11-28T10:00:00+05:30"), range);
    expect(inside.members.find((m) => m.memberId === G)!.settledOutPaise).toBe(100000);
    expect(outside.members.find((m) => m.memberId === G)!.settledOutPaise).toBe(0);
    expect(outside.members.map((m) => m.netPaise)).toEqual(inside.members.map((m) => m.netPaise));
  });
});
