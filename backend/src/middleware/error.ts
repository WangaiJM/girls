// Turns every error into the same JSON shape: { error: "message", details?: [...] }
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/ApiError.js";

export function notFound(req: Request, res: Response) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // Our own errors, e.g. throw new ApiError(403, "...")
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  // Bad input caught by a zod schema
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    res.status(400).json({ error: "Please check the form for errors.", details });
    return;
  }

  // MongoDB duplicate key, e.g. an email that already exists
  if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
    const keyValue = "keyValue" in err ? (err.keyValue as Record<string, unknown>) : {};
    const field = Object.keys(keyValue)[0] ?? "value";
    res.status(409).json({ error: `That ${field} is already in use.` });
    return;
  }

  // Anything else is a bug: log it, but don't leak details to the user
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
}
