import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { friendlyDate } from "../src/lib/dates";
import { isFocusRoute } from "../src/lib/nav";
import { ChipDate, ChipSelect } from "../src/components/ui/chips";
import { NumPad } from "../src/components/ui/amount";
import StickyHeader from "../src/components/ui/StickyHeader";
import AppShell from "../src/components/layout/AppShell";

describe("friendlyDate", () => {
  it("says Today / Yesterday, otherwise a short date", () => {
    expect(friendlyDate("2026-12-10", "2026-12-10")).toBe("Today");
    expect(friendlyDate("2026-12-09", "2026-12-10")).toBe("Yesterday");
    expect(friendlyDate("2026-11-26", "2026-12-10")).toBe("26 Nov");
  });
  it("adds the year only when it is not the current year, and handles month/year boundaries", () => {
    expect(friendlyDate("2025-11-26", "2026-12-10")).toBe("26 Nov 2025");
    expect(friendlyDate("2026-12-31", "2027-01-01")).toBe("Yesterday");
    expect(friendlyDate("", "2026-12-10")).toBe("");
  });
});

describe("which screens hide the mobile bottom navigation", () => {
  it("only adding / editing an expense", () => {
    expect(isFocusRoute("/expenses/new")).toBe(true);
    expect(isFocusRoute("/expenses/65f0c1/edit")).toBe(true);
    for (const p of ["/", "/groups", "/groups/abc", "/history", "/settings", "/balances", "/expenses", "/expenses/new/extra"]) expect(isFocusRoute(p)).toBe(false);
  });
});

describe("tap-tiles", () => {
  const sel = renderToStaticMarkup(<ChipSelect icon={<i />} label="Paid by" placeholder="Select" value="b" onChange={() => {}} options={[{ value: "a", label: "Gourav" }, { value: "b", label: "Manya" }]} />);
  it("show a visible label and the chosen value, with the real native select laid over the tile", () => {
    expect(sel).toContain("Paid by"); expect(sel).toContain("Manya");
    expect(sel).toContain("<select"); expect(sel).toContain('aria-label="Paid by"'); expect(sel).toContain("opacity-0"); expect(sel).toContain("absolute inset-0");
  });
  it("show the placeholder (muted) when nothing is chosen, and never a stale value", () => {
    const empty = renderToStaticMarkup(<ChipSelect icon={<i />} label="Paid by" placeholder="Select" value="" onChange={() => {}} options={[{ value: "a", label: "Gourav" }]} />);
    expect(empty).toContain("Select"); expect(empty).toContain("text-muted"); expect(empty).not.toMatch(/font-semibold[^>]*>Gourav/);
  });
  it("the date tile reads 'Today' for today and opens the native date picker", () => {
    const d = renderToStaticMarkup(<ChipDate label="Date" placeholder="Select" value="2026-12-10" today="2026-12-10" onChange={() => {}} />);
    expect(d).toContain("Today"); expect(d).toContain('type="date"'); expect(d).toContain('aria-label="Date"'); expect(d).toContain("opacity-0");
  });
});

describe("compact keypad and header", () => {
  it("keypad keys are short enough for one screen, with the dot and backspace styled like the reference", () => {
    const pad = renderToStaticMarkup(<NumPad onKey={() => {}} />);
    expect(pad).toContain("h-11"); expect(pad).toContain("max-height:700px");
    expect(pad).toMatch(/bg-pill[^"]*"[^>]*aria-label="\."|aria-label="\."[^>]*bg-pill|bg-pill[^>]*>/);
    expect(pad).toContain("bg-pay-bg");
  });
  it("compact header is shorter but keeps the sticky behaviour and a 40px close button", () => {
    const h = renderToStaticMarkup(<MemoryRouter><StickyHeader compact title="New expense" closeTo="/" closeLabel="Close" /></MemoryRouter>);
    expect(h).toContain("sticky"); expect(h).toContain("py-1"); expect(h).not.toContain("py-3"); expect(h).toContain("text-xl"); expect(h).toContain("h-10 w-10");
  });
});

describe("bottom navigation is hidden only while adding or editing an expense", () => {
  afterEach(() => vi.unstubAllGlobals());
  const render = (path: string) => {
    vi.stubGlobal("document", { documentElement: { classList: { contains: () => false, toggle: () => {} } } });
    return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><Routes><Route element={<AppShell />}><Route path="*" element={<p>page</p>} /></Route></Routes></MemoryRouter>);
  };
  const MOBILE_NAV = "fixed inset-x-0 bottom-0";
  it("hidden on the add-expense and edit-expense screens", () => {
    expect(render("/expenses/new")).not.toContain(MOBILE_NAV);
    expect(render("/expenses/abc123/edit")).not.toContain(MOBILE_NAV);
  });
  it("present everywhere else, and returns as soon as you leave", () => {
    for (const p of ["/", "/groups", "/groups/abc?tab=expenses", "/history", "/settings"]) expect(render(p)).toContain(MOBILE_NAV);
  });
  it("the desktop sidebar is unaffected on every screen, and the page no longer reserves nav space while hidden", () => {
    expect(render("/expenses/new")).toContain("SplitEase");
    expect(render("/expenses/new")).not.toContain("pb-28");
    expect(render("/groups")).toContain("pb-28");
  });
});
