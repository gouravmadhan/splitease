import { useState } from "react";
import { api } from "@/lib/api";
import { useSave } from "@/lib/hooks";
import { rupeesToPaise } from "@/lib/money";
import type { Member } from "@/lib/types";
import { Button, Field, Modal, inputCls } from "@/components/ui/ui";
import { SelectField } from "@/components/ui/fields";

export default function MemberForm({ open, onClose, groupId, member, others = [] }: { open: boolean; onClose: () => void; groupId: string; member?: Member; others?: Member[] }) {
  const [f, setF] = useState({ name: member?.name ?? "", contact: member?.contact ?? "", notes: member?.notes ?? "", advance: "", advTo: "" });
  const [key] = useState(() => crypto.randomUUID()); // guards against double submit
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = useSave(async () => {
    const body = { name: f.name, contact: f.contact || undefined, notes: f.notes || undefined };
    if (member) return api(`/members/${member._id}`, { method: "PATCH", body: JSON.stringify(body) });
    const advancePaise = f.advance ? rupeesToPaise(f.advance) : 0;
    return api(`/groups/${groupId}/members`, { method: "POST", body: JSON.stringify({ ...body, advancePaise, advanceToMemberId: f.advTo || undefined, idempotencyKey: key }) });
  }, [["group"], ["groups"]], () => { setF({ name: "", contact: "", notes: "", advance: "", advTo: "" }); onClose(); });
  return (
    <Modal open={open} onClose={onClose} title={member ? "Edit member" : "Add member"}>
      <div className="space-y-4">
        <Field label="Name"><input className={inputCls} placeholder="e.g. Rahul" value={f.name} onChange={set("name")} autoFocus /></Field>
        <Field label="Contact (optional)"><input className={inputCls} value={f.contact} onChange={set("contact")} inputMode="tel" placeholder="Phone number or email" /></Field>
        {!member && <Field label="Initial advance in ₹ (optional)"><input className={inputCls} value={f.advance} onChange={set("advance")} inputMode="decimal" disabled={!others.length} placeholder={others.length ? "e.g. 5000" : "Add another member first"} /></Field>}
        {!member && !!f.advance && <SelectField required label="Advance given to" placeholder="Select who received it" value={f.advTo} onChange={(v) => setF({ ...f, advTo: v })}>{others.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}</SelectField>}
        <Field label="Notes (optional)"><input className={inputCls} placeholder="Anything worth remembering" value={f.notes} onChange={set("notes")} /></Field>
        {save.error && <p className="text-sm text-pay">{(save.error as Error).message}</p>}
        <Button className="w-full py-3" disabled={save.isPending || (!member && !!f.advance && !f.advTo)} onClick={() => save.mutate(undefined)}>{member ? "Save changes" : "Add member"}</Button>
      </div>
    </Modal>
  );
}
