import { Request, Response, NextFunction } from "express";

const trim = (value: unknown): unknown => {
  if (typeof value === "string") {
    return value.trim();
  }
  if (Array.isArray(value)) {
    return value.map(trim);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        trim(v),
      ])
    );
  }
  return value;
};

export const trimBody =  (req: Request,
res: Response,
  next: NextFunction,): void => {
    if (req.body && typeof req.body === "object") {
        req.body = trim(req.body);
      }
      next();
}
