import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { friendlyDate } from "../src/lib/dates";
import { isFocusRoute } from "../src/lib/nav";
import { ChipDate, ChipSelect } from "../src/components/ui/chips";
import { NumPad } from "../src/components/ui/amount";
import { ParticipantChips } from "../src/components/ui/participants";
import StickyHeader from "../src/components/ui/StickyHeader";
import { Modal } from "../src/components/ui/ui";
import AppShell from "../src/components/layout/AppShell";

const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

describe("friendlyDate", () => {
  it("says Today / Yesterday, otherwise a short date (year only when it is not this year)", () => {
    expect(friendlyDate("2026-12-10", "2026-12-10")).toBe("Today");
    expect(friendlyDate("2026-12-09", "2026-12-10")).toBe("Yesterday");
    expect(friendlyDate("2026-11-26", "2026-12-10")).toBe("26 Nov");
    expect(friendlyDate("2025-11-26", "2026-12-10")).toBe("26 Nov 2025");
    expect(friendlyDate("2026-12-31", "2027-01-01")).toBe("Yesterday");
    expect(friendlyDate("", "2026-12-10")).toBe("");
  });
});

describe("which screens hide the mobile bottom navigation", () => {
  it("only adding / editing an expense", () => {
    expect(isFocusRoute("/expenses/new")).toBe(true);
    expect(isFocusRoute("/expenses/65f0c1/edit")).toBe(true);
    for (const p of ["/", "/groups", "/groups/abc", "/history", "/settings", "/expenses", "/expenses/new/extra"]) expect(isFocusRoute(p)).toBe(false);
  });
});

describe("tap-tiles (Category / Date / Paid by)", () => {
  const sel = renderToStaticMarkup(<ChipSelect icon={<i />} label="Paid by" placeholder="Select" value="b" onChange={() => {}} options={[{ value: "a", label: "Gourav" }, { value: "b", label: "Manya" }]} />);
  it("show a visible label and the chosen value, with an accessible custom dropdown over the tile", () => {
    expect(sel).toContain("Paid by"); expect(sel).toContain("Manya");
    expect(sel).toContain('role="combobox"'); expect(sel).toContain('aria-label="Paid by"'); expect(sel).toContain("opacity-0");
    expect(sel).not.toContain("<select");
  });
  it("use the same surface as the app's inputs (one look everywhere)", () => {
    expect(sel).toContain("bg-page/40"); expect(sel).toContain("border-line"); expect(sel).toContain("rounded-chip");
  });
  it("show the placeholder (muted) when nothing is chosen", () => {
    const empty = renderToStaticMarkup(<ChipSelect icon={<i />} label="Paid by" placeholder="Select" value="" onChange={() => {}} options={[{ value: "a", label: "Gourav" }]} />);
    expect(empty).toContain("Select"); expect(empty).toContain("text-muted");
  });
  it("the date tile reads 'Today' and opens the native date picker", () => {
    const d = renderToStaticMarkup(<ChipDate label="Date" placeholder="Select" value="2026-12-10" today="2026-12-10" onChange={() => {}} />);
    expect(d).toContain("Today"); expect(d).toContain('type="date"'); expect(d).toContain("opacity-0");
  });
});

describe("keypad: plain, large keys", () => {
  it("page keypad fills the leftover screen height (4 stretching rows, a minimum and a cap)", () => {
    const pad = renderToStaticMarkup(<NumPad onKey={() => {}} fill />);
    expect(pad).toContain("flex-1"); expect(pad).toContain("grid-rows-4"); expect(pad).toContain("h-full"); expect(pad).toContain("min-h-[11.5rem]"); expect(pad).toContain("max-h-[20rem]");
  });
  it("dialog keypad has big fixed 56px keys", () => {
    const pad = renderToStaticMarkup(<NumPad onKey={() => {}} />);
    expect(pad).toContain("h-14"); expect(pad).not.toContain("grid-rows-4");
  });
  it("every key looks the same: no colour-coded dot or backspace", () => {
    for (const fill of [true, false]) {
      const pad = renderToStaticMarkup(<NumPad onKey={() => {}} fill={fill} />);
      expect(pad).not.toContain("bg-pill"); expect(pad).not.toContain("bg-pay-bg"); expect(pad.match(/bg-page\/60/g)).toHaveLength(12);
    }
  });
});

