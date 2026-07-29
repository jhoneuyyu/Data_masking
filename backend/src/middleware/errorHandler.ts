import { Request, Response, NextFunction, ErrorRequestHandler } from "express";
import { AppError } from "../utils/appError";
import logger from "../utils/logger";

export const errorHandler: ErrorRequestHandler = (
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  logger.error(`Error: ${err.message}`);
  if (err.stack) {
    logger.debug(err.stack);
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        message: err.message,
        statusCode: err.statusCode,
      },
    });
    return;
  }

  // Mongoose duplicate key error
  if ((err as any).code === 11000) {
    res.status(400).json({
      error: {
        message: "Duplicate field value entered.",
        statusCode: 400,
      },
    });
    return;
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    res.status(400).json({
      error: {
        message: err.message,
        statusCode: 400,
      },
    });
    return;
  }

  // Fallback to internal server error
  res.status(500).json({
    error: {
      message: process.env.NODE_ENV === "production" ? "Internal server error" : err.message,
      statusCode: 500,
    },
  });
};
