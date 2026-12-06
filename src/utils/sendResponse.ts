import { Response } from 'express';

interface SuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

export function sendSuccess<T>(
  res: Response,
  statusCode: number,
  message: string,
  data: T,
): Response {
  const body: SuccessResponse<T> = { success: true, message, data };
  return res.status(statusCode).json(body);
}
