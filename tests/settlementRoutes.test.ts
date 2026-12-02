import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";

// Database layer faked; the real routes, validation, balance engine and auth guard run.
const st = vi.hoisted(() => ({ doc: null as any, created: [] as any[], parties: 2, settlements: [] as any[] }));
const members = [{ _id: "G", name: "Gourav", isActive: true }, { _id: "M", name: "Manya", isActive: true }];
const expenses = [{ _id: "e1", amountPaise: 610000, paidBy: "member", paidByMemberId: "M", shares: [{ memberId: "M", sharePaise: 509600 }, { memberId: "G", sharePaise: 100400 }] }];
vi.mock("../server/db", () => ({ connectDB: async () => undefined }));
vi.mock("../server/models/index", async (orig) => {
  const real: any = await orig();
  const chain = (rows: () => any[]) => () => ({ sort: () => ({ lean: async () => rows() }), lean: async () => rows() });
  return {
    ...real,
    Setting: { findOne: () => ({ lean: async () => null }) },
    Member: { countDocuments: async () => st.parties, find: chain(() => members) },
    Expense: { find: chain(() => expenses) },
    Advance: { find: chain(() => []) },
    Settlement: {
      find: chain(() => st.settlements),
      create: async (d: any) => { st.created.push(d); return { ...d, _id: "new1" }; },
      findById: () => { const p: any = Promise.resolve(st.doc); p.lean = async () => st.doc; return p; },
    },
  };
});

let server: any, base = "";
beforeAll(async () => { const { app } = await import("../server/app"); server = app.listen(0); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => server.close());
beforeEach(() => {
  st.created = []; st.parties = 2;
  st.doc = { _id: "s1", groupId: "g1", fromMemberId: "G", toMemberId: "M", amountPaise: 50000, set(v: any) { Object.assign(this, v); }, async save() { return this; } };
  st.settlements = [st.doc]; // Gourav already paid Manya ₹500
});
const call = async (path: string, method: string, body?: unknown) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};

describe("PATCH /settlements/:id updates the same record", () => {
  it("changes the amount in place: same id, no new record created", async () => {
    const r = await call("/api/settlements/s1", "PATCH", { amountPaise: 100000 });
    expect(r.status).toBe(200);
    expect(st.doc.amountPaise).toBe(100000);
    expect(r.json.settlement._id).toBe("s1");
    expect(st.created).toHaveLength(0);
  });
  it("changes payer, receiver, date and note on that record", async () => {
    const r = await call("/api/settlements/s1", "PATCH", { fromMemberId: "M", toMemberId: "G", date: "2026-11-28", note: "Corrected" });
    expect(r.status).toBe(200);
    expect(st.doc).toMatchObject({ fromMemberId: "M", toMemberId: "G", note: "Corrected" });
    expect(new Date(st.doc.date).toISOString().slice(0, 10)).toBe("2026-11-28");
  });
  it("can be edited several times", async () => {
    for (const amountPaise of [60000, 70000, 80000]) expect((await call("/api/settlements/s1", "PATCH", { amountPaise })).status).toBe(200);
    expect(st.doc.amountPaise).toBe(80000); expect(st.created).toHaveLength(0);
  });
  it("rejects payer = receiver, non-members, zero amounts and unknown ids", async () => {
    expect((await call("/api/settlements/s1", "PATCH", { toMemberId: "G" })).status).toBe(400);
    st.parties = 1;
    expect((await call("/api/settlements/s1", "PATCH", { amountPaise: 1000 })).status).toBe(400);
    st.parties = 2;
    expect((await call("/api/settlements/s1", "PATCH", { amountPaise: 0 })).status).toBe(400);
    st.doc = null;
    expect((await call("/api/settlements/nope", "PATCH", { amountPaise: 1000 })).status).toBe(404);
  });
  it("warns about overpaying, judging the edit WITHOUT the payment being edited", async () => {
    // Gourav owes Manya ₹1,004. The existing ₹500 payment must not count against its own edit.
    expect((await call("/api/settlements/s1", "PATCH", { amountPaise: 100400 })).json.warning).toBeUndefined();
    expect((await call("/api/settlements/s1", "PATCH", { amountPaise: 200000 })).json.warning).toMatch(/more than what is currently owed/);
  });
});

describe("GET /settlements/:id and creating", () => {
  it("returns the settlement with member names so any screen can prefill the form", async () => {
    const r = await call("/api/settlements/s1", "GET");
    expect(r.json).toMatchObject({ _id: "s1", fromMemberId: "G", toMemberId: "M", amountPaise: 50000, fromName: "Gourav", toName: "Manya" });
  });
  it("unknown settlement is a 404", async () => { st.doc = null; expect((await call("/api/settlements/zzz", "GET")).status).toBe(404); });
  it("creating still works and validates through the same shared checks", async () => {
    const ok = await call("/api/groups/g1/settlements", "POST", { fromMemberId: "G", toMemberId: "M", amountPaise: 10000 });
    expect(ok.status).toBe(201); expect(st.created).toHaveLength(1);
    expect((await call("/api/groups/g1/settlements", "POST", { fromMemberId: "G", toMemberId: "G", amountPaise: 10000 })).json.error).toBe("Payer and receiver must differ");
  });
});
