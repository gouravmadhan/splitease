const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** snake_case row -> the camelCase document shape the whole app already uses (id becomes _id). */
export function doc<T = any>(r: Record<string, any>): T {
  const o: any = {};
  for (const k of Object.keys(r)) o[k === "id" ? "_id" : camel(k)] = r[k];
  return o;
}
export const docs = (rs: Record<string, any>[]) => rs.map((r) => doc(r));

/** Build the "col = $n" parts of a partial UPDATE from only the fields that were actually sent. */
export function setClause(values: Record<string, unknown>, columns: Record<string, string>, startAt = 1) {
  const parts: string[] = [], params: unknown[] = [];
  for (const [key, col] of Object.entries(columns)) {
    if (values[key] !== undefined) { params.push(values[key]); parts.push(`${col} = $${startAt + params.length - 1}`); }
  }
  return { parts, params };
}
