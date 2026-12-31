import { Children, isValidElement, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { inputCls } from "./ui";

/**
 * Shared form fields. Every field has a persistent visible label above it AND a visible placeholder when empty,
 * so its purpose is clear on every browser (native date inputs show nothing when empty on many mobile browsers).
 */
const Label = ({ text }: { text: string }) => <span className="text-sm font-medium text-muted">{text}</span>;

export type SelectOption = { value: string; label: ReactNode; disabled?: boolean };

export function DropdownSelect({ label, placeholder, value, onChange, options, disabled, required, triggerClassName, compact, triggerContent }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void; options: SelectOption[];
  disabled?: boolean; required?: boolean; triggerClassName?: string; compact?: boolean; triggerContent?: ReactNode;
}) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [open, setOpen] = useState(false);
  const selectedIndex = value === "" ? -1 : options.findIndex((option) => option.value === value && !option.disabled);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>();
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const enabledIndices = options.flatMap((option, index) => option.disabled ? [] : [index]);

  const updateMenuPosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 8;
    const below = window.innerHeight - rect.bottom - gap - 12;
    const above = rect.top - gap - 12;
    const placeAbove = below < 220 && above > below;
    const maxHeight = Math.max(120, Math.min(288, placeAbove ? above : below));
    const width = Math.min(rect.width, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    setMenuStyle({
      position: "fixed",
      left,
      width,
      maxHeight,
      ...(placeAbove ? { bottom: window.innerHeight - rect.top + gap } : { top: rect.bottom + gap }),
    });
  };

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    window.addEventListener("pointerdown", closeOnOutside);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
      window.removeEventListener("pointerdown", closeOnOutside);
    };
  }, [open]);

  useEffect(() => {
    if (open && activeIndex >= 0) optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const moveActive = (direction: number) => {
    if (!enabledIndices.length) return;
    const current = enabledIndices.indexOf(activeIndex);
    const next = current < 0
      ? (direction > 0 ? enabledIndices[0] : enabledIndices[enabledIndices.length - 1])
      : enabledIndices[(current + direction + enabledIndices.length) % enabledIndices.length];
    setActiveIndex(next);
  };
  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : enabledIndices[0] ?? -1);
        updateMenuPosition();
        setOpen(true);
      } else moveActive(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(enabledIndices[0] ?? -1);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(enabledIndices[enabledIndices.length - 1] ?? -1);
    } else if ((event.key === "Enter" || event.key === " ") && open) {
      event.preventDefault();
      choose(activeIndex);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const start = Math.max(enabledIndices.indexOf(activeIndex), 0);
      const search = event.key.toLocaleLowerCase();
      const match = [...enabledIndices.slice(start), ...enabledIndices.slice(0, start)]
        .find((index) => String(options[index].label).toLocaleLowerCase().startsWith(search));
      if (match !== undefined) {
        setActiveIndex(match);
        if (!open) { updateMenuPosition(); setOpen(true); }
      }
    }
  };
  const menu = open && typeof document !== "undefined" ? createPortal(
    <div ref={menuRef} id={`${id}-listbox`} role="listbox" aria-label={label} style={menuStyle}
      className="z-[100] overflow-y-auto overscroll-contain rounded-chip border border-line bg-card p-1.5 shadow-xl shadow-black/15">
      {options.map((option, index) => (
        <div key={`${option.value}-${index}`} ref={(node) => { optionRefs.current[index] = node; }}
          id={`${id}-option-${index}`} role="option" aria-selected={option.value === value}
          aria-disabled={option.disabled || undefined} data-active={activeIndex === index || undefined}
          onMouseMove={() => !option.disabled && setActiveIndex(index)}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(index)}
          className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
            activeIndex === index && "bg-pill text-pill-fg", option.disabled && "cursor-not-allowed opacity-45",
            activeIndex !== index && "text-ink hover:bg-page/70")}>
          <span className="min-w-0 truncate">{option.label}</span>
          {option.value === value && <Check size={16} className="shrink-0 text-primary" />}
        </div>
      ))}
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button ref={triggerRef} type="button" role="combobox" aria-label={label} aria-haspopup="listbox"
        aria-expanded={open} aria-controls={`${id}-listbox`} aria-required={required || undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
        disabled={disabled} onKeyDown={onKeyDown}
        onClick={() => {
          if (open) setOpen(false);
          else { setActiveIndex(selectedIndex); updateMenuPosition(); setOpen(true); }
        }}
        className={cn(inputCls, "flex items-center justify-between gap-3 text-left transition-colors hover:border-primary/60 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60",
          compact && "px-3 py-2", !selected && "text-muted", triggerClassName)}>
        <span className="min-w-0 truncate">{triggerContent ?? selected?.label ?? placeholder}</span>
        <ChevronDown size={18} className={cn("shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {menu}
    </>
  );
}

/** Branded dropdown. The first option is the placeholder, shown muted until something is chosen. */
export function SelectField({ label, placeholder, value, onChange, children, required, disabled, className, compact }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void; children: ReactNode;
  required?: boolean; disabled?: boolean; className?: string; compact?: boolean; // compact = same look, less height
}) {
  const options: SelectOption[] = [{ value: "", label: placeholder, disabled: required }];
  Children.toArray(children).forEach((child) => {
    if (!isValidElement<{ value?: string; children?: ReactNode; disabled?: boolean }>(child)) return;
    const option = child.props;
    const optionValue = option.value ?? (typeof option.children === "string" ? option.children : "");
    options.push({ value: String(optionValue), label: option.children, disabled: option.disabled });
  });
  return (
    <label className={cn("block min-w-0 space-y-1.5", className)}>
      <Label text={label} />
      <DropdownSelect label={label} placeholder={placeholder} value={value} onChange={onChange} options={options}
        disabled={disabled} required={required} compact={compact} />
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
