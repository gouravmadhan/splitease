import { q } from "../db.js";
import { HttpError, isUuid } from "../routes/util.js";

export const ADVANCE_MSG = { same: "Given by and given to must be different people.", missing: "Both people must be members of this group." };
export const SETTLE_MSG = { same: "Payer and receiver must differ", missing: "Both people must be members of this group" };

/** Shared by advances and settlements (create AND edit): two different members of the same group. */
export async function checkParties(groupId: string, a: string, b: string, msg = ADVANCE_MSG) {
  if (a === b) throw new HttpError(400, msg.same);
  if (!isUuid(a) || !isUuid(b)) throw new HttpError(400, msg.missing);
  const r = await q("select count(*) as n from members where group_id = $1 and id in ($2, $3)", [groupId, a, b]);
  if (Number(r.rows[0].n) !== 2) throw new HttpError(400, msg.missing);
}
