let locks = 0;
let saved: { overflow: string; paddingRight: string } | null = null;

/**
 * Stops the page behind a dialog from scrolling. Counted, so stacked dialogs work: the page is released only when the LAST one closes.
 * The scrollbar's width is added back as padding so the page does not jump sideways when the scrollbar disappears.
 */
export function lockScroll() {
  if (typeof document === "undefined") return;
  if (locks++ === 0) {
    const el = document.documentElement;
    const gap = window.innerWidth - el.clientWidth;
    saved = { overflow: el.style.overflow, paddingRight: el.style.paddingRight };
    el.style.overflow = "hidden";
    if (gap > 0) el.style.paddingRight = `${gap}px`;
  }
}
export function unlockScroll() {
  if (typeof document === "undefined") return;
  if (locks > 0 && --locks === 0 && saved) {
    const el = document.documentElement;
    el.style.overflow = saved.overflow; el.style.paddingRight = saved.paddingRight; saved = null;
  }
}
