import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { lockScroll, unlockScroll } from "@/lib/scrollLock";

export const inputCls = "w-full rounded-chip border border-line bg-page/40 px-4 py-3 text-base outline-none focus:border-primary";

export function Button({ variant = "primary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "soft" | "danger" }) {
  return <button {...p} className={cn(
    "inline-flex items-center justify-center gap-2 rounded-chip px-4 py-2.5 text-sm font-semibold transition-opacity disabled:opacity-50",
    variant === "primary" && "bg-primary text-primary-fg",
    variant === "soft" && "bg-pill text-pill-fg",
    variant === "danger" && "bg-pay-bg text-pay", className)} />;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-sm font-medium text-muted">{label}</span>{children}</label>;
}

/** Bottom sheet on mobile, centred dialog on desktop. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  useEffect(() => { if (!open) return; lockScroll(); return unlockScroll; }, [open]); // the page behind must not scroll while a dialog is open
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className={cn("max-h-[92dvh] w-full overflow-y-auto md:max-h-[calc(100dvh-2rem)] overscroll-contain rounded-t-card bg-card md:max-w-md md:rounded-card", wide && "lg:max-w-[min(1200px,94vw)]")}>
        {/* The scrolling panel has NO padding of its own. A sticky element sticks inside its scroll container's padding,
            which would leave a strip above the header where the scrolled content shows through. Padding lives on the header and the body instead. */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-card px-5 pb-3 pt-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-page/60"><X size={18} /></button>
        </div>
        <div className="px-5 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
