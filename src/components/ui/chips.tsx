import { type ReactNode } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { friendlyDate } from "@/lib/dates";
import { DropdownSelect } from "./fields";

const OVERLAY = "absolute inset-0 h-full w-full cursor-pointer opacity-0";

/**
 * Compact tile: small label with icon on top, current value below. The control is laid invisibly over the whole tile,
 * so one tap opens its picker and screen readers still get a proper labelled control.
 */
export function ChipTile({ icon, label, display, placeholder, accent, className, children }: {
  icon: ReactNode; label: string; display: string; placeholder: string; accent?: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <div className={cn("relative min-w-0 rounded-chip border border-line bg-page/40 px-3 py-1.5 text-left focus-within:border-primary focus-within:ring-2 focus-within:ring-primary", className)}>
      <span className="flex items-center gap-1 text-[11px] font-medium leading-4 text-muted">{icon}<span className="truncate">{label}</span>{accent}</span>
      <span className={cn("block truncate text-sm font-semibold leading-5", !display && "font-normal text-muted")}>{display || placeholder}</span>
      {children}
    </div>
  );
}

export function ChipSelect({ icon, label, placeholder, value, options, onChange, accent, className }: {
  icon: ReactNode; label: string; placeholder: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void;
  accent?: ReactNode; className?: string;
}) {
  const shown = options.find((o) => o.value === value)?.label ?? "";
  return (
    <ChipTile icon={icon} label={label} display={shown} placeholder={placeholder} accent={accent}
      className={cn("pr-8", className)}>
      <ChevronDown size={14} aria-hidden className="absolute bottom-2.5 right-3 text-muted" />
      <DropdownSelect label={label} placeholder={placeholder} value={value} onChange={onChange} options={options}
        triggerContent={shown || placeholder} triggerClassName={OVERLAY} />
    </ChipTile>
  );
}

export function ChipDate({ label, placeholder, value, onChange, today, className }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void; today: string; className?: string;
}) {
  return (
    <ChipTile icon={<CalendarDays size={12} />} label={label} display={friendlyDate(value, today)} placeholder={placeholder} className={className}>
      <input type="date" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
        onClick={(e) => { try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.(); } catch { /* opens on tap anyway */ } }}
        className={OVERLAY} />
    </ChipTile>
  );
}
