const ymd = (d: Date) => d.toLocaleDateString("en-CA");

/** "Today", "Yesterday", otherwise "26 Nov" (the year only when it is not this year). Pure so it can be tested. */
export function friendlyDate(value: string, today: string): string {
  if (!value) return "";
  if (value === today) return "Today";
  const y = new Date(`${today}T00:00:00`); y.setDate(y.getDate() - 1);
  if (value === ymd(y)) return "Yesterday";
  const sameYear = value.slice(0, 4) === today.slice(0, 4);
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}
