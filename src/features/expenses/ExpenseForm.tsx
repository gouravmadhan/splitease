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
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { detectCategory } from "@/lib/categorize";

type Props = {
  expenseId?: string; groupId?: string; onDone: (groupId: string) => void; onCancel?: () => void;
  tone?: "page" | "sheet";   // page: sits on the page background (Add Expense screen). sheet: inside a dialog (quick edit)
  lockGroup?: boolean;       // opened from inside a group: show the group as a label instead of a picker
};

/** Add or edit an expense. In edit mode the group is taken from the expense itself. */
export default function ExpenseForm({ expenseId: eid, groupId: initial, onDone, onCancel, tone = "page", lockGroup }: Props) {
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
  const toggle = (id: string) => setParts((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]);

  const surface = tone === "sheet" ? "bg-page/50" : "bg-card";
  const field = cn(inputCls, surface, "py-2"); // later classes win over inputCls' own background / padding

  return (
    <div className="flex flex-col gap-2">
      {!eid && (lockGroup
        ? <p className="mx-auto max-w-full truncate rounded-full bg-pill px-3 py-0.5 text-xs font-semibold text-pill-fg">{gd?.group.emoji ?? "👥"} {gd?.group.name ?? ""}</p>
        : groups && <ChipSelect tone={tone} icon={<Layers size={12} />} label="Group" placeholder="Select group" value={groupId} onChange={setGid}
            options={groups.map((g) => ({ value: g._id, label: `${g.emoji ?? ""} ${g.name}`.trim() }))} />)}

      <div className="text-center">
        <AmountInput value={f.amount} onChange={(v) => setF((p) => ({ ...p, amount: v }))} />
        <p className="-mt-1 text-xs text-muted">Amount in ₹</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <ChipSelect tone={tone} icon={<Shapes size={12} />} label="Category" placeholder="Select" value={f.category}
          accent={autoCat ? <Sparkles size={11} aria-label="Auto-detected from the title" /> : undefined}
          options={CATEGORIES.map((c) => ({ value: c, label: c }))} onChange={(v) => { setCatTouched(true); setAutoCat(false); setF({ ...f, category: v }); }} />
        <ChipDate tone={tone} label="Date" placeholder="Select" value={f.date} today={today()} onChange={(v) => setF({ ...f, date: v })} />
        <ChipSelect tone={tone} icon={<Wallet size={12} />} label="Paid by" placeholder="Select" value={f.paidBy}
          options={[...members.map((m) => ({ value: m._id, label: m.name })), { value: "pool", label: "Advance pool" }]} onChange={(v) => setF({ ...f, paidBy: v })} />
      </div>

      <input className={field} placeholder="What was it for? (title)" aria-label="Title" value={f.title} onChange={(e) => onTitle(e.target.value)} />

      <div>
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="font-medium text-muted">Shared by {parts.length}{est && ` · ≈ ${est} each`}</span>
          <button type="button" className="text-sm font-semibold text-primary" onClick={() => setParts(parts.length === members.length ? [] : members.map((m) => m._id))}>{parts.length === members.length ? "Clear" : "Select all"}</button>
        </div>
        <div className="flex flex-wrap gap-1.5">{members.map((m) => (
          <button type="button" key={m._id} aria-pressed={parts.includes(m._id)} onClick={() => toggle(m._id)}
            className={cn("rounded-full px-3 py-1.5 text-sm font-medium", parts.includes(m._id) ? "bg-primary text-primary-fg" : cn(surface, "text-muted"))}>{m.name}</button>))}</div>
      </div>

      <input className={field} placeholder="Description (optional)" aria-label="Description" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />

      <NumPad onKey={press} tone={tone} />

      {save.error && <p className="text-sm text-pay">{(save.error as Error).message}</p>}
      {/* Actions stay pinned to the bottom of the screen (above the phone's system bar) however far the form is scrolled */}
      <div className={cn("sticky bottom-0 z-20 flex gap-2 pt-2", tone === "sheet" ? "-mx-5 bg-card px-5" : "-mx-4 bg-page px-4 md:mx-0 md:px-0")}
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 8px)" }}>
        {eid && <Button variant="danger" className="h-12 px-4" disabled={del.isPending} onClick={() => confirm("Delete this expense? Balances will update.") && del.mutate(undefined)}>Delete</Button>}
        {eid && <Button variant="soft" className="h-12 px-4" onClick={onCancel}>Cancel</Button>}
        <Button className="h-12 flex-1 text-base" disabled={save.isPending || !groupId} onClick={() => save.mutate(undefined)}>{eid ? "Save changes" : "Add expense"}</Button>
      </div>
    </div>
  );
}
