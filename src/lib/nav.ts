export const GROUP_TABS = { members: "Members", expenses: "Expenses", "member-expenses": "Member Expenses", balances: "Balances", settle: "Settle" } as const;
export type GroupTab = (typeof GROUP_TABS)[keyof typeof GROUP_TABS];

/** ?tab=expenses -> "Expenses". Unknown or missing means the default tab. */
export const tabFromParam = (p: string | null): GroupTab => (p && (GROUP_TABS as Record<string, GroupTab>)[p]) || "Expenses";

export const tabToParam = (tab: GroupTab) => Object.entries(GROUP_TABS).find(([, label]) => label === tab)?.[0] ?? "expenses";

/** A group's selected tab. */
export const groupTabUrl = (groupId: string, tab: GroupTab) => `/groups/${encodeURIComponent(groupId)}?tab=${tabToParam(tab)}`;

/** The group's Expenses section. */
export const groupExpensesUrl = (groupId: string) => groupTabUrl(groupId, "Expenses");

export type DashboardDetail = "paid" | "owe" | "owed";
export const dashboardDetailUrl = (detail: DashboardDetail, groupId?: string) =>
  `/dashboard/${detail}${groupId ? `?groupId=${encodeURIComponent(groupId)}` : ""}`;

/** Link used by a group's own "Add expense" button. */
export const addExpenseUrl = (groupId: string, tab: GroupTab = "Expenses") =>
  `/expenses/new?g=${encodeURIComponent(groupId)}&from=group&tab=${tabToParam(tab)}`;

/** Where the close (X) button goes; group forms preserve their source tab. */
export function closeTarget(sp: URLSearchParams, state?: unknown): string {
  const g = sp.get("g");
  if (sp.get("from") === "group" && g) return groupTabUrl(g, tabFromParam(sp.get("tab")));
  return returnTarget(sp, state);
}

/** Screens that take over the phone screen (adding or editing an expense). The mobile bottom navigation is hidden only on these. */
export const isFocusRoute = (pathname: string) => pathname === "/expenses/new" || /^\/expenses\/[^/]+\/edit$/.test(pathname);

/** A path we are willing to navigate back to: internal, and not another expense form. */
const safeOrigin = (p: unknown): p is string => typeof p === "string" && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/expenses/");

/**
 * Where saving the Add Expense form returns to:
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
