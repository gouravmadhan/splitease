import type { RequestHandler, RequestParamHandler } from "express";
export const wrap = (fn: RequestHandler): RequestHandler => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
export class HttpError extends Error { constructor(public status: number, msg: string, public code?: string) { super(msg); } }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
/** Router param guard: a malformed id is a clean 404, never a database error. */
export const validateId: RequestParamHandler = (_req, _res, next, value) => (isUuid(value) ? next() : next(new HttpError(404, "Not found")));
