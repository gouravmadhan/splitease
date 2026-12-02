import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { today, useSave } from "@/lib/hooks";
import { formatINR, rupeesToPaise } from "@/lib/money";
import type { Group, Member } from "@/lib/types";
import { Button, Field, Modal, inputCls } from "@/components/ui/ui";
import { DateField, SelectField } from "@/components/ui/fields";
import { toast } from "@/components/ui/toast";

export type Preset = { from: string; to: string; amountPaise: number } | null;
type Existing = { _id: string; fromMemberId: string; toMemberId: string; amountPaise: number; date: string; note?: string; fromName: string; toName: string };

/**
 * ONE settlement form for create and edit, used from Dashboard, History and the group's Settlements tab.
 * Pass settlementId to edit (every field is prefilled and the same record is updated); omit it to record a new payment.
 */
export default function SettlementModal({ groupId, open, onClose, preset = null, settlementId }: { groupId: string; open: boolean; onClose: () => void; preset?: Preset; settlementId?: string }) {
  const { data: gd } = useQuery({ queryKey: ["group", groupId], enabled: open, queryFn: () => api<{ group: Group; members: Member[] }>(`/groups/${groupId}`) });
  const { data: existing, error } = useQuery({ queryKey: ["settlement", settlementId], enabled: open && !!settlementId, queryFn: () => api<Existing>(`/settlements/${settlementId}`) });
  const ready = !!gd && (!settlementId || !!existing);
  return (
    <Modal open={open} onClose={onClose} title={settlementId ? "Edit payment" : "Record payment"}>
      {error ? <p className="py-6 text-center text-pay">{(error as Error).message}</p>
        : !ready ? <p className="py-10 text-center text-muted">Loading...</p>
        : <Form groupId={groupId} members={gd!.members} existing={existing} preset={preset} onClose={onClose} />}
    </Modal>
  );
}

function Form({ groupId, members, existing, preset, onClose }: { groupId: string; members: Member[]; existing?: Existing; preset: Preset; onClose: () => void }) {
  const editing = !!existing;
  const [from, setFrom] = useState(existing?.fromMemberId ?? preset?.from ?? members[0]?._id ?? "");
  const [to, setTo] = useState(existing?.toMemberId ?? preset?.to ?? members[1]?._id ?? "");
  const [amt, setAmt] = useState(existing ? String(existing.amountPaise / 100) : preset ? String(preset.amountPaise / 100) : "");
  const [date, setDate] = useState(existing ? existing.date.slice(0, 10) : today());
  const [note, setNote] = useState(existing?.note ?? "");
  const [key] = useState(() => crypto.randomUUID()); // a double-tapped Save cannot create two payments
  const [warn, setWarn] = useState("");

  // A person who is no longer an active member can still be on an old payment; keep them selectable.
  const former = [[existing?.fromMemberId, existing?.fromName], [existing?.toMemberId, existing?.toName]].filter(([id]) => id && !members.some((m) => m._id === id));
  const options = [...members.map((m) => ({ id: m._id, name: m.name })), ...former.map(([id, name]) => ({ id: id as string, name: `${name} (former)` }))];
  const same = !!from && from === to;

  const body = () => ({ fromMemberId: from, toMemberId: to, amountPaise: rupeesToPaise(amt || "0"), date, note });
  const save = useSave(() => editing
    ? api(`/settlements/${existing!._id}`, { method: "PATCH", body: JSON.stringify(body()) })
    : api(`/groups/${groupId}/settlements`, { method: "POST", body: JSON.stringify({ ...body(), idempotencyKey: key }) }),
    [], (r) => { toast(editing ? "Payment updated" : "Payment recorded"); if (r?.warning) { setWarn(r.warning); setTimeout(onClose, 1800); } else onClose(); });
  const del = useSave(() => api(`/settlements/${existing!._id}`, { method: "DELETE" }), [], () => { toast("Payment deleted"); onClose(); });

  const opt = (o: { id: string; name: string }) => <option key={o.id} value={o.id}>{o.name}</option>;
  return (
    <div className="space-y-4">
      <SelectField required label="Who paid" placeholder="Select payer" value={from} onChange={setFrom}>{options.map(opt)}</SelectField>
      <SelectField required label="Who received" placeholder="Select receiver" value={to} onChange={setTo}>{options.map(opt)}</SelectField>
      {same && <p role="alert" className="text-sm text-pay">Payer and receiver must be different people.</p>}
      <Field label="Amount in ₹ (partial is fine)"><input className={inputCls} inputMode="decimal" placeholder="e.g. 500" value={amt} onChange={(e) => setAmt(e.target.value)} /></Field>
      {!editing && preset && amt && <p className="text-sm text-muted">Remaining on this suggestion after this payment: <span className="font-semibold text-ink">{formatINR(Math.max(0, preset.amountPaise - rupeesToPaise(amt)))}</span></p>}
      <DateField label="Payment date" placeholder="Select payment date" value={date} onChange={setDate} />
      <Field label="Note (optional)"><input className={inputCls} placeholder="e.g. UPI payment" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      {warn && <p className="rounded-chip bg-pay-bg p-3 text-sm text-pay">Saved. {warn}</p>}
      {save.error && <p className="text-sm text-pay">{(save.error as Error).message}</p>}
      <Button className="w-full py-3" disabled={save.isPending || !from || !to || same || !amt} onClick={() => save.mutate(undefined)}>{editing ? "Save changes" : "Record payment"}</Button>
      {editing && <div className="grid grid-cols-2 gap-2">
        <Button variant="soft" onClick={onClose}>Cancel</Button>
        <Button variant="danger" disabled={del.isPending} onClick={() => confirm("Delete this payment? Balances will update.") && del.mutate(undefined)}>Delete</Button></div>}
    </div>
  );
}
