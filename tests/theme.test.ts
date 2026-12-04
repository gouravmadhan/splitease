import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const block = (sel: string) => css.slice(css.indexOf(sel), css.indexOf("}", css.indexOf(sel)));

describe("theme: scrollbars and native controls follow light/dark", () => {
  it("declares the colour scheme for both themes so the browser draws matching scrollbars, dropdowns and pickers", () => {
    expect(block(":root {")).toContain("color-scheme: light");
    expect(block(".dark {")).toContain("color-scheme: dark");
  });
  it("styles scrollbars from the theme's own colour tokens (so they switch with the theme)", () => {
    expect(css).toMatch(/scrollbar-color:\s*hsl\(var\(--muted\)/);
    expect(css).toContain("scrollbar-width: thin");
    expect(css).toMatch(/::-webkit-scrollbar-thumb\s*\{[^}]*hsl\(var\(--muted\)/);
  });
  it("keeps the track transparent so it never shows a white bar on the dark theme", () => {
    expect(css).toMatch(/::-webkit-scrollbar-track[^{]*\{\s*background:\s*transparent/);
  });
  it("includes the WebKit fallback for older browsers", () => {
    expect(css).toContain("::-webkit-scrollbar {"); expect(css).toContain("::-webkit-scrollbar-thumb:hover");
  });
});
