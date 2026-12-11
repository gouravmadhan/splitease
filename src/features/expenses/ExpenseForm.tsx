import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Layers, Shapes, Sparkles, Wallet } from "lucide-react";
import { api } from "@/lib/api";
import { today, useActiveGroup, useSave } from "@/lib/hooks";
import { acceptAmount, formatINR, rupeesToPaise } from "@/lib/money";
import { AmountInput, NumPad } from "@/components/ui/amount";
import { CATEGORIES, type Expense, type Group, type Member } from "@/lib/types";
import { Button, inputCls } from "@/components/ui/ui";
import { ChipDate, ChipSelect } from "@/components/ui/chips";
import { ParticipantChips } from "@/components/ui/participants";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { detectCategory } from "@/lib/categorize";

type Props = {
  expenseId?: string; groupId?: string; onDone: (groupId: string) => void; onCancel?: () => void;
  wide?: boolean;            // dialog on a laptop: use the same two-column layout as the New expense page
  fill?: boolean;            // page: the keypad takes the leftover screen height. dialog: big fixed keys
  lockGroup?: boolean;       // opened from inside a group: show the group as a label instead of a picker
};

/** Add or edit an expense. In edit mode the group is taken from the expense itself. */
export default function ExpenseForm({ expenseId: eid, groupId: initial, onDone, onCancel, fill, wide, lockGroup }: Props) {
  const { groups, active } = useActiveGroup();
  const { data: ex } = useQuery({ queryKey: ["expense", eid], enabled: !!eid, queryFn: () => api<Expense>(`/expenses/${eid}`) });
  const [gid, setGid] = useState(initial ?? "");
  const groupId = eid ? ex?.groupId ?? "" : gid || active?._id || "";
  const { data: gd } = useQuery({ queryKey: ["group", groupId], enabled: !!groupId, queryFn: () => api<{ group: Group; members: Member[] }>(`/groups/${groupId}`) });
  const members = gd?.members ?? [];
  const [f, setF] = useState({ amount: "", title: "", category: "Food", date: today(), paidBy: "", note: "" });
  const [parts, setParts] = useState<string[]>([]);
  // Auto-detect only runs while the user hasn't picked a category by hand. Opening an existing expense never changes its category.
  const [catTouched, setCatTouched] = useState(false);
  const [autoCat, setAutoCat] = useState(false);
  const onTitle = (title: string) => {
    const c = catTouched ? null : detectCategory(title);
    setF((p) => ({ ...p, title, ...(c ? { category: c } : {}) }));
    if (c) setAutoCat(true);
  };
  const [key] = useState(() => crypto.randomUUID());

  useEffect(() => { // new expense defaults: everyone shares, payer = you
    if (eid || !members.length) return;
    setParts(members.map((m) => m._id));
    setF((p) => ({ ...p, paidBy: members.find((m) => m._id === gd?.group.meMemberId)?._id ?? members[0]._id }));
  }, [gd?.group._id, members.length, eid]); // eslint-disable-line
  useEffect(() => { // edit: prefill everything from the saved expense
    if (!ex) return;
    setParts(ex.shares.map((s) => s.memberId));
    setF({ amount: String(ex.amountPaise / 100), title: ex.title, category: ex.category, date: ex.date.slice(0, 10), paidBy: ex.paidBy === "pool" ? "pool" : ex.paidByMemberId!, note: ex.description ?? "" });
  }, [ex]);

  // keypad and native keyboard both end up in acceptAmount, so they update the same value and can be mixed freely
  const press = (k: string) => setF((p) => ({ ...p, amount: acceptAmount(k === "⌫" ? p.amount.slice(0, -1) : p.amount + k, p.amount) }));
  const save = useSave(() => {
    const body = { title: f.title, amountPaise: rupeesToPaise(f.amount || "0"), category: f.category, date: f.date, paidBy: f.paidBy === "pool" ? "pool" : "member",
      paidByMemberId: f.paidBy === "pool" ? undefined : f.paidBy, participantIds: parts, description: f.note || undefined, idempotencyKey: key };
    return eid ? api(`/expenses/${eid}`, { method: "PATCH", body: JSON.stringify(body) }) : api(`/groups/${groupId}/expenses`, { method: "POST", body: JSON.stringify(body) });
  }, [], () => { toast(eid ? "Expense updated" : "Expense added"); onDone(groupId); });
  const del = useSave(() => api(`/expenses/${eid}`, { method: "DELETE" }), [], () => { toast("Expense deleted"); onDone(groupId); });

  if (eid && !ex) return <p className="py-10 text-center text-muted">Loading expense...</p>;
  const est = parts.length && f.amount ? formatINR(Math.round(rupeesToPaise(f.amount) / parts.length)) : "";
  const w = !!fill || !!wide; // full page (not the edit dialog): gets the two-column laptop layout
  const toggle = (id: string) => setParts((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]);

  return (
    // Page on a laptop (lg+): 4-column grid. Left half = group, amount, title, paid by, participants, description.
    // Right half = only the keypad, full height. Bottom row = Add expense + Cancel. Below lg the classes after "lg:" do nothing, so the phone layout is untouched.
    <div className={cn("flex flex-1 flex-col justify-between gap-2.5", w && "lg:grid lg:grid-cols-4 lg:content-start lg:items-start lg:gap-x-8 lg:gap-y-4")}>
      {!eid && (lockGroup
        ? <p className={cn("mx-auto max-w-full truncate rounded-full bg-pill px-3 py-0.5 text-xs font-semibold text-pill-fg", w && "lg:col-span-2 lg:col-start-1 lg:row-start-1 lg:mx-0 lg:justify-self-start")}>{gd?.group.emoji ?? "👥"} {gd?.group.name ?? ""}</p>
        : groups && <div className={cn(w && "lg:col-span-2 lg:col-start-1 lg:row-start-1")}><ChipSelect icon={<Layers size={12} />} label="Group" placeholder="Select group" value={groupId} onChange={setGid}
            options={groups.map((g) => ({ value: g._id, label: `${g.emoji ?? ""} ${g.name}`.trim() }))} /></div>)}

      <div className={cn("text-center", w && "lg:col-span-2 lg:col-start-1 lg:row-start-2")}>
        <p className="text-xs font-medium text-muted">Amount in ₹</p>
        <AmountInput value={f.amount} onChange={(v) => setF((p) => ({ ...p, amount: v }))} />
      </div>

      <input className={cn(inputCls, "py-2.5", w && "lg:col-span-2 lg:col-start-1 lg:row-start-3")} placeholder="What was it for? (title)" aria-label="Title" value={f.title} onChange={(e) => onTitle(e.target.value)} />

      <div className={cn("grid grid-cols-3 gap-2", w && "lg:col-span-2 lg:col-start-1 lg:row-start-4 lg:grid-cols-2 lg:gap-3")}>
        <div className={undefined}>
        <ChipSelect icon={<Shapes size={12} />} label="Category" placeholder="Select" value={f.category}
          accent={autoCat ? <Sparkles size={11} aria-label="Auto-detected from the title" /> : undefined}
          options={CATEGORIES.map((c) => ({ value: c, label: c }))} onChange={(v) => { setCatTouched(true); setAutoCat(false); setF({ ...f, category: v }); }} /></div>
        <div className={undefined}>        <ChipDate label="Date" placeholder="Select" value={f.date} today={today()} onChange={(v) => setF({ ...f, date: v })} /></div>
        <div className={cn(w && "lg:col-span-2")}>        <ChipSelect icon={<Wallet size={12} />} label="Paid by" placeholder="Select" value={f.paidBy}
          options={[...members.map((m) => ({ value: m._id, label: m.name })), { value: "pool", label: "Advance pool" }]} onChange={(v) => setF({ ...f, paidBy: v })} /></div>
      </div>

      <div className={cn(w && "lg:col-span-2 lg:col-start-1 lg:row-start-5")}>
        <div className="mb-1.5 flex items-center justify-between"><span className="text-sm font-medium text-muted">Shared by {parts.length}{est && ` (≈ ${est} each)`}</span>
          <button type="button" className="text-sm font-semibold text-primary" onClick={() => setParts(parts.length === members.length ? [] : members.map((m) => m._id))}>{parts.length === members.length ? "Clear" : "Select all"}</button></div>
        <ParticipantChips members={members} selected={parts} onToggle={toggle} />
      </div>

      <input className={cn(inputCls, "py-2.5", w && "lg:col-span-2 lg:col-start-1 lg:row-start-6")} placeholder="Description (optional)" aria-label="Description" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />

      {/* The keypad column is as tall as the whole left column, so the keys are centred in it instead of piling up at the top. */}
      <div className={cn("flex flex-1 flex-col", w && "lg:col-span-2 lg:col-start-3 lg:row-span-6 lg:row-start-1 lg:h-full lg:min-h-[22rem] lg:justify-center [&>div]:lg:max-h-none")}><NumPad onKey={press} fill={fill} /></div>

      {save.error && <p className={cn("text-sm text-pay", w && "lg:col-span-4 lg:row-start-7")}>{(save.error as Error).message}</p>}
      {/* Actions stay pinned to the bottom of the screen (above the phone's system bar) however far the form is scrolled */}
      <div className={cn("sticky bottom-0 z-20 -mx-5 flex flex-col gap-2 bg-card px-5 pt-2", w && "lg:col-span-4 lg:row-start-8 lg:mx-0 lg:flex-row lg:justify-end lg:gap-3 lg:border-t lg:border-page lg:px-0 lg:pt-4")} style={{ paddingBottom: fill ? "calc(env(safe-area-inset-bottom, 0px) + 12px)" : "0px" }}>
        <Button className={cn("h-12 w-full text-base", w && "lg:order-2 lg:w-56")} disabled={save.isPending || !groupId} onClick={() => save.mutate(undefined)}>{eid ? "Save changes" : "Add expense"}</Button>
        {!eid && w && onCancel && <Button variant="soft" className="hidden h-12 w-40 text-base lg:order-1 lg:inline-flex" onClick={onCancel}>Cancel</Button>}
        {eid && <div className={cn("grid grid-cols-2 gap-2", w && "lg:order-1 lg:flex")}>
          <Button variant="soft" className="h-10" onClick={onCancel}>Cancel</Button>
          <Button variant="danger" className="h-10" disabled={del.isPending} onClick={() => confirm("Delete this expense? Balances will update.") && del.mutate(undefined)}>Delete</Button></div>}
      </div>
    </div>
  );
}
