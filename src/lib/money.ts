/** All money is integer paise. Convert only at the UI edges. */
export const rupeesToPaise = (r: number | string): number => {
  const n = typeof r === "string" ? parseFloat(r.replace(/,/g, "")) : r;
  if (!Number.isFinite(n)) throw new Error("Invalid amount");
  return Math.round(n * 100);
};

const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const formatINR = (paise: number): string =>
  `${paise < 0 ? "-" : ""}₹${inr.format(Math.abs(paise) / 100)}`;

/** Balance convention: + = person pays, − = person receives. */
export function describeBalance(paise: number) {
  if (paise > 0) return { label: `Pays ${formatINR(paise)}`, tone: "pay" as const };
  if (paise < 0) return { label: `Gets ${formatINR(-paise)}`, tone: "receive" as const };
  return { label: "Settled", tone: "settled" as const };
}

const AMOUNT_RE = /^\d{0,9}(\.\d{0,2})?$/;
/**
 * The only place that decides what an amount may look like. Typing (native keyboard), pasting and the on-screen keypad all go
 * through it, so they can never disagree: digits and ONE decimal point, at most 2 decimals. Anything else returns the previous value.
 * Some phone keyboards type "," as the decimal mark ("12,5" -> "12.5"); thousands separators ("1,000") and a ₹ sign are stripped.
 */
export function acceptAmount(raw: string, prev: string): string {
  let v = raw.replace(/[₹\s]/g, "");
  if (v.includes(",") && !v.includes(".")) { const m = v.match(/^(\d*),(\d{1,2})$/); v = m ? `${m[1]}.${m[2]}` : v.replace(/,/g, ""); }
  else v = v.replace(/,/g, "");
  return AMOUNT_RE.test(v) ? v : prev;
}
