import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      message: "Invalid request",
      errors: err.flatten(),
    });
    return;
  }
  req.log.error({ err }, "Request failed");
  res.status(500).json({
    message: err instanceof Error ? err.message : "Internal server error",
  });
};
