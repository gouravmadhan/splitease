import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Page header that stays on screen while the page scrolls (position: sticky, so it keeps its place in the layout and never overlaps the form).
 * The strip above it (phone status bar / notch) is covered with the page colour so scrolling content never shows through there.
 * A border and shadow appear only once the page has scrolled, to separate it from the content passing underneath.
 */
export default function StickyHeader({ title, closeTo, closeLabel }: { title: string; closeTo: string; closeLabel: string }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <>
      <div aria-hidden className="fixed inset-x-0 top-0 z-30 bg-page" style={{ height: "env(safe-area-inset-top, 0px)" }} />
      <header style={{ top: "env(safe-area-inset-top, 0px)" }}
        className={cn("sticky z-30 -mx-4 flex items-center justify-between border-b bg-page px-4 py-3 transition-shadow md:mx-0 md:px-0", scrolled ? "border-line shadow-md" : "border-transparent")}>
        <h1 className="text-2xl font-bold">{title}</h1>
        <Link to={closeTo} replace aria-label={closeLabel} className="grid h-11 w-11 place-items-center rounded-full bg-card text-muted transition-colors hover:text-ink"><X size={20} /></Link>
      </header>
    </>
  );
}
