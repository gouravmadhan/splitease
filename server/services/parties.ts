import { Member } from "../models/index.js";
import { HttpError } from "../routes/util.js";

export const ADVANCE_MSG = { same: "Given by and given to must be different people.", missing: "Both people must be members of this group." };
export const SETTLE_MSG = { same: "Payer and receiver must differ", missing: "Both people must be members of this group" };

/** Shared by advances and settlements (create AND edit): two different members of the same group. */
export async function checkParties(groupId: string, a: string, b: string, msg = ADVANCE_MSG) {
  if (a === b) throw new HttpError(400, msg.same);
  const n = await Member.countDocuments({ groupId, _id: { $in: [a, b] } });
  if (n !== 2) throw new HttpError(400, msg.missing);
}
