import { cn } from "@/lib/cn";

/**
 * Who shares the expense. A handful of people wrap naturally; with many people the list scrolls inside its own small area
 * (themed scrollbar) so the form never grows taller than the screen. "Select all" / "Clear" stay outside the scrolling part.
 */
export function ParticipantChips({ members, selected, onToggle }: { members: { _id: string; name: string }[]; selected: string[]; onToggle: (id: string) => void }) {
  return (
    <div role="group" aria-label="People sharing this expense" className="scrollbar-hidden flex max-h-24 max-w-full min-w-0 flex-nowrap gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain pr-1 lg:flex-wrap lg:overflow-x-hidden lg:overflow-y-auto lg:overscroll-contain">
      {members.map((m) => (
        <button type="button" key={m._id} aria-pressed={selected.includes(m._id)} onClick={() => onToggle(m._id)}
          className={cn("shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium", selected.includes(m._id) ? "bg-primary text-primary-fg" : "bg-page/60 text-muted")}>{m.name}</button>))}
    </div>
  );
}
