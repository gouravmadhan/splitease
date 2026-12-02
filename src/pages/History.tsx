import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, PiggyBank, Receipt } from "lucide-react";
import { api } from "@/lib/api";
import { fmtDate, useGroups } from "@/lib/hooks";
import { formatINR } from "@/lib/money";
import { CATEGORIES, type HistoryItem, type Member } from "@/lib/types";
import { Card, GroupSelect, TxBadge } from "@/components/ui/extra";
import TransactionEditor, { type TxTarget } from "@/features/transactions/TransactionEditor";
import { DateField, SelectField } from "@/components/ui/fields";

const ICON = { expense: Receipt, advance: PiggyBank, settlement: ArrowLeftRight };
export default function History() {
  const { data: groups } = useGroups();
  const [f, setF] = useState({ groupId: "", memberId: "", type: "", category: "", from: "", to: "" });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data } = useQuery({ queryKey: ["history", qs], queryFn: () => api<HistoryItem[]>(`/history?${qs}`) });
  const { data: gd } = useQuery({ queryKey: ["group", f.groupId], enabled: !!f.groupId, queryFn: () => api<{ members: Member[] }>(`/groups/${f.groupId}`) });
  const [target, setTarget] = useState<TxTarget | null>(null);
  const upd = (k: string) => (v: string) => setF({ ...f, [k]: v, ...(k === "groupId" ? { memberId: "" } : {}) });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Transaction history</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <GroupSelect all groups={groups ?? []} value={f.groupId} onChange={upd("groupId")} />
        <SelectField label="Member" placeholder={f.groupId ? "All members" : "Select a group first"} value={f.memberId} onChange={upd("memberId")} disabled={!f.groupId}>
          {gd?.members.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</SelectField>
        <SelectField label="Transaction type" placeholder="All types" value={f.type} onChange={upd("type")}>
          <option value="expense">Expenses</option><option value="advance">Advances</option><option value="settlement">Settlements</option></SelectField>
        <SelectField label="Category" placeholder="All categories" value={f.category} onChange={upd("category")}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</SelectField>
        <DateField clearable label="From date" placeholder="Select from date" value={f.from} onChange={upd("from")} />
        <DateField clearable label="To date" placeholder="Select to date" value={f.to} onChange={upd("to")} />
      </div>
      <Card>{data && !data.length && <p className="py-6 text-center text-sm text-muted">No transactions match these filters.</p>}
        <ul className="space-y-0.5">{data?.map((r) => { const I = ICON[r.type]; const open = () => setTarget({ type: r.type, id: r.id, groupId: r.groupId }); return (
          <li key={r.type + r.id}><div role="button" tabIndex={0} aria-label={`Edit ${r.title}`} onClick={open} onKeyDown={(k) => (k.key === "Enter" || k.key === " ") && (k.preventDefault(), open())}
            className="-mx-2 flex cursor-pointer items-center gap-3 rounded-chip px-2 py-3 transition-colors hover:bg-page/60 focus-visible:bg-page/60">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-pill text-pill-fg"><I size={18} /></span>
            <div className="min-w-0 flex-1"><p className="flex items-center gap-2"><TxBadge type={r.type} /><span className="truncate font-medium">{r.title}</span></p>
              <p className="truncate text-xs text-muted">{r.groupName}, {fmtDate(r.date)}{r.detail ? `, ${r.detail}` : ""}</p></div>
            <p className="font-bold">{formatINR(r.amountPaise)}</p></div></li>); })}</ul></Card>
      <TransactionEditor target={target} onClose={() => setTarget(null)} />
    </div>
  );
}
