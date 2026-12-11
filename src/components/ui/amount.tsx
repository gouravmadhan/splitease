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
      className="w-full bg-transparent text-center text-5xl font-bold [@media(min-height:820px)]:text-6xl text-pay outline-none placeholder:text-pay/40" />
  );
}

export const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"] as const;

/**
 * The on-screen keypad. Pressing a key never steals focus, so an open native keyboard stays open and a closed one stays closed.
 *  - fill:  takes ALL the height left on the screen (4 equal rows that stretch), with a minimum and a comfortable cap (about 75px keys). Height beyond the cap is spread evenly between the form sections.
 *  - fixed: big 56px keys, for the dialog where the height is not fixed.
 */
export function NumPad({ onKey, fill }: { onKey: (k: string) => void; fill?: boolean }) {
  return (
    <div className={cn("grid grid-cols-3 gap-2", fill && "min-h-[11.5rem] max-h-[20rem] flex-1 grid-rows-4")}>
      {KEYS.map((k) => (
        <button type="button" key={k} aria-label={k === "⌫" ? "Backspace" : k} onMouseDown={(e) => e.preventDefault()} onClick={() => onKey(k)}
          className={cn("grid place-items-center rounded-chip bg-page/60 text-xl font-semibold active:scale-95", fill ? "h-full" : "h-14")}>{k === "⌫" ? <Delete size={20} /> : k}</button>))}
    </div>
  );
}
