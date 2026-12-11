import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A minimal stand-in for the page: only the pieces the lock touches.
const el = { style: { overflow: "", paddingRight: "" }, clientWidth: 985 };
beforeEach(() => {
  el.style.overflow = ""; el.style.paddingRight = "";
  vi.stubGlobal("document", { documentElement: el });
  vi.stubGlobal("window", { innerWidth: 1000 });
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());
const load = () => import("../src/lib/scrollLock");

describe("page scroll lock behind dialogs", () => {
  it("locks the page while a dialog is open and restores it afterwards", async () => {
    const { lockScroll, unlockScroll } = await load();
    lockScroll();
    expect(el.style.overflow).toBe("hidden");
    unlockScroll();
    expect(el.style.overflow).toBe("");
  });
  it("keeps the page from jumping sideways by replacing the scrollbar's width, then removes it", async () => {
    const { lockScroll, unlockScroll } = await load();
    lockScroll(); expect(el.style.paddingRight).toBe("15px");
    unlockScroll(); expect(el.style.paddingRight).toBe("");
  });
  it("no padding on phones (overlay scrollbars take no space)", async () => {
    el.clientWidth = 1000; const { lockScroll } = await load(); lockScroll();
    expect(el.style.paddingRight).toBe(""); el.clientWidth = 985;
  });
  it("stacked dialogs: the page is released only when the LAST one closes", async () => {
    const { lockScroll, unlockScroll } = await load();
    lockScroll(); lockScroll();
    unlockScroll(); expect(el.style.overflow).toBe("hidden");
    unlockScroll(); expect(el.style.overflow).toBe("");
  });
  it("extra unlocks are harmless and a previously set inline value is put back", async () => {
    el.style.overflow = "scroll"; const { lockScroll, unlockScroll } = await load();
    lockScroll(); unlockScroll(); unlockScroll(); unlockScroll();
    expect(el.style.overflow).toBe("scroll");
  });
});
