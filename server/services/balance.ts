/**
 * Balance = Share − Paid by them − (Advances given − Advances received) − Settlements paid + Settlements received
 * (+ = pays, − = receives).
 *
 * An advance is a direct transfer: the giver is owed that money by the receiver, so the giver's balance moves toward
 * "receives" and the receiver's toward "pays" by the same amount. It is never a shared expense, so shares are untouched.
 * Legacy advances (no recipient recorded) keep their old meaning, a contribution to the group pool, until a recipient is assigned.
 * Pure functions: nothing is stored, so nothing can be double counted.
 */
export type Ledger = {
  members: { id: string; name: string; isActive?: boolean }[];
  expenses: { amountPaise: number; paidBy: "member" | "pool"; paidByMemberId?: string; shares: { memberId: string; sharePaise: number }[] }[];
  advances: { memberId: string; toMemberId?: string; amountPaise: number }[];
  settlements: { fromMemberId: string; toMemberId: string; amountPaise: number }[];
};
export type MemberBalance = {
  memberId: string; name: string; sharePaise: number;
  advancePaise: number;          // NET advance given = given − received
  advanceGivenPaise: number; advanceReceivedPaise: number;
  paidPaise: number; settledOutPaise: number; settledInPaise: number; balancePaise: number;
};

export function computeBalances(l: Ledger) {
  const m = new Map<string, MemberBalance>();
  for (const x of l.members) m.set(x.id, { memberId: x.id, name: x.name, sharePaise: 0, advancePaise: 0, advanceGivenPaise: 0, advanceReceivedPaise: 0, paidPaise: 0, settledOutPaise: 0, settledInPaise: 0, balancePaise: 0 });
  const get = (id: string) => m.get(id) ?? (() => { throw new Error(`Unknown member ${id}`); })();
  let total = 0, poolSpent = 0, unassignedAdvances = 0;
  for (const e of l.expenses) {
    total += e.amountPaise;
    for (const s of e.shares) get(s.memberId).sharePaise += s.sharePaise;
    if (e.paidBy === "member" && e.paidByMemberId) get(e.paidByMemberId).paidPaise += e.amountPaise;
    else poolSpent += e.amountPaise;
  }
  for (const a of l.advances) {
    get(a.memberId).advanceGivenPaise += a.amountPaise;
    if (a.toMemberId) get(a.toMemberId).advanceReceivedPaise += a.amountPaise;
    else unassignedAdvances += a.amountPaise; // legacy record: no counterparty yet
  }
  for (const s of l.settlements) { get(s.fromMemberId).settledOutPaise += s.amountPaise; get(s.toMemberId).settledInPaise += s.amountPaise; }
  const active = new Set(l.members.filter((x) => x.isActive !== false).map((x) => x.id));
  const rows = [...m.values()].map((r) => {
    const net = r.advanceGivenPaise - r.advanceReceivedPaise;
    return { ...r, advancePaise: net, balancePaise: r.sharePaise - net - r.paidPaise - r.settledOutPaise + r.settledInPaise };
  }).filter((r) => active.has(r.memberId) || r.balancePaise !== 0);
  // Unspent legacy pool cash. With every advance assigned to a recipient and no pool expenses this is 0 and all balances add up to exactly 0.
  return { rows, poolRemainingPaise: unassignedAdvances - poolSpent, totalExpensesPaise: total };
}

/** Greedy: biggest payer pays biggest receiver. At most n−1 payments. Creditors left over are covered by pool cash. */
export function suggestSettlements(rows: { memberId: string; balancePaise: number }[]) {
  const debtors = rows.filter((r) => r.balancePaise > 0).map((r) => ({ id: r.memberId, amt: r.balancePaise }));
  const creditors = rows.filter((r) => r.balancePaise < 0).map((r) => ({ id: r.memberId, amt: -r.balancePaise }));
  const out: { fromMemberId: string; toMemberId: string; amountPaise: number }[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort((a, b) => b.amt - a.amt); creditors.sort((a, b) => b.amt - a.amt);
    const d = debtors[0], c = creditors[0], pay = Math.min(d.amt, c.amt);
    out.push({ fromMemberId: d.id, toMemberId: c.id, amountPaise: pay });
    d.amt -= pay; c.amt -= pay;
    if (!d.amt) debtors.shift();
    if (!c.amt) creditors.shift();
  }
  return out;
}
