import { type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { describeBalance } from "@/lib/money";
import { SelectField } from "./fields";
import type { Group } from "@/lib/types";

export function BalanceBadge({ paise, className }: { paise: number; className?: string }) {
  const d = describeBalance(paise);
  return <span className={cn("whitespace-nowrap rounded-chip px-3 py-1.5 text-sm font-bold",
    d.tone === "pay" && "bg-pay-bg text-pay", d.tone === "receive" && "bg-receive-bg text-receive", d.tone === "settled" && "bg-page text-muted", className)}>{d.label}</span>;
}
export const Card = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn("rounded-card bg-card p-5", className)}>{children}</div>;
export function GroupSelect({ groups, value, onChange, all, label = "Group", compact }: { groups: Group[]; value: string; onChange: (v: string) => void; all?: boolean; label?: string; compact?: boolean }) {
  return (
    <SelectField compact={compact} label={label} placeholder={all ? "All groups" : "Select group"} required={!all} value={value} onChange={onChange}>
      {groups.map((g) => <option key={g._id} value={g._id}>{g.emoji} {g.name}</option>)}
    </SelectField>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={onChange}
      className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-line")}>
      <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-card shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

const TX_STYLE = { expense: "bg-pay-bg text-pay", settlement: "bg-pill text-pill-fg", advance: "bg-receive-bg text-receive" } as const;
const TX_LABEL = { expense: "Spend", settlement: "Settlement", advance: "Advance" } as const;
/** Small label so a Spend, a Settlement and an Advance can never be confused in a list. */
export const TxBadge = ({ type }: { type: keyof typeof TX_LABEL }) => <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", TX_STYLE[type])}>{TX_LABEL[type]}</span>;
