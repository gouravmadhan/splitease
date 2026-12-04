import { describe, expect, it } from "vitest";
import { addExpenseUrl, closeTarget, groupExpensesUrl, tabFromParam } from "../src/lib/nav";

const sp = (q: string) => new URLSearchParams(q);

describe("Add Expense: where the close (X) button goes", () => {
  it("opened from a group -> back to THAT group's Expenses section", () => {
    expect(closeTarget(sp("g=65f0c1&from=group"))).toBe("/groups/65f0c1?tab=expenses");
  });
  it("uses whichever group it was opened from, never a fixed one", () => {
    expect(closeTarget(sp("g=aaa&from=group"))).not.toBe(closeTarget(sp("g=bbb&from=group")));
    expect(closeTarget(sp("g=bbb&from=group"))).toBe("/groups/bbb?tab=expenses");
  });
  it("other entry points keep the old behaviour (dashboard)", () => {
    expect(closeTarget(sp(""))).toBe("/");                    // the + button / sidebar
    expect(closeTarget(sp("g=abc"))).toBe("/");               // an older link that only carried g
    expect(closeTarget(sp("from=group"))).toBe("/");          // origin without a group: never guess one
    expect(closeTarget(sp("g=abc&from=somewhere"))).toBe("/");
  });
  it("the group's own Add button produces a link the close button understands", () => {
    const url = addExpenseUrl("65f0c1");
    expect(url).toBe("/expenses/new?g=65f0c1&from=group");
    expect(closeTarget(new URLSearchParams(url.split("?")[1]))).toBe(groupExpensesUrl("65f0c1"));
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
  it("saving lands on the Expenses tab of the expense's own group", () => {
    expect(tabFromParam(new URLSearchParams(groupExpensesUrl("g1").split("?")[1]).get("tab"))).toBe("Expenses");
  });
});
