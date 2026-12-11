export const GROUP_TABS = { members: "Members", expenses: "Expenses", "member-expenses": "Member Expenses", balances: "Balances", settle: "Settle" } as const;
export type GroupTab = (typeof GROUP_TABS)[keyof typeof GROUP_TABS];

/** ?tab=expenses -> "Expenses". Unknown or missing means the default tab. */
export const tabFromParam = (p: string | null): GroupTab => (p && (GROUP_TABS as Record<string, GroupTab>)[p]) || "Expenses";

/** Link used by a group's own "Add expense" button. It records WHERE the form was opened from. */
export const addExpenseUrl = (groupId: string) => `/expenses/new?g=${encodeURIComponent(groupId)}&from=group`;

/** The group's Expenses section. */
export const groupExpensesUrl = (groupId: string) => `/groups/${encodeURIComponent(groupId)}?tab=expenses`;

/**
 * Where the close (X) button goes. Only a form opened FROM a group returns to that group's Expenses section;
 * every other entry point (the + button, the sidebar) keeps its original destination, the dashboard. No group id is ever guessed.
 */
export function closeTarget(sp: URLSearchParams): string {
  const g = sp.get("g");
  return sp.get("from") === "group" && g ? groupExpensesUrl(g) : "/";
}

/** Screens that take over the phone screen (adding or editing an expense). The mobile bottom navigation is hidden only on these. */
export const isFocusRoute = (pathname: string) => pathname === "/expenses/new" || /^\/expenses\/[^/]+\/edit$/.test(pathname);

/** A path we are willing to navigate back to: internal, and not another expense form. */
const safeOrigin = (p: unknown): p is string => typeof p === "string" && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/expenses/");

/**
 * Where saving or closing the Add Expense form returns to:
 *  - opened from a group      -> that group's Expenses section
 *  - opened with the + button -> the screen the + button was pressed on (dashboard, history, ...)
 *  - anything else (direct link, reload) -> the dashboard
 */
export function returnTarget(sp: URLSearchParams, state?: unknown): string {
  const g = sp.get("g");
  if (sp.get("from") === "group" && g) return groupExpensesUrl(g);
  const from = (state as { from?: unknown } | null | undefined)?.from;
  return safeOrigin(from) ? from : "/";
}
