import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import StickyHeader from "../src/components/ui/StickyHeader";
import { Modal } from "../src/components/ui/ui";
import { closeTarget } from "../src/lib/nav";

const header = (closeTo: string, label = "Close") => renderToStaticMarkup(<MemoryRouter><StickyHeader title="New expense" closeTo={closeTo} closeLabel={label} /></MemoryRouter>);

describe("Add Expense sticky header", () => {
  const h = header("/groups/g1?tab=expenses", "Close and return to group expenses");
  it("is sticky, has its own background and stays above the content", () => {
    expect(h).toContain("<header"); expect(h).toContain("sticky"); expect(h).toContain("bg-page"); expect(h).toContain("z-30");
  });
  it("respects the phone safe area (sticks below the status bar and covers the strip above it)", () => {
    expect(h).toContain("env(safe-area-inset-top, 0px)");
  });
  it("shows the title and a large (44px) close button", () => {
    expect(h).toContain("New expense"); expect(h).toContain("h-11 w-11"); expect(h).toContain('aria-label="Close and return to group expenses"');
  });
  it("the separator (border + shadow) only appears after scrolling", () => {
    expect(h).toContain("border-transparent"); expect(h).not.toContain("shadow-md");
  });
  it("the close link keeps the source navigation: group origin -> that group's Expenses, otherwise the dashboard", () => {
    expect(h).toContain('href="/groups/g1?tab=expenses"');
    expect(header(closeTarget(new URLSearchParams("g=abc&from=group")))).toContain('href="/groups/abc?tab=expenses"');
    expect(header(closeTarget(new URLSearchParams("")))).toContain('href="/"');
  });
  it("is part of the normal layout (sticky, not fixed), so it cannot overlap the form", () => {
    const tag = h.match(/<header[^>]*>/)![0];
    expect(tag).toContain("sticky"); expect(tag).not.toContain("fixed");
  });
});

describe("dialogs / quick-edit sheet: header stays while the form scrolls", () => {
  const m = renderToStaticMarkup(<Modal open onClose={() => {}} title="Edit expense"><p>body</p></Modal>);
  it("header is sticky inside the scrolling panel with its own background and a divider", () => {
    expect(m).toContain("sticky top-0"); expect(m).toContain("bg-card"); expect(m).toContain("border-b");
    expect(m).toContain("overflow-y-auto");                 // only the panel scrolls
    expect(m).toContain('aria-label="Close"'); expect(m).toContain("h-10 w-10");
  });
  // Regression: a sticky element sticks INSIDE its scroll container's padding, so padding on the scrolling panel leaves a strip above
  // the header where scrolled content shows through. The panel must have none; padding belongs on the header and the body.
  const panel = m.match(/<div role="dialog"[^>]*>/)![0];
  const classOf = (tag: string) => (tag.match(/class="([^"]*)"/)?.[1] ?? "").split(/\s+/);
  it("the scrolling panel itself has no padding, so the header sits flush at its top edge", () => {
    expect(classOf(panel)).toContain("overflow-y-auto");
    expect(classOf(panel).filter((c) => /^p[trblxy]?-/.test(c))).toEqual([]);
    expect(panel).not.toContain("padding");
  });
  it("the header carries its own padding and no negative margins (nothing pulls it outside the panel)", () => {
    const hdr = m.match(/<div class="sticky[^"]*"/)![0];
    expect(hdr).toContain("px-5"); expect(hdr).toContain("pt-4");
    expect(hdr).not.toMatch(/-m[trblxy]?-\d/);
  });
  it("the form content is in a padded body below the header (still gets the bottom safe-area space)", () => {
    expect(m).toContain('class="px-5 pt-4"'); expect(m).toContain("env(safe-area-inset-bottom, 0px)"); expect(m).toContain("<p>body</p>");
  });
});
