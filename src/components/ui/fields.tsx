import { type ReactNode } from "react";
import { CalendarDays, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { inputCls } from "./ui";

/**
 * Shared form fields. Every field has a persistent visible label above it AND a visible placeholder when empty,
 * so its purpose is clear on every browser (native date inputs show nothing when empty on many mobile browsers).
 */
const Label = ({ text }: { text: string }) => <span className="text-sm font-medium text-muted">{text}</span>;

/** Native <select> (best mobile picker). The first option is the placeholder, shown muted until something is chosen. */
export function SelectField({ label, placeholder, value, onChange, children, required, disabled, className, compact }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void; children: ReactNode;
  required?: boolean; disabled?: boolean; className?: string; compact?: boolean; // compact = same look, less height
}) {
  return (
    <label className={cn("block min-w-0 space-y-1.5", className)}>
      <Label text={label} />
      <select value={value} disabled={disabled} aria-required={required || undefined} onChange={(e) => onChange(e.target.value)}
        className={cn(inputCls, "truncate [&>option]:bg-card [&>option]:text-ink", compact && "px-3 py-2", value === "" && "text-muted", disabled && "opacity-60")}>
        <option value="" disabled={required}>{placeholder}</option>
        {children}
      </select>
    </label>
  );
}

const fmt = (v: string) => new Date(`${v}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/**
 * Date field with our own visible text. The real <input type="date"> sits invisibly on top, so tapping anywhere opens the
 * device's native picker, while the placeholder or chosen date is always rendered by us (not by the browser).
 * `clearable` adds an X that empties the field and brings the placeholder back.
 */
export function DateField({ label, placeholder, value, onChange, clearable, className, compact, display }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void; clearable?: boolean; className?: string;
  compact?: boolean; display?: (v: string) => string; // display: how the chosen date is shown (e.g. "Today")
}) {
  const showClear = clearable && !!value;
  return (
    <div className={cn("block min-w-0 space-y-1.5", className)}>
      <Label text={label} />
      <div className="relative">
        <input type="date" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
          onClick={(e) => { try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.(); } catch { /* older browsers open on tap anyway */ } }}
          className={cn("peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0", showClear && "right-12 w-[calc(100%-3rem)]")} />
        <div aria-hidden className={cn(inputCls, "flex items-center justify-between gap-2 peer-focus-visible:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary", compact && "px-3 py-2", !value && "text-muted")}>
          <span className="truncate">{value ? (display ? display(value) : fmt(value)) : placeholder}</span>
          {!showClear && <CalendarDays size={18} className="shrink-0 text-muted" />}
        </div>
        {showClear && <button type="button" aria-label={`Clear ${label}`} onClick={() => onChange("")}
          className="absolute right-2 top-1/2 z-20 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-ink"><X size={16} /></button>}
      </div>
    </div>
  );
}
