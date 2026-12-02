import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Merge, Pencil, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { fmtDate, today, useSave } from "@/lib/hooks";
import { formatINR, rupeesToPaise } from "@/lib/money";
import type { Balances } from "@/lib/types";
import { BalanceBadge, Card, Switch } from "@/components/ui/extra";
import { Button, Field, Modal, inputCls } from "@/components/ui/ui";
import { SelectField } from "@/components/ui/fields";
import AdvanceModal from "@/features/groups/AdvanceModal";
import SettlementModal, { type Preset } from "@/features/settlements/SettlementModal";
import TransactionEditor from "@/features/transactions/TransactionEditor";

const useBalances = (g: string) => useQuery({ queryKey: ["balances", g], queryFn: () => api<Balances>(`/groups/${g}/balances`) });

export function BalancesView({ groupId, onOpenSettle }: { groupId: string; onOpenSettle?: () => void }) {
  const { data } = useBalances(groupId);
  const [fix, setFix] = useState(false);
  if (!data) return <p className="text-muted">Loading...</p>;
  return (
    <div className="space-y-3">
      {data.legacyAdvances.count > 0 && (
        <Card className="space-y-2 bg-pay-bg text-pay">
          <p className="font-semibold">{data.legacyAdvances.count} advance{data.legacyAdvances.count === 1 ? " has" : "s have"} no recipient</p>
          <p className="text-sm">{formatINR(data.legacyAdvances.totalPaise)} is sitting in the advance pool instead of on a member's balance, so settlements cannot include it yet. Choose who received each one.</p>
          <Button variant="danger" onClick={() => setFix(true)}>Assign recipients</Button>
        </Card>)}
      <Card>
        <ul className="divide-y divide-line">{data.rows.map((r) => (
          <li key={r.memberId} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1"><p className="font-medium">{r.name}</p>
              <p className="text-xs text-muted">Share {formatINR(r.sharePaise)}, net advance {formatINR(r.advancePaise)}, paid {formatINR(r.paidPaise)}</p></div>
            <BalanceBadge paise={r.balancePaise} />
          </li>))}
          {!data.rows.length && <li className="py-4 text-center text-sm text-muted">Add members to see balances.</li>}</ul>
      </Card>
      {data.rows.some((r) => r.balancePaise !== 0) && (onOpenSettle
        ? <Button variant="soft" className="w-full py-3" onClick={onOpenSettle}><Merge size={16} /> Simplify debts ({data.plan.simplifiedCount} payment{data.plan.simplifiedCount === 1 ? "" : "s"})</Button>
        : <Link to={`/settlements?g=${groupId}`} className="flex items-center justify-center gap-2 rounded-chip bg-pill py-3 text-sm font-semibold text-pill-fg"><Merge size={16} /> Simplify debts ({data.plan.simplifiedCount} payment{data.plan.simplifiedCount === 1 ? "" : "s"})</Link>)}
      {data.poolRemainingPaise !== 0 && <Card className="bg-pill text-pill-fg"><p className="text-sm">Pool cash remaining</p><p className="text-2xl font-bold">{formatINR(data.poolRemainingPaise)}</p>
        <p className="text-xs opacity-80">Unspent advances. The holder returns this to the people who get money.</p></Card>}
      <p className="px-2 text-xs text-muted">Balance = share − net advance given − paid by them − settlements paid + settlements received. Net advance = advances given − advances received. Pays means they owe; Gets means they receive.</p>
      {fix && <AdvanceModal key="fix" groupId={groupId} open memberId={null} onClose={() => setFix(false)} />}
    </div>
  );
}

