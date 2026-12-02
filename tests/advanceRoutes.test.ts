import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";

// Database layer faked; the real routes, validation and auth guard run.
const st = vi.hoisted(() => ({ created: [] as any[], parties: 2, doc: null as any, list: [] as any[] }));
vi.mock("../server/db", () => ({ connectDB: async () => undefined }));
vi.mock("../server/models/index", async (orig) => {
  const real: any = await orig();
  return {
    ...real,
    Setting: { findOne: () => ({ lean: async () => null }) },
    Group: { exists: async () => true },
    Member: { countDocuments: async () => st.parties, find: () => ({ lean: async () => [{ _id: "G", name: "Gourav" }, { _id: "M", name: "Manya" }] }) },
    Advance: { create: async (d: any) => { st.created.push(d); return { ...d, _id: "adv1" }; }, findById: async () => st.doc, find: () => ({ sort: () => ({ lean: async () => st.list }) }) },
  };
});

let server: any, base = "";
beforeAll(async () => { const { app } = await import("../server/app"); server = app.listen(0); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => server.close());
beforeEach(() => { st.created = []; st.parties = 2; st.list = []; st.doc = { groupId: "g1", memberId: "G", set(v: any) { Object.assign(this, v); }, async save() { return this; } }; });

const call = async (path: string, method: string, body?: unknown) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const ok = { memberId: "G", toMemberId: "M", amountPaise: 100000, note: "Cash" };

describe("advance validation", () => {
  it("records a valid advance with giver, receiver and group", async () => {
    const r = await call("/api/groups/g1/advances", "POST", ok);
    expect(r.status).toBe(201);
    expect(st.created[0]).toMatchObject({ groupId: "g1", memberId: "G", toMemberId: "M", amountPaise: 100000, note: "Cash" });
  });
  it("requires Given To", async () => {
    const r = await call("/api/groups/g1/advances", "POST", { ...ok, toMemberId: undefined });
    expect(r.status).toBe(400); expect(r.json.error).toBe("Choose who received the advance"); expect(st.created).toHaveLength(0);
  });
  it("requires Given By", async () => {
    const r = await call("/api/groups/g1/advances", "POST", { ...ok, memberId: "" });
    expect(r.status).toBe(400); expect(r.json.error).toBe("Choose who gave the advance");
  });
  it("rejects the same person as giver and receiver", async () => {
    const r = await call("/api/groups/g1/advances", "POST", { ...ok, toMemberId: "G" });
    expect(r.status).toBe(400); expect(r.json.error).toMatch(/different people/); expect(st.created).toHaveLength(0);
  });
  it("rejects zero and negative amounts", async () => {
    for (const amountPaise of [0, -5]) expect((await call("/api/groups/g1/advances", "POST", { ...ok, amountPaise })).status).toBe(400);
  });
  it("rejects people who are not in the group", async () => {
    st.parties = 1;
    const r = await call("/api/groups/g1/advances", "POST", ok);
    expect(r.status).toBe(400); expect(r.json.error).toMatch(/members of this group/);
  });
});

describe("editing and legacy records", () => {
  it("assigns a recipient to a legacy record", async () => {
    const r = await call("/api/advances/adv1", "PATCH", { toMemberId: "M" });
    expect(r.status).toBe(200); expect(st.doc.toMemberId).toBe("M");
  });
  it("edit cannot make giver and receiver the same", async () => {
    const r = await call("/api/advances/adv1", "PATCH", { toMemberId: "G" });
    expect(r.status).toBe(400);
  });
  it("a legacy record without a recipient can still have its amount edited", async () => {
    const r = await call("/api/advances/adv1", "PATCH", { amountPaise: 50000 });
    expect(r.status).toBe(200); expect(st.doc.amountPaise).toBe(50000); expect(st.doc.toMemberId).toBeUndefined();
  });
  it("edit rejects a non-positive amount", async () => {
    expect((await call("/api/advances/adv1", "PATCH", { amountPaise: 0 })).status).toBe(400);
  });
  it("history shows names and flags records with no recipient", async () => {
    st.list = [{ _id: "a1", memberId: "M", toMemberId: "G", amountPaise: 100000 }, { _id: "a2", memberId: "M", amountPaise: 5000 }];
    const r = await call("/api/groups/g1/advances", "GET");
    expect(r.json[0]).toMatchObject({ givenByName: "Manya", givenToName: "Gourav", legacy: false });
    expect(r.json[1]).toMatchObject({ givenByName: "Manya", givenToName: null, legacy: true });
  });
});
