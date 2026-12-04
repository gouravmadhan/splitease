import { Delete } from "lucide-react";
import { acceptAmount } from "@/lib/money";

/**
 * The amount field. A real, editable text input with a decimal keyboard hint, so the phone's native keyboard works.
 * (inputMode="none" would suppress that keyboard, so it must never be used here.)
 */
export function AmountInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" spellCheck={false} aria-label="Amount" placeholder="0" value={value}
      onChange={(e) => onChange(acceptAmount(e.target.value, value))}
      className="w-full bg-transparent text-center text-5xl font-bold text-pay outline-none placeholder:text-pay/40" />
  );
}

export const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"] as const;

/** The on-screen keypad. Pressing a key never steals focus, so an open native keyboard stays open and a closed one stays closed. */
export function NumPad({ onKey }: { onKey: (k: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {KEYS.map((k) => (
        <button type="button" key={k} aria-label={k === "⌫" ? "Backspace" : k} onMouseDown={(e) => e.preventDefault()} onClick={() => onKey(k)}
          className="grid h-14 place-items-center rounded-chip bg-page/60 text-xl font-semibold active:scale-95">{k === "⌫" ? <Delete size={20} /> : k}</button>))}
    </div>
  );
}