export function SettlementsView({ groupId }: { groupId: string }) {
  const { data } = useBalances(groupId);
  const [simplify, setSimplify] = useState(() => { try { return localStorage.getItem("simplifyDebts") !== "off"; } catch { return true; } });
  const flip = () => { const v = !simplify; setSimplify(v); try { localStorage.setItem("simplifyDebts", v ? "on" : "off"); } catch {} };
  const [dlg, setDlg] = useState<{ preset: Preset } | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const del = useSave((id: string) => api(`/settlements/${id}`, { method: "DELETE" }));
  if (!data) return <p className="text-muted">Loading...</p>;
  const people = data.rows.map((r) => ({ id: r.memberId, name: r.name }));
  const list = simplify ? data.simplified : data.suggestions;
  const { plan } = data;
  const saved = plan.standardCount - plan.simplifiedCount;
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div><h2 className="font-semibold">Simplify debts</h2>
            <p className="text-xs text-muted">{simplify ? "Fewest possible payments" : "Standard plan (largest pays largest)"}</p></div>
          <Switch on={simplify} onChange={flip} label="Simplify debts" />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-chip bg-page/50 p-3"><p className="text-xs text-muted">To settle</p><p className="font-bold">{formatINR(plan.totalToSettlePaise)}</p></div>
          <div className="rounded-chip bg-page/50 p-3"><p className="text-xs text-muted">Payments</p><p className="font-bold">{list.length}</p></div>
          <div className="rounded-chip bg-page/50 p-3"><p className="text-xs text-muted">Settled so far</p><p className="font-bold">{formatINR(plan.settledPaise)}</p></div>
        </div>
        {simplify && saved > 0 && <p className="mt-3 text-sm font-medium text-receive">Saves {saved} payment{saved === 1 ? "" : "s"}: {plan.standardCount} in the standard plan, {plan.simplifiedCount} simplified.</p>}
        {!simplify && saved > 0 && <p className="mt-3 text-sm text-muted">Turn on Simplify debts to cut this from {plan.standardCount} to {plan.simplifiedCount} payments.</p>}
        {data.poolRemainingPaise > 0 && <p className="mt-2 text-xs text-muted">{formatINR(data.poolRemainingPaise)} of unspent advances is returned from the advance pool and is not part of these payments.</p>}
      </Card>
      <Card>
        <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Suggested payments</h2>
          <Button variant="soft" disabled={people.length < 2} onClick={() => setDlg({ preset: null })}>Record payment</Button></div>
        <p className="mb-1 text-xs text-muted">Suggestions only. Nothing is recorded until you confirm each payment.</p>
        {!list.length && <p className="py-4 text-center text-sm text-muted">Everyone is settled.</p>}
        <ul className="divide-y divide-line">{list.map((s) => (
          <li key={s.fromMemberId + s.toMemberId} className="flex items-center gap-3 py-3"><p className="min-w-0 flex-1"><span className="font-medium">{s.fromName}</span> pays <span className="font-medium">{s.toName}</span>
            <span className="block font-bold text-pay">{formatINR(s.amountPaise)}</span></p>
            <Button onClick={() => setDlg({ preset: { from: s.fromMemberId, to: s.toMemberId, amountPaise: s.amountPaise } })}>Record</Button></li>))}</ul>
      </Card>
      <Card><h2 className="mb-2 font-semibold">Settlement history</h2>
        {!data.settlements.length && <p className="py-3 text-center text-sm text-muted">No payments recorded.</p>}
        <ul className="space-y-0.5">{data.settlements.map((s) => (
          <li key={s._id}><div role="button" tabIndex={0} aria-label={`Edit payment from ${s.fromName} to ${s.toName}`} onClick={() => setEditId(s._id)}
            onKeyDown={(k) => (k.key === "Enter" || k.key === " ") && (k.preventDefault(), setEditId(s._id))}
            className="-mx-2 flex cursor-pointer items-center gap-3 rounded-chip px-2 py-3 transition-colors hover:bg-page/60">
            <div className="min-w-0 flex-1"><p className="truncate">{s.fromName} paid {s.toName}</p><p className="text-xs text-muted">{fmtDate(s.date)}{s.note ? `, ${s.note}` : ""}</p></div>
            <p className="font-bold">{formatINR(s.amountPaise)}</p>
            <button aria-label="Edit settlement" onClick={(e) => { e.stopPropagation(); setEditId(s._id); }} className="grid h-9 w-9 place-items-center rounded-full text-muted"><Pencil size={16} /></button>
            <button aria-label="Delete settlement" onClick={(e) => { e.stopPropagation(); confirm("Delete this payment? Balances will update.") && del.mutate(s._id); }} className="grid h-9 w-9 place-items-center rounded-full text-pay"><Trash2 size={16} /></button>
          </div></li>))}</ul></Card>
      {dlg && <SettlementModal key={JSON.stringify(dlg.preset)} groupId={groupId} open onClose={() => setDlg(null)} preset={dlg.preset} />}
      <TransactionEditor target={editId ? { type: "settlement", id: editId, groupId } : null} onClose={() => setEditId(null)} />
    </div>
  );
}
