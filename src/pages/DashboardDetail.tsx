import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQueries } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { fmtDate, useGroups } from "@/lib/hooks";
import { formatINR } from "@/lib/money";
import type { DashboardDetail as DashboardDetailType } from "@/lib/nav";
import type { Balances, Group, MemberSummary } from "@/lib/types";
import { Card } from "@/components/ui/extra";

type IdentifiedGroup = Group & { meMemberId: string };
type GroupDetail =
  | { kind: "paid"; groupId: string; summary: MemberSummary }
  | { kind: "balance"; groupId: string; balances: Balances };

const TITLES: Record<DashboardDetailType, string> = {
  paid: "Paid by me",
  owe: "I owe",
  owed: "Owed to me",
};

const isDashboardDetail = (value: string): value is DashboardDetailType =>
  value === "paid" || value === "owe" || value === "owed";

export default function DashboardDetail() {
  const { metric: param = "" } = useParams();
  const metric = isDashboardDetail(param) ? param : null;
  const [sp] = useSearchParams();
  const groupId = sp.get("groupId");
  const { data: groups, error: groupsError, isLoading: groupsLoading } = useGroups();
  const scopedGroups = groups?.filter((g) => !groupId || g._id === groupId) ?? [];
  const groupsWithMe = scopedGroups.filter((g): g is IdentifiedGroup => !!g.meMemberId);
  const queries = useQueries({
    queries: groupsWithMe.map((group) => ({
      queryKey: ["dashboard-detail", metric, group._id, group.meMemberId],
      queryFn: async (): Promise<GroupDetail> => {
        if (metric === "paid") {
          const summary = await api<MemberSummary>(`/groups/${encodeURIComponent(group._id)}/member-summary?memberId=${encodeURIComponent(group.meMemberId)}`);
          return { kind: "paid", groupId: group._id, summary };
        }
        const balances = await api<Balances>(`/groups/${encodeURIComponent(group._id)}/balances`);
        return { kind: "balance", groupId: group._id, balances };
      },
      enabled: !!metric,
    })),
  });

  if (!metric) return <div className="space-y-4"><Link to="/" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} /> Dashboard</Link><p className="rounded-card bg-card p-5">Unknown dashboard detail page.</p></div>;
  if (groupsError) return <div className="space-y-4"><Link to="/" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} /> Dashboard</Link><p className="rounded-card bg-pay-bg p-4 text-pay">{(groupsError as Error).message}</p></div>;
  if (groupsLoading || !groups) return <p className="text-muted">Loading...</p>;
  if (groupId && !scopedGroups.length) return <div className="space-y-4"><Link to="/" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} /> Dashboard</Link><p className="rounded-card bg-card p-5">This group is no longer available.</p></div>;

  const queryError = queries.find((q) => q.error)?.error;
  if (queryError) return <div className="space-y-4"><Link to="/" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} /> Dashboard</Link><p className="rounded-card bg-pay-bg p-4 text-pay">{(queryError as Error).message}</p></div>;
  if (queries.some((q) => q.isLoading)) return <p className="text-muted">Loading...</p>;

  const details = queries.flatMap((q) => q.data ? [q.data] : []);
  const detailByGroup = new Map(details.map((d) => [d.groupId, d]));
  const detailError = details.find((d) => d.kind === "paid" && !d.summary.detail);
  if (detailError) return <div className="space-y-4"><Link to="/" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} /> Dashboard</Link><p className="rounded-card bg-pay-bg p-4 text-pay">Could not load your details for {scopedGroups.find((g) => g._id === detailError.groupId)?.name ?? "this group"}.</p></div>;

  const totalPaise = groupsWithMe.reduce((total, group) => {
    const detail = detailByGroup.get(group._id);
    if (!detail) return total;
    if (detail.kind === "paid") {
      const member = detail.summary.detail?.member;
      if (!member) return total;
      return total + member.paidPaise + member.advancePaise;
    }
    const balance = detail.balances.rows.find((row) => row.memberId === group.meMemberId)?.balancePaise ?? 0;
    return total + (metric === "owe" ? Math.max(0, balance) : Math.max(0, -balance));
  }, 0);
  const missingMe = scopedGroups.filter((g) => !g.meMemberId);
  const hasPaidRecords = details.some((detail) => detail.kind === "paid" && !!detail.summary.detail &&
    (detail.summary.detail.lines.some((line) => line.paidPaise > 0) || detail.summary.detail.advances.length > 0));

  return (
    <div className="space-y-4">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} /> Dashboard</Link>
      <div>
        <h1 className="text-2xl font-bold">{TITLES[metric]}</h1>
        <p className="text-sm text-muted">{groupId ? scopedGroups[0]?.name : "Across all groups"}</p>
      </div>
      <Card className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted">{metric === "paid" ? "Paid and net advances" : "Total balance"}</span>
        <span className="text-xl font-bold">{formatINR(totalPaise)}</span>
      </Card>

      {!!missingMe.length && <Card className="text-sm text-muted">
        Personal totals are not set for: {missingMe.map((g) => g.name).join(", ")}. Choose “You are” in each group to include it.
      </Card>}
      {!groupsWithMe.length && <Card className="py-6 text-center text-sm text-muted">Choose “You are” in a group to see your personal details.</Card>}

      {metric === "paid" ? groupsWithMe.map((group) => {
        const detail = detailByGroup.get(group._id);
        if (!detail || detail.kind !== "paid" || !detail.summary.detail) return null;
        return <PaidGroup key={group._id} group={group} member={detail.summary.detail.member} lines={detail.summary.detail.lines} advances={detail.summary.detail.advances} />;
      }) : groupsWithMe.map((group) => {
        const detail = detailByGroup.get(group._id);
        if (!detail || detail.kind !== "balance") return null;
        const member = detail.balances.rows.find((row) => row.memberId === group.meMemberId);
        if (!member) return null;
        const balance = metric === "owe" ? member.balancePaise : -member.balancePaise;
        if (balance <= 0) return null;
        const names = new Map(detail.balances.rows.map((row) => [row.memberId, row.name]));
        const payments = detail.balances.simplified.filter((p) => metric === "owe" ? p.fromMemberId === group.meMemberId : p.toMemberId === group.meMemberId);
        return <BalanceGroup key={group._id} group={group} member={member} amountPaise={balance} metric={metric} names={names} payments={payments} />;
      })}
      {groupsWithMe.length > 0 && (metric === "paid" ? !hasPaidRecords : totalPaise === 0) && <Card className="py-6 text-center text-sm text-muted">{metric === "paid" ? "No expenses paid or advances recorded." : "No balance in this category."}</Card>}
    </div>
  );
}

