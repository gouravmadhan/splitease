import { type ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/cn";
import { friendlyDate } from "@/lib/dates";

type Tone = "page" | "sheet"; // page = tiles sit on the page background; sheet = inside a dialog
const OVERLAY = "absolute inset-0 h-full w-full cursor-pointer opacity-0 [&>option]:bg-card [&>option]:text-ink";

/**
 * Compact tile: small label with icon on top, current value below. The REAL native control (select / date) is laid invisibly over the
 * whole tile, so one tap opens the phone's own picker and screen readers still get a proper labelled control.
 */
export function ChipTile({ icon, label, display, placeholder, accent, tone = "page", className, children }: {
  icon: ReactNode; label: string; display: string; placeholder: string; accent?: ReactNode; tone?: Tone; className?: string; children: ReactNode;
}) {
  return (
    <div className={cn("relative min-w-0 rounded-chip border border-line px-3 py-1.5 text-left focus-within:border-primary focus-within:ring-2 focus-within:ring-primary", tone === "sheet" ? "bg-page/50" : "bg-card", className)}>
      <span className="flex items-center gap-1 text-[11px] font-medium leading-4 text-muted">{icon}<span className="truncate">{label}</span>{accent}</span>
      <span className={cn("block truncate text-sm font-semibold leading-5", !display && "font-normal text-muted")}>{display || placeholder}</span>
      {children}
    </div>
  );
}

export function ChipSelect({ icon, label, placeholder, value, options, onChange, accent, tone, className }: {
  icon: ReactNode; label: string; placeholder: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void;
  accent?: ReactNode; tone?: Tone; className?: string;
}) {
  const shown = options.find((o) => o.value === value)?.label ?? "";
  return (
    <ChipTile icon={icon} label={label} display={shown} placeholder={placeholder} accent={accent} tone={tone} className={className}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={OVERLAY}>
        <option value="" disabled>{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </ChipTile>
  );
}

export function ChipDate({ label, placeholder, value, onChange, today, tone, className }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void; today: string; tone?: Tone; className?: string;
}) {
  return (
    <ChipTile icon={<CalendarDays size={12} />} label={label} display={friendlyDate(value, today)} placeholder={placeholder} tone={tone} className={className}>
      <input type="date" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
        onClick={(e) => { try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.(); } catch { /* opens on tap anyway */ } }}
        className={OVERLAY} />
    </ChipTile>
  );
}
