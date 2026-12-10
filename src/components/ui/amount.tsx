import { Delete } from "lucide-react";
import { acceptAmount } from "@/lib/money";
import { cn } from "@/lib/cn";

/**
 * The amount field. A real, editable text input with a decimal keyboard hint, so the phone's native keyboard works.
 * (inputMode="none" would suppress that keyboard, so it must never be used here.)
 */
export function AmountInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" spellCheck={false} aria-label="Amount" placeholder="0" value={value}
      onChange={(e) => onChange(acceptAmount(e.target.value, value))}
      className="w-full bg-transparent text-center text-4xl font-bold text-pay outline-none placeholder:text-pay/40" />
  );
}

export const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"] as const;

/** The on-screen keypad. Pressing a key never steals focus, so an open native keyboard stays open and a closed one stays closed. */
export function NumPad({ onKey, tone = "page" }: { onKey: (k: string) => void; tone?: "page" | "sheet" }) {
  const base = tone === "sheet" ? "bg-page/60" : "bg-card";
  const look = (k: string) => (k === "." ? "bg-pill text-pill-fg" : k === "⌫" ? "bg-pay-bg text-pay" : base);
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {KEYS.map((k) => (
        <button type="button" key={k} aria-label={k === "⌫" ? "Backspace" : k} onMouseDown={(e) => e.preventDefault()} onClick={() => onKey(k)}
          className={cn("grid h-11 place-items-center rounded-chip text-xl font-semibold active:scale-95 [@media(max-height:700px)]:h-10", look(k))}>{k === "⌫" ? <Delete size={20} /> : k}</button>))}
    </div>
  );
}
