import { NextFunction, Request, Response } from 'express';
import { AppError, ValidationErrorItem } from '../utils/AppError';

interface PostgresError extends Error {
  code?: string;
  detail?: string;
}

interface ErrorBody {
  success: false;
  message: string;
  errors?: ValidationErrorItem[];
}

function isBodyParseError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { type?: unknown }).type === 'entity.parse.failed'
  );
}

export function notFoundHandler(_req: Request, res: Response): void {
  const body: ErrorBody = { success: false, message: 'Route not found' };
  res.status(404).json(body);
}

// Express requires the 4-argument signature to recognize this as error middleware.
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof AppError) {
    const body: ErrorBody = { success: false, message: error.message };
    if (error.errors) {
      body.errors = error.errors;
    }
    res.status(error.statusCode).json(body);
    return;
  }

  if (isBodyParseError(error)) {
    res.status(400).json({
      success: false,
      message: 'Validation Error',
      errors: [{ field: 'body', message: 'Request body must be valid JSON' }],
    } as ErrorBody);
    return;
  }

  const pgCode = (error as PostgresError | undefined)?.code;

  if (pgCode === '23505') {
    res.status(409).json({
      success: false,
      message: 'Email already registered',
    } as ErrorBody);
    return;
  }

  if (
    pgCode === '23514' ||
    pgCode === '23502' ||
    pgCode === '23503' ||
    pgCode === '22P02'
  ) {
    res.status(400).json({
      success: false,
      message: 'Invalid request data',
    } as ErrorBody);
    return;
  }

  console.error('Unhandled error:', error);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
  } as ErrorBody);
}
