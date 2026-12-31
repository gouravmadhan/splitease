import { describe, expect, it } from "vitest";
import { addExpenseUrl, closeTarget, dashboardDetailUrl, groupExpensesUrl, groupTabUrl, returnTarget, tabFromParam, tabToParam } from "../src/lib/nav";

const sp = (q: string) => new URLSearchParams(q);

describe("Add Expense: where the close (X) button goes", () => {
  it("opened from a group -> back to THAT group's source tab", () => {
    expect(closeTarget(sp("g=65f0c1&from=group"))).toBe("/groups/65f0c1?tab=expenses");
    expect(closeTarget(sp("g=65f0c1&from=group&tab=members"))).toBe("/groups/65f0c1?tab=members");
    expect(closeTarget(sp("g=65f0c1&from=group&tab=balances"))).toBe("/groups/65f0c1?tab=balances");
    expect(closeTarget(sp("g=65f0c1&from=group&tab=settle"))).toBe("/groups/65f0c1?tab=settle");
    expect(closeTarget(sp("g=65f0c1&from=group&tab=member-expenses"))).toBe("/groups/65f0c1?tab=member-expenses");
  });
  it("uses whichever group it was opened from, never a fixed one", () => {
    expect(closeTarget(sp("g=aaa&from=group"))).not.toBe(closeTarget(sp("g=bbb&from=group")));
    expect(closeTarget(sp("g=bbb&from=group"))).toBe("/groups/bbb?tab=expenses");
  });
  it("other entry points return to their recorded screen", () => {
    expect(closeTarget(sp(""), { from: "/" })).toBe("/");                    // the + button / sidebar
    expect(closeTarget(sp(""), { from: "/history" })).toBe("/history");
    expect(closeTarget(sp(""), { from: "/groups/abc?tab=balances" })).toBe("/groups/abc?tab=balances");
  });
  it("missing or invalid origins fall back to the dashboard", () => {
    expect(closeTarget(sp(""))).toBe("/");
    expect(closeTarget(sp("g=abc"))).toBe("/");               // an older link that only carried g
    expect(closeTarget(sp("from=group"))).toBe("/");          // origin without a group: never guess one
    expect(closeTarget(sp("g=abc&from=somewhere"))).toBe("/");
  });
  it("the group's own Add button produces a link the close button understands", () => {
    const url = addExpenseUrl("65f0c1", "Members");
    expect(url).toBe("/expenses/new?g=65f0c1&from=group&tab=members");
    expect(closeTarget(new URLSearchParams(url.split("?")[1]))).toBe("/groups/65f0c1?tab=members");
  });
  it("ids are URL-safe", () => {
    expect(closeTarget(sp("g=a%2Fb&from=group"))).toBe("/groups/a%2Fb?tab=expenses");
  });
});

describe("group tab from the URL", () => {
  it("opens the requested tab", () => {
    expect(tabFromParam("expenses")).toBe("Expenses");
    expect(tabFromParam("member-expenses")).toBe("Member Expenses");
    expect(tabFromParam("balances")).toBe("Balances");
    expect(tabFromParam("settle")).toBe("Settle");
    expect(tabFromParam("members")).toBe("Members");
  });
  it("falls back to Expenses for missing or unknown values (existing behaviour)", () => {
    expect(tabFromParam(null)).toBe("Expenses");
    expect(tabFromParam("")).toBe("Expenses");
    expect(tabFromParam("nonsense")).toBe("Expenses");
  });
  it("maps group tabs to stable URL identifiers", () => {
    expect(tabToParam("Members")).toBe("members");
    expect(tabToParam("Expenses")).toBe("expenses");
    expect(tabToParam("Member Expenses")).toBe("member-expenses");
    expect(groupTabUrl("g1", "Balances")).toBe("/groups/g1?tab=balances");
  });
  it("saving lands on the Expenses tab of the expense's own group", () => {
    expect(tabFromParam(new URLSearchParams(groupExpensesUrl("g1").split("?")[1]).get("tab"))).toBe("Expenses");
  });
});

describe("dashboard detail URLs", () => {
  it("preserves the selected-group scope and leaves all-groups scope unfiltered", () => {
    expect(dashboardDetailUrl("paid", "g1")).toBe("/dashboard/paid?groupId=g1");
    expect(dashboardDetailUrl("owe", "a/b")).toBe("/dashboard/owe?groupId=a%2Fb");
    expect(dashboardDetailUrl("owed")).toBe("/dashboard/owed");
  });
});

describe("Add Expense: where saving or closing returns to", () => {
  const sp = (q: string) => new URLSearchParams(q);
  it("saving from a group retains its existing Expenses destination (state is ignored)", () => {
    expect(returnTarget(sp("g=abc&from=group"), { from: "/history" })).toBe("/groups/abc?tab=expenses");
  });
  it("from the + button: back to the screen it was pressed on", () => {
    expect(returnTarget(sp(""), { from: "/" })).toBe("/");
    expect(returnTarget(sp(""), { from: "/history" })).toBe("/history");
    expect(returnTarget(sp(""), { from: "/groups/abc?tab=balances" })).toBe("/groups/abc?tab=balances");
    expect(returnTarget(sp(""), { from: "/balances?g=abc" })).toBe("/balances?g=abc");
  });
  it("no origin (direct link, reload) -> dashboard", () => {
    expect(returnTarget(sp(""))).toBe("/"); expect(returnTarget(sp(""), null)).toBe("/"); expect(returnTarget(sp(""), {})).toBe("/");
  });
  it("never returns to another expense form, an external address or junk", () => {
    for (const bad of ["/expenses/new", "/expenses/abc/edit", "//evil.com", "https://evil.com", "javascript:alert(1)", 42, "", undefined])
      expect(returnTarget(sp(""), { from: bad })).toBe("/");
  });
  it("a group link without 'from=group' does not pretend to be a group origin", () => {
    expect(returnTarget(sp("g=abc"), { from: "/history" })).toBe("/history");
  });
});