describe("Add Expense and the Edit dialog share one look", () => {
  const header = renderToStaticMarkup(<MemoryRouter><StickyHeader inCard title="New expense" closeTo="/" closeLabel="Close" /></MemoryRouter>);
  const modal = renderToStaticMarkup(<Modal open onClose={() => {}} title="Edit expense"><p>x</p></Modal>);
  it("the page header is the dialog's header: inside the box, same surface, divider, title size and close button", () => {
    for (const html of [header, modal]) {
      expect(html).toContain("sticky"); expect(html).toContain("bg-card"); expect(html).toContain("border-b border-line");
      expect(html).toContain("text-xl font-bold"); expect(html).toContain("h-10 w-10"); expect(html).toContain("bg-page/60");
    }
    expect(header).toContain("rounded-t-card");
  });
  it("the Add Expense page is one box (rounded top, bg-card, header inside) filling the screen", () => {
    const page = src("pages/AddExpense.tsx");
    expect(page).toContain("rounded-t-card bg-card"); expect(page).toContain("<StickyHeader inCard"); expect(page).toContain("flex-1 flex-col");
  });
  it("extra screen height is shared out between the sections instead of leaving a gap", () => {
    expect(src("features/expenses/ExpenseForm.tsx")).toContain("flex flex-1 flex-col justify-between");
  });
  it("the fields follow the reference order: amount, title, tiles, people, description, keypad, Save, then Cancel / Delete", () => {
    const f = src("features/expenses/ExpenseForm.tsx");
    const at = (s: string) => { const i = f.indexOf(s); expect(i, s).toBeGreaterThan(-1); return i; };
    const order = ["<AmountInput", 'aria-label="Title"', 'label="Category"', 'label="Date"', 'label="Paid by"', "Shared by", "<ParticipantChips", 'aria-label="Description"', "<NumPad", "Save changes", ">Cancel<", ">Delete<"].map(at);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe("dashboard summary navigation", () => {
  it("opens the selected group's expenses and the Groups page from the respective stats", () => {
    const dashboard = src("pages/Dashboard.tsx");
    expect(dashboard).toContain('s.k === "totalExpenses" && !all && active');
    expect(dashboard).toContain("to={groupExpensesUrl(active._id)}");
    expect(dashboard).toContain('s.k === "count" && all');
    expect(dashboard).toContain('to="/groups" aria-label="Open groups"');
    expect(dashboard).toContain("dashboardDetailUrl(s.k, all ? undefined : active?._id)");
    expect(src("App.tsx")).toContain('path="dashboard/:metric" element={<DashboardDetail />}');
  });
});

describe("compact header strip and nav", () => {
  afterEach(() => vi.unstubAllGlobals());
  const render = (path: string) => {
    vi.stubGlobal("document", { documentElement: { classList: { contains: () => false, toggle: () => {} } } });
    return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><Routes><Route element={<AppShell />}><Route path="*" element={<p>page</p>} /></Route></Routes></MemoryRouter>);
  };
  const MOBILE_NAV = "fixed inset-x-0 bottom-0";
  it("bottom navigation is hidden on the add and edit screens only, and returns elsewhere", () => {
    expect(render("/expenses/new")).not.toContain(MOBILE_NAV);
    expect(render("/expenses/abc123/edit")).not.toContain(MOBILE_NAV);
    for (const p of ["/", "/groups", "/groups/abc?tab=expenses", "/history", "/settings"]) expect(render(p)).toContain(MOBILE_NAV);
  });
  it("on the expense screens the page is a full-height column with no space reserved for the nav", () => {
    const h = render("/expenses/new");
    expect(h).toMatch(/<main class="[^"]*flex flex-col[^"]*pb-0/); expect(h).not.toContain("pb-28");
    expect(render("/groups")).toContain("pb-28");
  });
});

describe("people sharing the expense", () => {
  const people = (n: number) => Array.from({ length: n }, (_, i) => ({ _id: `m${i}`, name: `Person ${i + 1}` }));
  it("a long list scrolls inside a limited-height area instead of making the form taller; nobody is dropped", () => {
    const h = renderToStaticMarkup(<ParticipantChips members={people(14)} selected={["m0"]} onToggle={() => {}} />);
    expect(h).toContain("flex-nowrap"); expect(h).toContain("overflow-x-auto"); expect(h).toContain("overscroll-x-contain");
    expect(h).toContain("scrollbar-hidden");
    expect(h).toContain("lg:flex-wrap"); expect(h).toContain("max-h-24"); expect(h).toContain("lg:overflow-y-auto");
    expect(h).toContain("shrink-0 whitespace-nowrap");
    for (let i = 1; i <= 14; i++) expect(h).toContain(`Person ${i}<`);
  });
  it("shows who is selected and is a labelled group", () => {
    const h = renderToStaticMarkup(<ParticipantChips members={people(3)} selected={["m1"]} onToggle={() => {}} />);
    expect(h).toContain('aria-label="People sharing this expense"');
    expect(h.match(/aria-pressed="true"/g)).toHaveLength(1); expect(h.match(/aria-pressed="false"/g)).toHaveLength(2);
  });
});

describe("mobile bottom bar: Settings behaves like every other item", () => {
  afterEach(() => vi.unstubAllGlobals());
  const bar = (path: string) => {
    vi.stubGlobal("document", { documentElement: { classList: { contains: () => false, toggle: () => {} } } });
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><Routes><Route element={<AppShell />}><Route path="*" element={<p>page</p>} /></Route></Routes></MemoryRouter>);
    const nav = html.slice(html.indexOf("fixed inset-x-0 bottom-0"));
    const link = (label: string) => nav.match(new RegExp(`<a[^>]*aria-label="${label}"[^>]*>.*?</a>`))?.[0] ?? "";
    return { link, nav };
  };
  it("has Dashboard, Groups, History and Settings, plus the add button", () => {
    const { link } = bar("/");
    for (const l of ["Dashboard", "Groups", "History", "Settings", "Add expense"]) expect(link(l), l).not.toBe("");
  });
  it("on Settings: highlighted and showing its name, exactly like the active Dashboard / Groups item", () => {
    const s = bar("/settings").link("Settings");
    expect(s).toContain('aria-current="page"'); expect(s).toContain("bg-pill"); expect(s).toContain(">Settings<");
    const g = bar("/groups").link("Groups");
    expect(g).toContain('aria-current="page"'); expect(g).toContain("bg-pill"); expect(g).toContain(">Groups<");
  });
  it("on other screens Settings is a plain icon, and only the current screen is highlighted", () => {
    const { link, nav } = bar("/history");
    expect(link("Settings")).not.toContain("bg-pill"); expect(link("Settings")).not.toContain(">Settings<");
    expect(link("History")).toContain("bg-pill"); expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
  });
});

describe("the + buttons remember where they were pressed", () => {
  it("both the sidebar and the phone + button pass the current screen to the form", () => {
    const shell = src("components/layout/AppShell.tsx");
    expect(shell.match(/to="\/expenses\/new" state=\{origin\}/g)).toHaveLength(2);
    expect(shell).toContain("loc.pathname + loc.search");
  });
  it("the Add Expense page preserves its close origin without changing the save destination", () => {
    const page = src("pages/AddExpense.tsx");
    expect(page).toContain("returnTarget(sp, state)"); expect(page).toContain("closeTarget(sp, state)"); expect(page).toContain("closeTo={closeTo}");
    expect(page).toContain("nav(eid ? groupExpensesUrl(g) : back");
  });
});

describe("the Edit dialog's width on a laptop", () => {
  const WIDE = "lg:max-w-[min(1200px,94vw)]";
  it("stretches to 1200px, or 94% of the window when that is narrower", () => {
    const wide = renderToStaticMarkup(<Modal open wide onClose={() => {}} title="Edit expense"><p>x</p></Modal>);
    expect(wide).toContain(WIDE);
    expect(wide).not.toContain("lg:max-w-5xl");
  });
  it("leaves ordinary dialogs at the phone width", () => {
    const plain = renderToStaticMarkup(<Modal open onClose={() => {}} title="Add member"><p>x</p></Modal>);
    expect(plain).not.toContain(WIDE); expect(plain).toContain("md:max-w-md");
  });
});

describe("the keypad's position in the Edit dialog", () => {
  const col = () => {
    const f = src("features/expenses/ExpenseForm.tsx");
    const line = f.split("\n").find((l) => l.includes("<NumPad"));
    expect(line, "the keypad column").toBeDefined();
    return line!;
  };
  it("is centred in the tall right column on a laptop instead of piling up at the top", () => {
    const c = col();
    expect(c).toContain("lg:h-full");          // the column is as tall as the whole left side
    expect(c).toContain("lg:justify-center");  // so the keys sit in the middle of it
  });
  it("leaves the phone layout alone: no centring below lg", () => {
    expect(col()).not.toMatch(/(^|[\s"])justify-center/);
  });
});

describe("dialogs don't scroll the page behind them", () => {
  it("the dialog panel contains its own scrolling and the page is locked while it is open", () => {
    const html = renderToStaticMarkup(<Modal open onClose={() => {}} title="Edit expense"><p>x</p></Modal>);
    expect(html).toContain("overscroll-contain"); expect(html).toContain("overflow-y-auto");
    expect(src("components/ui/ui.tsx")).toContain("lockScroll(); return unlockScroll;");
  });
});
