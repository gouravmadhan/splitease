import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Pencil, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { fmtDate, today, useSave } from "@/lib/hooks";
import { formatINR, rupeesToPaise } from "@/lib/money";
import type { Advance, Group, Member } from "@/lib/types";
import { Button, Field, Modal, inputCls } from "@/components/ui/ui";
import { DateField, SelectField } from "@/components/ui/fields";
import { toast } from "@/components/ui/toast";

type Form = { id?: string; by: string; to: string; amount: string; date: string; note: string };

/**
 * Advances are direct transfers: Given by -> Given to. This dialog adds, edits and deletes them.
 * Opened for one member it lists everything that member gave or received; opened without a member it lists the whole group.
 * Legacy records (no recipient) are flagged, and editing one asks for the missing recipient.
 */
export default function AdvanceModal({ groupId, open, memberId, editId, onClose }: { groupId: string; open: boolean; memberId?: string | null; editId?: string; onClose: () => void }) {
  const { data: gd } = useQuery({ queryKey: ["group", groupId], enabled: open, queryFn: () => api<{ group: Group; members: Member[] }>(`/groups/${groupId}`) });
  const members = gd?.members ?? [];
  const { data: list = [] } = useQuery({
    queryKey: ["advances", groupId, memberId ?? "all"], enabled: open,
    queryFn: () => api<Advance[]>(`/groups/${groupId}/advances${memberId ? `?memberId=${memberId}` : ""}`),
  });
  const blank = (): Form => ({ by: memberId ?? "", to: "", amount: "", date: today(), note: "" });
  const [f, setF] = useState<Form>(blank);
  const [key, setKey] = useState(() => crypto.randomUUID()); // guards against a double-tapped Save
  const reset = () => { setF(blank()); setKey(crypto.randomUUID()); };

  const body = () => JSON.stringify({ memberId: f.by, toMemberId: f.to, amountPaise: rupeesToPaise(f.amount || "0"), date: f.date, note: f.note });
  const save = useSave(() => f.id
    ? api(`/advances/${f.id}`, { method: "PATCH", body: body() })
    : api(`/groups/${groupId}/advances`, { method: "POST", body: JSON.stringify({ ...JSON.parse(body()), idempotencyKey: key }) }),
    [], () => { toast(f.id ? "Advance updated" : "Advance recorded"); if (editId) onClose(); else reset(); });
  const del = useSave((id: string) => api(`/advances/${id}`, { method: "DELETE" }), [], () => { toast("Advance deleted"); if (editId) onClose(); });

  const who = members.find((m) => m._id === memberId);
  // A person who is no longer an active member can still appear on an old record, so keep them selectable while editing it.
  const names = new Map<string, string>(); list.forEach((a) => { names.set(String(a.memberId), a.givenByName); if (a.toMemberId) names.set(String(a.toMemberId), a.givenToName ?? ""); });
  const options = [...members.map((m) => ({ id: m._id, name: m.name })), ...[f.by, f.to].filter((id) => id && !members.some((m) => m._id === id)).map((id) => ({ id, name: `${names.get(id) ?? "Former member"} (former)` }))];
  const same = !!f.by && f.by === f.to;
  const ready = !!f.by && !!f.to && !same && !!f.amount;

  const given = memberId ? list.filter((a) => String(a.memberId) === memberId).reduce((t, a) => t + a.amountPaise, 0) : 0;   // display-only sums
  const received = memberId ? list.filter((a) => a.toMemberId && String(a.toMemberId) === memberId).reduce((t, a) => t + a.amountPaise, 0) : 0;

  const startEdit = (a: Advance) => {
    setF({ id: a._id, by: String(a.memberId), to: a.toMemberId ? String(a.toMemberId) : "", amount: String(a.amountPaise / 100), date: a.date.slice(0, 10), note: a.note ?? "" });
    setTimeout(() => document.getElementById("advance-form")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 0);
  };
  // Opened from a transaction row: jump straight into editing that one advance.
  const started = useRef(false);
  useEffect(() => { const a = editId ? list.find((x) => x._id === editId) : undefined; if (a && !started.current) { started.current = true; startEdit(a); } }); // eslint-disable-line
  const opt = (m: { id: string; name: string }) => <option key={m.id} value={m.id}>{m.name}</option>;

  return (
    <Modal open={open} onClose={onClose} title={editId ? "Edit advance" : who ? `${who.name}: advances` : "Advances"}>
      <div className="space-y-4">
        {memberId && !editId && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-chip bg-page/50 p-3"><p className="text-xs text-muted">Given</p><p className="font-bold">{formatINR(given)}</p></div>
            <div className="rounded-chip bg-page/50 p-3"><p className="text-xs text-muted">Received</p><p className="font-bold">{formatINR(received)}</p></div>
            <div className="rounded-chip bg-receive-bg p-3 text-receive"><p className="text-xs">Net given</p><p className="font-bold">{formatINR(given - received)}</p></div>
          </div>)}

        <div id="advance-form" className="space-y-3 rounded-chip bg-page/40 p-3">
          {!editId && <p className="text-sm font-semibold">{f.id ? "Edit advance" : "Record an advance"}</p>}
          {editId && !f.id && <p className="py-4 text-center text-sm text-muted">Loading...</p>}
          <SelectField required label="Given by" placeholder="Select who gave" value={f.by} onChange={(v) => setF({ ...f, by: v })}>{options.map(opt)}</SelectField>
          <SelectField required label="Given to" placeholder="Select who received" value={f.to} onChange={(v) => setF({ ...f, to: v })}>{options.map(opt)}</SelectField>
          {same && <p role="alert" className="text-sm text-pay">Given by and given to must be different people.</p>}
          {f.id && !f.to && <p className="text-sm text-pay">This is an older record with no recipient. Choose who received it.</p>}
          <Field label="Amount in ₹"><input className={inputCls} inputMode="decimal" placeholder="e.g. 1000" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <DateField label="Advance date" placeholder="Select advance date" value={f.date} onChange={(v) => setF({ ...f, date: v })} />
          <Field label="Description (optional)"><input className={inputCls} placeholder="e.g. Cash for the trip" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          {save.error && <p className="text-sm text-pay">{(save.error as Error).message}</p>}
          <div className="flex gap-2">
            <Button className="flex-1" disabled={save.isPending || !ready} onClick={() => save.mutate(undefined)}>{f.id ? "Save changes" : "Add advance"}</Button>
            {f.id && <Button variant="soft" onClick={editId ? onClose : reset}>Cancel</Button>}
            {f.id && editId && <Button variant="danger" disabled={del.isPending} onClick={() => confirm("Delete this advance? Balances will update.") && del.mutate(f.id!)}>Delete</Button>}
          </div>
        </div>

        {!editId && <ul className="divide-y divide-line">
          {list.map((a) => (
            <li key={a._id} className="flex items-center gap-2 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 font-medium">
                  <span>{a.givenByName}</span><ArrowRight size={14} className="shrink-0 text-muted" aria-label="to" /><span>{a.givenToName ?? "No recipient"}</span>
                  {a.legacy && <span className="rounded-full bg-pay-bg px-2 py-0.5 text-xs font-semibold text-pay">Recipient missing</span>}
                </p>
                <p className="truncate text-xs text-muted">{fmtDate(a.date)}{a.note ? `, ${a.note}` : ""}</p>
              </div>
              <p className="font-bold">{formatINR(a.amountPaise)}</p>
              <button aria-label={a.legacy ? "Assign recipient" : "Edit advance"} onClick={() => startEdit(a)} className="grid h-9 w-9 place-items-center rounded-full text-muted"><Pencil size={16} /></button>
              <button aria-label="Delete advance" onClick={() => confirm("Delete this advance? Balances will update.") && del.mutate(a._id)} className="grid h-9 w-9 place-items-center rounded-full text-pay"><Trash2 size={16} /></button>
            </li>))}
          {!list.length && <li className="py-4 text-center text-sm text-muted">No advances yet.</li>}
        </ul>}
      </div>
    </Modal>
  );
}
