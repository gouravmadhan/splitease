import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import ExpenseForm from "@/features/expenses/ExpenseForm";
import StickyHeader from "@/components/ui/StickyHeader";
import { closeTarget, groupExpensesUrl, returnTarget } from "@/lib/nav";

export default function AddExpense() {
  const { eid } = useParams(); const [sp] = useSearchParams(); const nav = useNavigate();
  const { state } = useLocation();
  const back = returnTarget(sp, state), closeTo = closeTarget(sp, state), fromGroup = sp.get("from") === "group" && !!sp.get("g");
  return (
    // The same box as the edit dialog: rounded top, header inside it, content below. On a phone it spans the full width and the full height.
    <div className="-mx-4 flex flex-1 flex-col rounded-t-card bg-card md:mx-auto md:w-full md:max-w-lg md:flex-none md:rounded-card lg:max-w-none">
      <StickyHeader inCard title={eid ? "Edit expense" : "New expense"} closeTo={closeTo} closeLabel={fromGroup ? "Close and return to group" : "Close and go back"} />
      <div className="flex flex-1 flex-col px-5 pt-3 lg:px-8 lg:pt-5">
        <ExpenseForm expenseId={eid} groupId={sp.get("g") ?? undefined} lockGroup={fromGroup} fill onDone={(g) => nav(eid ? groupExpensesUrl(g) : back, { replace: true })} onCancel={() => nav(-1)} />
      </div>
    </div>
  );
}
