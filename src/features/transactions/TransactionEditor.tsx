import ExpenseEditSheet from "@/features/expenses/ExpenseEditSheet";
import SettlementModal from "@/features/settlements/SettlementModal";
import AdvanceModal from "@/features/groups/AdvanceModal";

export type TxTarget = { type: "expense" | "settlement" | "advance"; id: string; groupId: string };

/**
 * The single place that decides which editor opens for a transaction. Dashboard, History and the Settlements tab all use it,
 * so the forms, validation and save logic are identical everywhere and the right record type is always the one updated.
 */
export default function TransactionEditor({ target, onClose }: { target: TxTarget | null; onClose: () => void }) {
  if (!target) return null;
  const key = `${target.type}:${target.id}`;
  switch (target.type) {
    case "expense": return <ExpenseEditSheet key={key} expenseId={target.id} onClose={onClose} />;
    case "settlement": return <SettlementModal key={key} groupId={target.groupId} open settlementId={target.id} onClose={onClose} />;
    case "advance": return <AdvanceModal key={key} groupId={target.groupId} open memberId={null} editId={target.id} onClose={onClose} />;
  }
}
