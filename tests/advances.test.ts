import { describe, expect, it } from "vitest";
import { computeBalances, suggestSettlements, type Ledger } from "../server/services/balance";
import { simplifyDebts } from "../server/services/simplify";
import { summarizeMembers, memberDetail } from "../server/services/memberSummary";

type Adv = Ledger["advances"][number];
const M = "M", G = "G";
const two = [{ id: M, name: "Manya" }, { id: G, name: "Gourav" }];
// Manya paid ₹6,100; her share is ₹5,096; Gourav's share is the rest (₹1,004).
const expenses: Ledger["expenses"] = [{ amountPaise: 610000, paidBy: "member", paidByMemberId: M, shares: [{ memberId: M, sharePaise: 509600 }, { memberId: G, sharePaise: 100400 }] }];
const ledger = (advances: Adv[], extra: Partial<Ledger> = {}): Ledger => ({ members: two, expenses, advances, settlements: [], ...extra });
// Spec convention (+ receives). The engine stores the opposite sign (+ pays); labels in the UI hide this.
const spec = (l: Ledger) => Object.fromEntries(computeBalances(l).rows.map((r) => [r.memberId, 0 - r.balancePaise])); // 0 − x avoids a stray -0
const sum = (l: Ledger) => computeBalances(l).rows.reduce((t, r) => t + r.balancePaise, 0);
const adv = (from: string, to: string, rupees: number): Adv => ({ memberId: from, toMemberId: to, amountPaise: rupees * 100 });

describe("direct advances: the spec example", () => {
  it("no advance: Manya gets ₹1,004", () => expect(spec(ledger([]))).toEqual({ M: 100400, G: -100400 }));
  it("Scenario 1: Manya gives Gourav ₹1,000 -> Manya receives ₹2,004, Gourav pays ₹2,004", () => {
    expect(spec(ledger([adv(M, G, 1000)]))).toEqual({ M: 200400, G: -200400 });
  });
  it("Scenario 2: Gourav gives Manya ₹1,000 -> the reverse direction", () => {
    expect(spec(ledger([adv(G, M, 1000)]))).toEqual({ M: 400, G: -400 }); // 1,004 − 1,000
  });
  it("the advance never touches expense shares or paid amounts", () => {
    const rows = computeBalances(ledger([adv(M, G, 1000)])).rows;
    expect(rows.find((r) => r.memberId === M)).toMatchObject({ sharePaise: 509600, paidPaise: 610000, advanceGivenPaise: 100000, advanceReceivedPaise: 0, advancePaise: 100000 });
    expect(rows.find((r) => r.memberId === G)).toMatchObject({ sharePaise: 100400, paidPaise: 0, advanceGivenPaise: 0, advanceReceivedPaise: 100000, advancePaise: -100000 });
  });
  it("all balances add up to zero and nothing is left in the pool", () => {
    const c = computeBalances(ledger([adv(M, G, 1000)]));
    expect(c.rows.reduce((t, r) => t + r.balancePaise, 0)).toBe(0);
    expect(c.poolRemainingPaise).toBe(0);
  });
  it("settlement now covers the whole ₹2,004 (this was the bug)", () => {
    const rows = computeBalances(ledger([adv(M, G, 1000)])).rows;
    expect(suggestSettlements(rows)).toEqual([{ fromMemberId: G, toMemberId: M, amountPaise: 200400 }]);
  });
});

describe("scenarios", () => {
  it("3. multiple advances between the same two members net out", () => {
    // Manya gave 1,000 twice and received 300 back as an advance
    expect(spec(ledger([adv(M, G, 1000), adv(M, G, 1000), adv(G, M, 300)]))).toEqual({ M: 100400 + 170000, G: -(100400 + 170000) });
  });
  it("4. advances between three people", () => {
    const l: Ledger = { members: [{ id: "A", name: "A" }, { id: "B", name: "B" }, { id: "C", name: "C" }], expenses: [], settlements: [], advances: [adv("A", "B", 5), adv("B", "C", 3), adv("C", "A", 1)] };
    expect(spec(l)).toEqual({ A: 400, B: -200, C: -200 });
    expect(sum(l)).toBe(0);
  });
  it("5/8. advances combined with shared expenses and uneven shares", () => {
    const l = ledger([adv(M, G, 1000)]);
    expect(computeBalances(l).totalExpensesPaise).toBe(610000);
    expect(sum(l)).toBe(0);
  });
  it("6. editing an advance changes balances by exactly the difference", () => {
    const before = spec(ledger([adv(M, G, 1000)])), after = spec(ledger([adv(M, G, 1500)]));
    expect(after[M] - before[M]).toBe(50000); expect(after[G] - before[G]).toBe(-50000);
  });
  it("6b. re-pointing an advance moves it to the other person", () => {
    const l3 = (to: string): Ledger => ({ members: [...two, { id: "S", name: "Sumit" }], expenses: [], settlements: [], advances: [adv(M, to, 1000)] });
    expect(spec(l3(G))).toEqual({ M: 100000, G: -100000, S: 0 });
    expect(spec(l3("S"))).toEqual({ M: 100000, G: 0, S: -100000 });
  });
  it("7. deleting an advance restores the original balances", () => {
    expect(spec(ledger([]))).toEqual({ M: 100400, G: -100400 });
  });
  it("9. fully settled: the settlement cancels the balance and nobody is left to pay", () => {
    const l = ledger([adv(M, G, 1000)], { settlements: [{ fromMemberId: G, toMemberId: M, amountPaise: 200400 }] });
    expect(computeBalances(l).rows.every((r) => r.balancePaise === 0)).toBe(true);
    expect(suggestSettlements(computeBalances(l).rows)).toEqual([]);
  });
  it("partial settlement leaves the remainder", () => {
    const l = ledger([adv(M, G, 1000)], { settlements: [{ fromMemberId: G, toMemberId: M, amountPaise: 100000 }] });
    expect(spec(l)).toEqual({ M: 100400, G: -100400 });
  });
  it("a legacy advance (no recipient) keeps its old meaning and is flagged by the pool", () => {
    const l = ledger([{ memberId: M, amountPaise: 100000 }]);
    const c = computeBalances(l);
    expect(c.poolRemainingPaise).toBe(100000);
    expect(c.rows.reduce((t, r) => t + r.balancePaise, 0)).toBe(-100000);
    expect(c.rows.find((r) => r.memberId === M)!.advanceGivenPaise).toBe(100000);
    // assigning the recipient removes the pool and balances the books
    expect(computeBalances(ledger([adv(M, G, 1000)])).poolRemainingPaise).toBe(0);
  });
});

