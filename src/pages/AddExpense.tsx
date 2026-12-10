import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import ExpenseForm from "@/features/expenses/ExpenseForm";
import StickyHeader from "@/components/ui/StickyHeader";
import { closeTarget, groupExpensesUrl } from "@/lib/nav";

export default function AddExpense() {
  const { eid } = useParams(); const [sp] = useSearchParams(); const nav = useNavigate();
  const back = closeTarget(sp), fromGroup = back !== "/";
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-1 md:max-w-lg">
      <StickyHeader compact title={eid ? "Edit expense" : "New expense"} closeTo={back} closeLabel={fromGroup ? "Close and return to group expenses" : "Close and go to dashboard"} />
      <ExpenseForm expenseId={eid} groupId={sp.get("g") ?? undefined} lockGroup={fromGroup} onDone={(g) => nav(groupExpensesUrl(g))} onCancel={() => nav(-1)} />
    </div>
  );
}
