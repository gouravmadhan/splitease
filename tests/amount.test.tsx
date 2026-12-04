import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { acceptAmount } from "../src/lib/money";
import { AmountInput, KEYS, NumPad } from "../src/components/ui/amount";

// What the field does with each keystroke, for BOTH the native keyboard and the on-screen keypad.
const keypad = (cur: string, k: string) => acceptAmount(k === "⌫" ? cur.slice(0, -1) : cur + k, cur);

describe("amount rules (shared by native keyboard, paste and keypad)", () => {
  it("accepts digits and a single decimal point with at most 2 decimals", () => {
    expect(acceptAmount("1250", "")).toBe("1250");
    expect(acceptAmount("12.5", "")).toBe("12.5");
    expect(acceptAmount("12.55", "")).toBe("12.55");
    expect(acceptAmount(".5", "")).toBe(".5");
    expect(acceptAmount("", "12")).toBe("");                 // clearing the field works
  });
  it("rejects multiple decimal points, extra decimals, letters and symbols (keeps the previous value)", () => {
    expect(acceptAmount("1.2.3", "1.2")).toBe("1.2");
    expect(acceptAmount("12.555", "12.55")).toBe("12.55");
    expect(acceptAmount("12a", "12")).toBe("12");
    expect(acceptAmount("-5", "")).toBe("");
    expect(acceptAmount("1e5", "1")).toBe("1");
    expect(acceptAmount("1234567890", "123456789")).toBe("123456789"); // max 9 integer digits
  });
  it("copes with phone keyboards and pasted text", () => {
    expect(acceptAmount("12,5", "")).toBe("12.5");           // comma as the decimal mark
    expect(acceptAmount("1,000", "")).toBe("1000");          // thousands separator
    expect(acceptAmount("1,00,000", "")).toBe("100000");     // Indian grouping
    expect(acceptAmount("₹ 450", "")).toBe("450");
    expect(acceptAmount(" 99 ", "")).toBe("99");
  });
});

describe("switching between the native keyboard and the keypad keeps one value", () => {
  it("type, tap keypad, type again, tap keypad: nothing is lost", () => {
    let v = "";
    v = acceptAmount("12", v);            // native keyboard
    v = keypad(v, ".");                   // keypad
    v = keypad(v, "5");                   // keypad
    expect(v).toBe("12.5");
    v = acceptAmount("12.55", v);         // native keyboard again
    expect(v).toBe("12.55");
    v = keypad(v, "6");                   // a 3rd decimal is refused, value untouched
    expect(v).toBe("12.55");
    v = keypad(v, "⌫"); v = keypad(v, "⌫"); v = keypad(v, "⌫");
    expect(v).toBe("12");
  });
  it("a second decimal point from the keypad is ignored", () => {
    expect(keypad("12.5", ".")).toBe("12.5");
  });
});

describe("the amount field markup", () => {
  const html = renderToStaticMarkup(<AmountInput value="" onChange={() => {}} />);
  it("is a real editable input with a decimal keyboard hint (so the native keyboard opens)", () => {
    expect(html).toContain('type="text"');
    expect(html).toContain('inputMode="decimal"');
    expect(html).toContain('aria-label="Amount"');
  });
  it("is never read-only, disabled, or hidden from the native keyboard (regression guard)", () => {
    expect(html).not.toContain("readOnly");
    expect(html).not.toContain("readonly");
    expect(html).not.toContain("disabled");
    expect(html).not.toContain('inputMode="none"');
  });
  it("the on-screen keypad is still there with every key", () => {
    const pad = renderToStaticMarkup(<NumPad onKey={() => {}} />);
    expect(KEYS).toHaveLength(12);
    for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]) expect(pad).toContain(`aria-label="${k}"`);
    expect(pad).toContain('aria-label="."'); expect(pad).toContain('aria-label="Backspace"');
  });
});