describe("10. many members, random data: books always balance", () => {
  let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  it("sum of balances is 0, advance column is given − received, settlements zero everyone, simplify never worse", () => {
    for (let t = 0; t < 200; t++) {
      const ids = Array.from({ length: 2 + Math.floor(rnd() * 6) }, (_, i) => `m${i}`);
      const l: Ledger = { members: ids.map((id) => ({ id, name: id })), expenses: [], advances: [], settlements: [] };
      for (let i = 0; i < 1 + Math.floor(rnd() * 4); i++) {
        const part = ids.filter(() => rnd() > 0.4); if (!part.length) part.push(ids[0]);
        const amt = (1 + Math.floor(rnd() * 500)) * 100; const base = Math.floor(amt / part.length); let rem = amt - base * part.length;
        l.expenses.push({ amountPaise: amt, paidBy: "member", paidByMemberId: pick(ids), shares: part.map((memberId) => ({ memberId, sharePaise: base + (rem-- > 0 ? 1 : 0) })) });
      }
      for (let i = 0; i < Math.floor(rnd() * 5); i++) { const a = pick(ids); const b = pick(ids.filter((x) => x !== a)); l.advances.push(adv(a, b, 1 + Math.floor(rnd() * 300))); }
      const c = computeBalances(l);
      expect(c.rows.reduce((s, r) => s + r.balancePaise, 0)).toBe(0);
      expect(c.poolRemainingPaise).toBe(0);
      for (const r of c.rows) expect(r.advancePaise).toBe(r.advanceGivenPaise - r.advanceReceivedPaise);
      const plan = simplifyDebts(c.rows, 0).payments;
      expect(plan.length).toBeLessThanOrEqual(suggestSettlements(c.rows).length);
      const settled = computeBalances({ ...l, settlements: plan.map((p) => ({ fromMemberId: p.fromMemberId, toMemberId: p.toMemberId, amountPaise: p.amountPaise })) });
      expect(settled.rows.every((r) => r.balancePaise === 0)).toBe(true);
    }
  });
});

describe("Member Expenses stays consistent with the balance engine", () => {
  const raw = {
    members: [{ _id: M, name: "Manya" }, { _id: G, name: "Gourav" }],
    expenses: [{ _id: "e1", title: "Trip", amountPaise: 610000, category: "Travel", date: new Date("2026-11-20T06:30:00Z"), paidBy: "member", paidByMemberId: M, shares: expenses[0].shares }],
    advances: [{ _id: "a1", memberId: M, toMemberId: G, amountPaise: 100000, date: new Date("2026-11-21T06:30:00Z"), note: "Cash" }],
    settlements: [],
  };
  const s = summarizeMembers(raw);
  it("shows given, received and net advance, and the same net balance as the engine", () => {
    expect(s.members.find((m) => m.memberId === M)).toMatchObject({ paidPaise: 610000, sharePaise: 509600, advanceGivenPaise: 100000, advanceReceivedPaise: 0, advancePaise: 100000, netPaise: -200400 });
    expect(s.members.find((m) => m.memberId === G)).toMatchObject({ advanceGivenPaise: 0, advanceReceivedPaise: 100000, advancePaise: -100000, netPaise: 200400 });
    expect(s.members.reduce((t, m) => t + m.netPaise, 0)).toBe(0);
  });
  it("the advance history labels direction for both people", () => {
    expect(memberDetail(raw, M)!.advances[0]).toMatchObject({ direction: "given", otherName: "Gourav", legacy: false });
    expect(memberDetail(raw, G)!.advances[0]).toMatchObject({ direction: "received", otherName: "Manya" });
  });
});