function PaidGroup({ group, member, lines, advances }: {
  group: Group;
  member: NonNullable<MemberSummary["detail"]>["member"];
  lines: NonNullable<MemberSummary["detail"]>["lines"];
  advances: NonNullable<MemberSummary["detail"]>["advances"];
}) {
  const paidLines = lines.filter((line) => line.paidPaise > 0);
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{group.name}</h2>
        <span className="font-bold">{formatINR(member.paidPaise + member.advancePaise)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-chip bg-page/50 p-3"><p className="text-xs text-muted">Expenses paid</p><p className="font-semibold">{formatINR(member.paidPaise)}</p></div>
        <div className="rounded-chip bg-page/50 p-3"><p className="text-xs text-muted">Net advances</p><p className="font-semibold">{formatINR(member.advancePaise)}</p></div>
      </div>
      {!!paidLines.length && <div>
        <h3 className="mb-1 text-sm font-medium">Expenses</h3>
        <ul className="divide-y divide-line">{paidLines.map((line) => <li key={line.id} className="flex items-center gap-3 py-2 text-sm">
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{line.title}</span><span className="text-xs text-muted">{fmtDate(line.date)}, {line.category}</span></span>
          <span className="font-semibold">{formatINR(line.paidPaise)}</span>
        </li>)}</ul>
      </div>}
      {!!advances.length && <div>
        <h3 className="mb-1 text-sm font-medium">Advances</h3>
        <ul className="divide-y divide-line">{advances.map((advance) => <li key={advance.id} className="flex items-center gap-3 py-2 text-sm">
          <span className="min-w-0 flex-1"><span className="block truncate">{advance.direction === "given" ? `Given to ${advance.otherName}` : `Received from ${advance.otherName}`}</span>
            <span className="text-xs text-muted">{fmtDate(advance.date)}{advance.note ? `, ${advance.note}` : ""}</span></span>
          <span className="font-semibold">{advance.direction === "given" ? "+" : "−"}{formatINR(advance.amountPaise)}</span>
        </li>)}</ul>
      </div>}
    </Card>
  );
}

function BalanceGroup({ group, member, amountPaise, metric, names, payments }: {
  group: Group;
  member: Balances["rows"][number];
  amountPaise: number;
  metric: "owe" | "owed";
  names: Map<string, string>;
  payments: Balances["simplified"];
}) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><h2 className="truncate font-semibold">{group.name}</h2><p className="text-xs text-muted">{member.name}</p></div>
        <span className="font-bold">{formatINR(amountPaise)}</span>
      </div>
      <p className="text-xs text-muted">Expense share {formatINR(member.sharePaise)} · Paid {formatINR(member.paidPaise)} · Net advances {formatINR(member.advancePaise)} · Settlements paid {formatINR(member.settledOutPaise)} · received {formatINR(member.settledInPaise)}</p>
      <div>
        <h3 className="mb-1 text-sm font-medium">Suggested settlement splits</h3>
        {payments.length ? <ul className="divide-y divide-line">{payments.map((payment) => <li key={payment.fromMemberId + payment.toMemberId} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span>{metric === "owe" ? `You pay ${names.get(payment.toMemberId) ?? "a member"}` : `${names.get(payment.fromMemberId) ?? "A member"} pays you`}</span>
          <span className="font-semibold">{formatINR(payment.amountPaise)}</span>
        </li>)}</ul> : <p className="text-xs text-muted">No member-to-member payment is suggested for this balance.</p>}
        <p className="mt-2 text-xs text-muted">Suggested splits are a settlement plan, not direct one-to-one debts.</p>
      </div>
    </Card>
  );
}
